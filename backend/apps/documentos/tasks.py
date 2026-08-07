"""
Celery tasks for AI-powered vistoria processing.
Mirrors the n8n flow: Vision extraction → document generation → PDF → Drive → RD Station
"""
import os
import io
import base64
import json
import logging
from datetime import datetime
from celery import shared_task
from django.conf import settings
from django.utils import timezone
from django.core.files.base import ContentFile

logger = logging.getLogger(__name__)


def _is_pdf(file_field):
    """Verificar se o arquivo é PDF."""
    try:
        name = str(file_field.name).lower()
        return name.endswith('.pdf')
    except Exception:
        return False


def _b64_from_file(file_field):
    """Return base64 string from a Django FileField, always converting to JPEG.
    Retorna string vazia para PDFs (não suportados pela API de visão)."""
    try:
        # PDFs não são suportados pela API de visão da OpenAI
        if _is_pdf(file_field):
            logger.info(f'Skipping PDF file for vision API: {file_field.name}')
            return ''
        file_field.seek(0)
        data = file_field.read()
        try:
            from PIL import Image
            import io as _io
            img = Image.open(_io.BytesIO(data))
            buf = _io.BytesIO()
            rgb = img.convert('RGB')
            rgb.save(buf, format='JPEG', quality=85)
            data = buf.getvalue()
        except Exception as conv_err:
            logger.warning(f'Image conversion failed: {conv_err}, using raw data')
        return base64.b64encode(data).decode('utf-8')
    except Exception:
        return ''


def _get_mime_from_file(file_field):
    """Detectar MIME type do arquivo."""
    try:
        name = str(file_field.name).lower()
        if name.endswith('.png'):
            return 'image/png'
        elif name.endswith('.gif'):
            return 'image/gif'
        elif name.endswith('.webp'):
            return 'image/webp'
        else:
            return 'image/jpeg'  # default, inclusive HEIC convertido
    except Exception:
        return 'image/jpeg'


def _openai_vision(client, messages, max_tokens=1500, json_mode=False):
    kwargs = dict(model='gpt-4o', max_tokens=max_tokens, messages=messages)
    if json_mode:
        kwargs['response_format'] = {'type': 'json_object'}
    resp = client.chat.completions.create(**kwargs)
    return resp.choices[0].message.content or ''


def _openai_text(client, prompt, max_tokens=3000):
    resp = client.chat.completions.create(
        model='gpt-4o-mini',
        max_tokens=max_tokens,
        messages=[{'role': 'user', 'content': prompt}],
    )
    return resp.choices[0].message.content or ''


def _extract_doc_info(client, b64, mime):
    """Extract client data from identity document image."""
    if not b64:
        return {}
    content = [
        {'type': 'image_url', 'image_url': {'url': f'data:{mime};base64,{b64}', 'detail': 'high'}},
        {'type': 'text', 'text': (
            'Analise este documento de identidade brasileiro. '
            'Retorne APENAS JSON válido: '
            '{"nome":"","cpf":"","cnpj":"","rg":"","tipo_doc":"","telefone":"","email":""}'
        )},
    ]
    raw = _openai_vision(client, [{'role': 'user', 'content': content}], max_tokens=800, json_mode=True)
    try:
        return json.loads(raw.replace('```json', '').replace('```', '').strip())
    except Exception:
        return {}


def _extract_bill_info(client, b64, mime):
    """Extract data from energy bill image."""
    if not b64:
        return {}
    content = [
        {'type': 'image_url', 'image_url': {'url': f'data:{mime};base64,{b64}', 'detail': 'high'}},
        {'type': 'text', 'text': (
            'Analise esta conta de energia elétrica (Neoenergia/Coelba). '
            'Retorne APENAS JSON: {"distribuidora":"","numero_cliente":"","numero_instalacao":"",'
            '"conta_contrato":"","numero_medidor":"","endereco":"","cidade":"","uf":"","cep":"",'
            '"classe":"","subclasse":"","tensao":"","sistema_alimentacao":"","tipo_medicao":"",'
            '"consumo_medio_kwh":"","carga_instalada_kw":"","titular":"","cpf_cnpj_titular":"",'
            '"vencimento":""}'
        )},
    ]
    raw = _openai_vision(client, [{'role': 'user', 'content': content}], max_tokens=1000, json_mode=True)
    try:
        return json.loads(raw.replace('```json', '').replace('```', '').strip())
    except Exception:
        return {}


def _analyze_photos(client, fotos):
    """Analyze site inspection photos."""
    if not fotos:
        return {}
    content = []
    for i, (b64, mime) in enumerate(fotos[:6]):
        content.append({'type': 'image_url', 'image_url': {'url': f'data:{mime};base64,{b64}', 'detail': 'high'}})
        content.append({'type': 'text', 'text': f'Foto {i+1} da vistoria.'})
    content.append({'type': 'text', 'text': (
        'Você é engenheiro eletricista especialista em solar fotovoltaica. '
        'Analise as fotos e retorne APENAS JSON:\n'
        '{"tipo_uso":"","padrao_entrada":"","tensao_alimentacao":"","sistema_alimentacao":"",'
        '"tipo_medicao":"","transformador_identificado":"","potencia_transformador":"",'
        '"distancia_ponto_conexao":"","condicao_barramento":"","disjuntor_recomendado":"",'
        '"tipo_padrao_recomendado":"","condicao_estrutura":"","area_disponivel_m2":"",'
        '"sombreamento":"","tipo_telhado":"","material_telhado":"","inclinacao_estimada":"",'
        '"orientacao":"","necessidade_aumento_carga":"","riscos_identificados":"",'
        '"conclusao_tecnica":"","proximos_passos":""}'
    )})
    raw = _openai_vision(client, [{'role': 'user', 'content': content}], max_tokens=2000, json_mode=True)
    try:
        return json.loads(raw.replace('```json', '').replace('```', '').strip())
    except Exception:
        return {}


def _generate_relatorio(client, sol, doc_info, bill_info, photo_info):
    today = datetime.now().strftime('%d/%m/%Y')
    prompt = f"""Você é o Eng. Affonso de Genaro Junior (CREA-BA 18.373) da Hiperdinâmica Engenharia.
Gere o RELATÓRIO DE VISTORIA TÉCNICA COMPLETO e profissional.
Norma: DIS-NOR-030 – Revisão 07 | Concessionária: Neoenergia Coelba | Estado: Bahia
Data da vistoria: {today}

DADOS DO CLIENTE:
Proprietário: {doc_info.get('nome') or sol.nome_titular or '-'}
CPF: {doc_info.get('cpf') or sol.cpf_cnpj or '-'}
CNPJ: {doc_info.get('cnpj', '-')}
Telefone: {doc_info.get('telefone') or sol.telefone or '-'}
E-mail: {doc_info.get('email') or sol.email_cliente or '-'}
Conta Contrato: {bill_info.get('conta_contrato', '-')}
Número do Medidor: {bill_info.get('numero_medidor', '-')}
Tipo de Uso: {photo_info.get('tipo_uso', sol.tipo_unidade or '-')}
Padrão de Entrada: {photo_info.get('padrao_entrada', '-')}
Tensão de Alimentação: {bill_info.get('tensao', photo_info.get('tensao_alimentacao', '-'))}
Sistema de Alimentação: {photo_info.get('sistema_alimentacao', '-')}
Tipo de Medição: {photo_info.get('tipo_medicao', '-')}
Carga atual Instalada (kW): {bill_info.get('carga_instalada_kw', '-')}
Soma dos inversores (kW): {sol.potencia_kw or '-'}
CEP: {bill_info.get('cep') or sol.cep or '-'}
Endereço: {bill_info.get('endereco') or f"{sol.logradouro}, {sol.numero}" or '-'}
Localização: {sol.cidade or bill_info.get('cidade', '-')} / BA

ANÁLISE ELÉTRICA:
Transformador identificado: {photo_info.get('transformador_identificado', '-')}
Potência estimada do transformador: {photo_info.get('potencia_transformador', '-')}
Distância até o ponto de conexão: {photo_info.get('distancia_ponto_conexao', '-')}
Condição do barramento: {photo_info.get('condicao_barramento', '-')}
Disjuntor recomendado: {photo_info.get('disjuntor_recomendado', '-')}
Tipo de padrão recomendado: {photo_info.get('tipo_padrao_recomendado', '-')}

ANÁLISE ESTRUTURAL:
Condição da estrutura: {photo_info.get('condicao_estrutura', '-')}
Área disponível: {photo_info.get('area_disponivel_m2', '-')} m²
Sombreamento: {photo_info.get('sombreamento', '-')}
Tipo de telhado: {photo_info.get('tipo_telhado', '-')}
Material do telhado: {photo_info.get('material_telhado', '-')}
Inclinação estimada: {photo_info.get('inclinacao_estimada', '-')}
Orientação: {photo_info.get('orientacao', '-')}

Observações do técnico: {sol.observacoes or '-'}
Necessidade de aumento de carga: {photo_info.get('necessidade_aumento_carga', '-')}
Riscos identificados: {photo_info.get('riscos_identificados', '-')}

Gere o relatório COMPLETO com as seções:
1. OBJETIVO DA VISTORIA: AUMENTO DE CARGA
2. IDENTIFICAÇÃO DO PROPRIETÁRIO (tabela formatada)
3. ANÁLISE ELÉTRICA
4. VIABILIDADE TÉCNICA
5. EXIGÊNCIAS DA CONCESSIONÁRIA (conforme DIS-NOR-030)
6. ANÁLISE ESTRUTURAL
7. REGISTRO FOTOGRÁFICO (mencionar que fotos estão no documento)
8. CONCLUSÃO TÉCNICA
9. PRÓXIMOS PASSOS DA EQUIPE

Finalize com assinatura:
Hiperdinâmica Engenharia | Eng. Affonso de Genaro Junior | CREA-BA 18.373
Rua Arthur de Azevedo Machado, 317, Sala 102, Costa Azul, Salvador-BA
"""
    return _openai_text(client, prompt, max_tokens=3500)


def _generate_lista_materiais(client, sol, bill_info, photo_info):
    prompt = f"""Você é engenheiro eletricista da Hiperdinâmica Engenharia.
Norma: DIS-NOR-030 – Revisão 07 | Coelba/Neoenergia Bahia

Gere a LISTA DE MATERIAIS DO PADRÃO DE ENTRADA completa e detalhada.

DADOS TÉCNICOS:
Potência da usina: {sol.potencia_kw} kW
Tensão: {bill_info.get('tensao', '-')}
Sistema de Alimentação: {photo_info.get('sistema_alimentacao', '-')}
Padrão atual: {photo_info.get('padrao_entrada', '-')}
Padrão recomendado: {photo_info.get('tipo_padrao_recomendado', '-')}
Disjuntor recomendado: {photo_info.get('disjuntor_recomendado', '-')}
Aumento de carga necessário: {photo_info.get('necessidade_aumento_carga', 'Sim')}
Cidade: {sol.cidade}/BA

Formato obrigatório: tabela markdown com colunas:
| # | Item | Descrição Técnica | Especificação | Qtd | Unidade |

Inclua todos os materiais necessários para o padrão de entrada conforme DIS-NOR-030:
- Eletroduto, caixa polifásica, medidor, disjuntores, cabos, haste de aterramento, etc.
Adicione OBSERVAÇÕES TÉCNICAS ao final.
"""
    return _openai_text(client, prompt, max_tokens=2000)


def _generate_orientacao(client, sol, doc_info, bill_info, photo_info):
    today = datetime.now().strftime('%d/%m/%Y')
    prompt = f"""Você é engenheiro eletricista da Hiperdinâmica Engenharia.
Gere a ORIENTAÇÃO TÉCNICA PRELIMINAR para o cliente.

DADOS:
Cliente: {doc_info.get('nome') or sol.nome_titular}
Cidade: {sol.cidade}/BA
Potência da usina: {sol.potencia_kw} kW
Distribuidora: {bill_info.get('distribuidora', 'Neoenergia Coelba')}
Tensão: {bill_info.get('tensao', '-')}
Aumento de carga: {photo_info.get('necessidade_aumento_carga', 'A verificar')}
Data: {today}

Seções obrigatórias:
1. RESUMO EXECUTIVO
2. REQUISITOS TÉCNICOS DA INSTALAÇÃO
3. PENDÊNCIAS DO CLIENTE (documentos necessários)
4. PROCESSO JUNTO À COELBA (passo a passo)
5. AUMENTO DE CARGA (se necessário)
6. PRAZO ESTIMADO
7. OBSERVAÇÕES IMPORTANTES
8. PRÓXIMOS PASSOS

Norma: DIS-NOR-030 | Eng. Affonso de Genaro Junior | CREA-BA 18.373
"""
    return _openai_text(client, prompt, max_tokens=1800)


def _generate_pdf(sol, relatorio, lista_materiais, orientacao, fotos_paths):
    """PDF premium seguindo o modelo oficial Hiperdinamica."""
    from reportlab.lib.pagesizes import A4
    from reportlab.lib import colors
    from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
    from reportlab.lib.units import cm
    from reportlab.platypus import (
        SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle,
        PageBreak, HRFlowable, Image as RLImage,
    )
    from reportlab.lib.enums import TA_CENTER, TA_LEFT, TA_JUSTIFY, TA_RIGHT

    VERDE       = colors.HexColor('#1A7A2E')
    VERDE_CLARO = colors.HexColor('#E8F5E9')
    CINZA_T     = colors.HexColor('#2C2C2C')
    CINZA_TX    = colors.HexColor('#444444')
    CINZA_CL    = colors.HexColor('#F5F5F5')
    CINZA_BD    = colors.HexColor('#CCCCCC')
    BRANCO      = colors.white

    W, H = A4
    buf = io.BytesIO()

    def header_footer(canvas, doc):
        canvas.saveState()
        canvas.setFillColor(VERDE)
        canvas.rect(0, H - 2.2*cm, W, 2.2*cm, fill=True, stroke=False)
        canvas.setFillColor(BRANCO)
        canvas.setFont('Helvetica-Bold', 13)
        canvas.drawString(1.5*cm, H - 1.3*cm, 'HIPERDINAMICA ENGENHARIA')
        canvas.setFont('Helvetica', 9)
        canvas.drawString(1.5*cm, H - 1.85*cm, 'Relatorio de Vistoria Tecnica | Usina Fotovoltaica')
        canvas.setFont('Helvetica', 8)
        canvas.drawRightString(W - 1.5*cm, H - 1.3*cm, datetime.now().strftime('%d/%m/%Y'))
        canvas.setStrokeColor(VERDE)
        canvas.setLineWidth(2)
        canvas.line(1.5*cm, 1.4*cm, W - 1.5*cm, 1.4*cm)
        canvas.setFillColor(CINZA_TX)
        canvas.setFont('Helvetica', 7.5)
        canvas.drawString(1.5*cm, 0.8*cm, 'Hiperdinamica Engenharia | Eng. Affonso de Genaro Junior | CREA-BA 18.373')
        canvas.drawRightString(W - 1.5*cm, 0.8*cm, f'Pagina {doc.page}')
        canvas.restoreState()

    doc_obj = SimpleDocTemplate(
        buf, pagesize=A4,
        leftMargin=1.8*cm, rightMargin=1.8*cm,
        topMargin=2.8*cm, bottomMargin=2.2*cm,
    )

    def mk_style(**kw):
        base = ParagraphStyle('x', fontName='Helvetica', fontSize=9,
                               textColor=CINZA_TX, leading=13)
        for k, v in kw.items():
            setattr(base, k, v)
        return base

    s_titulo   = mk_style(fontName='Helvetica-Bold', fontSize=16, textColor=VERDE, alignment=TA_CENTER, spaceAfter=4)
    s_sub      = mk_style(fontSize=11, textColor=CINZA_TX, alignment=TA_CENTER, spaceAfter=2)
    s_modelo   = mk_style(fontName='Helvetica-Oblique', fontSize=9,
                          textColor=colors.HexColor('#888888'), alignment=TA_CENTER, spaceAfter=12)
    s_secao    = mk_style(fontName='Helvetica-Bold', fontSize=11, textColor=BRANCO,
                          spaceBefore=10, spaceAfter=6, backColor=VERDE,
                          leftIndent=-0.3*cm, rightIndent=-0.3*cm,
                          borderPadding=(5, 8, 5, 8))
    s_label    = mk_style(fontName='Helvetica-Bold', fontSize=8.5, textColor=CINZA_T)
    s_valor    = mk_style(fontSize=8.5, textColor=CINZA_TX)
    s_body     = mk_style(alignment=TA_JUSTIFY, spaceAfter=4)
    s_bullet   = mk_style(leftIndent=0.5*cm, spaceAfter=3)
    s_fl       = mk_style(fontSize=8, textColor=CINZA_T, alignment=TA_CENTER, spaceBefore=4)
    s_fobs     = mk_style(fontSize=7.5, textColor=colors.HexColor('#888888'), alignment=TA_CENTER)
    s_ass_l    = mk_style(fontName='Helvetica-Bold', fontSize=8.5, textColor=CINZA_T, alignment=TA_CENTER)
    s_ass_v    = mk_style(fontSize=8.5, textColor=CINZA_TX, alignment=TA_CENTER)

    def SP(text, style):
        if text is None: text = '-'
        text = str(text).strip() or '-'
        text = text.replace('&','&amp;').replace('<','&lt;').replace('>','&gt;')
        try:
            return Paragraph(text, style)
        except Exception:
            return Paragraph('-', style)

    story = []

    # ── Dados extraídos ──────────────────────────────────────────────────────
    dados   = sol.dados_extraidos or {}
    doc_i   = dados.get('doc_info') or {}
    bill_i  = dados.get('bill_info') or {}
    photo_i = dados.get('photo_info') or {}

    def v(*keys):
        for key in keys:
            for src in [doc_i, bill_i, photo_i]:
                val = src.get(key, '')
                if val and str(val).strip() not in ('', 'None', 'null', '-'):
                    return str(val).strip()
        return ''

    nome       = v('nome') or sol.nome_titular or sol.cliente.nome or '-'
    cpf        = v('cpf') or sol.cpf_cnpj or '-'
    cnpj       = v('cnpj') or '-'
    tel        = v('telefone') or sol.telefone or '-'
    email_c    = v('email') or sol.email_cliente or '-'
    conta_c    = v('conta_contrato') or '-'
    medidor    = v('numero_medidor') or '-'
    carga_kw   = v('carga_instalada_kw') or '-'
    tensao     = v('tensao', 'tensao_alimentacao') or '-'
    sist_al    = v('sistema_alimentacao') or '-'
    tipo_med   = v('tipo_medicao') or '-'
    tipo_uso   = v('tipo_uso') or sol.tipo_unidade or '-'
    padrao     = v('padrao_entrada') or '-'
    cep_s      = sol.cep or v('cep') or '-'
    end_s      = (f"{sol.logradouro}, {sol.numero}".strip(', ') if sol.logradouro else v('endereco')) or '-'
    cidade_s   = sol.cidade or v('cidade', 'localidade') or '-'
    estado_s   = sol.estado or v('uf') or 'BA'
    pot_kw     = sol.potencia_kw or '-'
    transf     = v('transformador_identificado') or '-'
    pot_tr     = v('potencia_transformador') or '-'
    dist_cx    = v('distancia_ponto_conexao') or '-'
    barram     = v('condicao_barramento') or '-'
    disjuntor  = v('disjuntor_recomendado') or '-'
    pad_rec    = v('tipo_padrao_recomendado') or '-'
    cond_est   = v('condicao_estrutura') or '-'
    area_s     = v('area_disponivel_m2') or '-'
    sombr      = v('sombreamento') or '-'
    conclusao  = v('conclusao_tecnica') or '-'
    tipo_tel   = v('tipo_telhado', 'material_telhado') or '-'
    riscos     = v('riscos_identificados') or 'Nenhum risco critico identificado'

    def campo_row(label, valor):
        return [SP(f'<b>{label}</b>', s_label), SP(valor, s_valor)]

    def make_table(data, col_w, row_highlights=None):
        t = Table(data, colWidths=col_w)
        styles = [
            ('GRID', (0,0), (-1,-1), 0.4, CINZA_BD),
            ('PADDING', (0,0), (-1,-1), 5),
            ('VALIGN', (0,0), (-1,-1), 'MIDDLE'),
            ('ROWBACKGROUNDS', (0,0), (-1,-1), [BRANCO, VERDE_CLARO]),
        ]
        for ri in (row_highlights or []):
            styles += [
                ('BACKGROUND', (0,ri), (-1,ri), VERDE),
                ('TEXTCOLOR', (0,ri), (-1,ri), BRANCO),
                ('SPAN', (0,ri), (1,ri)),
            ]
        t.setStyle(TableStyle(styles))
        return t

    # ── CAPA ─────────────────────────────────────────────────────────────────
    story.append(Spacer(1, 0.2*cm))
    story.append(SP('RELATORIO DE VISTORIA TECNICA', s_titulo))
    story.append(SP('Check list para Aumento de Carga', s_sub))
    story.append(SP('HIPERDINAMICA ENGENHARIA - Documento Tecnico Oficial', s_modelo))
    story.append(HRFlowable(width='100%', thickness=2, color=VERDE, spaceAfter=8))

    capa_d = [
        [SP('<b>Cliente</b>', s_label), SP(nome, s_valor),
         SP('<b>Potencia</b>', s_label), SP(f'{pot_kw} kW', s_valor)],
        [SP('<b>Cidade</b>', s_label),  SP(f'{cidade_s}/{estado_s}', s_valor),
         SP('<b>Data</b>', s_label),    SP(datetime.now().strftime('%d/%m/%Y'), s_valor)],
        [SP('<b>Tipo</b>', s_label),    SP(sol.get_tipo_display(), s_valor),
         SP('<b>Norma</b>', s_label),   SP('DIS-NOR-030 - Rev. 07', s_valor)],
    ]
    ct = Table(capa_d, colWidths=[3.5*cm, 7*cm, 3*cm, 4*cm])
    ct.setStyle(TableStyle([
        ('ROWBACKGROUNDS', (0,0), (-1,-1), [BRANCO, VERDE_CLARO]),
        ('GRID', (0,0), (-1,-1), 0.4, CINZA_BD),
        ('PADDING', (0,0), (-1,-1), 6),
        ('VALIGN', (0,0), (-1,-1), 'MIDDLE'),
    ]))
    story.append(ct)
    story.append(Spacer(1, 0.4*cm))

    # ── 1. OBJETIVO ──────────────────────────────────────────────────────────
    story.append(SP('1. OBJETIVO DA VISTORIA: AUMENTO DE CARGA', s_secao))
    for obj in [
        f'Implantacao de usina fotovoltaica com potencia estimada de {pot_kw} kW',
        'Avaliacao da viabilidade tecnica da rede eletrica',
        'Identificacao de possiveis limitacoes da concessionaria',
        'Definicao preliminar do ponto de conexao',
        'Estudo preliminar para homologacao junto a concessionaria',
    ]:
        story.append(SP(f'- {obj}', s_bullet))
    story.append(Spacer(1, 0.2*cm))

    # ── 2. IDENTIFICAÇÃO ─────────────────────────────────────────────────────
    story.append(SP('2. IDENTIFICACAO DO PROPRIETARIO', s_secao))
    id_d = [
        campo_row('Nome Completo', nome),
        campo_row('CPF', cpf),
        campo_row('CNPJ', cnpj),
        campo_row('Telefone', tel),
        campo_row('E-mail', email_c),
        [SP('<b>REPRESENTANTE TECNICO</b>', s_label), SP('', s_valor)],
        campo_row('Concessionaria', 'Neoenergia Coelba'),
        campo_row('Estado', 'Bahia'),
        campo_row('Norma de Referencia', 'DIS-NOR-030 - Revisao 07'),
        campo_row('Responsavel Tecnico', 'Eng. Affonso de Genaro Junior'),
        campo_row('CREA-BA', '18.373'),
        [SP('<b>INFORMACOES DO PROJETO</b>', s_label), SP('', s_valor)],
        campo_row('Conta Contrato', conta_c),
        campo_row('Numero do Medidor', medidor),
        campo_row('Tipo de Uso', tipo_uso),
        campo_row('Padrao de Entrada', padrao),
        campo_row('Tensao de Alimentacao', tensao),
        campo_row('Sistema de Alimentacao', sist_al),
        campo_row('Tipo de Medicao', tipo_med),
        campo_row('Carga Atual Instalada (kW)', carga_kw),
        campo_row('Soma dos Inversores (kW)', pot_kw),
        campo_row('CEP', cep_s),
        campo_row('Endereco', end_s),
        campo_row('Localizacao', f'{cidade_s}/{estado_s}'),
    ]
    story.append(make_table(id_d, [6*cm, 11.7*cm], row_highlights=[5, 11]))
    story.append(Spacer(1, 0.3*cm))

    # ── 3. ANÁLISE ELÉTRICA ───────────────────────────────────────────────────
    story.append(SP('3. ANALISE ELETRICA', s_secao))
    story.append(make_table([
        campo_row('Transformador proximo identificado', transf),
        campo_row('Potencia estimada do transformador', pot_tr),
        campo_row('Distancia ate o ponto de conexao', dist_cx),
        campo_row('Condicao do barramento', barram),
        campo_row('Disjuntor recomendado (padrao Coelba)', disjuntor),
        campo_row('Tipo de padrao recomendado', pad_rec),
    ], [7*cm, 10.7*cm]))
    story.append(Spacer(1, 0.3*cm))

    # ── 4. VIABILIDADE TÉCNICA ────────────────────────────────────────────────
    story.append(SP('4. VIABILIDADE TECNICA', s_secao))
    story.append(SP('O local vistoriado apresenta condicoes preliminares para implantacao de sistema fotovoltaico, condicionado a analise da concessionaria e disponibilidade da rede eletrica.', s_body))

    # ── 5. EXIGÊNCIAS ─────────────────────────────────────────────────────────
    story.append(SP('5. EXIGENCIAS DA CONCESSIONARIA', s_secao))
    story.append(SP('As instalacoes deverao seguir as normas tecnicas da concessionaria Neoenergia Coelba e normas da ABNT aplicaveis, em especial a DIS-NOR-030 - Revisao 07.', s_body))

    # ── 6. ANÁLISE ESTRUTURAL ─────────────────────────────────────────────────
    story.append(SP('6. ANALISE ESTRUTURAL', s_secao))
    story.append(make_table([
        campo_row('Condicoes da estrutura', cond_est),
        campo_row('Area disponivel estimada (m2)', area_s),
        campo_row('Possiveis sombreamentos', sombr),
        campo_row('Tipo de telhado / material', tipo_tel),
    ], [6*cm, 11.7*cm]))
    story.append(Spacer(1, 0.3*cm))

    # ── 7. REGISTRO FOTOGRÁFICO ───────────────────────────────────────────────
    story.append(PageBreak())
    story.append(SP('7. REGISTRO FOTOGRAFICO', s_secao))

    LABELS = ['Vista Geral do Local / Fachada', 'Vista Superior / Drone',
              'Rede Eletrica / Poste', 'Transformador', 'Padrao de Entrada',
              'Quadro de Barramento', 'Estrutura do Telhado', 'Medidor / Detalhe',
              'Documento do Titular', 'Conta de Energia', 'Sombreamentos']

    FW, FH = 8.2*cm, 6.5*cm
    fotos_v = [p for p in fotos_paths if p and os.path.exists(p)]

    total = max(len(fotos_v), 2)
    for i in range(0, total, 2):
        row = []
        for j in range(2):
            idx = i + j
            label = LABELS[idx] if idx < len(LABELS) else f'Foto {idx+1}'
            if idx < len(fotos_v):
                try:
                    img = RLImage(fotos_v[idx], width=FW, height=FH)
                    cell = [img, SP(f'<b>{label}</b>', s_fl), SP('Obs: ________________________', s_fobs)]
                except Exception:
                    cell = [Spacer(1, FH), SP(f'<b>{label}</b>', s_fl), SP('Foto nao disponivel', s_fobs)]
            else:
                cell = [Spacer(1, FH), SP(f'<b>{label}</b>', s_fl), SP('', s_fobs)]
            row.append(cell)
        if len(row) == 1:
            row.append([''])
        ft = Table([row], colWidths=[8.6*cm, 8.6*cm])
        ft.setStyle(TableStyle([
            ('ALIGN', (0,0), (-1,-1), 'CENTER'),
            ('VALIGN', (0,0), (-1,-1), 'TOP'),
            ('PADDING', (0,0), (-1,-1), 5),
            ('GRID', (0,0), (-1,-1), 0.4, CINZA_BD),
            ('BACKGROUND', (0,0), (-1,-1), CINZA_CL),
        ]))
        story.append(ft)
        story.append(Spacer(1, 0.3*cm))

    # ── 8. CONCLUSÃO ─────────────────────────────────────────────────────────
    story.append(SP('8. CONCLUSAO TECNICA', s_secao))
    story.append(SP(f'- Local apresenta condicoes favoraveis: {conclusao}', s_bullet))
    story.append(SP(f'- Observacoes: {riscos}', s_bullet))
    if sol.observacoes:
        story.append(SP(f'- Notas do tecnico: {sol.observacoes}', s_bullet))

    # ── 9. PRÓXIMOS PASSOS ────────────────────────────────────────────────────
    story.append(SP('9. PROXIMOS PASSOS DA EQUIPE', s_secao))
    for passo in [
        f'Adequacao do padrao de entrada ({pad_rec})',
        f'Dimensionamento do disjuntor geral ({disjuntor})',
        'Desenvolvimento do projeto fotovoltaico',
        'Avaliacao final da capacidade do transformador',
        'Solicitacao de aumento de carga junto a concessionaria',
    ]:
        story.append(SP(f'- {passo}', s_bullet))
    story.append(Spacer(1, 0.4*cm))

    # ── ASSINATURA ────────────────────────────────────────────────────────────
    story.append(HRFlowable(width='100%', thickness=1, color=VERDE, spaceAfter=8))
    ass_d = [
        [SP('<b>Responsavel Tecnico</b>', s_ass_l), SP('<b>Empresa</b>', s_ass_l)],
        [Spacer(1, 0.8*cm), Spacer(1, 0.8*cm)],
        [SP('________________________________', s_ass_v), SP('________________________________', s_ass_v)],
        [SP('Eng. Affonso de Genaro Junior', s_ass_v), SP('Hiperdinamica Engenharia', s_ass_v)],
        [SP('CREA-BA 18.373', s_ass_v), SP('CNPJ: 26.874.430/0001-26', s_ass_v)],
        [SP(datetime.now().strftime('Data: %d/%m/%Y'), s_ass_v), SP('Costa Azul, Salvador-BA', s_ass_v)],
    ]
    at = Table(ass_d, colWidths=[8.85*cm, 8.85*cm])
    at.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,0), VERDE_CLARO),
        ('BACKGROUND', (0,2), (-1,-1), CINZA_CL),
        ('GRID', (0,0), (-1,-1), 0.3, colors.HexColor('#DDDDDD')),
        ('PADDING', (0,0), (-1,-1), 6),
        ('ALIGN', (0,0), (-1,-1), 'CENTER'),
        ('VALIGN', (0,0), (-1,-1), 'MIDDLE'),
    ]))
    story.append(at)

    doc_obj.build(story, onFirstPage=header_footer, onLaterPages=header_footer)
    buf.seek(0)
    return buf.read()

def _save_to_drive(sol, pdf_bytes, filename):
    """Save generated PDF to Google Drive (optional)."""
    try:
        gdrive_folder = settings.GDRIVE_OUTPUT_FOLDER_ID
        service_account_json = settings.GDRIVE_SERVICE_ACCOUNT_JSON
        if not gdrive_folder or not service_account_json:
            return None

        import google.oauth2.service_account as sa
        from googleapiclient.discovery import build
        from googleapiclient.http import MediaIoBaseUpload

        creds = sa.Credentials.from_service_account_info(
            json.loads(service_account_json),
            scopes=['https://www.googleapis.com/auth/drive']
        )
        service = build('drive', 'v3', credentials=creds)
        file_meta = {'name': filename, 'parents': [gdrive_folder]}
        media = MediaIoBaseUpload(io.BytesIO(pdf_bytes), mimetype='application/pdf')
        file = service.files().create(body=file_meta, media_body=media, fields='id,webViewLink').execute()
        return file.get('webViewLink')
    except Exception as e:
        logger.warning(f'Drive upload failed: {e}')
        return None


def _create_rd_deal(sol, doc_info, photo_info):
    """Create deal in RD Station CRM (optional)."""
    try:
        token = settings.RD_STATION_TOKEN
        funnel_id = settings.RD_FUNNEL_ID
        stage_id = settings.RD_STAGE_VISTORIA_ID
        if not token:
            return None

        import requests
        today = datetime.now().strftime('%Y-%m-%d')
        deal_name = f"{doc_info.get('nome') or sol.nome_titular or 'Cliente'} | Vistoria | {sol.cidade} | {sol.potencia_kw}kW | {today}"
        body = {'deal': {'name': deal_name, 'win_probability': 30, 'rating': 3}}
        if funnel_id:
            body['deal']['deal_pipeline_id'] = funnel_id

        headers = {'Authorization': f'Bearer {token}', 'Content-Type': 'application/json'}
        r = requests.post('https://crm.rdstation.com/api/1.1/deals', json=body, headers=headers, timeout=15)
        if r.status_code in (200, 201):
            deal_id = r.json().get('deal', {}).get('_id') or r.json().get('_id')
            if deal_id and stage_id:
                requests.put(f'https://crm.rdstation.com/api/1.1/deals/{deal_id}',
                             json={'deal': {'deal_stage_id': stage_id}}, headers=headers, timeout=10)
            # Add annotation
            nota = f"Vistoria técnica processada automaticamente pelo app.\nCliente: {sol.nome_titular}\nCidade: {sol.cidade}/BA | Potência: {sol.potencia_kw}kW\nData: {today}"
            if deal_id:
                requests.post(f'https://crm.rdstation.com/api/1.1/deals/{deal_id}/annotations',
                              json={'annotation': {'text': nota}}, headers=headers, timeout=10)
            return deal_id
    except Exception as e:
        logger.warning(f'RD Station failed: {e}')
    return None


def _send_push(user, title, body):
    """Send Firebase push notification."""
    try:
        if not user.fcm_token or not settings.FIREBASE_CREDENTIALS_PATH:
            return
        import firebase_admin
        from firebase_admin import credentials, messaging
        if not firebase_admin._apps:
            cred = credentials.Certificate(settings.FIREBASE_CREDENTIALS_PATH)
            firebase_admin.initialize_app(cred)
        msg = messaging.Message(
            notification=messaging.Notification(title=title, body=body),
            token=user.fcm_token,
        )
        messaging.send(msg)
    except Exception as e:
        logger.warning(f'Push notification failed: {e}')


@shared_task(bind=True, max_retries=2, default_retry_delay=60)
def processar_vistoria_task(self, solicitacao_id):
    """Main Celery task: process vistoria with AI and generate PDF."""
    from apps.solicitacoes.models import Solicitacao, HistoricoStatus, ArquivoSolicitacao
    from apps.documentos.models import DocumentoGerado
    import openai

    try:
        sol = Solicitacao.objects.select_related('cliente').prefetch_related('arquivos').get(id=solicitacao_id)
    except Solicitacao.DoesNotExist:
        logger.error(f'Solicitacao {solicitacao_id} not found')
        return

    client = openai.OpenAI(api_key=settings.OPENAI_API_KEY)

    try:
        # Collect files
        doc_arquivo = sol.arquivos.filter(tipo='documento_cliente').first()
        conta_arquivo = sol.arquivos.filter(tipo='conta_energia').first()
        fotos = sol.arquivos.filter(tipo='foto_vistoria').order_by('ordem')

        doc_b64 = _b64_from_file(doc_arquivo.arquivo) if doc_arquivo else ''
        doc_mime = _get_mime_from_file(doc_arquivo.arquivo) if doc_arquivo else 'image/jpeg'
        conta_b64 = _b64_from_file(conta_arquivo.arquivo) if conta_arquivo else ''
        conta_mime = _get_mime_from_file(conta_arquivo.arquivo) if conta_arquivo else 'image/jpeg'
        fotos_data = [(_b64_from_file(f.arquivo), _get_mime_from_file(f.arquivo)) for f in fotos]
        fotos_paths = [f.arquivo.path for f in fotos if os.path.exists(f.arquivo.path)]

        # Step 1: Vision extraction
        logger.info(f'[{solicitacao_id}] Extracting doc info...')
        doc_info = _extract_doc_info(client, doc_b64, doc_mime)

        logger.info(f'[{solicitacao_id}] Extracting bill info...')
        bill_info = _extract_bill_info(client, conta_b64, conta_mime)

        logger.info(f'[{solicitacao_id}] Analyzing photos...')
        photo_info = _analyze_photos(client, fotos_data)

        # Save extracted data
        sol.dados_extraidos = {
            'doc_info': doc_info,
            'bill_info': bill_info,
            'photo_info': photo_info,
        }
        sol.save(update_fields=['dados_extraidos'])

        # Step 2: Generate documents
        logger.info(f'[{solicitacao_id}] Generating relatório...')
        relatorio = _generate_relatorio(client, sol, doc_info, bill_info, photo_info)

        logger.info(f'[{solicitacao_id}] Generating lista de materiais...')
        lista = _generate_lista_materiais(client, sol, bill_info, photo_info)

        logger.info(f'[{solicitacao_id}] Generating orientação...')
        orientacao = _generate_orientacao(client, sol, doc_info, bill_info, photo_info)

        # Step 3: Generate premium PDF
        logger.info(f'[{solicitacao_id}] Generating PDF...')
        try:
            pdf_bytes = _generate_pdf(sol, relatorio, lista, orientacao, fotos_paths)
        except Exception as pdf_err:
            logger.warning(f'[{solicitacao_id}] PDF generation failed: {pdf_err}, generating simple PDF...')
            # Fallback: PDF simples sem tabelas
            import io
            from reportlab.lib.pagesizes import A4
            from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer
            from reportlab.lib.styles import getSampleStyleSheet
            buf = io.BytesIO()
            doc = SimpleDocTemplate(buf, pagesize=A4)
            styles = getSampleStyleSheet()
            story = []
            for section, text in [('RELATÓRIO DE VISTORIA', relatorio), ('LISTA DE MATERIAIS', lista), ('ORIENTAÇÃO TÉCNICA', orientacao)]:
                story.append(Paragraph(f'<b>{section}</b>', styles['Heading1']))
                story.append(Spacer(1, 12))
                for line in text.split('\n'):
                    if line.strip():
                        try:
                            story.append(Paragraph(line.strip(), styles['Normal']))
                        except:
                            story.append(Paragraph('...', styles['Normal']))
                story.append(Spacer(1, 20))
            doc.build(story)
            buf.seek(0)
            pdf_bytes = buf.read()

        # Step 4: Save DocumentoGerado records
        today_str = datetime.now().strftime('%Y%m%d')
        nome_slug = (doc_info.get('nome') or sol.nome_titular or 'cliente').replace(' ', '_')[:30]
        filename = f'Relatorio_Vistoria_{nome_slug}_{sol.cidade}_{today_str}.pdf'

        DocumentoGerado.objects.filter(solicitacao=sol, tipo='relatorio').delete()
        doc_obj = DocumentoGerado(solicitacao=sol, tipo='relatorio',
                                  conteudo_texto=relatorio)
        doc_obj.arquivo_pdf.save(filename, ContentFile(pdf_bytes), save=True)

        DocumentoGerado.objects.filter(solicitacao=sol, tipo='lista_materiais').delete()
        DocumentoGerado.objects.create(solicitacao=sol, tipo='lista_materiais',
                                       conteudo_texto=lista)

        DocumentoGerado.objects.filter(solicitacao=sol, tipo='orientacao').delete()
        DocumentoGerado.objects.create(solicitacao=sol, tipo='orientacao',
                                       conteudo_texto=orientacao)

        # Step 5: Optional integrations
        logger.info(f'[{solicitacao_id}] Saving to Drive...')
        drive_url = _save_to_drive(sol, pdf_bytes, filename)
        if drive_url:
            sol.gdrive_folder_url = drive_url

        logger.info(f'[{solicitacao_id}] Creating RD Deal...')
        rd_id = _create_rd_deal(sol, doc_info, photo_info)
        if rd_id:
            sol.rd_deal_id = rd_id

        # Step 6: Update status
        sol.status = 'documentacao_gerada'
        sol.data_processamento = timezone.now()
        sol.save(update_fields=['status', 'data_processamento', 'rd_deal_id', 'gdrive_folder_url'])

        HistoricoStatus.objects.create(
            solicitacao=sol,
            status_anterior='em_analise',
            status_novo='documentacao_gerada',
            observacao='Documentação gerada automaticamente por IA.',
        )

        # Push notification
        _send_push(
            sol.cliente,
            '✅ Vistoria processada!',
            f'Seu relatório de vistoria em {sol.cidade} está pronto.'
        )
        logger.info(f'[{solicitacao_id}] Completed successfully.')

    except Exception as e:
        logger.exception(f'[{solicitacao_id}] Processing failed: {e}')
        sol.status = 'enviada'
        sol.save(update_fields=['status'])
        raise self.retry(exc=e)

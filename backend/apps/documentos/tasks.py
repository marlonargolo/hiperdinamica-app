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


def _b64_from_file(file_field):
    """Return base64 string from a Django FileField."""
    try:
        file_field.seek(0)
        return base64.b64encode(file_field.read()).decode('utf-8')
    except Exception:
        return ''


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
    """Generate premium PDF report using ReportLab."""
    from reportlab.lib.pagesizes import A4
    from reportlab.lib import colors
    from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
    from reportlab.lib.units import cm
    from reportlab.platypus import (
        SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle,
        PageBreak, HRFlowable, Image as RLImage
    )
    from reportlab.lib.enums import TA_CENTER, TA_LEFT, TA_JUSTIFY, TA_RIGHT
    from reportlab.pdfgen import canvas as pdfcanvas

    # Brand colors
    VERDE = colors.HexColor('#1A7A2E')
    VERDE_CLARO = colors.HexColor('#E8F5E9')
    CINZA_ESCURO = colors.HexColor('#212121')
    CINZA_MEDIO = colors.HexColor('#616161')
    CINZA_CLARO = colors.HexColor('#F5F5F5')
    BRANCO = colors.white

    buf = io.BytesIO()

    def safe_table(data, **kwargs):
        """Garante que todas células sejam flowables válidos."""
        from reportlab.platypus import Paragraph
        from reportlab.lib.styles import getSampleStyleSheet
        _styles = getSampleStyleSheet()
        _body = ParagraphStyle('sb', parent=_styles['Normal'], fontSize=9, fontName='Helvetica', textColor=CINZA_ESCURO)
        safe_data = []
        for row in data:
            safe_row = []
            for cell in row:
                if isinstance(cell, str):
                    safe_row.append(Paragraph(cell.replace('\n', '<br/>') or ' ', _body))
                elif cell is None:
                    safe_row.append(Paragraph(' ', _body))
                else:
                    safe_row.append(cell)
            safe_data.append(safe_row)
        return Table(safe_data, **kwargs)


    class NumberedCanvas(pdfcanvas.Canvas):
        def __init__(self, *args, **kwargs):
            pdfcanvas.Canvas.__init__(self, *args, **kwargs)
            self._saved_page_states = []

        def showPage(self):
            self._saved_page_states.append(dict(self.__dict__))
            self._startPage()

        def save(self):
            num_pages = len(self._saved_page_states)
            for state in self._saved_page_states:
                self.__dict__.update(state)
                self.draw_page_number(num_pages)
                pdfcanvas.Canvas.showPage(self)
            pdfcanvas.Canvas.save(self)

        def draw_page_number(self, page_count):
            self.setFont('Helvetica', 8)
            self.setFillColor(CINZA_MEDIO)
            self.drawRightString(A4[0] - 2*cm, 1.2*cm, f'Página {self._pageNumber} de {page_count}')
            self.setFillColor(VERDE)
            self.drawString(2*cm, 1.2*cm, 'Hiperdinâmica Engenharia | CREA-BA 18.373')

    def header_footer(canvas, doc):
        canvas.saveState()
        w, h = A4
        # Green header bar
        canvas.setFillColor(VERDE)
        canvas.rect(0, h - 2.5*cm, w, 2.5*cm, fill=True, stroke=False)
        # Company name in header
        canvas.setFillColor(BRANCO)
        canvas.setFont('Helvetica-Bold', 14)
        canvas.drawString(2*cm, h - 1.5*cm, 'HIPERDINÂMICA ENGENHARIA')
        canvas.setFont('Helvetica', 9)
        canvas.drawString(2*cm, h - 2.0*cm, 'Relatório de Vistoria Técnica | Usina Fotovoltaica')
        # Date top right
        canvas.setFont('Helvetica', 8)
        canvas.drawRightString(w - 2*cm, h - 1.5*cm, datetime.now().strftime('%d/%m/%Y'))
        # Footer bar
        canvas.setFillColor(VERDE)
        canvas.rect(0, 0, w, 0.8*cm, fill=True, stroke=False)
        canvas.restoreState()

    doc = SimpleDocTemplate(
        buf, pagesize=A4,
        leftMargin=2*cm, rightMargin=2*cm,
        topMargin=3.2*cm, bottomMargin=2*cm,
        title=f'Relatório de Vistoria - {sol.nome_titular or sol.cliente.nome}',
        author='Hiperdinâmica Engenharia',
    )

    styles = getSampleStyleSheet()
    style_title = ParagraphStyle('Title', parent=styles['Normal'],
        fontSize=18, fontName='Helvetica-Bold', textColor=VERDE,
        spaceAfter=6, alignment=TA_CENTER)
    style_subtitle = ParagraphStyle('Sub', parent=styles['Normal'],
        fontSize=10, fontName='Helvetica', textColor=CINZA_MEDIO,
        spaceAfter=12, alignment=TA_CENTER)
    style_h1 = ParagraphStyle('H1', parent=styles['Normal'],
        fontSize=13, fontName='Helvetica-Bold', textColor=BRANCO,
        spaceBefore=14, spaceAfter=6, backColor=VERDE,
        leftIndent=-10, rightIndent=-10, borderPadding=(4, 8, 4, 8))
    style_h2 = ParagraphStyle('H2', parent=styles['Normal'],
        fontSize=11, fontName='Helvetica-Bold', textColor=VERDE,
        spaceBefore=10, spaceAfter=4, borderPadding=(2, 0, 2, 0),
        borderColor=VERDE, borderWidth=0, leftIndent=0)
    style_body = ParagraphStyle('Body', parent=styles['Normal'],
        fontSize=9, fontName='Helvetica', textColor=CINZA_ESCURO,
        spaceAfter=4, leading=14, alignment=TA_JUSTIFY)
    style_label = ParagraphStyle('Label', parent=styles['Normal'],
        fontSize=8, fontName='Helvetica-Bold', textColor=CINZA_MEDIO)
    style_value = ParagraphStyle('Value', parent=styles['Normal'],
        fontSize=9, fontName='Helvetica', textColor=CINZA_ESCURO)

    story = []

    # Cover page elements
    story.append(Spacer(1, 0.5*cm))
    story.append(Paragraph('RELATÓRIO DE VISTORIA TÉCNICA', style_title))
    story.append(Paragraph('Check list para Aumento de Carga | Usina Fotovoltaica', style_subtitle))
    story.append(HRFlowable(width='100%', thickness=2, color=VERDE, spaceAfter=12))

    # Info card
    info_data = [
        [Paragraph('<b>Cliente</b>', style_label), Paragraph(str(sol.nome_titular or sol.cliente.nome or '-'), style_value),
         Paragraph('<b>Potência</b>', style_label), Paragraph(f'{sol.potencia_kw or "-"} kW', style_value)],
        [Paragraph('<b>Cidade</b>', style_label), Paragraph(f'{sol.cidade or "-"}/BA', style_value),
         Paragraph('<b>Data</b>', style_label), Paragraph(datetime.now().strftime('%d/%m/%Y'), style_value)],
        [Paragraph('<b>Tipo</b>', style_label), Paragraph(str(sol.get_tipo_display()), style_value),
         Paragraph('<b>Unidade</b>', style_label), Paragraph(str(sol.get_tipo_unidade_display()), style_value)],
    ]
    info_table = safe_table(info_data, colWidths=[3*cm, 6.5*cm, 3*cm, 4*cm])
    info_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, -1), CINZA_CLARO),
        ('GRID', (0, 0), (-1, -1), 0.5, colors.HexColor('#E0E0E0')),
        ('ROWBACKGROUNDS', (0, 0), (-1, -1), [BRANCO, VERDE_CLARO]),
        ('PADDING', (0, 0), (-1, -1), 6),
        ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
    ]))
    story.append(info_table)
    story.append(Spacer(1, 0.4*cm))

    # Parse and render the AI-generated report text as sections
    def render_text_sections(text, heading_style, body_style):
        lines = text.split('\n')
        for line in lines:
            line = line.strip()
            if not line:
                story.append(Spacer(1, 0.15*cm))
                continue
            if line.startswith('# ') or (line.isupper() and len(line) > 10):
                story.append(Paragraph(line.lstrip('# '), heading_style))
            elif line.startswith('## ') or line.startswith('**') and line.endswith('**'):
                story.append(Paragraph(line.lstrip('# ').strip('*'), style_h2))
            elif line.startswith('•') or line.startswith('-') or line.startswith('*'):
                story.append(Paragraph(f'&bull; {line.lstrip("•-* ")}', body_style))
            elif line.startswith('|'):
                pass  # Tables handled separately
            else:
                story.append(Paragraph(line, body_style))

    # Section 1 — Relatório principal
    story.append(Paragraph('1. OBJETIVO E IDENTIFICAÇÃO', style_h1))
    render_text_sections(relatorio, style_h1, style_body)

    story.append(PageBreak())

    # Section 2 — Lista de Materiais
    story.append(Paragraph('2. LISTA DE MATERIAIS DO PADRÃO DE ENTRADA', style_h1))
    story.append(Spacer(1, 0.3*cm))

    # Parse markdown table from lista_materiais
    mat_lines = lista_materiais.split('\n')
    table_rows = []
    in_table = False
    for line in mat_lines:
        if line.startswith('|') and '---' not in line:
            cells = [c.strip() for c in line.split('|') if c.strip()]
            if len(cells) >= 2:  # ignorar linhas com menos de 2 células
                in_table = True
                table_rows.append(cells)
        else:
            if in_table and table_rows:
                # Render collected table
                col_widths = [0.8*cm, 3.5*cm, 5*cm, 3*cm, 1.5*cm, 1.8*cm]
                # Converter células string para Paragraph
                safe_rows = []
                for row in table_rows:
                    safe_row = [Paragraph(str(cell), style_body) if isinstance(cell, str) else cell for cell in row]
                    safe_rows.append(safe_row)
                t = safe_table(safe_rows, colWidths=col_widths[:len(safe_rows[0])])
                t.setStyle(TableStyle([
                    ('BACKGROUND', (0, 0), (-1, 0), VERDE),
                    ('TEXTCOLOR', (0, 0), (-1, 0), BRANCO),
                    ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
                    ('FONTSIZE', (0, 0), (-1, -1), 8),
                    ('ROWBACKGROUNDS', (0, 1), (-1, -1), [BRANCO, VERDE_CLARO]),
                    ('GRID', (0, 0), (-1, -1), 0.3, colors.HexColor('#BDBDBD')),
                    ('PADDING', (0, 0), (-1, -1), 5),
                    ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
                ]))
                story.append(t)
                story.append(Spacer(1, 0.3*cm))
                table_rows = []
                in_table = False
            if line.strip():
                story.append(Paragraph(line.strip().lstrip('#').strip(), style_body))

    story.append(PageBreak())

    # Section 3 — Orientação Técnica
    story.append(Paragraph('3. ORIENTAÇÃO TÉCNICA PRELIMINAR', style_h1))
    render_text_sections(orientacao, style_h1, style_body)

    story.append(PageBreak())

    # Section 4 — Registro fotográfico
    story.append(Paragraph('4. REGISTRO FOTOGRÁFICO', style_h1))
    story.append(Spacer(1, 0.3*cm))

    fotos_validas = []
    for path in fotos_paths:
        try:
            if os.path.exists(path):
                fotos_validas.append(path)
        except Exception:
            pass

    if fotos_validas:
        FOTO_W = 8.2*cm
        FOTO_H = 7*cm
        for i in range(0, len(fotos_validas), 2):
            row_cells = []
            for j in range(2):
                idx = i + j
                if idx < len(fotos_validas):
                    try:
                        img = RLImage(fotos_validas[idx], width=FOTO_W, height=FOTO_H)
                        label_texts = ['Vista Geral', 'Vista Superior / Drone', 'Rede Elétrica / Poste',
                                       'Transformador', 'Padrão de Entrada', 'Quadro de Barramento',
                                       'Estrutura do Telhado', 'Medidor / Detalhe',
                                       'Documento', 'Conta de Energia']
                        label = label_texts[idx] if idx < len(label_texts) else f'Foto {idx+1}'
                        cell_content = [img, Paragraph(f'<b>{label}</b>', style_label), Paragraph('Obs: _______________', style_label)]
                        row_cells.append(cell_content)
                    except Exception:
                        row_cells.append([Paragraph(f'Foto {idx+1} não disponível', style_body)])
                else:
                    row_cells.append([''])

            if row_cells:
                foto_table = safe_table([row_cells], colWidths=[8.5*cm, 8.5*cm])
                foto_table.setStyle(TableStyle([
                    ('ALIGN', (0, 0), (-1, -1), 'CENTER'),
                    ('VALIGN', (0, 0), (-1, -1), 'TOP'),
                    ('PADDING', (0, 0), (-1, -1), 6),
                    ('GRID', (0, 0), (-1, -1), 0.5, colors.HexColor('#E0E0E0')),
                    ('BACKGROUND', (0, 0), (-1, -1), CINZA_CLARO),
                ]))
                story.append(foto_table)
                story.append(Spacer(1, 0.4*cm))
    else:
        story.append(Paragraph('Fotos de vistoria serão inseridas conforme registro de campo.', style_body))

    # Signature section
    story.append(Spacer(1, 1*cm))
    story.append(HRFlowable(width='100%', thickness=1, color=VERDE, spaceAfter=8))
    sig_data = [
        [Paragraph('<b>Responsável Técnico</b>', style_label), Paragraph('<b>Empresa</b>', style_label)],
        [Paragraph('Eng. Affonso de Genaro Junior', style_value), Paragraph('Hiperdinâmica Engenharia', style_value)],
        [Paragraph('CREA-BA 18.373', style_value), Paragraph('CNPJ: 26.874.430/0001-26', style_value)],
        [Paragraph(datetime.now().strftime('Data: %d/%m/%Y'), style_value), Paragraph('Costa Azul, Salvador-BA', style_value)],
    ]
    sig_table = safe_table(sig_data, colWidths=[8.5*cm, 8.5*cm])
    sig_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), VERDE_CLARO),
        ('PADDING', (0, 0), (-1, -1), 6),
        ('GRID', (0, 0), (-1, -1), 0.3, colors.HexColor('#C8E6C9')),
    ]))
    story.append(sig_table)

    doc.build(story, onFirstPage=header_footer, onLaterPages=header_footer, canvasmaker=NumberedCanvas)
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
        doc_mime = 'image/jpeg'
        conta_b64 = _b64_from_file(conta_arquivo.arquivo) if conta_arquivo else ''
        conta_mime = 'image/jpeg'
        fotos_data = [(_b64_from_file(f.arquivo), 'image/jpeg') for f in fotos]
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

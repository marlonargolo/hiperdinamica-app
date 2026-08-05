from django.db import models
from django.conf import settings


def arquivo_upload_path(instance, filename):
    return f'solicitacoes/{instance.solicitacao.id}/arquivos/{filename}'


def documento_upload_path(instance, filename):
    return f'solicitacoes/{instance.solicitacao.id}/documentos/{filename}'


class Solicitacao(models.Model):
    TIPO_CHOICES = [
        ('aumento_carga', 'Aumento de Carga'),
        ('nova_ligacao', 'Nova Ligação'),
    ]
    STATUS_CHOICES = [
        ('rascunho', 'Rascunho'),
        ('enviada', 'Enviada'),
        ('em_analise', 'Em Análise'),
        ('documentacao_gerada', 'Documentação Gerada'),
        ('finalizada', 'Finalizada'),
        ('cancelada', 'Cancelada'),
    ]
    UNIDADE_CHOICES = [
        ('residencial', 'Residencial'),
        ('comercial', 'Comercial'),
        ('industrial', 'Industrial / Galpão'),
        ('rural', 'Rural / Zona Rural'),
    ]

    cliente = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE,
        related_name='solicitacoes', limit_choices_to={'tipo': 'cliente'}
    )
    vendedor_responsavel = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL,
        null=True, blank=True, related_name='solicitacoes_vendedor',
        limit_choices_to={'tipo__in': ['vendedor', 'admin']}
    )
    tipo = models.CharField(max_length=20, choices=TIPO_CHOICES)
    tipo_unidade = models.CharField(max_length=30, choices=UNIDADE_CHOICES, default='residencial')
    status = models.CharField(max_length=30, choices=STATUS_CHOICES, default='rascunho')

    # Formulário
    nome_titular = models.CharField(max_length=200, blank=True)
    cpf_cnpj = models.CharField(max_length=20, blank=True)
    telefone = models.CharField(max_length=20, blank=True)
    email_cliente = models.EmailField(blank=True)
    cep = models.CharField(max_length=10, blank=True)
    logradouro = models.CharField(max_length=300, blank=True)
    numero = models.CharField(max_length=20, blank=True)
    bairro = models.CharField(max_length=100, blank=True)
    cidade = models.CharField(max_length=100, blank=True)
    estado = models.CharField(max_length=2, blank=True, default='BA')
    potencia_kw = models.CharField(max_length=10, blank=True)
    observacoes = models.TextField(blank=True)

    # Localização no mapa (Google Maps)
    latitude = models.DecimalField(max_digits=11, decimal_places=8, null=True, blank=True)
    longitude = models.DecimalField(max_digits=11, decimal_places=8, null=True, blank=True)
    maps_place_id = models.CharField(max_length=300, blank=True)
    maps_endereco_formatado = models.CharField(max_length=500, blank=True)

    # Dados extra extraídos por IA
    dados_extraidos = models.JSONField(default=dict, blank=True)

    # Integração
    rd_deal_id = models.CharField(max_length=100, blank=True)
    gdrive_folder_url = models.URLField(blank=True)

    data_criacao = models.DateTimeField(auto_now_add=True)
    data_atualizacao = models.DateTimeField(auto_now=True)
    data_processamento = models.DateTimeField(null=True, blank=True)

    class Meta:
        verbose_name = 'Solicitação'
        verbose_name_plural = 'Solicitações'
        ordering = ['-data_criacao']

    def __str__(self):
        return f'{self.get_tipo_display()} - {self.cliente.nome} ({self.status})'


class ArquivoSolicitacao(models.Model):
    TIPO_CHOICES = [
        ('documento_cliente', 'Documento do Cliente (RG/CNH)'),
        ('conta_energia', 'Conta de Energia'),
        ('foto_vistoria', 'Foto de Vistoria'),
        ('comprovante_endereco', 'Comprovante de Endereço'),
        ('outro', 'Outro'),
    ]

    solicitacao = models.ForeignKey(Solicitacao, on_delete=models.CASCADE, related_name='arquivos')
    arquivo = models.FileField(upload_to=arquivo_upload_path)
    tipo = models.CharField(max_length=30, choices=TIPO_CHOICES)
    descricao = models.CharField(max_length=200, blank=True)
    ordem = models.PositiveIntegerField(default=0)
    data_upload = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['ordem', 'data_upload']

    def __str__(self):
        return f'{self.get_tipo_display()} - {self.solicitacao}'


class HistoricoStatus(models.Model):
    solicitacao = models.ForeignKey(Solicitacao, on_delete=models.CASCADE, related_name='historico')
    status_anterior = models.CharField(max_length=30, blank=True)
    status_novo = models.CharField(max_length=30)
    alterado_por = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True
    )
    observacao = models.TextField(blank=True)
    data = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-data']

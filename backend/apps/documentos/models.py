from django.db import models


def doc_upload_path(instance, filename):
    return f'solicitacoes/{instance.solicitacao.id}/gerados/{filename}'


class DocumentoGerado(models.Model):
    TIPO_CHOICES = [
        ('relatorio', 'Relatório de Vistoria Técnica'),
        ('lista_materiais', 'Lista de Materiais'),
        ('orientacao', 'Orientação Técnica'),
    ]

    solicitacao = models.ForeignKey(
        'solicitacoes.Solicitacao', on_delete=models.CASCADE, related_name='documentos'
    )
    tipo = models.CharField(max_length=30, choices=TIPO_CHOICES)
    arquivo_pdf = models.FileField(upload_to=doc_upload_path, null=True, blank=True)
    conteudo_texto = models.TextField(blank=True)
    data_geracao = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['tipo']

    def __str__(self):
        return f'{self.get_tipo_display()} - {self.solicitacao}'

from django.contrib import admin
from .models import Solicitacao, ArquivoSolicitacao, HistoricoStatus

class ArquivoInline(admin.TabularInline):
    model = ArquivoSolicitacao
    extra = 0
    readonly_fields = ['data_upload']

class HistoricoInline(admin.TabularInline):
    model = HistoricoStatus
    extra = 0
    readonly_fields = ['data']

@admin.register(Solicitacao)
class SolicitacaoAdmin(admin.ModelAdmin):
    list_display = ['id', 'cliente', 'tipo', 'tipo_unidade', 'status', 'cidade', 'potencia_kw', 'data_criacao']
    list_filter = ['status', 'tipo', 'tipo_unidade']
    search_fields = ['cliente__nome', 'nome_titular', 'cidade']
    readonly_fields = ['data_criacao', 'data_atualizacao', 'data_processamento']
    inlines = [ArquivoInline, HistoricoInline]

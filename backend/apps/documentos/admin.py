from django.contrib import admin
from .models import DocumentoGerado

@admin.register(DocumentoGerado)
class DocumentoGeradoAdmin(admin.ModelAdmin):
    list_display = ['id', 'solicitacao', 'tipo', 'data_geracao']
    list_filter = ['tipo']
    readonly_fields = ['data_geracao']

from rest_framework import viewsets, permissions
from rest_framework.response import Response
from django.http import FileResponse
from rest_framework.decorators import action
from .models import DocumentoGerado
from rest_framework import serializers as drf_serializers


class DocumentoSerializer(drf_serializers.ModelSerializer):
    pdf_url = drf_serializers.SerializerMethodField()
    tipo_display = drf_serializers.CharField(source='get_tipo_display', read_only=True)

    class Meta:
        model = DocumentoGerado
        fields = ['id', 'tipo', 'tipo_display', 'pdf_url', 'conteudo_texto', 'data_geracao']

    def get_pdf_url(self, obj):
        request = self.context.get('request')
        if obj.arquivo_pdf and request:
            return request.build_absolute_uri(obj.arquivo_pdf.url)
        return None


class DocumentoViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = DocumentoSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        qs = DocumentoGerado.objects.select_related('solicitacao__cliente')
        if user.tipo == 'cliente':
            return qs.filter(solicitacao__cliente=user)
        return qs

    @action(detail=True, methods=['get'], url_path='download')
    def download(self, request, pk=None):
        doc = self.get_object()
        if not doc.arquivo_pdf:
            return Response({'erro': 'Arquivo não disponível'}, status=404)
        return FileResponse(doc.arquivo_pdf.open('rb'), as_attachment=True,
                            filename=doc.arquivo_pdf.name.split('/')[-1])

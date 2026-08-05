from rest_framework import serializers
from .models import Solicitacao, ArquivoSolicitacao, HistoricoStatus
from apps.users.serializers import UserSerializer


class ArquivoSerializer(serializers.ModelSerializer):
    url = serializers.SerializerMethodField()
    filename = serializers.SerializerMethodField()

    class Meta:
        model = ArquivoSolicitacao
        fields = ['id', 'tipo', 'descricao', 'ordem', 'url', 'filename', 'data_upload']

    def get_url(self, obj):
        if not obj.arquivo:
            return None
        try:
            from django.conf import settings
            url = obj.arquivo.url
            base = getattr(settings, 'MEDIA_BASE_URL', '').rstrip('/')
            if base:
                return f"{base}{url}"
            request = self.context.get('request')
            if request:
                return request.build_absolute_uri(url)
            return url
        except Exception:
            return None

    def get_filename(self, obj):
        if obj.arquivo:
            return obj.arquivo.name.split('/')[-1]
        return None


class HistoricoSerializer(serializers.ModelSerializer):
    alterado_por_nome = serializers.CharField(source='alterado_por.nome', read_only=True)

    class Meta:
        model = HistoricoStatus
        fields = ['id', 'status_anterior', 'status_novo', 'alterado_por_nome', 'observacao', 'data']


class SolicitacaoListSerializer(serializers.ModelSerializer):
    cliente_nome = serializers.CharField(source='cliente.nome', read_only=True)
    tipo_display = serializers.CharField(source='get_tipo_display', read_only=True)
    status_display = serializers.CharField(source='get_status_display', read_only=True)
    total_fotos = serializers.SerializerMethodField()

    class Meta:
        model = Solicitacao
        fields = [
            'id', 'tipo', 'tipo_display', 'tipo_unidade', 'status', 'status_display',
            'cliente_nome', 'cidade', 'potencia_kw', 'total_fotos',
            'data_criacao', 'data_atualizacao',
        ]

    def get_total_fotos(self, obj):
        return obj.arquivos.filter(tipo='foto_vistoria').count()


class DocumentoGeradoSerializer(serializers.ModelSerializer):
    pdf_url = serializers.SerializerMethodField()
    tipo_display = serializers.CharField(source='get_tipo_display', read_only=True)

    class Meta:
        from apps.documentos.models import DocumentoGerado
        model = DocumentoGerado
        fields = ['id', 'tipo', 'tipo_display', 'pdf_url', 'conteudo_texto', 'data_geracao']

    def get_pdf_url(self, obj):
        if not obj.arquivo_pdf:
            return None
        try:
            from django.conf import settings
            url = obj.arquivo_pdf.url
            base = getattr(settings, 'MEDIA_BASE_URL', '').rstrip('/')
            if base:
                return f"{base}{url}"
            request = self.context.get('request')
            if request:
                return request.build_absolute_uri(url)
            return url
        except Exception:
            return None


class SolicitacaoSerializer(serializers.ModelSerializer):
    cliente = UserSerializer(read_only=True)
    arquivos = ArquivoSerializer(many=True, read_only=True)
    historico = HistoricoSerializer(many=True, read_only=True)
    documentos = DocumentoGeradoSerializer(many=True, read_only=True)
    tipo_display = serializers.CharField(source='get_tipo_display', read_only=True)
    status_display = serializers.CharField(source='get_status_display', read_only=True)

    class Meta:
        model = Solicitacao
        fields = '__all__'
        read_only_fields = ['cliente', 'status', 'dados_extraidos', 'rd_deal_id',
                            'gdrive_folder_url', 'data_criacao', 'data_atualizacao',
                            'data_processamento']


class SolicitacaoCreateSerializer(serializers.ModelSerializer):
    class Meta:
        model = Solicitacao
        fields = [
            'id', 'tipo', 'tipo_unidade', 'nome_titular', 'cpf_cnpj', 'telefone',
            'email_cliente', 'cep', 'logradouro', 'numero', 'bairro',
            'cidade', 'estado', 'potencia_kw', 'observacoes',
            'latitude', 'longitude', 'maps_place_id', 'maps_endereco_formatado',
        ]
        read_only_fields = ['id']

    def create(self, validated_data):
        validated_data['cliente'] = self.context['request'].user
        validated_data['status'] = 'enviada'
        instance = self.Meta.model(**validated_data)
        instance.save()
        return instance


class UploadArquivoSerializer(serializers.Serializer):
    arquivo = serializers.FileField(allow_empty_file=False)
    tipo = serializers.ChoiceField(choices=ArquivoSolicitacao.TIPO_CHOICES)
    descricao = serializers.CharField(required=False, allow_blank=True)
    ordem = serializers.IntegerField(required=False, default=0)


class AlterarStatusSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=Solicitacao.STATUS_CHOICES)
    observacao = serializers.CharField(required=False, allow_blank=True)

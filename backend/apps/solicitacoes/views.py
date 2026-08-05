from rest_framework import viewsets, status, permissions
from rest_framework.decorators import action
from rest_framework.response import Response
from django.utils import timezone
from .models import Solicitacao, ArquivoSolicitacao, HistoricoStatus
from .serializers import (
    SolicitacaoSerializer, SolicitacaoListSerializer, SolicitacaoCreateSerializer,
    UploadArquivoSerializer, AlterarStatusSerializer, ArquivoSerializer
)
from apps.documentos.tasks import processar_vistoria_task


class IsVendedorOrAdmin(permissions.BasePermission):
    def has_permission(self, request, view):
        return request.user.tipo in ('vendedor', 'admin')


class SolicitacaoViewSet(viewsets.ModelViewSet):
    def get_queryset(self):
        user = self.request.user
        qs = Solicitacao.objects.select_related('cliente', 'vendedor_responsavel').prefetch_related('arquivos', 'historico')
        if user.tipo == 'cliente':
            return qs.filter(cliente=user)
        return qs

    def get_serializer_class(self):
        if self.action == 'list':
            return SolicitacaoListSerializer
        if self.action == 'create':
            return SolicitacaoCreateSerializer
        return SolicitacaoSerializer

    def get_permissions(self):
        if self.action in ('update', 'partial_update', 'destroy', 'alterar_status', 'processar'):
            return [permissions.IsAuthenticated(), IsVendedorOrAdmin()]
        return [permissions.IsAuthenticated()]

    @action(detail=True, methods=['post'], url_path='upload')
    def upload_arquivo(self, request, pk=None):
        solicitacao = self.get_object()
        if request.user.tipo == 'cliente' and solicitacao.cliente != request.user:
            return Response({'erro': 'Sem permissão'}, status=status.HTTP_403_FORBIDDEN)

        serializer = UploadArquivoSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        arq = ArquivoSolicitacao.objects.create(
            solicitacao=solicitacao,
            arquivo=serializer.validated_data['arquivo'],
            tipo=serializer.validated_data['tipo'],
            descricao=serializer.validated_data.get('descricao', ''),
            ordem=serializer.validated_data.get('ordem', 0),
        )
        return Response(ArquivoSerializer(arq, context={'request': request}).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=['post'], url_path='alterar-status',
            permission_classes=[permissions.IsAuthenticated, IsVendedorOrAdmin])
    def alterar_status(self, request, pk=None):
        solicitacao = self.get_object()
        serializer = AlterarStatusSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        status_anterior = solicitacao.status
        novo_status = serializer.validated_data['status']
        solicitacao.status = novo_status
        solicitacao.save(update_fields=['status', 'data_atualizacao'])

        HistoricoStatus.objects.create(
            solicitacao=solicitacao,
            status_anterior=status_anterior,
            status_novo=novo_status,
            alterado_por=request.user,
            observacao=serializer.validated_data.get('observacao', ''),
        )
        return Response({'status': novo_status})

    @action(detail=True, methods=['post'], url_path='processar',
            permission_classes=[permissions.IsAuthenticated, IsVendedorOrAdmin])
    def processar(self, request, pk=None):
        solicitacao = self.get_object()
        if solicitacao.status == 'cancelada':
            return Response({'erro': 'Solicitação cancelada não pode ser processada'}, status=400)

        solicitacao.status = 'em_analise'
        solicitacao.save(update_fields=['status'])
        processar_vistoria_task.delay(solicitacao.id)
        return Response({'mensagem': 'Processamento iniciado. Aguarde alguns minutos.'})

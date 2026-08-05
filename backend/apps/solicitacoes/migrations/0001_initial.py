from django.conf import settings
from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):

    initial = True

    dependencies = [
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.CreateModel(
            name='Solicitacao',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('tipo', models.CharField(choices=[('aumento_carga', 'Aumento de Carga'), ('nova_ligacao', 'Nova Ligação')], max_length=20)),
                ('tipo_unidade', models.CharField(choices=[('residencial', 'Residencial'), ('comercial', 'Comercial'), ('industrial', 'Industrial / Galpão'), ('rural', 'Rural / Zona Rural')], default='residencial', max_length=30)),
                ('status', models.CharField(choices=[('rascunho', 'Rascunho'), ('enviada', 'Enviada'), ('em_analise', 'Em Análise'), ('documentacao_gerada', 'Documentação Gerada'), ('finalizada', 'Finalizada'), ('cancelada', 'Cancelada')], default='rascunho', max_length=30)),
                ('nome_titular', models.CharField(blank=True, max_length=200)),
                ('cpf_cnpj', models.CharField(blank=True, max_length=20)),
                ('telefone', models.CharField(blank=True, max_length=20)),
                ('email_cliente', models.EmailField(blank=True, max_length=254)),
                ('cep', models.CharField(blank=True, max_length=10)),
                ('logradouro', models.CharField(blank=True, max_length=300)),
                ('numero', models.CharField(blank=True, max_length=20)),
                ('bairro', models.CharField(blank=True, max_length=100)),
                ('cidade', models.CharField(blank=True, max_length=100)),
                ('estado', models.CharField(blank=True, default='BA', max_length=2)),
                ('potencia_kw', models.CharField(blank=True, max_length=10)),
                ('observacoes', models.TextField(blank=True)),
                # Google Maps coordinates
                ('latitude', models.DecimalField(blank=True, decimal_places=8, max_digits=11, null=True)),
                ('longitude', models.DecimalField(blank=True, decimal_places=8, max_digits=11, null=True)),
                ('maps_place_id', models.CharField(blank=True, max_length=300)),
                ('maps_endereco_formatado', models.CharField(blank=True, max_length=500)),
                ('dados_extraidos', models.JSONField(blank=True, default=dict)),
                ('rd_deal_id', models.CharField(blank=True, max_length=100)),
                ('gdrive_folder_url', models.URLField(blank=True)),
                ('data_criacao', models.DateTimeField(auto_now_add=True)),
                ('data_atualizacao', models.DateTimeField(auto_now=True)),
                ('data_processamento', models.DateTimeField(blank=True, null=True)),
                ('cliente', models.ForeignKey(limit_choices_to={'tipo': 'cliente'}, on_delete=django.db.models.deletion.CASCADE, related_name='solicitacoes', to=settings.AUTH_USER_MODEL)),
                ('vendedor_responsavel', models.ForeignKey(blank=True, limit_choices_to={'tipo__in': ['vendedor', 'admin']}, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name='solicitacoes_vendedor', to=settings.AUTH_USER_MODEL)),
            ],
            options={
                'verbose_name': 'Solicitação',
                'verbose_name_plural': 'Solicitações',
                'ordering': ['-data_criacao'],
            },
        ),
        migrations.CreateModel(
            name='ArquivoSolicitacao',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('arquivo', models.FileField(upload_to='solicitacoes_tmp/')),
                ('tipo', models.CharField(choices=[('documento_cliente', 'Documento do Cliente (RG/CNH)'), ('conta_energia', 'Conta de Energia'), ('foto_vistoria', 'Foto de Vistoria'), ('comprovante_endereco', 'Comprovante de Endereço'), ('outro', 'Outro')], max_length=30)),
                ('descricao', models.CharField(blank=True, max_length=200)),
                ('ordem', models.PositiveIntegerField(default=0)),
                ('data_upload', models.DateTimeField(auto_now_add=True)),
                ('solicitacao', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='arquivos', to='solicitacoes.solicitacao')),
            ],
            options={
                'ordering': ['ordem', 'data_upload'],
            },
        ),
        migrations.CreateModel(
            name='HistoricoStatus',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('status_anterior', models.CharField(blank=True, max_length=30)),
                ('status_novo', models.CharField(max_length=30)),
                ('observacao', models.TextField(blank=True)),
                ('data', models.DateTimeField(auto_now_add=True)),
                ('alterado_por', models.ForeignKey(null=True, on_delete=django.db.models.deletion.SET_NULL, to=settings.AUTH_USER_MODEL)),
                ('solicitacao', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='historico', to='solicitacoes.solicitacao')),
            ],
            options={
                'ordering': ['-data'],
            },
        ),
    ]

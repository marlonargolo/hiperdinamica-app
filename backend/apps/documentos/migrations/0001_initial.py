from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):

    initial = True

    dependencies = [
        ('solicitacoes', '0001_initial'),
    ]

    operations = [
        migrations.CreateModel(
            name='DocumentoGerado',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('tipo', models.CharField(choices=[('relatorio', 'Relatório de Vistoria Técnica'), ('lista_materiais', 'Lista de Materiais'), ('orientacao', 'Orientação Técnica')], max_length=30)),
                ('arquivo_pdf', models.FileField(blank=True, null=True, upload_to='gerados_tmp/')),
                ('conteudo_texto', models.TextField(blank=True)),
                ('data_geracao', models.DateTimeField(auto_now_add=True)),
                ('solicitacao', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='documentos', to='solicitacoes.solicitacao')),
            ],
            options={
                'ordering': ['tipo'],
            },
        ),
    ]

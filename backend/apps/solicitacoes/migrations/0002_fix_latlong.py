from django.db import migrations, models

class Migration(migrations.Migration):
    dependencies = [
        ("solicitacoes", "0001_initial"),
    ]
    operations = [
        migrations.AlterField(
            model_name="solicitacao",
            name="latitude",
            field=models.DecimalField(blank=True, decimal_places=6, max_digits=10, null=True),
        ),
        migrations.AlterField(
            model_name="solicitacao",
            name="longitude",
            field=models.DecimalField(blank=True, decimal_places=6, max_digits=10, null=True),
        ),
    ]

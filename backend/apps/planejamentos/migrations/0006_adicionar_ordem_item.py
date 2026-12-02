from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        (
            'planejamentos',
            '0005_planejamento_uq_planejamento_nome_aluno_matriz'
        ),
    ]

    operations = [
        migrations.AddField(
            model_name='itemplanejamento',
            name='ordem',
            field=models.PositiveIntegerField(
                null=True
            )
        ),
    ]
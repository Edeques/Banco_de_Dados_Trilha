from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        (
            'planejamentos',
            '0007_preencher_ordem_itens'
        ),
    ]

    operations = [
        migrations.AlterField(
            model_name='itemplanejamento',
            name='ordem',
            field=models.PositiveIntegerField()
        ),

        migrations.AddConstraint(
            model_name='itemplanejamento',
            constraint=models.UniqueConstraint(
                fields=[
                    'id_semestre_planejamento',
                    'ordem'
                ],
                name='uq_item_ordem_semestre'
            )
        ),

        migrations.AddConstraint(
            model_name='itemplanejamento',
            constraint=models.CheckConstraint(
                condition=models.Q(ordem__gt=0),
                name='chk_item_ordem'
            )
        ),
    ]
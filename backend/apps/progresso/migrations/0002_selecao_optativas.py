from django.db import migrations, models
from django.db.models import Count


def verificar_situacoes(apps, schema_editor):
    Progresso = apps.get_model('progresso', 'Progresso')
    registros = Progresso.objects.using(schema_editor.connection.alias)
    desconhecidas = list(
        registros.exclude(situacao__in=('CURSADA', 'CURSANDO', 'A_CURSAR'))
        .values('situacao').annotate(total=Count('pk')).order_by('situacao')
    )
    if desconhecidas:
        raise RuntimeError(
            f'Situações de progresso fora do contrato: {desconhecidas!r}. '
            'Revise o significado dos valores antes de migrar.'
        )


def preparar_optativas(apps, schema_editor):
    Progresso = apps.get_model('progresso', 'Progresso')
    Progresso.objects.using(schema_editor.connection.alias).filter(
        id_item_matriz__tipo='OPTATIVA', situacao__in=('CURSADA', 'CURSANDO')
    ).update(optativa_selecionada=True)


class Migration(migrations.Migration):
    dependencies = [
        ('progresso', '0001_initial'),
        ('matrizes', '0003_remover_versao'),
    ]

    operations = [
        migrations.AddField(
            model_name='progresso',
            name='optativa_selecionada',
            field=models.BooleanField(default=False),
        ),
        migrations.RunPython(verificar_situacoes, migrations.RunPython.noop),
        migrations.AlterField(
            model_name='progresso',
            name='situacao',
            field=models.CharField(max_length=50, choices=[
                ('CURSADA', 'Cursada'), ('CURSANDO', 'Cursando'), ('A_CURSAR', 'A cursar'),
            ]),
        ),
        migrations.AddConstraint(
            model_name='progresso',
            constraint=models.CheckConstraint(
                condition=models.Q(situacao__in=('CURSADA', 'CURSANDO', 'A_CURSAR')),
                name='chk_progresso_situacao',
            ),
        ),
        migrations.RunPython(preparar_optativas, migrations.RunPython.noop),
    ]

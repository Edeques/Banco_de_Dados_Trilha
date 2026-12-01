from django.db import migrations


def preencher_ordem_itens(apps, schema_editor):

    ItemPlanejamento = apps.get_model(
        'planejamentos',
        'ItemPlanejamento'
    )

    alias = schema_editor.connection.alias

    itens = (
        ItemPlanejamento.objects
        .using(alias)
        .order_by(
            'id_semestre_planejamento_id',
            'id_item_planejamento'
        )
    )

    semestre_atual = None
    ordem = 0

    for item in itens.iterator(chunk_size=500):

        semestre_id = (
            item.id_semestre_planejamento_id
        )

        if semestre_id != semestre_atual:

            semestre_atual = semestre_id
            ordem = 0

        ordem += 1

        item.ordem = ordem

        item.save(
            using=alias,
            update_fields=['ordem']
        )


class Migration(migrations.Migration):

    dependencies = [
        (
            'planejamentos',
            '0006_adicionar_ordem_item'
        ),
    ]

    operations = [
        migrations.RunPython(
            preencher_ordem_itens,
            reverse_code=migrations.RunPython.noop
        ),
    ]
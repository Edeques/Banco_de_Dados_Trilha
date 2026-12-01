from django.db import migrations


def alterar_chave_estrangeira(
    schema_editor,
    tabela,
    coluna,
    tabela_referenciada,
    coluna_referenciada,
    acao_exclusao
):
    conexao = schema_editor.connection

    with conexao.cursor() as cursor:
        restricoes = conexao.introspection.get_constraints(
            cursor,
            tabela
        )

    chaves = [
        nome
        for nome, dados in restricoes.items()
        if dados['columns'] == [coluna]
        and dados.get('foreign_key') == (
            tabela_referenciada,
            coluna_referenciada
        )
    ]

    if len(chaves) != 1:
        raise RuntimeError(
            f'Chave estrangeira inesperada: {tabela}.{coluna}'
        )

    citar = schema_editor.quote_name

    nome_restricao = citar(chaves[0])

    schema_editor.execute(
        f'ALTER TABLE {citar(tabela)} '
        f'DROP CONSTRAINT {nome_restricao}'
    )

    schema_editor.execute(
        f'ALTER TABLE {citar(tabela)} '
        f'ADD CONSTRAINT {nome_restricao} '
        f'FOREIGN KEY ({citar(coluna)}) '
        f'REFERENCES {citar(tabela_referenciada)} '
        f'({citar(coluna_referenciada)}) '
        f'ON DELETE {acao_exclusao}'
    )


def proteger_historico(apps, schema_editor):
    alterar_chave_estrangeira(
        schema_editor,
        'aluno',
        'id_matriz_ativa',
        'matriz',
        'id_matriz',
        'RESTRICT'
    )

    alterar_chave_estrangeira(
        schema_editor,
        'planejamento',
        'id_matriz',
        'matriz',
        'id_matriz',
        'RESTRICT'
    )

    alterar_chave_estrangeira(
        schema_editor,
        'item_planejamento',
        'id_item_matriz',
        'matriz_disciplina',
        'id_item_matriz',
        'RESTRICT'
    )


class Migration(migrations.Migration):

    dependencies = [
        (
            'usuarios',
            '0002_alter_aluno_id_matriz_ativa'
        ),
        (
            'planejamentos',
            '0002_alter_itemplanejamento_id_item_matriz_and_more'
        ),
    ]

    operations = [
        migrations.RunPython(proteger_historico),
    ]
from django.db import migrations, models
from django.db.models import Count


PARES_ANTIGOS = (
    ('chk_matriz_versao', 'uq_matriz'),
    ('matriz_versao_check', 'matriz_id_curso_titulo_ano_versao_key'),
)
COLUNAS_UNICIDADE = ('id_curso', 'titulo', 'ano')
UNIQUE_NOVA = models.UniqueConstraint(fields=COLUNAS_UNICIDADE, name='uq_matriz')


def verificar_duplicidades(apps, schema_editor):
    # Mantém a verificação e a alteração da restrição na mesma janela de bloqueio.
    Matriz = apps.get_model('matrizes', 'Matriz')
    if schema_editor.connection.vendor == 'postgresql':
        schema_editor.execute('LOCK TABLE matriz IN ACCESS EXCLUSIVE MODE')
    conflitos = (
        Matriz.objects.using(schema_editor.connection.alias)
        .values('id_curso_id', 'titulo', 'ano')
        .annotate(total=Count('pk'))
        .filter(total__gt=1)
        .order_by('id_curso_id', 'titulo', 'ano')
    )
    exemplos = list(conflitos[:5])
    if exemplos:
        grupos = ', '.join(
            f"curso {grupo['id_curso_id']}, {grupo['titulo']!r}, ano {grupo['ano']}"
            for grupo in exemplos
        )
        raise RuntimeError(
            'A remoção de versao exige unicidade por curso, título e ano. '
            f'Grupos em conflito (até cinco): {grupos}. '
            'Revise os registros antes de reaplicar a migração.'
        )


def identificar_restricoes_antigas(restricoes):
    nomes_conhecidos = {nome for par in PARES_ANTIGOS for nome in par}
    encontrados = nomes_conhecidos.intersection(restricoes)
    for nome_check, nome_unique in PARES_ANTIGOS:
        if encontrados != {nome_check, nome_unique}:
            continue
        check = restricoes[nome_check]
        unique = restricoes[nome_unique]
        if (
            check['check'] and tuple(check['columns']) == ('versao',)
            and unique['unique'] and not unique['primary_key'] and not unique['index']
            and tuple(unique['columns']) == (*COLUNAS_UNICIDADE, 'versao')
        ):
            extras = sorted(
                nome for nome, dados in restricoes.items()
                if nome not in encontrados and (
                    'versao' in dados['columns']
                    or (dados['unique'] and set(dados['columns']) == set(COLUNAS_UNICIDADE))
                )
            )
            if extras:
                raise RuntimeError(
                    'Estrutura inesperada na tabela matriz. Restrições ou índices adicionais '
                    f'relacionados à migração: {", ".join(extras)}.'
                )
            return nome_check, nome_unique

    nomes_para_diagnostico = encontrados | {
        nome for nome, dados in restricoes.items() if 'versao' in dados['columns']
    }
    detalhes = ', '.join(
        f'{nome} (colunas {restricoes[nome]["columns"]}, '
        f'CHECK={restricoes[nome]["check"]}, UNIQUE={restricoes[nome]["unique"]}, '
        f'índice={restricoes[nome]["index"]})'
        for nome in sorted(nomes_para_diagnostico)
    )
    raise RuntimeError(
        'Estrutura inesperada na tabela matriz. Esperava um dos pares completos de '
        'restrições do Django ou do Supabase, com CHECK em versao e UNIQUE em '
        '(id_curso, titulo, ano, versao). '
        f'Restrições ou índices encontrados: {detalhes or "nenhum"}.'
    )


def verificar_indices_dependentes(cursor, tabela, nome_unique):
    # Índices de expressão ou parciais podem usar versao fora da lista de colunas.
    cursor.execute(
        """
        SELECT DISTINCT indice.relname
        FROM pg_catalog.pg_depend AS dependencia
        JOIN pg_catalog.pg_class AS indice ON indice.oid = dependencia.objid
        JOIN pg_catalog.pg_attribute AS coluna
          ON coluna.attrelid = dependencia.refobjid AND coluna.attnum = dependencia.refobjsubid
        WHERE dependencia.classid = 'pg_catalog.pg_class'::regclass
          AND dependencia.refclassid = 'pg_catalog.pg_class'::regclass
          AND dependencia.refobjid = pg_catalog.to_regclass(%s)
          AND coluna.attname = 'versao'
          AND indice.relkind IN ('i', 'I')
          AND indice.relname <> %s
        ORDER BY indice.relname
        """,
        [tabela, nome_unique],
    )
    extras = [nome for (nome,) in cursor.fetchall()]
    if extras:
        raise RuntimeError(
            'Estrutura inesperada na tabela matriz. Índices adicionais dependem de versao: '
            f'{", ".join(extras)}.'
        )


def remover_versao(apps, schema_editor):
    conexao = schema_editor.connection
    if conexao.vendor != 'postgresql':
        raise RuntimeError('A remoção de versao da tabela matriz exige PostgreSQL.')

    verificar_duplicidades(apps, schema_editor)
    matriz = apps.get_model('matrizes', 'Matriz')
    tabela = matriz._meta.db_table
    citar = schema_editor.quote_name
    with conexao.cursor() as cursor:
        restricoes = conexao.introspection.get_constraints(cursor, tabela)
        nome_check, nome_unique = identificar_restricoes_antigas(restricoes)
        verificar_indices_dependentes(cursor, tabela, nome_unique)

    for nome in (nome_check, nome_unique):
        schema_editor.execute(f'ALTER TABLE {citar(tabela)} DROP CONSTRAINT {citar(nome)}')
    schema_editor.add_constraint(matriz, UNIQUE_NOVA)
    schema_editor.execute(f'ALTER TABLE {citar(tabela)} DROP COLUMN {citar("versao")} RESTRICT')


class Migration(migrations.Migration):
    atomic = True
    dependencies = [
        ('matrizes', '0002_alter_prerequisito_unique_together_prerequisito_pk_and_more'),
    ]

    operations = [
        # A coluna removida perde os valores antigos. A reversão exige um backup.
        migrations.RunPython(remover_versao),
        migrations.SeparateDatabaseAndState(
            state_operations=[
                migrations.RemoveConstraint('matriz', 'chk_matriz_versao'),
                migrations.RemoveConstraint('matriz', 'uq_matriz'),
                migrations.AddConstraint('matriz', UNIQUE_NOVA),
                migrations.RemoveField('matriz', 'versao'),
            ],
        ),
    ]

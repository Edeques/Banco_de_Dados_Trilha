from django.db import migrations


COLUNAS = [
    ('usuario', 'criado_em', True),

    ('planejamento', 'criado_em', True),
    ('planejamento', 'atualizado_em', True),

    ('progresso', 'atualizado_em', True),

    ('oferta', 'criada_em', True),
    ('oferta', 'data_publicacao', False),
    ('oferta', 'data_encerramento', False),
]


def corrigir_datas_com_fuso(apps, schema_editor):
    connection = schema_editor.connection

    if connection.vendor != 'postgresql':
        raise RuntimeError(
            'Esta migração exige PostgreSQL.'
        )

    with connection.cursor() as cursor:
        for tabela, coluna, obrigatoria in COLUNAS:
            cursor.execute(
                """
                SELECT data_type, is_nullable
                FROM information_schema.columns
                WHERE table_schema = 'public'
                  AND table_name = %s
                  AND column_name = %s
                """,
                [tabela, coluna]
            )

            resultado = cursor.fetchone()

            if resultado is None:
                raise RuntimeError(
                    f'Coluna não encontrada: {tabela}.{coluna}'
                )

            tipo, permite_nulo = resultado

            tabela_sql = (
                '"public".'
                + schema_editor.quote_name(tabela)
            )

            coluna_sql = schema_editor.quote_name(
                coluna
            )

            if tipo == 'timestamp without time zone':
                schema_editor.execute(
                    f"""
                    ALTER TABLE {tabela_sql}
                    ALTER COLUMN {coluna_sql}
                    TYPE TIMESTAMP WITH TIME ZONE
                    USING {coluna_sql} AT TIME ZONE 'UTC'
                    """
                )

            elif tipo != 'timestamp with time zone':
                raise RuntimeError(
                    f'Tipo inesperado em {tabela}.{coluna}: '
                    f'{tipo}'
                )

            if obrigatoria and permite_nulo == 'YES':
                schema_editor.execute(
                    f"""
                    ALTER TABLE {tabela_sql}
                    ALTER COLUMN {coluna_sql}
                    SET NOT NULL
                    """
                )


class Migration(migrations.Migration):

    atomic = True

    dependencies = [
        (
            'planejamentos',
            '0003_proteger_historico_no_banco'
        ),
        (
            'usuarios',
            '0003_usuario_uq_usuario_email_normalizado'
        ),
        (
            'progresso',
            '0001_initial'
        ),
        (
            'ofertas',
            '0001_initial'
        ),
    ]

    operations = [
        migrations.RunPython(
            corrigir_datas_com_fuso
        ),
    ]
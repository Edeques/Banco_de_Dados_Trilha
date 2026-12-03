from importlib import import_module
from unittest import skipUnless
from unittest.mock import MagicMock
from uuid import uuid4

from django.db import DatabaseError, connection
from django.db.migrations.exceptions import IrreversibleError
from django.db.migrations.loader import MigrationLoader
from django.test import SimpleTestCase, TestCase


MIGRACAO = import_module('apps.matrizes.migrations.0003_remover_versao')
ESTADO_ANTERIOR = ('matrizes', '0002_alter_prerequisito_unique_together_prerequisito_pk_and_more')
PARES = (
    ('chk_matriz_versao', 'uq_matriz'),
    ('matriz_versao_check', 'matriz_id_curso_titulo_ano_versao_key'),
)


def restricao(colunas, *, check=False, unique=False, index=False):
    return {'columns': colunas, 'check': check, 'unique': unique, 'index': index, 'primary_key': False}


class Migracao0003OfflineTest(SimpleTestCase):
    def test_remove_o_par_encontrado_em_cada_estrutura(self):
        for nome_check, nome_unique in PARES:
            with self.subTest(nome_unique=nome_unique):
                apps = MagicMock()
                matriz = apps.get_model.return_value
                matriz._meta.db_table = 'matriz'
                consulta = matriz.objects.using.return_value
                for metodo in ('values', 'annotate', 'filter', 'order_by'):
                    getattr(consulta, metodo).return_value = consulta
                consulta.__getitem__.return_value = []
                editor = MagicMock()
                editor.connection.vendor = 'postgresql'
                editor.quote_name.side_effect = lambda nome: f'"{nome}"'
                editor.connection.cursor.return_value.__enter__.return_value.fetchall.return_value = []
                editor.connection.introspection.get_constraints.return_value = {
                    nome_check: restricao(['versao'], check=True),
                    nome_unique: restricao(['id_curso', 'titulo', 'ano', 'versao'], unique=True),
                    'chk_matriz_ano': restricao(['ano'], check=True),
                }

                MIGRACAO.remover_versao(apps, editor)

                self.assertEqual([chamada.args[0] for chamada in editor.execute.call_args_list], [
                    'LOCK TABLE matriz IN ACCESS EXCLUSIVE MODE',
                    f'ALTER TABLE "matriz" DROP CONSTRAINT "{nome_check}"',
                    f'ALTER TABLE "matriz" DROP CONSTRAINT "{nome_unique}"',
                    'ALTER TABLE "matriz" DROP COLUMN "versao" RESTRICT',
                ])
                editor.add_constraint.assert_called_once_with(matriz, MIGRACAO.UNIQUE_NOVA)
                self.assertEqual(MIGRACAO.UNIQUE_NOVA.name, 'uq_matriz')
                self.assertEqual(MIGRACAO.UNIQUE_NOVA.fields, ('id_curso', 'titulo', 'ano'))

    def test_rejeita_nomes_tipos_colunas_e_restricoes_adicionais_inesperados(self):
        check = restricao(['versao'], check=True)
        unique = restricao(['id_curso', 'titulo', 'ano', 'versao'], unique=True)
        for restricoes in (
            {'chk_matriz_versao': check},
            {'chk_matriz_versao': check, PARES[1][1]: unique},
            {'chk_matriz_versao': restricao(['ano'], check=True), 'uq_matriz': unique},
            {'chk_matriz_versao': check, 'uq_matriz': {**unique, 'index': True}},
            {'chk_matriz_versao': check, 'uq_matriz': restricao(['id_curso', 'titulo', 'ano'], unique=True)},
            {'chk_matriz_versao': check, 'uq_matriz': unique, 'versao_extra': check},
        ):
            with self.subTest(restricoes=restricoes):
                with self.assertRaisesRegex(RuntimeError, 'Estrutura inesperada na tabela matriz'):
                    MIGRACAO.identificar_restricoes_antigas(restricoes)

    def test_django_bloqueia_a_reversao_antes_de_executar_sql(self):
        loader = MigrationLoader(None)
        estado = loader.project_state([ESTADO_ANTERIOR])
        editor = MagicMock()
        migracao = loader.graph.nodes[('matrizes', '0003_remover_versao')]
        with self.assertRaises(IrreversibleError):
            migracao.unapply(estado, editor)
        editor.execute.assert_not_called()


@skipUnless(connection.vendor == 'postgresql', 'A migração exige PostgreSQL.')
class Migracao0003PostgreSQLTest(TestCase):
    def setUp(self):
        # A migração é irreversível. Reproduz o estado anterior em um esquema
        # exclusivo do teste e deixa o TestCase fazer rollback de todo o DDL.
        self.estado = MigrationLoader(None).project_state([ESTADO_ANTERIOR])
        apps = self.estado.apps
        curso = apps.get_model('cursos', 'Curso')
        self.matriz = apps.get_model('matrizes', 'Matriz')
        disciplina = apps.get_model('disciplinas', 'Disciplina')
        item = apps.get_model('matrizes', 'MatrizDisciplina')
        esquema = connection.ops.quote_name(f'teste_0003_{uuid4().hex}')
        with connection.cursor() as cursor:
            cursor.execute(f'CREATE SCHEMA {esquema}')
            cursor.execute(f'SET LOCAL search_path TO {esquema}, pg_catalog')
        with connection.schema_editor() as editor:
            for modelo in (curso, disciplina, self.matriz, item):
                editor.create_model(modelo)
        with connection.cursor() as cursor:
            cursor.execute('SET CONSTRAINTS ALL IMMEDIATE')

        self.curso = curso.objects.create(codigo='C03', nome='Curso de teste')
        self.registro = self.matriz.objects.create(
            id_curso=self.curso, titulo='Currículo', ano=2026, versao=3,
            qtd_optativas_necessarias=2, status='VIGENTE',
        )
        disciplina_vinculada = disciplina.objects.create(id_curso=self.curso, codigo='D01', nome='Disciplina')
        self.item = item.objects.create(
            id_matriz=self.registro, id_disciplina=disciplina_vinculada,
            semestre=1, tipo='OBRIGATORIA', creditos=4, horas=60,
        )

    def restricoes(self):
        with connection.cursor() as cursor:
            return connection.introspection.get_constraints(cursor, 'matriz')

    def aplicar(self):
        with connection.schema_editor() as editor:
            return MIGRACAO.Migration('0003_remover_versao', 'matrizes').apply(self.estado.clone(), editor)

    def conferir_aplicacao(self, nome_check, nome_unique):
        demais = self.restricoes()
        del demais[nome_check]
        del demais[nome_unique]
        apps = self.aplicar().apps
        matriz = apps.get_model('matrizes', 'Matriz')
        item = apps.get_model('matrizes', 'MatrizDisciplina')
        self.assertEqual(
            matriz.objects.values_list('pk', 'id_curso_id', 'titulo', 'ano', 'qtd_optativas_necessarias', 'status').get(),
            (self.registro.pk, self.curso.pk, 'Currículo', 2026, 2, 'VIGENTE'),
        )
        item_preservado = item.objects.get(pk=self.item.pk)
        self.assertEqual(item_preservado.id_matriz_id, self.registro.pk)
        self.assertEqual(item_preservado.id_disciplina_id, self.item.id_disciplina_id)
        with connection.cursor() as cursor:
            colunas = connection.introspection.get_table_description(cursor, 'matriz')
        self.assertNotIn('versao', [coluna.name for coluna in colunas])
        depois = self.restricoes()
        nova = depois.pop('uq_matriz')
        self.assertTrue(nova['unique'])
        self.assertFalse(nova['index'])
        self.assertEqual(nova['columns'], ['id_curso', 'titulo', 'ano'])
        self.assertEqual(depois, demais)

    def test_aplica_com_os_nomes_do_django(self):
        self.conferir_aplicacao(*PARES[0])

    def test_aplica_com_os_nomes_do_supabase(self):
        with connection.cursor() as cursor:
            for anterior, legado in zip(*PARES):
                citar = connection.ops.quote_name
                cursor.execute(f'ALTER TABLE matriz RENAME CONSTRAINT {citar(anterior)} TO {citar(legado)}')
        self.conferir_aplicacao(*PARES[1])

    def test_rejeita_duplicidades_preservando_os_registros(self):
        self.matriz.objects.create(id_curso=self.curso, titulo='Currículo', ano=2026, versao=4)
        anteriores = self.restricoes()
        with self.assertRaisesRegex(RuntimeError, 'Grupos em conflito'):
            self.aplicar()
        self.assertEqual(list(self.matriz.objects.order_by('versao').values_list('versao', flat=True)), [3, 4])
        self.assertEqual(self.restricoes(), anteriores)

    def test_rejeita_indice_de_expressao_dependente_da_coluna(self):
        with connection.cursor() as cursor:
            cursor.execute('CREATE INDEX matriz_indice_legado_expr ON matriz ((versao + 1))')
        anteriores = self.restricoes()
        with self.assertRaisesRegex(RuntimeError, 'matriz_indice_legado_expr'):
            self.aplicar()
        self.assertEqual(self.matriz.objects.get(pk=self.registro.pk).versao, 3)
        self.assertEqual(self.restricoes(), anteriores)

    def test_falha_no_drop_da_coluna_reverte_as_mudancas_anteriores(self):
        with connection.cursor() as cursor:
            cursor.execute('CREATE VIEW matriz_versoes AS SELECT versao FROM matriz')
        anteriores = self.restricoes()
        with self.assertRaisesRegex(DatabaseError, 'matriz_versoes'):
            self.aplicar()
        self.assertEqual(self.matriz.objects.get(pk=self.registro.pk).versao, 3)
        self.assertEqual(self.restricoes(), anteriores)

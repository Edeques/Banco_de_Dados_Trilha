from datetime import timedelta
from importlib import import_module
from types import SimpleNamespace
from unittest.mock import MagicMock

from django.db import connection
from django.test import SimpleTestCase
from django.test.utils import CaptureQueriesContext
from django.utils import timezone
from rest_framework.test import APITestCase

from apps.cursos.models import Curso
from apps.disciplinas.models import Disciplina
from apps.matrizes.models import Matriz, MatrizDisciplina, PreRequisito
from apps.ofertas.models import Oferta
from apps.planejamentos.models import ItemPlanejamento, Planejamento, SemestrePlanejamento
from apps.usuarios.models import Aluno, Coordenador, Usuario

from .models import Progresso, Situacao
from .regras_academicas import avaliar_requisitos, impedimento_transicao, resumir_progresso


def item(pk, creditos=4, minimo=0, horas=0, tipo='OBRIGATORIA'):
    return SimpleNamespace(
        pk=pk, creditos=creditos, min_creditos=minimo, horas=horas, tipo=tipo,
        id_disciplina=SimpleNamespace(nome=f'Disciplina {pk}'),
    )


class RegrasAcademicasTest(SimpleTestCase):
    def test_requisitos_diretos_creditos_e_exclusao_dos_proprios_creditos(self):
        avaliacao = avaliar_requisitos(item(2, minimo=6), [1, 3], {1, 2}, 8)
        self.assertEqual(avaliacao.pendentes, [3])
        self.assertEqual(avaliacao.creditos_disponiveis, 4)
        self.assertEqual(avaliacao.deficit, 2)
        self.assertFalse(avaliacao.atendidos)

    def test_impede_rebaixar_cursada_quando_ha_dependencia_direta(self):
        itens = [item(1), item(2)]
        estados = {1: Situacao.CURSADA, 2: Situacao.CURSANDO}
        msg = impedimento_transicao(itens[0], Situacao.A_CURSAR, itens, {1: [], 2: [1]}, estados)
        self.assertIn('Disciplina 2', msg)

    def test_reducao_de_creditos_nao_pode_agravar_pendencia_historica(self):
        itens = [item(1), item(2, minimo=8), item(3, creditos=0)]
        estados = {1: Situacao.CURSADA, 2: Situacao.CURSANDO, 3: Situacao.CURSADA}
        requisitos = {1: [], 2: [], 3: [2]}
        msg = impedimento_transicao(itens[0], Situacao.A_CURSAR, itens, requisitos, estados)
        self.assertIn('redução de créditos', msg)
        self.assertIsNone(impedimento_transicao(itens[2], Situacao.A_CURSAR, itens, requisitos, estados))
        self.assertIsNone(impedimento_transicao(itens[2], Situacao.CURSADA, itens, requisitos, estados))

    def test_pendencia_preexistente_nao_impede_melhorar_o_progresso(self):
        itens = [item(1), item(2, minimo=12)]
        estados = {1: Situacao.A_CURSAR, 2: Situacao.CURSANDO}
        self.assertIsNone(impedimento_transicao(itens[0], Situacao.CURSADA, itens, {1: [], 2: []}, estados))

    def test_resume_totais_reais_e_limita_apenas_o_cumprimento(self):
        itens = [item(1, horas=60), item(2, tipo='OPTATIVA'), item(3, horas=20, tipo='OPTATIVA')]
        resumo = resumir_progresso(itens, {1, 2, 3}, {2, 3}, 1)
        self.assertEqual(resumo['creditos_concluidos'], 12)
        self.assertEqual(resumo['horas_cumpridas'], 80)
        self.assertEqual(resumo['optativas_concluidas'], 2)
        self.assertEqual(resumo['optativas_selecionadas'], 2)
        self.assertEqual(resumo['percentual'], 100)
        self.assertTrue(resumo['curriculo_concluido'])
        self.assertEqual(resumir_progresso([], set(), set(), 0)['percentual'], 100)
        self.assertEqual(resumir_progresso(itens, {2, 3}, {2, 3}, 1)['percentual'], 50)

    def test_rejeita_situacao_desconhecida_e_migra_apenas_optativas_com_progresso(self):
        migracao = import_module('apps.progresso.migrations.0002_selecao_optativas')
        apps = MagicMock()
        editor = MagicMock()
        registros = apps.get_model.return_value.objects.using.return_value
        agrupadas = registros.exclude.return_value.values.return_value.annotate.return_value.order_by.return_value
        agrupadas.__iter__.return_value = iter([{'situacao': 'LEGADA', 'total': 1}])
        with self.assertRaisesRegex(RuntimeError, 'LEGADA'):
            migracao.verificar_situacoes(apps, editor)
        registros.filter.assert_not_called()
        migracao.preparar_optativas(apps, editor)
        registros.filter.assert_called_once_with(
            id_item_matriz__tipo='OPTATIVA', situacao__in=('CURSADA', 'CURSANDO')
        )
        registros.filter.return_value.update.assert_called_once_with(optativa_selecionada=True)


class ProgressoAPITest(APITestCase):
    rota = '/api/v1/me/progresso/'
    troca = '/api/v1/me/matriz-ativa/'

    @classmethod
    def setUpTestData(cls):
        cls.curso = Curso.objects.create(codigo='PROG', nome='Curso de teste')
        outro = Curso.objects.create(codigo='OUTRO', nome='Outro curso')
        cls.matriz = Matriz.objects.create(
            id_curso=cls.curso, titulo='Atual', ano=2026, status='VIGENTE', qtd_optativas_necessarias=1,
        )
        cls.nova = Matriz.objects.create(id_curso=cls.curso, titulo='Nova', ano=2027, status='VIGENTE')
        cls.rascunho = Matriz.objects.create(id_curso=cls.curso, titulo='Rascunho', ano=2028)
        cls.arquivada = Matriz.objects.create(id_curso=cls.curso, titulo='Arquivo', ano=2024, status='ARQUIVADA')
        cls.externa = Matriz.objects.create(id_curso=outro, titulo='Externa', ano=2026, status='VIGENTE')
        cls.usuario = Usuario.objects.create_user('aluno@example.invalid', 'Aluno', id_curso=cls.curso)
        cls.aluno = Aluno.objects.create(id_usuario=cls.usuario, id_matriz_ativa=cls.matriz)
        cls.outra_conta = Usuario.objects.create_user('outra@example.invalid', 'Outra', id_curso=cls.curso)
        Aluno.objects.create(id_usuario=cls.outra_conta, id_matriz_ativa=cls.matriz)
        cls.coord = Usuario.objects.create_user('coord@example.invalid', 'Coord', id_curso=cls.curso)
        cls.coordenador = Coordenador.objects.create(id_usuario=cls.coord)
        cls.base = cls.criar_item('Base', cls.matriz, horas=60)
        cls.posterior = cls.criar_item('Posterior', cls.matriz, semestre=2, min_creditos=4)
        cls.optativa = cls.criar_item('Optativa', cls.matriz, tipo='OPTATIVA', semestre=2)
        cls.optativa_extra = cls.criar_item('Extra', cls.matriz, tipo='OPTATIVA')
        cls.item_novo = MatrizDisciplina.objects.create(
            id_matriz=cls.nova, id_disciplina=cls.base.id_disciplina, creditos=8, horas=0,
            semestre=1, tipo='OBRIGATORIA',
        )
        PreRequisito.objects.create(id_item_dependente=cls.posterior, id_item_requisito=cls.base)

    @classmethod
    def criar_item(cls, nome, matriz, **dados):
        disciplina = Disciplina.objects.create(id_curso=cls.curso, codigo=nome, nome=nome, ementa='Ementa')
        return MatrizDisciplina.objects.create(
            id_matriz=matriz, id_disciplina=disciplina,
            **({'horas': 0, 'semestre': 1, 'creditos': 4, 'tipo': 'OBRIGATORIA'} | dados),
        )

    def setUp(self):
        self.client.force_authenticate(self.usuario)

    def situacao(self, disciplina, situacao):
        return self.client.patch(f'{self.rota}disciplinas/{disciplina.pk}/', {'situacao': situacao}, format='json')

    def selecionar(self, disciplina, selecionar):
        return self.client.patch(
            f'{self.rota}optativas/{disciplina.pk}/', {'optativa_selecionada': selecionar}, format='json',
        )

    def trocar(self, destino, anterior=None):
        return self.client.patch(self.troca, {
            'id_matriz_anterior': (anterior or self.matriz).pk, 'id_matriz_ativa': destino.pk,
        }, format='json')

    def test_padrao_sem_escrita_isolamento_e_papeis(self):
        resposta = self.client.get(self.rota)
        self.assertEqual(resposta.status_code, 200)
        self.assertFalse(Progresso.objects.exists())
        self.assertEqual({d['situacao'] for d in resposta.data['disciplinas']}, {'A_CURSAR'})
        self.assertEqual(self.situacao(self.base, 'CURSADA').status_code, 200)
        self.client.force_authenticate(self.outra_conta)
        self.assertEqual(self.client.get(self.rota).data['resumo']['creditos_concluidos'], 0)
        self.client.force_authenticate(self.coord)
        self.assertEqual(self.client.get('/api/v1/me/').status_code, 200)
        self.assertEqual(self.client.get(self.rota).status_code, 403)
        self.assertEqual(self.situacao(self.base, 'CURSADA').status_code, 403)
        self.assertEqual(self.selecionar(self.optativa, True).status_code, 403)
        self.assertEqual(self.trocar(self.nova).status_code, 403)

    def test_consulta_mantem_numero_de_queries_ao_aumentar_o_catalogo(self):
        with CaptureQueriesContext(connection) as antes:
            resposta = self.client.get(self.rota)
        self.assertEqual(resposta.status_code, 200)
        quantidade = len(resposta.data['disciplinas'])
        for numero in range(10):
            novo_item = self.criar_item(f'Nova {numero}', self.matriz, semestre=2)
            PreRequisito.objects.create(id_item_dependente=novo_item, id_item_requisito=self.base)
        with CaptureQueriesContext(connection) as depois:
            resposta = self.client.get(self.rota)
        self.assertEqual(len(resposta.data['disciplinas']), quantidade + 10)
        self.assertEqual(len(antes), len(depois))

    def test_troca_isola_itens_e_restaura_historico_sem_mover_planejamentos(self):
        plano = Planejamento.objects.create(id_aluno=self.aluno, id_matriz=self.matriz, nome='Meu plano')
        self.situacao(self.base, 'CURSADA')
        self.selecionar(self.optativa, True)
        anteriores = list(Progresso.objects.order_by('pk').values())
        resposta = self.trocar(self.nova)
        self.assertEqual(resposta.status_code, 200, resposta.data)
        self.assertEqual(resposta.data['id_matriz_ativa'], self.nova.pk)
        self.assertEqual(resposta.data['id_curso'], self.curso.pk)
        self.assertEqual(resposta.data['id_usuario'], self.usuario.pk)
        self.assertEqual(self.client.get(self.rota).data['resumo']['creditos_concluidos'], 0)
        self.assertEqual(self.situacao(self.base, 'CURSANDO').status_code, 409)
        self.assertEqual(self.selecionar(self.optativa, False).status_code, 409)
        self.assertEqual(self.trocar(self.matriz).status_code, 409)
        self.assertEqual(self.trocar(self.matriz, anterior=self.nova).status_code, 200)
        self.assertEqual(self.client.get(self.rota).data['resumo']['optativas_selecionadas'], 1)
        self.assertEqual(self.client.get(self.rota).data['resumo']['creditos_concluidos'], 4)
        self.assertEqual(list(Progresso.objects.order_by('pk').values()), anteriores)
        plano.refresh_from_db()
        self.assertEqual(plano.id_matriz_id, self.matriz.pk)

    def test_rejeita_destinos_invalidos_e_preserva_matriz_ativa_arquivada(self):
        for destino in (self.rascunho, self.arquivada, self.externa):
            with self.subTest(destino=destino.titulo):
                self.assertEqual(self.trocar(destino).status_code, 400)
        Matriz.objects.filter(pk=self.matriz.pk).update(status='ARQUIVADA')
        self.assertEqual(self.client.get(self.rota).data['matriz']['status'], 'ARQUIVADA')
        self.assertEqual(self.situacao(self.base, 'CURSADA').status_code, 200)
        self.assertEqual(self.trocar(self.nova).status_code, 200)

    def test_transicoes_idempotencia_creditos_e_correcao_progressiva(self):
        r = self.situacao(self.posterior, 'CURSANDO')
        self.assertEqual(r.status_code, 400)
        self.assertEqual(self.situacao(self.base, 'LIBERADA').status_code, 400)
        self.assertEqual(self.situacao(self.base, 'CURSADA').status_code, 200)
        antes = Progresso.objects.get(id_item_matriz=self.base).atualizado_em
        self.assertEqual(self.situacao(self.base, 'CURSADA').status_code, 200)
        self.assertEqual(Progresso.objects.get(id_item_matriz=self.base).atualizado_em, antes)
        self.assertEqual(self.situacao(self.posterior, 'CURSANDO').status_code, 200)
        self.assertEqual(self.situacao(self.base, 'A_CURSAR').status_code, 400)
        PreRequisito.objects.filter(id_item_dependente=self.posterior).delete()
        self.assertEqual(self.situacao(self.base, 'A_CURSAR').status_code, 400)
        MatrizDisciplina.objects.filter(pk=self.posterior.pk).update(min_creditos=6)
        r = self.client.get(self.rota)
        posterior = next(d for d in r.data['disciplinas'] if d['id_item_matriz'] == self.posterior.pk)
        self.assertEqual(posterior['situacao'], 'CURSANDO')
        self.assertTrue(posterior['inconsistente'])
        self.assertEqual(r.data['resumo']['creditos_concluidos'], 4)
        self.assertEqual(self.situacao(self.posterior, 'A_CURSAR').status_code, 200)
        self.assertEqual(self.situacao(self.base, 'A_CURSAR').status_code, 200)

    def test_optativas_independentes_do_plano_e_da_meta(self):
        plano = Planejamento.objects.create(id_aluno=self.aluno, id_matriz=self.matriz, nome='Optativas')
        semestre = SemestrePlanejamento.objects.create(id_planejamento=plano, nome='Semestre 1', ordem=1)
        item_plano = ItemPlanejamento.objects.create(
            id_semestre_planejamento=semestre, id_item_matriz=self.optativa, ordem=1,
        )
        r = self.selecionar(self.optativa, True)
        self.assertEqual(r.data['resumo']['optativas_selecionadas'], 1)
        self.assertEqual(r.data['resumo']['optativas_concluidas'], 0)
        self.assertEqual(self.situacao(self.optativa_extra, 'CURSADA').status_code, 200)
        r = self.situacao(self.optativa, 'CURSADA')
        self.assertEqual(r.data['resumo']['optativas_selecionadas'], 2)
        self.assertEqual(r.data['resumo']['optativas_concluidas'], 2)
        self.assertEqual(r.data['resumo']['creditos_concluidos'], 8)
        self.assertEqual(self.selecionar(self.optativa, False).status_code, 400)
        self.assertEqual(self.situacao(self.optativa, 'A_CURSAR').status_code, 200)
        self.assertEqual(self.selecionar(self.optativa, False).status_code, 200)
        self.assertTrue(ItemPlanejamento.objects.filter(pk=item_plano.pk).exists())
        self.assertTrue(Progresso.objects.filter(id_aluno=self.aluno, id_item_matriz=self.optativa).exists())

    def test_bloqueio_de_oferta_efetiva_e_desbloqueio(self):
        oferta = Oferta.objects.create(
            id_curso=self.curso, id_criador=self.coordenador, semestre_letivo='2026.2', status='PUBLICADA',
        )
        self.assertTrue(self.client.get(self.rota).data['bloqueado_por_oferta'])
        self.assertEqual(self.trocar(self.nova).status_code, 409)
        self.assertEqual(self.situacao(self.optativa, 'CURSADA').status_code, 409)
        self.assertEqual(self.selecionar(self.optativa, True).status_code, 200)
        self.assertEqual(self.selecionar(self.optativa, False).status_code, 200)
        resposta = self.client.patch(f'{self.rota}optativas/{self.optativa.pk}/', {
            'optativa_selecionada': True, 'situacao': 'CURSADA',
        }, format='json')
        self.assertEqual(resposta.status_code, 400)
        for status, prazo in (
            ('PUBLICADA', timezone.now() - timedelta(seconds=1)),
            ('ENCERRADA', None),
            ('CANCELADA', None),
        ):
            with self.subTest(status=status):
                Oferta.objects.filter(pk=oferta.pk).update(status=status, data_encerramento=prazo)
                self.assertFalse(self.client.get(self.rota).data['bloqueado_por_oferta'])
                self.assertEqual(self.situacao(self.base, 'CURSADA').status_code, 200)
        self.assertEqual(self.trocar(self.nova).status_code, 200)

    def test_patch_aplica_transicao_da_oferta_sem_consulta_previa_redundante(self):
        oferta = Oferta.objects.create(
            id_curso=self.curso, id_criador=self.coordenador, semestre_letivo='2026.2', status='PUBLICADA',
            data_encerramento=timezone.now() - timedelta(seconds=1),
        )
        with CaptureQueriesContext(connection) as consultas:
            resposta = self.situacao(self.base, 'CURSADA')

        self.assertEqual(resposta.status_code, 200, resposta.data)
        self.assertFalse(resposta.data['bloqueado_por_oferta'])
        oferta.refresh_from_db()
        self.assertEqual(oferta.status, 'ENCERRADA')
        sql_oferta = [consulta['sql'] for consulta in consultas if '"oferta"' in consulta['sql']]
        self.assertEqual(len(sql_oferta), 2)

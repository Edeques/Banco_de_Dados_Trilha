from types import SimpleNamespace
from unittest.mock import Mock, call, patch

from django.test import SimpleTestCase
from rest_framework.test import APIClient, APITestCase

from apps.cursos.models import Curso
from apps.disciplinas.models import Disciplina
from apps.matrizes.models import Matriz, MatrizDisciplina, PreRequisito
from apps.progresso.models import Progresso, Situacao
from apps.usuarios.models import Aluno, Coordenador, Usuario
from apps.usuarios.servicos import obter_papel

from .models import ItemPlanejamento, Planejamento, SemestrePlanejamento
from .serializers import (
    SemestrePlanejamentoSerializer,
    DetalhePlanejamentoSerializer,
)

from .servicos import (
    listar_planejamentos,
    obter_planejamento,
    obter_detalhe_planejamento,
    reordenar_itens_semestre,
)

class EscopoPlanejamentosTest(SimpleTestCase):
    def test_listagem_compara_matriz_do_plano_com_vinculo_atual_no_banco(self):
        usuario = SimpleNamespace(pk=1, id_curso_id=2)
        filtros = listar_planejamentos(usuario).query.where.children
        comparacao = next(filtro for filtro in filtros if hasattr(filtro.rhs, 'target'))
        self.assertEqual(comparacao.lhs.target, Planejamento._meta.get_field('id_matriz'))
        self.assertEqual(comparacao.rhs.target, Aluno._meta.get_field('id_matriz_ativa'))

    def test_escrita_bloqueia_o_aluno_antes_de_consultar_e_bloquear_o_plano(self):
        usuario = SimpleNamespace(pk=1, id_curso_id=2)
        ordem = Mock()
        with (
            patch('apps.planejamentos.servicos._bloquear_aluno', ordem.aluno),
            patch('apps.planejamentos.servicos.listar_planejamentos', ordem.listagem),
            patch('apps.planejamentos.servicos.get_object_or_404', ordem.obter),
        ):
            obter_planejamento(usuario, 7, bloquear=True)
        self.assertEqual(ordem.mock_calls, [
            call.aluno(usuario),
            call.listagem(usuario),
            call.listagem().select_for_update(of=('self',)),
            call.obter(ordem.listagem.return_value.select_for_update.return_value, pk=7),
        ])


class EscritasPlanejamentoTest(APITestCase):
    @classmethod
    def setUpTestData(cls):
        curso = Curso.objects.create(codigo='US01', nome='Curso de teste')
        cls.outra_matriz = Matriz.objects.create(
            id_curso=curso, titulo='Atual', ano=2026, status='VIGENTE'
        )
        cls.matriz = Matriz.objects.create(
            id_curso=curso, titulo='Original', ano=2025, status='ARQUIVADA'
        )
        cls.usuario = Usuario.objects.create_user('aluno@example.invalid', 'Aluno', id_curso=curso)
        aluno = Aluno.objects.create(id_usuario=cls.usuario, id_matriz_ativa=cls.matriz)
        cls.coordenador = Usuario.objects.create_user('coord@example.invalid', 'Coord', id_curso=curso)
        Coordenador.objects.create(id_usuario=cls.coordenador)
        cls.outro_aluno = Usuario.objects.create_user('outro@example.invalid', 'Outro', id_curso=curso)
        Aluno.objects.create(id_usuario=cls.outro_aluno, id_matriz_ativa=cls.outra_matriz)
        cls.plano = Planejamento.objects.create(id_aluno=aluno, id_matriz=cls.matriz, nome='Plano')
        cls.origem = SemestrePlanejamento.objects.create(id_planejamento=cls.plano, nome='Origem', ordem=1)
        cls.destino = SemestrePlanejamento.objects.create(id_planejamento=cls.plano, nome='Destino', ordem=2)
        cls.curriculo = [
            MatrizDisciplina.objects.create(
                id_matriz=cls.matriz,
                id_disciplina=Disciplina.objects.create(id_curso=curso, codigo=f'D{n}', nome=f'Disciplina {n}'),
                semestre=1, creditos=n, horas=15 * n, tipo='OBRIGATORIA',
            )
            for n in (1, 2, 3)
        ]

    def setUp(self):
        self.client.force_authenticate(self.usuario)
        self.rota = f'/api/v1/me/planejamentos/{self.plano.pk}/'
        self.parametro = '?incluir_planejamento=1'

    def adicionar(self, matriz_disciplina, cliente=None):
        return (cliente or self.client).post(
            f'{self.rota}disciplinas/{self.parametro}',
            {'id_item_matriz': matriz_disciplina.pk, 'id_semestre_planejamento': self.origem.pk},
            format='json',
        )

    def conferir_detalhe(self, resposta):
        detalhe = resposta.data['planejamento_atualizado']
        persistido = self.client.get(self.rota)
        self.assertEqual(persistido.status_code, 200)
        self.assertEqual(detalhe, persistido.data)
        self.assertEqual(detalhe['id_matriz'], self.matriz.pk)
        return detalhe

    def test_criacao_e_contrato_anterior(self):
        anterior = self.client.post(f'{self.rota}semestres/', {'nome': 'Terceiro', 'ordem': 3}, format='json')
        self.assertEqual(anterior.status_code, 201)
        self.assertNotIn('planejamento_atualizado', anterior.data)
        self.assertEqual(anterior.data['disciplinas'], [])

        resposta = self.client.post(
            f'{self.rota}semestres/{self.parametro}', {'nome': 'Quarto', 'ordem': 4}, format='json'
        )
        self.assertEqual(resposta.status_code, 201)
        detalhe = self.conferir_detalhe(resposta)
        self.assertEqual([s['ordem'] for s in detalhe['semestres']], [1, 2, 3, 4])
        self.assertEqual(detalhe['semestres'][-1]['id_semestre_planejamento'], resposta.data['id_semestre_planejamento'])

    def test_inclusao_reordenacao_e_escritas_de_outra_aba(self):
        outra_aba = APIClient()
        outra_aba.force_authenticate(self.usuario)
        ids = []
        for cliente, disciplina in zip((self.client, outra_aba, self.client), self.curriculo):
            inclusao = self.adicionar(disciplina, cliente)
            self.assertEqual(inclusao.status_code, 201)
            ids.append(inclusao.data['id_item_planejamento'])
        detalhe = self.conferir_detalhe(inclusao)
        self.assertEqual([item['id_item_planejamento'] for item in detalhe['semestres'][0]['disciplinas']], ids)
        self.assertNotEqual(detalhe['atualizado_em'], detalhe['criado_em'])

        ordenar = f'{self.rota}semestres/{self.origem.pk}/ordenacao/{self.parametro}'
        obsoleta = outra_aba.put(ordenar, {'itens': ids[:2]}, format='json')
        self.assertEqual(obsoleta.status_code, 409)
        self.assertNotIn('planejamento_atualizado', obsoleta.data)

        resposta = self.client.put(ordenar, {'itens': ids[::-1]}, format='json')
        self.assertEqual(resposta.status_code, 200)
        detalhe = self.conferir_detalhe(resposta)
        itens = detalhe['semestres'][0]['disciplinas']
        self.assertEqual(itens, resposta.data['disciplinas'])
        self.assertEqual([(p['id_item_planejamento'], p['ordem']) for p in itens], list(zip(ids[::-1], (1, 2, 3))))

    def test_movimentacao_e_remocao_preservam_compactacao_e_curriculo(self):
        ids = [self.adicionar(disciplina).data['id_item_planejamento'] for disciplina in self.curriculo]
        movido = self.client.patch(
            f'{self.rota}disciplinas/{ids[0]}/', {'id_semestre_planejamento': self.destino.pk}, format='json'
        )
        self.assertEqual(movido.status_code, 200)
        self.assertNotIn('planejamento_atualizado', movido.data)
        self.assertEqual(movido.data['id_item_planejamento'], ids[0])
        self.assertEqual(movido.data['id_item_matriz'], self.curriculo[0].pk)
        self.assertEqual(movido.data['ordem'], 1)
        self.assertEqual(self.client.delete(f'{self.rota}disciplinas/{ids[1]}/').status_code, 204)

        self.assertEqual(list(ItemPlanejamento.objects.filter(id_semestre_planejamento=self.origem)
                              .values_list('pk', 'ordem')), [(ids[2], 1)])
        self.assertEqual(list(MatrizDisciplina.objects.filter(id_matriz=self.matriz).order_by('creditos')
                              .values_list('creditos', 'horas')), [(1, 15), (2, 30), (3, 45)])

    def test_exclusoes_podem_retornar_detalhe_sincronizado(self):
        inclusao = self.adicionar(self.curriculo[0])
        self.assertEqual(inclusao.status_code, 201)
        id_item = inclusao.data['id_item_planejamento']

        removido = self.client.delete(f'{self.rota}disciplinas/{id_item}/{self.parametro}')
        self.assertEqual(removido.status_code, 200)
        detalhe = self.conferir_detalhe(removido)
        self.assertEqual(detalhe['semestres'][0]['disciplinas'], [])
        self.assertEqual(detalhe['simulacao']['semestres'][0]['disciplinas'], [])

        semestre = self.client.delete(f'{self.rota}semestres/{self.origem.pk}/{self.parametro}')
        self.assertEqual(semestre.status_code, 200)
        detalhe = self.conferir_detalhe(semestre)
        self.assertEqual([s['id_semestre_planejamento'] for s in detalhe['semestres']], [self.destino.pk])
        self.assertEqual(self.client.delete(f'{self.rota}semestres/{self.destino.pk}/').status_code, 204)

    def test_falha_ao_obter_detalhe_reverte_a_escrita(self):
        with patch('apps.planejamentos.views.obter_detalhe_planejamento', side_effect=RuntimeError('falha simulada')):
            with self.assertRaisesMessage(RuntimeError, 'falha simulada'):
                self.adicionar(self.curriculo[0])
        self.assertFalse(ItemPlanejamento.objects.filter(id_semestre_planejamento=self.origem).exists())

    def test_serializacao_do_semestre_reordenado_reaproveita_lista_validada(self):
        ids = [self.adicionar(disciplina).data['id_item_planejamento'] for disciplina in self.curriculo[:2]]
        for ordem in (ids[::-1], ids[::-1]):
            semestre = reordenar_itens_semestre(self.usuario, self.plano.pk, self.origem.pk, ordem)
            with self.assertNumQueries(0):
                itens = SemestrePlanejamentoSerializer(semestre).data['disciplinas']
            self.assertEqual([item['id_item_planejamento'] for item in itens], ordem)

    def test_autorizacao_das_escritas_e_reuso_de_papel_no_catalogo_e_perfil(self):
        for usuario, papel in ((self.usuario, 'ALUNO'), (self.coordenador, 'COORDENADOR')):
            self.client.force_authenticate(usuario)
            for rota in ('/api/v1/me/', f'/api/v1/matrizes/{self.matriz.pk}/disciplinas/'):
                with self.subTest(papel=papel, rota=rota):
                    with patch('apps.usuarios.permissoes.obter_papel', wraps=obter_papel) as consulta:
                        resposta = self.client.get(rota)
                    self.assertEqual(resposta.status_code, 200)
                    consulta.assert_called_once_with(usuario)
                    if rota == '/api/v1/me/':
                        self.assertEqual(resposta.data['papel'], papel)
        self.assertEqual(self.adicionar(self.curriculo[0]).status_code, 403)

        self.client.force_authenticate(self.outro_aluno)
        self.assertEqual(self.adicionar(self.curriculo[0]).status_code, 404)
        self.assertEqual(self.client.get(f'/api/v1/matrizes/{self.matriz.pk}/disciplinas/').status_code, 404)

    def test_troca_filtra_listagem_e_restaura_plano_original_ao_retornar(self):
        Matriz.objects.filter(pk=self.matriz.pk).update(status='VIGENTE')
        outro_plano = Planejamento.objects.create(
            id_aluno_id=self.usuario.pk, id_matriz=self.outra_matriz, nome='Plano da outra matriz',
        )
        self.assertEqual(self.adicionar(self.curriculo[0]).status_code, 201)
        detalhe_original = self.client.get(self.rota).data

        def ids_listados():
            resposta = self.client.get('/api/v1/me/planejamentos/')
            self.assertIn('no-store', resposta.headers['Cache-Control'])
            return [plano['id_planejamento'] for plano in resposta.data['resultados']]

        def trocar(origem, destino):
            resposta = self.client.patch('/api/v1/me/matriz-ativa/', {
                'id_matriz_anterior': origem.pk, 'id_matriz_ativa': destino.pk,
            }, format='json')
            self.assertEqual(resposta.status_code, 200, resposta.data)

        self.assertEqual(ids_listados(), [self.plano.pk])
        trocar(self.matriz, self.outra_matriz)
        self.assertEqual(ids_listados(), [outro_plano.pk])
        self.assertEqual(self.client.get(self.rota).status_code, 404)
        self.assertEqual(Planejamento.objects.get(pk=self.plano.pk).id_matriz_id, self.matriz.pk)

        trocar(self.outra_matriz, self.matriz)
        self.assertEqual(ids_listados(), [self.plano.pk])
        resposta = self.client.get(self.rota)
        self.assertIn('no-store', resposta.headers['Cache-Control'])
        self.assertEqual(resposta.data, detalhe_original)

    def test_bloqueia_todas_as_rotas_do_plano_de_matriz_inativa(self):
        item = ItemPlanejamento.objects.create(
            id_semestre_planejamento=self.origem, id_item_matriz=self.curriculo[0], ordem=1,
        )
        Aluno.objects.filter(pk=self.usuario.pk).update(id_matriz_ativa=self.outra_matriz)
        origem = f'{self.rota}semestres/{self.origem.pk}/'
        disciplina = f'{self.rota}disciplinas/{item.pk}/'
        operacoes = (
            ('get', self.rota, None),
            ('get', f'{self.rota}disciplinas/', None),
            ('patch', self.rota, {'nome': 'Alterado'}),
            ('delete', self.rota, None),
            ('post', f'{self.rota}semestres/{self.parametro}', {'nome': 'Novo', 'ordem': 3}),
            ('patch', origem, {'nome': 'Alterado'}),
            ('delete', f'{self.rota}semestres/{self.destino.pk}/', None),
            ('post', f'{self.rota}disciplinas/{self.parametro}', {
                'id_semestre_planejamento': self.origem.pk, 'id_item_matriz': self.curriculo[1].pk,
            }),
            ('patch', disciplina, {'id_semestre_planejamento': self.destino.pk}),
            ('delete', disciplina, None),
            ('put', f'{origem}ordenacao/{self.parametro}', {'itens': [item.pk]}),
        )
        for metodo, rota, corpo in operacoes:
            with self.subTest(metodo=metodo, rota=rota):
                requisitar = getattr(self.client, metodo)
                resposta = requisitar(rota) if corpo is None else requisitar(rota, corpo, format='json')
                self.assertEqual(resposta.status_code, 404)
        self.plano.refresh_from_db()
        self.assertEqual(self.plano.nome, 'Plano')
        self.assertEqual(list(self.plano.semestreplanejamento_set.order_by('ordem').values_list('pk', flat=True)),
                         [self.origem.pk, self.destino.pk])
        item.refresh_from_db()
        self.assertEqual(item.id_semestre_planejamento_id, self.origem.pk)
        self.assertEqual(ItemPlanejamento.objects.count(), 1)

    def test_criacao_exige_matriz_ativa_e_vigente(self):
        rota = '/api/v1/me/planejamentos/'

        def criar(matriz):
            return self.client.post(rota, {'nome': 'Novo plano', 'id_matriz': matriz.pk}, format='json')

        self.assertEqual(self.client.get(self.rota).status_code, 200)
        self.assertEqual(criar(self.matriz).status_code, 400)
        self.assertEqual(criar(self.outra_matriz).status_code, 400)
        Aluno.objects.filter(pk=self.usuario.pk).update(id_matriz_ativa=self.outra_matriz)
        self.assertEqual(criar(self.outra_matriz).status_code, 201)



    # CT-17
    def test_detalhe_retorna_simulacao_academica(self):
        resposta = self.client.get(self.rota)

        self.assertEqual(resposta.status_code, 200)
        self.assertIn('simulacao', resposta.data)

        simulacao = resposta.data['simulacao']

        self.assertEqual(simulacao['creditos_projetados'], 0)
        self.assertFalse(simulacao['possui_pendencias'])
        self.assertFalse(simulacao['curriculo_concluido'])
        self.assertIsNone(simulacao['semestre_conclusao'])
        self.assertEqual(len(simulacao['semestres']), 2)

    # CT-18
    def test_inclusao_com_pre_requisito_pendente_gera_aviso(self):
        requisito, dependente = self.curriculo[:2]

        PreRequisito.objects.create(
            id_item_dependente=dependente,
            id_item_requisito=requisito,
        )

        resposta = self.adicionar(dependente)

        self.assertEqual(resposta.status_code, 201)

        detalhe = self.conferir_detalhe(resposta)
        simulacao = detalhe['simulacao']
        disciplina = simulacao['semestres'][0]['disciplinas'][0]

        self.assertFalse(disciplina['requisitos_atendidos'])
        self.assertEqual(
            disciplina['pre_requisitos_pendentes'],
            [requisito.pk],
        )
        self.assertEqual(
            disciplina['avisos'][0]['codigo'],
            'PRE_REQUISITOS_PENDENTES',
        )
        self.assertTrue(simulacao['possui_pendencias'])
        self.assertEqual(simulacao['creditos_projetados'], 0)

        self.assertTrue(
            ItemPlanejamento.objects.filter(
                pk=resposta.data['id_item_planejamento'],
            ).exists()
        )

    # CT-19
    def test_movimentacao_recalcula_pre_requisitos(self):
        requisito, dependente = self.curriculo[:2]

        PreRequisito.objects.create(
            id_item_dependente=dependente,
            id_item_requisito=requisito,
        )

        self.assertEqual(
            self.adicionar(requisito).status_code,
            201,
        )

        inclusao = self.adicionar(dependente)

        self.assertEqual(inclusao.status_code, 201)

        id_item = inclusao.data['id_item_planejamento']

        antes = inclusao.data[
            'planejamento_atualizado'
        ]['simulacao']

        self.assertTrue(antes['possui_pendencias'])
        self.assertEqual(
            antes['creditos_projetados'],
            requisito.creditos,
        )

        resposta = self.client.patch(
            f'{self.rota}disciplinas/{id_item}/{self.parametro}',
            {
                'id_semestre_planejamento': self.destino.pk,
            },
            format='json',
        )

        self.assertEqual(resposta.status_code, 200)
        self.assertEqual(
            resposta.data['id_item_planejamento'],
            id_item,
        )

        depois = self.conferir_detalhe(resposta)['simulacao']

        self.assertFalse(depois['possui_pendencias'])
        self.assertEqual(
            depois['creditos_projetados'],
            requisito.creditos + dependente.creditos,
        )

        disciplina = depois['semestres'][1]['disciplinas'][0]

        self.assertTrue(disciplina['requisitos_atendidos'])

    # CT-20
    def test_simulacao_ignora_progresso_real_e_exige_pre_requisito_no_plano(self):
        requisito, dependente = self.curriculo[:2]

        PreRequisito.objects.create(
            id_item_dependente=dependente,
            id_item_requisito=requisito,
        )

        Progresso.objects.create(
            id_aluno_id=self.usuario.pk,
            id_item_matriz=requisito,
            situacao=Situacao.CURSADA,
        )

        resposta = self.adicionar(dependente)
        self.assertEqual(resposta.status_code, 201)

        simulacao = resposta.data[
            'planejamento_atualizado'
        ]['simulacao']
        disciplina = simulacao['semestres'][0]['disciplinas'][0]

        self.assertFalse(disciplina['requisitos_atendidos'])
        self.assertEqual(
            disciplina['pre_requisitos_pendentes'],
            [requisito.pk],
        )
        self.assertEqual(
            disciplina['avisos'][0]['codigo'],
            'PRE_REQUISITOS_PENDENTES',
        )
        self.assertTrue(simulacao['possui_pendencias'])
        self.assertEqual(simulacao['creditos_projetados'], 0)
        self.assertNotIn('creditos_reais_concluidos', simulacao)
        self.assertNotIn('ja_cursada', disciplina)

        incluir_requisito = self.adicionar(requisito)
        self.assertEqual(incluir_requisito.status_code, 201)

        id_dependente = resposta.data['id_item_planejamento']
        mover = self.client.patch(
            f'{self.rota}disciplinas/{id_dependente}/',
            {'id_semestre_planejamento': self.destino.pk},
            format='json',
        )
        self.assertEqual(mover.status_code, 200)

        detalhe = self.client.get(self.rota)
        self.assertEqual(detalhe.status_code, 200)

        simulacao = detalhe.data['simulacao']
        disciplina = simulacao['semestres'][1]['disciplinas'][0]

        self.assertTrue(disciplina['requisitos_atendidos'])
        self.assertEqual(disciplina['pre_requisitos_pendentes'], [])
        self.assertFalse(simulacao['possui_pendencias'])
        self.assertEqual(
            simulacao['creditos_projetados'],
            requisito.creditos + dependente.creditos,
        )

    # CT-21
    def test_operacoes_de_planejamento_preservam_progresso_real(self):
        Progresso.objects.create(
            id_aluno_id=self.usuario.pk,
            id_item_matriz=self.curriculo[0],
            situacao=Situacao.CURSADA,
        )

        def registros_progresso():
            return list(
                Progresso.objects.order_by('pk').values()
            )

        antes = registros_progresso()

        inclusao = self.adicionar(self.curriculo[1])
        self.assertEqual(inclusao.status_code, 201)

        id_item = inclusao.data['id_item_planejamento']

        movimento = self.client.patch(
            f'{self.rota}disciplinas/{id_item}/',
            {
                'id_semestre_planejamento': self.destino.pk,
            },
            format='json',
        )

        self.assertEqual(movimento.status_code, 200)
        self.assertEqual(self.client.get(self.rota).status_code, 200)

        remocao = self.client.delete(
            f'{self.rota}disciplinas/{id_item}/',
        )

        self.assertEqual(remocao.status_code, 204)

        exclusao = self.client.delete(self.rota)

        self.assertEqual(exclusao.status_code, 204)
        self.assertEqual(registros_progresso(), antes)

        self.assertEqual(
            MatrizDisciplina.objects.filter(
                id_matriz=self.matriz,
            ).count(),
            3,
        )

    # CT-22
    def test_impede_disciplina_duplicada_em_outro_semestre(self):
        disciplina = self.curriculo[0]

        inclusao = self.adicionar(disciplina)

        self.assertEqual(inclusao.status_code, 201)

        duplicada = self.client.post(
            f'{self.rota}disciplinas/{self.parametro}',
            {
                'id_item_matriz': disciplina.pk,
                'id_semestre_planejamento': self.destino.pk,
            },
            format='json',
        )

        self.assertEqual(duplicada.status_code, 409)

        self.assertEqual(
            ItemPlanejamento.objects.filter(
                id_semestre_planejamento__id_planejamento=self.plano,
                id_item_matriz=disciplina,
            ).count(),
            1,
        )

    # CT-23
    def test_impede_exclusao_de_semestre_ocupado(self):
        inclusao = self.adicionar(self.curriculo[0])

        self.assertEqual(inclusao.status_code, 201)

        resposta = self.client.delete(
            f'{self.rota}semestres/{self.origem.pk}/{self.parametro}',
        )

        self.assertEqual(resposta.status_code, 409)
        self.assertNotIn('planejamento_atualizado', resposta.data)

        self.assertTrue(
            SemestrePlanejamento.objects.filter(
                pk=self.origem.pk,
            ).exists()
        )

        self.assertTrue(
            ItemPlanejamento.objects.filter(
                id_semestre_planejamento=self.origem,
            ).exists()
        )

    def test_excluir_semestre_vazio_renumera_e_preserva_ids_e_nomes_personalizados(self):
        self.origem.nome = 'Semestre 1'
        self.origem.save(update_fields=['nome'])
        self.destino.nome = 'Semestre 2'
        self.destino.save(update_fields=['nome'])
        terceiro = SemestrePlanejamento.objects.create(
            id_planejamento=self.plano, nome='Semestre 3', ordem=3,
        )
        quarto = SemestrePlanejamento.objects.create(
            id_planejamento=self.plano, nome='Último ano', ordem=5,
        )
        item = ItemPlanejamento.objects.create(
            id_semestre_planejamento=terceiro, id_item_matriz=self.curriculo[0], ordem=1,
        )

        resposta = self.client.delete(f'{self.rota}semestres/{self.destino.pk}/')
        self.assertEqual(resposta.status_code, 204)
        detalhe = self.client.get(self.rota)
        self.assertEqual(
            [(s['id_semestre_planejamento'], s['nome'], s['ordem']) for s in detalhe.data['semestres']],
            [
                (self.origem.pk, 'Semestre 1', 1),
                (terceiro.pk, 'Semestre 2', 2),
                (quarto.pk, 'Último ano', 3),
            ],
        )
        self.assertEqual(detalhe.data['semestres'][1]['disciplinas'][0]['id_item_planejamento'], item.pk)

    # CT-24
    def test_simulacao_respeita_privacidade_do_planejamento(self):
        self.client.force_authenticate(self.outro_aluno)

        resposta = self.client.get(self.rota)

        self.assertEqual(resposta.status_code, 404)
        self.assertNotIn('simulacao', resposta.data)

        self.client.force_authenticate(self.coordenador)

        resposta = self.client.get(self.rota)

        self.assertEqual(resposta.status_code, 403)
        self.assertNotIn('simulacao', resposta.data)

        self.client.force_authenticate(self.usuario)

        resposta = self.client.get(self.rota)

        self.assertEqual(resposta.status_code, 200)
        self.assertIn('simulacao', resposta.data)

    # CT-25
    def test_simulacao_nao_faz_consultas_por_disciplina(self):
        detalhe = obter_detalhe_planejamento(
            self.usuario,
            self.plano.pk,
        )

        with self.assertNumQueries(3):
            dados = DetalhePlanejamentoSerializer(
                detalhe,
            ).data

            self.assertIn('simulacao', dados)

        for disciplina in self.curriculo:
            resposta = self.adicionar(disciplina)
            self.assertEqual(resposta.status_code, 201)

        detalhe = obter_detalhe_planejamento(
            self.usuario,
            self.plano.pk,
        )

        with self.assertNumQueries(3):
            dados = DetalhePlanejamentoSerializer(
                detalhe,
            ).data

            self.assertEqual(
                dados['simulacao']['creditos_projetados'],
                sum(item.creditos for item in self.curriculo),
            )

    # CT-26
    def test_creditos_minimos_na_simulacao_da_api(self):
        primeira, segunda, terceira = self.curriculo

        MatrizDisciplina.objects.filter(
            pk=terceira.pk,
        ).update(min_creditos=3)

        Progresso.objects.create(
            id_aluno_id=self.usuario.pk,
            id_item_matriz=primeira,
            situacao=Situacao.CURSADA,
        )

        self.assertEqual(
            self.adicionar(segunda).status_code,
            201,
        )

        inclusao = self.adicionar(terceira)

        self.assertEqual(inclusao.status_code, 201)

        id_item = inclusao.data['id_item_planejamento']

        simulacao = inclusao.data[
            'planejamento_atualizado'
        ]['simulacao']

        disciplina = next(
            item
            for item in simulacao['semestres'][0]['disciplinas']
            if item['id_item_matriz'] == terceira.pk
        )

        self.assertFalse(disciplina['requisitos_atendidos'])
        self.assertEqual(disciplina['creditos_disponiveis'], 0)
        self.assertEqual(disciplina['deficit_creditos'], 3)
        self.assertEqual(
            disciplina['avisos'][0]['codigo'],
            'CREDITOS_INSUFICIENTES',
        )

        movimento = self.client.patch(
            f'{self.rota}disciplinas/{id_item}/',
            {
                'id_semestre_planejamento': self.destino.pk,
            },
            format='json',
        )

        self.assertEqual(movimento.status_code, 200)

        resposta = self.client.get(self.rota)

        self.assertEqual(resposta.status_code, 200)

        simulacao = resposta.data['simulacao']
        disciplina = simulacao['semestres'][1]['disciplinas'][0]

        self.assertFalse(disciplina['requisitos_atendidos'])
        self.assertEqual(disciplina['creditos_disponiveis'], 2)
        self.assertEqual(disciplina['deficit_creditos'], 1)
        self.assertFalse(simulacao['curriculo_concluido'])

        incluir_primeira = self.adicionar(primeira)
        self.assertEqual(incluir_primeira.status_code, 201)

        simulacao = incluir_primeira.data['planejamento_atualizado']['simulacao']
        disciplina = simulacao['semestres'][1]['disciplinas'][0]

        self.assertTrue(disciplina['requisitos_atendidos'])
        self.assertEqual(disciplina['creditos_disponiveis'], 3)
        self.assertEqual(disciplina['deficit_creditos'], 0)
        self.assertEqual(simulacao['creditos_projetados'], 6)
        self.assertTrue(simulacao['curriculo_concluido'])
        self.assertEqual(simulacao['semestre_conclusao'], 2)

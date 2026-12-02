from unittest.mock import patch

from rest_framework.test import APIClient, APITestCase

from apps.cursos.models import Curso
from apps.disciplinas.models import Disciplina
from apps.matrizes.models import Matriz, MatrizDisciplina
from apps.usuarios.models import Aluno, Coordenador, Usuario
from apps.usuarios.servicos import obter_papel

from .models import ItemPlanejamento, Planejamento, SemestrePlanejamento
from .serializers import SemestrePlanejamentoSerializer
from .servicos import reordenar_itens_semestre


class EscritasPlanejamentoTest(APITestCase):
    @classmethod
    def setUpTestData(cls):
        curso = Curso.objects.create(codigo='US01', nome='Curso de teste')
        matriz_ativa = Matriz.objects.create(
            id_curso=curso, titulo='Atual', ano=2026, versao=1, status='VIGENTE'
        )
        cls.matriz = Matriz.objects.create(
            id_curso=curso, titulo='Original', ano=2025, versao=1, status='ARQUIVADA'
        )
        cls.usuario = Usuario.objects.create_user('aluno@example.invalid', 'Aluno', id_curso=curso)
        aluno = Aluno.objects.create(id_usuario=cls.usuario, id_matriz_ativa=matriz_ativa)
        cls.coordenador = Usuario.objects.create_user('coord@example.invalid', 'Coord', id_curso=curso)
        Coordenador.objects.create(id_usuario=cls.coordenador)
        cls.outro_aluno = Usuario.objects.create_user('outro@example.invalid', 'Outro', id_curso=curso)
        Aluno.objects.create(id_usuario=cls.outro_aluno, id_matriz_ativa=matriz_ativa)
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
        self.assertEqual(movido.data['id_item_planejamento'], ids[0])
        self.assertEqual(movido.data['id_item_matriz'], self.curriculo[0].pk)
        self.assertEqual(movido.data['ordem'], 1)
        self.assertEqual(self.client.delete(f'{self.rota}disciplinas/{ids[1]}/').status_code, 204)

        self.assertEqual(list(ItemPlanejamento.objects.filter(id_semestre_planejamento=self.origem)
                              .values_list('pk', 'ordem')), [(ids[2], 1)])
        self.assertEqual(list(MatrizDisciplina.objects.filter(id_matriz=self.matriz).order_by('creditos')
                              .values_list('creditos', 'horas')), [(1, 15), (2, 30), (3, 45)])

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

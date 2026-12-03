from unittest.mock import patch

from django.db import IntegrityError
from django.test import SimpleTestCase
from rest_framework.test import APITestCase

from apps.cursos.models import Curso
from apps.disciplinas.models import Disciplina
from apps.ofertas.models import ItemOferta, Oferta
from apps.usuarios.models import Aluno, Coordenador, Usuario

from .gestao import Curriculo, _completar_pre_requisitos, _motivo_copia, _revisao_curriculo
from .models import Matriz, MatrizDisciplina, PreRequisito
from .serializers import CriacaoMatrizSerializer, DadosMatrizSerializer


class RegrasCopiaTest(SimpleTestCase):
    def test_completa_requisitos_transitivos_sem_duplicar(self):
        self.assertEqual(_completar_pre_requisitos([4, 2], [(4, 3), (4, 2), (3, 2), (2, 1)]), {1, 2, 3, 4})
        self.assertEqual(_completar_pre_requisitos([2], [(4, 2), (2, 1)]), {1, 2})
        self.assertEqual(_completar_pre_requisitos([], [(4, 2)]), set())

    def test_revisao_estavel_e_validacao_independente_da_vigencia(self):
        matriz = Matriz(id_matriz=10, id_curso_id=1, titulo='Rascunho', ano=2026, qtd_optativas_necessarias=5)
        catalogo = Disciplina(id_disciplina=1, id_curso_id=1, codigo='CC01', nome='Algoritmos')
        primeiro = MatrizDisciplina(
            id_item_matriz=21, id_disciplina=catalogo, semestre=1, tipo='OPTATIVA', creditos=4, horas=60,
        )
        segundo = MatrizDisciplina(
            id_item_matriz=22, id_disciplina=catalogo, semestre=2, tipo='OPTATIVA', creditos=4, horas=60,
        )
        curriculo = Curriculo([primeiro, segundo], [(22, 21)])
        self.assertIsNone(_motivo_copia(matriz, Curriculo([], [])))
        self.assertIsNone(_motivo_copia(matriz, curriculo))
        revisao = _revisao_curriculo(matriz, curriculo)
        self.assertEqual(revisao, _revisao_curriculo(matriz, Curriculo([segundo, primeiro], [(22, 21)])))
        catalogo.ementa = 'Nova ementa'
        self.assertNotEqual(revisao, _revisao_curriculo(matriz, curriculo))
        for relacoes in ([(22, 23)], [(23, 21)], [(22, 21), (21, 22)]):
            self.assertIsNotNone(_motivo_copia(matriz, Curriculo(curriculo.itens, relacoes)))
        catalogo.id_curso_id = 2
        self.assertIsNotNone(_motivo_copia(matriz, curriculo))

    def test_contrato_exige_campos_juntos_e_so_na_criacao(self):
        dados = {'titulo': 'Nova', 'ano': 2026}
        modelo = {'id_matriz_origem': 1, 'ids_itens_origem': [2], 'revisao_curriculo': 'a' * 64}
        self.assertTrue(CriacaoMatrizSerializer(data=dados).is_valid())
        self.assertTrue(CriacaoMatrizSerializer(data={**dados, **modelo}).is_valid())
        self.assertFalse(CriacaoMatrizSerializer(data={**dados, 'ids_itens_origem': []}).is_valid())
        self.assertFalse(CriacaoMatrizSerializer(data={**dados, **modelo, 'ids_itens_origem': [2, 2]}).is_valid())
        self.assertFalse(CriacaoMatrizSerializer(data={**dados, **modelo, 'revisao_curriculo': 'inválida'}).is_valid())
        self.assertFalse(DadosMatrizSerializer(data=modelo, partial=True).is_valid())


class CopiaMatrizesPostgreSQLTest(APITestCase):
    base = '/api/v1/matrizes/gestao/'

    @classmethod
    def setUpTestData(cls):
        cls.curso = Curso.objects.create(codigo='US04', nome='Curso de origem')
        outro = Curso.objects.create(codigo='US04-B', nome='Outro curso')
        cls.usuario = Usuario.objects.create_user('coord04@example.invalid', 'Coordenação', id_curso=cls.curso)
        cls.coordenador = Coordenador.objects.create(id_usuario=cls.usuario)
        cls.origem = Matriz.objects.create(
            id_curso=cls.curso, titulo='Origem', ano=2024, status='ARQUIVADA', qtd_optativas_necessarias=1,
        )
        cls.outra = Matriz.objects.create(id_curso=cls.curso, titulo='Outra', ano=2024)
        cls.alheia = Matriz.objects.create(id_curso=outro, titulo='Externa', ano=2024)
        cls.aluno = Usuario.objects.create_user('aluno04@example.invalid', 'Aluno', id_curso=cls.curso)
        Aluno.objects.create(id_usuario=cls.aluno, id_matriz_ativa=cls.origem)

        cls.itens = []
        for semestre, nome in enumerate(('Algoritmos', 'Estruturas', 'Banco de Dados', 'Computação Gráfica'), 1):
            disciplina = Disciplina.objects.create(
                id_curso=cls.curso, codigo=f'TR0{semestre}', nome=nome, ementa=f'Ementa de {nome}',
            )
            cls.itens.append(MatrizDisciplina.objects.create(
                id_matriz=cls.origem, id_disciplina=disciplina, semestre=semestre,
                creditos=semestre + 1, horas=0 if semestre == 1 else 60, min_creditos=semestre - 1,
                tipo='OPTATIVA' if semestre == 4 else 'OBRIGATORIA',
            ))
        PreRequisito.objects.bulk_create([
            PreRequisito(id_item_dependente=cls.itens[1], id_item_requisito=cls.itens[0]),
            PreRequisito(id_item_dependente=cls.itens[2], id_item_requisito=cls.itens[1]),
        ])

    def setUp(self):
        self.client.force_authenticate(self.usuario)

    def detalhe(self, matriz):
        resposta = self.client.get(f'{self.base}{matriz.pk}/', {'modelo': 1})
        self.assertEqual(resposta.status_code, 200, resposta.data)
        return resposta.data

    def criar(self, ids=None, **dados):
        corpo = {'titulo': 'Nova matriz', 'ano': 2027, 'qtd_optativas_necessarias': 6}
        if ids is not None:
            corpo.update(
                id_matriz_origem=self.origem.pk, ids_itens_origem=ids,
                revisao_curriculo=self.detalhe(self.origem)['revisao_curriculo'],
            )
        return self.client.post(self.base, {**corpo, **dados}, format='json')

    def conferir_copia(self, resposta, esperados):
        self.assertEqual(resposta.status_code, 201, resposta.data)
        nova = resposta.data
        self.assertEqual(nova['status'], 'RASCUNHO')
        self.assertEqual((nova['titulo'], nova['ano'], nova['qtd_optativas_necessarias']), ('Nova matriz', 2027, 6))
        self.assertFalse(nova['vinculos']['alunos'])
        self.assertFalse(nova['vinculos']['planejamentos'])
        self.assertFalse(nova['vinculos']['progresso'])
        self.assertCountEqual(
            [item['id_disciplina'] for item in nova['disciplinas']], [item.id_disciplina_id for item in esperados],
        )
        originais = {item['id_disciplina']: item for item in self.detalhe(self.origem)['disciplinas']}
        ids = {originais[item['id_disciplina']]['id_item_matriz']: item['id_item_matriz'] for item in nova['disciplinas']}
        self.assertFalse(set(ids) & set(ids.values()))
        for item in nova['disciplinas']:
            original = originais[item['id_disciplina']]
            for campo in ('codigo', 'nome', 'ementa', 'semestre', 'creditos', 'horas', 'tipo', 'min_creditos'):
                self.assertEqual(item[campo], original[campo])
            self.assertCountEqual(item['pre_requisitos'], [ids[pk] for pk in original['pre_requisitos']])
            self.assertTrue(item['campos_gerais_bloqueados'])
            self.assertEqual(item['id_matriz'], nova['id_matriz'])
        self.assertEqual(Disciplina.objects.count(), len(self.itens))
        return nova

    def test_cria_matriz_vazia_com_ou_sem_modelo(self):
        self.conferir_copia(self.criar(), [])
        resposta = self.criar([], titulo='Sem seleção')
        self.assertEqual(resposta.status_code, 201, resposta.data)
        self.assertEqual(resposta.data['disciplinas'], [])

    def test_copia_integral_com_ids_novos_e_catalogo_compartilhado(self):
        inicial = self.detalhe(self.origem)['revisao_curriculo']
        self.conferir_copia(self.criar([item.pk for item in self.itens]), self.itens)
        self.assertEqual(self.detalhe(self.origem)['revisao_curriculo'], inicial)

    def test_copia_seletiva_transitiva_com_curriculo_independente(self):
        nova = self.conferir_copia(self.criar([self.itens[2].pk]), self.itens[:3])
        item = nova['disciplinas'][-1]
        url = f"{self.base}{nova['id_matriz']}/disciplinas/{item['id_item_matriz']}/"
        inicial = self.detalhe(self.origem)['revisao_curriculo']
        resposta = self.client.patch(url, {
            'semestre': 4, 'creditos': 8, 'horas': 90, 'min_creditos': 10, 'pre_requisitos': [],
        }, format='json')
        self.assertEqual(resposta.status_code, 200, resposta.data)
        editado = resposta.data['disciplinas'][-1]
        self.assertEqual([editado[c] for c in ('semestre', 'creditos', 'horas', 'min_creditos', 'pre_requisitos')],
                         [4, 8, 90, 10, []])
        self.assertEqual(self.detalhe(self.origem)['revisao_curriculo'], inicial)
        bloqueado = self.client.patch(url, {'nome': 'Nome diferente', 'ementa': 'Outra'}, format='json')
        self.assertEqual(bloqueado.status_code, 409, bloqueado.data)

    def test_rejeita_origem_de_outro_curso_e_itens_de_outra_matriz(self):
        resposta = self.criar([], id_matriz_origem=self.alheia.pk)
        self.assertEqual(resposta.status_code, 404, resposta.data)
        item = MatrizDisciplina.objects.create(
            id_matriz=self.outra, id_disciplina=self.itens[0].id_disciplina,
            semestre=1, creditos=4, horas=60, tipo='OBRIGATORIA',
        )
        resposta = self.criar([item.pk])
        self.assertEqual(resposta.status_code, 400, resposta.data)
        self.assertIn('ids_itens_origem', resposta.data)
        self.assertFalse(Matriz.objects.filter(titulo='Nova matriz').exists())

    def test_rejeita_aluno_parametros_no_patch_e_titulo_duplicado(self):
        resposta = self.client.patch(f'{self.base}{self.outra.pk}/', {'ids_itens_origem': []}, format='json')
        self.assertEqual(resposta.status_code, 400, resposta.data)
        resposta = self.criar([self.itens[0].pk], titulo=self.origem.titulo, ano=self.origem.ano)
        self.assertEqual(resposta.status_code, 400, resposta.data)
        self.assertIn('titulo', resposta.data)
        self.client.force_authenticate(self.aluno)
        resposta = self.criar()
        self.assertEqual(resposta.status_code, 403, resposta.data)

    def test_copia_de_vigente_durante_oferta_publicada_com_disciplina_ofertada(self):
        Matriz.objects.filter(pk=self.origem.pk).update(status='VIGENTE')
        oferta = Oferta.objects.create(
            id_curso=self.curso, id_criador=self.coordenador, semestre_letivo='2026.2', status='PUBLICADA',
        )
        ItemOferta.objects.create(id_oferta=oferta, id_disciplina=self.itens[0].id_disciplina)
        self.conferir_copia(self.criar([self.itens[0].pk]), self.itens[:1])
        self.assertEqual(ItemOferta.objects.count(), 1)
        self.assertEqual(self.detalhe(self.origem)['status'], 'VIGENTE')

    def test_rejeita_origem_com_ciclo_e_relacao_externa(self):
        ciclo = PreRequisito.objects.create(id_item_dependente=self.itens[0], id_item_requisito=self.itens[2])
        self.assertIsNotNone(self.detalhe(self.origem)['motivo_copia'])
        self.assertEqual(self.criar([self.itens[2].pk]).status_code, 409)
        ciclo.delete()
        item = MatrizDisciplina.objects.create(
            id_matriz=self.outra, id_disciplina=self.itens[0].id_disciplina,
            semestre=2, creditos=4, horas=60, tipo='OBRIGATORIA',
        )
        PreRequisito.objects.create(id_item_dependente=item, id_item_requisito=self.itens[0])
        self.assertIsNotNone(self.detalhe(self.origem)['motivo_copia'])
        self.assertEqual(self.criar([self.itens[0].pk]).status_code, 409)
        self.assertFalse(Matriz.objects.filter(titulo='Nova matriz').exists())

    def test_rejeita_revisao_anterior_a_uma_alteracao_curricular(self):
        Matriz.objects.filter(pk=self.origem.pk).update(status='RASCUNHO')
        revisao = self.detalhe(self.origem)['revisao_curriculo']
        url = f'{self.base}{self.origem.pk}/disciplinas/{self.itens[0].pk}/'
        alteracao = self.client.patch(url, {'creditos': 8}, format='json')
        self.assertEqual(alteracao.status_code, 200, alteracao.data)
        resposta = self.criar([self.itens[2].pk], revisao_curriculo=revisao)
        self.assertEqual(resposta.status_code, 409, resposta.data)
        self.assertIn('Consulte a matriz novamente', str(resposta.data['detail']))
        self.assertFalse(Matriz.objects.filter(titulo='Nova matriz').exists())

    def test_reverte_matriz_e_itens_se_a_gravacao_de_requisitos_falhar(self):
        with patch.object(PreRequisito.objects, 'bulk_create', side_effect=IntegrityError('Falha simulada')):
            with self.assertRaises(IntegrityError):
                self.criar([self.itens[2].pk])
        self.assertFalse(Matriz.objects.filter(titulo='Nova matriz').exists())
        self.assertEqual(MatrizDisciplina.objects.count(), len(self.itens))
        self.assertEqual(PreRequisito.objects.count(), 2)

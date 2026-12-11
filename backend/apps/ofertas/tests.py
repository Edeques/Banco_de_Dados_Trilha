"""US-05/11/12: executar somente em banco de teste isolado."""
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from threading import Barrier
from unittest import skipUnless

from django.db import close_old_connections, connection, connections
from django.test import SimpleTestCase, TransactionTestCase
from django.utils import timezone
from rest_framework.test import APITestCase

from apps.cursos.models import Curso
from apps.disciplinas.models import Disciplina
from apps.matrizes.models import Matriz, MatrizDisciplina, PreRequisito
from apps.usuarios.models import Aluno, Coordenador, Usuario

from . import gestao
from .models import Encontro, ItemOferta, Oferta
from .serializers import DadosOfertaSerializer, EncontroSerializer


ROTA = '/api/v1/ofertas/'
PROGRESSO = '/api/v1/me/progresso/'


def coordenador(curso, email):
    u = Usuario.objects.create_user(email, 'Coordenação', id_curso=curso)
    Coordenador.objects.create(id_usuario=u)
    return u


def aluno(curso, matriz, email):
    u = Usuario.objects.create_user(email, 'Aluno', id_curso=curso)
    Aluno.objects.create(id_usuario=u, id_matriz_ativa=matriz)
    return u


def item(matriz, disciplina, tipo='OBRIGATORIA', semestre=1):
    return MatrizDisciplina.objects.create(id_matriz=matriz, id_disciplina=disciplina, tipo=tipo,
                                           semestre=semestre, creditos=4, horas=60)


def encontro(dia=1, inicio='07:30', fim='09:10'):
    return {'dia_semana': dia, 'horario_inicio': inicio, 'horario_fim': fim}


def prazo():
    return (timezone.localdate() + timedelta(days=3)).isoformat()


class RegrasOfertaTest(SimpleTestCase):
    def test_data_civil_encerra_no_inicio_do_dia_seguinte_em_fortaleza(self):
        from datetime import date
        limite = gestao.limite_data(date(2027, 1, 20))
        self.assertEqual(limite.isoformat(), '2027-01-21T00:00:00-03:00')
        self.assertEqual(gestao.dia_final(limite), '2027-01-20')

    def test_valida_semestre_dias_horarios_e_campos_estranhos(self):
        for dados in ({'semestre_letivo': '2027.3'}, {'semestre_letivo': '0000.1'},
                      {'semestre_letivo': '2027.1', 'id_curso': 10}, {'semestre_letivo': '2027.1', 'status': 'PUBLICADA'}):
            self.assertFalse(DadosOfertaSerializer(data=dados).is_valid())
        for dados in (encontro(7), encontro(inicio='07:30', fim='07:30'),
                      encontro(inicio='08:00', fim='10:00'), encontro(inicio='07:30:02', fim='09:10')):
            self.assertFalse(EncontroSerializer(data=dados).is_valid())
        self.assertTrue(EncontroSerializer(data=encontro(6)).is_valid())
        self.assertFalse(DadosOfertaSerializer(data={'disciplinas': [{'encontros': []}]}, partial=True).is_valid())
        self.assertFalse(DadosOfertaSerializer(data={'disciplinas': [{'id_disciplina': 1, 'encontros': [{}]}]}, partial=True).is_valid())


class OfertasAPITest(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.curso = Curso.objects.create(codigo='OF1', nome='Computação')
        cls.outro = Curso.objects.create(codigo='OF2', nome='Outro curso')
        cls.coord = coordenador(cls.curso, 'coord-oferta@example.invalid')
        cls.coord2 = coordenador(cls.curso, 'coord2-oferta@example.invalid')
        cls.coord_outro = coordenador(cls.outro, 'coord-outro-oferta@example.invalid')
        cls.matriz = Matriz.objects.create(id_curso=cls.curso, titulo='Atual', ano=2026, status='VIGENTE')
        cls.matriz2 = Matriz.objects.create(id_curso=cls.curso, titulo='Outra', ano=2027, status='VIGENTE')
        cls.matriz_rascunho = Matriz.objects.create(id_curso=cls.curso, titulo='Em preparação', ano=2028, status='RASCUNHO')
        cls.matriz_arquivada = Matriz.objects.create(id_curso=cls.curso, titulo='Antiga', ano=2015, status='ARQUIVADA')
        cls.aluno = aluno(cls.curso, cls.matriz, 'aluno-oferta@example.invalid')
        cls.aluno2 = aluno(cls.curso, cls.matriz2, 'aluno2-oferta@example.invalid')
        cls.base = Disciplina.objects.create(id_curso=cls.curso, codigo='ALG', nome='Algoritmos')
        cls.opt = Disciplina.objects.create(id_curso=cls.curso, codigo='OPT', nome='Optativa')
        cls.exclusiva = Disciplina.objects.create(id_curso=cls.curso, codigo='EXC', nome='Outra matriz')
        cls.somente_rascunho = Disciplina.objects.create(id_curso=cls.curso, codigo='RASC', nome='Somente rascunho')
        cls.somente_arquivada = Disciplina.objects.create(id_curso=cls.curso, codigo='ARQ', nome='Somente arquivada')
        cls.externa = Disciplina.objects.create(id_curso=cls.outro, codigo='ALG', nome='Externa')
        cls.item_base = item(cls.matriz, cls.base)
        cls.item_opt = item(cls.matriz, cls.opt, 'OPTATIVA', 2)
        cls.item_base2 = item(cls.matriz2, cls.base)
        cls.item_exclusivo = item(cls.matriz2, cls.exclusiva)
        item(cls.matriz_rascunho, cls.somente_rascunho)
        item(cls.matriz_arquivada, cls.somente_arquivada)
        PreRequisito.objects.create(id_item_dependente=cls.item_opt, id_item_requisito=cls.item_base)

    def setUp(self):
        self.client.force_authenticate(self.coord)

    def dados(self, disciplinas=None, **extras):
        return {'semestre_letivo': '2027.1', 'data_encerramento': prazo(), 'disciplinas': disciplinas if disciplinas is not None else [
            {'id_disciplina': self.base.pk, 'encontros': [encontro()]},
        ], **extras}

    def criar(self, dados=None):
        r = self.client.post(ROTA, dados or self.dados(), format='json')
        self.assertEqual(r.status_code, 201, r.data)
        return r.data

    def publicar(self, o, esperado=200):
        r = self.client.post(f'{ROTA}{o["id_oferta"]}/publicacao/', {'revisao': o['revisao']}, format='json')
        self.assertEqual(r.status_code, esperado, r.data)
        return r.data

    def test_catalogo_e_oferta_aceitam_apenas_disciplinas_de_matrizes_vigentes(self):
        catalogo = self.client.get(ROTA + 'catalogo/')
        self.assertEqual(catalogo.status_code, 200, catalogo.data)
        self.assertEqual({m['id_matriz'] for m in catalogo.data['matrizes']}, {self.matriz.pk, self.matriz2.pk})
        ids_catalogo = {d['id_disciplina'] for d in catalogo.data['disciplinas']}
        self.assertEqual(ids_catalogo, {self.base.pk, self.opt.pk, self.exclusiva.pk})
        associacao = next(d for d in catalogo.data['disciplinas'] if d['id_disciplina'] == self.base.pk)
        self.assertEqual(set(associacao['ids_matrizes']), {self.matriz.pk, self.matriz2.pk})
        self.assertEqual(
            {(m['id_matriz'], m['titulo'], m['tipo']) for m in associacao['matrizes_vigentes']},
            {(self.matriz.pk, 'Atual', 'OBRIGATORIA'), (self.matriz2.pk, 'Outra', 'OBRIGATORIA')},
        )
        optativa = next(d for d in catalogo.data['disciplinas'] if d['id_disciplina'] == self.opt.pk)
        self.assertEqual(optativa['matrizes_vigentes'], [
            {'id_matriz': self.matriz.pk, 'titulo': 'Atual', 'tipo': 'OPTATIVA'},
        ])
        for disciplina in (self.somente_rascunho, self.somente_arquivada):
            resposta = self.client.post(ROTA, self.dados([{
                'id_disciplina': disciplina.pk, 'encontros': [encontro()],
            }]), format='json')
            self.assertEqual(resposta.status_code, 400, resposta.data)
        oferta = self.criar()
        self.assertEqual(self.client.post(
            f'{ROTA}{oferta["id_oferta"]}/disciplinas/',
            {'id_disciplina': self.somente_rascunho.pk}, format='json',
        ).status_code, 400)

    def test_rascunho_sem_encontros_e_exclusao_fisica(self):
        o = self.criar(self.dados([{'id_disciplina': self.base.pk}]))
        self.assertEqual(o['status'], 'RASCUNHO')
        self.publicar(o, 400)
        id_oferta = o['id_oferta']
        r = self.client.post(f'{ROTA}{id_oferta}/disciplinas/{o["disciplinas"][0]["id_item_oferta"]}/encontros/', encontro(), format='json')
        self.assertEqual(r.status_code, 201, r.data)
        r = self.client.delete(f'{ROTA}{id_oferta}/')
        self.assertEqual(r.status_code, 204)
        self.assertFalse(Oferta.objects.filter(pk=id_oferta).exists())
        self.assertFalse(ItemOferta.objects.filter(id_oferta_id=id_oferta).exists())
        self.assertFalse(Encontro.objects.exists())
        self.assertTrue(Disciplina.objects.filter(pk=self.base.pk).exists())

    def test_publicacao_unica_rascunhos_concorrentes_e_historico(self):
        primeira, segunda = self.criar(), self.criar()
        primeira = self.publicar(primeira)
        self.assertIsNotNone(primeira['data_publicacao'])
        self.publicar(segunda, 409)
        terceira = self.criar()
        self.assertEqual(terceira['status'], 'RASCUNHO')
        rota = f'{ROTA}{primeira["id_oferta"]}/'
        self.assertEqual(self.client.delete(rota).status_code, 409)
        self.assertEqual(self.client.patch(rota, {'semestre_letivo': '2027.2'}, format='json').status_code, 409)
        self.assertEqual(self.client.patch(rota, {'disciplinas': []}, format='json').status_code, 400)
        self.assertEqual(self.client.get(rota).data['disciplinas'], primeira['disciplinas'])
        cancelada = self.client.post(rota + 'cancelamento/', {}, format='json')
        self.assertEqual(cancelada.status_code, 200)
        self.assertEqual(cancelada.data['status'], 'CANCELADA')
        self.assertEqual(cancelada.data['disciplinas'], primeira['disciplinas'])
        self.assertEqual(self.client.delete(rota).status_code, 409)
        self.publicar(segunda)

    def test_isolamento_por_curso_matriz_optativa_e_bloqueio_academico(self):
        o = self.criar(self.dados([{'id_disciplina': d.pk, 'encontros': [encontro()]}
            for d in (self.base, self.opt, self.exclusiva)]))
        self.client.force_authenticate(self.aluno)
        self.assertEqual(self.client.get(ROTA).data['resultados'], [])
        self.assertEqual(self.client.get(f'{ROTA}{o["id_oferta"]}/').status_code, 404)
        self.assertEqual(self.client.post(ROTA, self.dados(), format='json').status_code, 403)
        self.assertEqual(self.client.get(ROTA + 'catalogo/').status_code, 403)
        self.client.force_authenticate(self.coord_outro)
        self.assertEqual(self.client.get(f'{ROTA}{o["id_oferta"]}/').status_code, 404)
        outra = self.criar(self.dados([{'id_disciplina': self.externa.pk, 'encontros': [encontro()]}]))
        self.publicar(outra)
        self.client.force_authenticate(self.coord)
        self.publicar(o)
        for conta, matriz, ids in ((self.aluno, self.matriz, {self.item_base.pk}),
                                  (self.aluno2, self.matriz2, {self.item_base2.pk, self.item_exclusivo.pk})):
            self.client.force_authenticate(conta)
            lista = self.client.get(ROTA).data['resultados']
            self.assertEqual(len(lista), 1)
            self.assertEqual(lista[0]['id_matriz_ativa'], matriz.pk)
            self.assertEqual({d['id_item_matriz'] for d in lista[0]['disciplinas']}, ids)
            self.assertNotIn('revisao', lista[0])
            self.assertTrue(all(d['encontros'] for d in lista[0]['disciplinas']))
            self.assertTrue(all(d['situacao'] == 'A_CURSAR' and d['requisitos_atendidos'] for d in lista[0]['disciplinas']))
            visao = self.client.get(PROGRESSO).data
            self.assertTrue(visao['bloqueado_por_oferta'])
            self.assertEqual({d['id_item_matriz'] for d in visao['disciplinas'] if d['ofertada']}, ids)
        self.client.force_authenticate(self.aluno)
        lista = self.client.get(ROTA).data['resultados'][0]['disciplinas']
        self.assertNotIn(self.item_opt.pk, {d['id_item_matriz'] for d in lista})
        visao = self.client.get(PROGRESSO).data
        optativa_progresso = next(d for d in visao['disciplinas'] if d['id_item_matriz'] == self.item_opt.pk)
        self.assertFalse(optativa_progresso['requisitos_atendidos'])
        self.assertTrue(optativa_progresso['ofertada'])
        self.assertEqual(self.client.patch(f'{PROGRESSO}disciplinas/{self.item_base.pk}/', {'situacao': 'CURSADA'}, format='json').status_code, 409)
        self.assertEqual(self.client.patch(f'{PROGRESSO}optativas/{self.item_opt.pk}/', {'optativa_selecionada': True}, format='json').status_code, 200)

    def test_edicao_atomica_rejeita_disciplina_externa_duplicatas_e_revisao_antiga(self):
        o = self.criar()
        rota = f'{ROTA}{o["id_oferta"]}/'
        for disciplinas in ([{'id_disciplina': self.externa.pk}], [{'id_disciplina': self.base.pk}] * 2,
                            [{'id_disciplina': self.base.pk, 'encontros': [encontro(), encontro()]}]):
            r = self.client.patch(rota, {'disciplinas': disciplinas, 'semestre_letivo': '2027.2'}, format='json')
            self.assertEqual(r.status_code, 400, r.data)
            self.assertEqual(self.client.get(rota).data, o)
        editada = self.client.patch(rota, {'revisao': o['revisao'], 'data_encerramento': prazo(),
            'disciplinas': [{'id_disciplina': self.base.pk, 'encontros': [encontro(), encontro(3, '13:20', '15:00')]}]}, format='json')
        self.assertEqual(editada.status_code, 200, editada.data)
        self.assertEqual(editada.data['disciplinas'][0]['id_item_oferta'], o['disciplinas'][0]['id_item_oferta'])
        self.assertNotEqual(editada.data['revisao'], o['revisao'])
        self.assertEqual(self.client.patch(rota, {'revisao': o['revisao'], 'semestre_letivo': '2027.2'}, format='json').status_code, 409)
        publicada = self.publicar(editada.data)
        id_item = publicada['disciplinas'][0]['id_item_oferta']
        for e in publicada['disciplinas'][0]['encontros'][:-1]:
            self.assertEqual(self.client.delete(f'{rota}disciplinas/{id_item}/encontros/{e["id_encontro"]}/').status_code, 204)
        ultimo = publicada['disciplinas'][0]['encontros'][-1]['id_encontro']
        self.assertEqual(self.client.delete(f'{rota}disciplinas/{id_item}/encontros/{ultimo}/').status_code, 400)
        self.assertTrue(Encontro.objects.filter(pk=ultimo).exists())

    def test_encerramento_automatico_e_liberacao_do_curso(self):
        primeira, segunda = self.criar(), self.criar()
        publicada = self.publicar(primeira)
        Oferta.objects.filter(pk=publicada['id_oferta']).update(data_encerramento=timezone.now() - timedelta(seconds=1))
        self.client.force_authenticate(self.aluno)
        self.assertEqual(self.client.get(ROTA).data['resultados'], [])
        self.assertEqual(Oferta.objects.get(pk=publicada['id_oferta']).status, 'ENCERRADA')
        self.assertFalse(self.client.get(PROGRESSO).data['bloqueado_por_oferta'])
        self.assertEqual(self.client.patch(f'{PROGRESSO}disciplinas/{self.item_base.pk}/', {'situacao': 'CURSADA'}, format='json').status_code, 200)
        self.client.force_authenticate(self.coord)
        self.publicar(segunda)


@skipUnless(connection.vendor == 'postgresql', 'Concorrência precisa de PostgreSQL isolado.')
class PublicacaoConcorrenteTest(TransactionTestCase):
    def test_duas_publicacoes_no_mesmo_curso_tem_apenas_um_sucesso(self):
        curso = Curso.objects.create(codigo='CONCOF', nome='Concorrência')
        contas = [coordenador(curso, f'coord{i}@example.invalid') for i in range(2)]
        disciplina = Disciplina.objects.create(id_curso=curso, codigo='ALG', nome='Algoritmos')
        ofertas = []
        for conta in contas:
            o = Oferta.objects.create(id_curso=curso, id_criador_id=conta.pk, semestre_letivo='2027.1',
                                      data_encerramento=timezone.now() + timedelta(days=2))
            i = ItemOferta.objects.create(id_oferta=o, id_disciplina=disciplina)
            Encontro.objects.create(id_item_oferta=i, dia_semana=1, horario_inicio='07:30', horario_fim='09:10')
            ofertas.append(o.pk)
        barreira = Barrier(2, timeout=15)

        def publicar(indice):
            close_old_connections()
            try:
                usuario = Usuario.objects.get(pk=contas[indice].pk)
                barreira.wait()
                gestao.mudar_situacao(usuario, ofertas[indice], 'publicacao')
                return 200
            except gestao.ConflitoOferta:
                return 409
            finally:
                connections.close_all()

        with ThreadPoolExecutor(max_workers=2) as pool:
            self.assertEqual(sorted(pool.map(publicar, range(2))), [200, 409])
        self.assertEqual(Oferta.objects.filter(id_curso=curso, status='PUBLICADA').count(), 1)

from datetime import timedelta
from importlib import import_module
from unittest.mock import MagicMock

from django.test import SimpleTestCase
from django.utils import timezone
from rest_framework.test import APITestCase

from apps.cursos.models import Curso
from apps.disciplinas.models import Disciplina
from apps.ofertas.models import ItemOferta, Oferta
from apps.planejamentos.models import ItemPlanejamento, Planejamento, SemestrePlanejamento
from apps.progresso.models import Progresso
from apps.usuarios.models import Aluno, Coordenador, Usuario

from .gestao import Curriculo, _validar_curriculo
from .models import Matriz, MatrizDisciplina, PreRequisito


class RegrasCurricularesTest(SimpleTestCase):
    def test_ordem_estrita_valida_relacoes_e_impede_ciclos(self):
        matriz = Matriz(id_curso_id=1, titulo='Currículo', ano=2026)
        disciplina = Disciplina(id_disciplina=1, id_curso_id=1, codigo='P01', nome='Primeira')
        itens = [
            MatrizDisciplina(
                id_item_matriz=semestre, id_disciplina=disciplina, semestre=semestre,
                tipo='OBRIGATORIA', creditos=4, horas=60,
            )
            for semestre in (1, 2, 3)
        ]
        relacoes = [(2, 1), (3, 2)]
        self.assertIsNone(_validar_curriculo(matriz, Curriculo(itens, relacoes)))
        self.assertIsNotNone(_validar_curriculo(matriz, Curriculo(itens, relacoes + [(1, 3)])))
        self.assertIsNotNone(_validar_curriculo(matriz, Curriculo(itens, relacoes + [(3, 99)])))

    def test_pre_verificacao_da_migracao_aborta_com_identificacao_do_conflito(self):
        migracao = import_module('apps.matrizes.migrations.0003_remover_versao')
        apps = MagicMock()
        editor = MagicMock()
        editor.connection.vendor = 'postgresql'
        editor.connection.alias = 'teste'
        objetos = apps.get_model.return_value.objects
        consulta = objetos.using.return_value
        for metodo in ('values', 'annotate', 'filter', 'order_by'):
            getattr(consulta, metodo).return_value = consulta
        consulta.__getitem__.return_value = [{'id_curso_id': 7, 'titulo': 'Currículo', 'ano': 2026}]

        with self.assertRaisesRegex(RuntimeError, 'curso 7.*2026'):
            migracao.verificar_duplicidades(apps, editor)
        objetos.using.assert_called_once_with('teste')
        consulta.values.assert_called_once_with('id_curso_id', 'titulo', 'ano')
        consulta.filter.assert_called_once_with(total__gt=1)
        editor.execute.assert_called_once_with('LOCK TABLE matriz IN ACCESS EXCLUSIVE MODE')


class GestaoMatrizesTest(APITestCase):
    base = '/api/v1/matrizes/gestao/'

    @classmethod
    def setUpTestData(cls):
        cls.curso = Curso.objects.create(codigo='US03', nome='Primeiro curso')
        cls.outro_curso = Curso.objects.create(codigo='US03-B', nome='Segundo curso')
        cls.usuario = Usuario.objects.create_user('coord03@example.invalid', 'Coord', id_curso=cls.curso)
        cls.coordenador = Coordenador.objects.create(id_usuario=cls.usuario)
        outro = Usuario.objects.create_user('outro03@example.invalid', 'Outro', id_curso=cls.outro_curso)
        cls.outro_coordenador = Coordenador.objects.create(id_usuario=outro)
        cls.rascunho = Matriz.objects.create(id_curso=cls.curso, titulo='Nova', ano=2026)
        cls.vigente = Matriz.objects.create(id_curso=cls.curso, titulo='Atual', ano=2025, status='VIGENTE')
        cls.alheia = Matriz.objects.create(id_curso=cls.outro_curso, titulo='Externa', ano=2025)
        cls.usuario_aluno = Usuario.objects.create_user('aluno03@example.invalid', 'Aluno', id_curso=cls.curso)
        cls.aluno = Aluno.objects.create(id_usuario=cls.usuario_aluno, id_matriz_ativa=cls.vigente)
        cls.catalogo = Disciplina.objects.create(
            id_curso=cls.curso, codigo='LEG01', nome='Nome original', ementa='Ementa original',
        )
        cls.item_vigente = MatrizDisciplina.objects.create(
            id_matriz=cls.vigente, id_disciplina=cls.catalogo, semestre=1, tipo='OBRIGATORIA',
            creditos=4, horas=60,
        )

    def setUp(self):
        self.client.default_format = 'json'
        self.client.force_authenticate(self.usuario)

    def rota(self, matriz, sufixo=''):
        return f'{self.base}{matriz.pk}/{sufixo}'

    def publicar(self, curso=None, coordenador=None, **dados):
        return Oferta.objects.create(
            id_curso=curso or self.curso, id_criador=coordenador or self.coordenador,
            semestre_letivo='2026.2', status='PUBLICADA', **dados,
        )

    def adicionar(self, matriz, codigo, **dados):
        return self.client.post(self.rota(matriz, 'disciplinas/'), {
            'codigo': codigo, 'nome': 'Disciplina nova', 'semestre': 1, 'tipo': 'OBRIGATORIA',
            'creditos': 4, 'horas': 60, **dados,
        })

    def item(self, matriz, disciplina):
        return self.rota(matriz, f'disciplinas/{disciplina["id_item_matriz"]}/')

    def test_autorizacao_isolamento_e_contratos_de_consulta(self):
        self.client.force_authenticate(None)
        self.assertEqual(self.client.get(self.base).status_code, 401)
        publico = self.client.get(f'/api/v1/matrizes/?id_curso={self.curso.pk}')
        self.assertEqual([d['id_matriz'] for d in publico.data['resultados']], [self.vigente.pk])
        self.assertNotIn('versao', publico.data['resultados'][0])
        self.client.force_authenticate(self.usuario_aluno)
        self.assertEqual(self.client.get(self.base).status_code, 403)
        self.assertEqual(self.client.get(self.rota(self.vigente)).status_code, 403)
        self.client.force_authenticate(self.usuario)
        for resposta in [
            self.client.get(self.rota(self.alheia)),
            self.client.patch(self.rota(self.alheia), {'ano': 2027}),
            self.client.post(self.rota(self.alheia, 'vigencia/')),
            self.client.delete(self.rota(self.alheia)),
            self.adicionar(self.alheia, 'NOV01'),
            self.client.delete(self.rota(self.rascunho, f'disciplinas/{self.item_vigente.pk}/')),
        ]:
            self.assertEqual(resposta.status_code, 404, resposta.data)
        self.assertCountEqual(
            [d['id_matriz'] for d in self.client.get(self.base).data['resultados']],
            [self.rascunho.pk, self.vigente.pk],
        )
        self.assertEqual(self.client.get(self.rota(self.vigente)).data['qtd_alunos'], 1)
        Disciplina.objects.create(id_curso=self.outro_curso, codigo='SEGREDO', nome='Outro catálogo')
        self.assertIsNone(self.client.get(f'{self.base}catalogo/?codigo=SEGREDO').data['disciplina'])

    def test_rascunhos_editaveis_durante_publicacao_com_disciplina_ofertada(self):
        oferta = self.publicar()
        ItemOferta.objects.create(id_oferta=oferta, id_disciplina=self.catalogo)
        criacao = self.client.post(self.base, {
            'titulo': 'Nova durante oferta', 'ano': 2026,
            'id_curso': self.outro_curso.pk, 'id_matriz': self.alheia.pk, 'status': 'VIGENTE',
        })
        self.assertEqual(criacao.status_code, 201)
        self.assertEqual(criacao.data['status'], 'RASCUNHO')
        self.assertEqual(criacao.data['id_curso'], self.curso.pk)
        self.assertNotEqual(criacao.data['id_matriz'], self.alheia.pk)
        self.assertEqual(self.client.patch(self.rota(self.rascunho), {'ano': 2027}).status_code, 200)
        associacao = self.adicionar(
            self.rascunho, ' leg 01 ', ementa='Seria ignorada', id_disciplina_reaproveitada=self.catalogo.pk,
        )
        self.assertEqual(associacao.status_code, 201)
        item = associacao.data['disciplinas'][0]
        self.assertEqual(item['id_disciplina'], self.catalogo.pk)
        self.assertEqual(item['nome'], self.catalogo.nome)
        self.assertEqual(item['ementa'], self.catalogo.ementa)
        self.assertTrue(item['campos_gerais_bloqueados'])
        self.assertEqual(self.client.patch(self.item(self.rascunho, item), {'creditos': 6}).status_code, 200)
        self.assertEqual(self.client.delete(self.item(self.rascunho, item)).status_code, 200)
        self.assertTrue(Disciplina.objects.filter(pk=self.catalogo.pk).exists())
        self.assertTrue(ItemOferta.objects.filter(id_oferta=oferta).exists())

    def test_publicacao_bloqueia_vigencia_e_operacoes_em_vigentes(self):
        self.adicionar(self.rascunho, 'NOV01')
        self.publicar()
        for resposta in [
            self.client.post(self.rota(self.rascunho, 'vigencia/')),
            self.client.patch(self.rota(self.vigente), {'ano': 2027}),
            self.client.patch(self.rota(self.vigente, f'disciplinas/{self.item_vigente.pk}/'), {'horas': 75}),
            self.client.delete(self.rota(self.vigente, f'disciplinas/{self.item_vigente.pk}/')),
            self.client.post(self.rota(self.vigente, 'arquivamento/')),
            self.client.delete(self.rota(self.vigente)),
        ]:
            self.assertEqual(resposta.status_code, 409, resposta.data)
        self.vigente.refresh_from_db()
        self.assertEqual(self.vigente.status, 'VIGENTE')

    def test_ofertas_em_outro_curso_ou_fora_do_periodo_nao_bloqueiam(self):
        self.publicar(self.outro_curso, self.outro_coordenador)
        oferta = self.publicar(data_encerramento=timezone.now() - timedelta(minutes=1))
        for status in ('RASCUNHO', 'CANCELADA', 'ENCERRADA'):
            Oferta.objects.create(
                id_curso=self.curso, id_criador=self.coordenador, semestre_letivo='2026.1', status=status,
            )
        self.adicionar(self.rascunho, 'NOV01')
        self.assertEqual(self.client.post(self.rota(self.rascunho, 'vigencia/')).status_code, 200)
        self.assertEqual(self.client.patch(self.rota(self.vigente), {'titulo': 'Atualizada'}).status_code, 200)
        oferta.refresh_from_db()
        self.assertEqual(oferta.status, 'PUBLICADA')

    def test_unicidade_da_matriz_por_curso_nome_e_ano(self):
        mesmos_dados = {'titulo': self.rascunho.titulo, 'ano': self.rascunho.ano}
        self.assertEqual(self.client.post(self.base, mesmos_dados).status_code, 400)
        self.assertEqual(self.client.post(self.base, {**mesmos_dados, 'ano': 2027}).status_code, 201)
        self.client.force_authenticate(self.outro_coordenador.id_usuario)
        self.assertEqual(self.client.post(self.base, mesmos_dados).status_code, 201)

    def test_normalizacao_reaproveitamento_e_protecao_do_catalogo_compartilhado(self):
        resposta = self.adicionar(self.rascunho, ' L eG01 ', id_disciplina_reaproveitada=self.catalogo.pk)
        self.assertEqual(resposta.status_code, 201)
        campo = resposta.data['disciplinas'][0]
        self.assertEqual(self.adicionar(self.rascunho, 'leg01').status_code, 400)
        self.assertEqual(Disciplina.objects.filter(id_curso=self.curso).count(), 1)
        self.assertEqual(self.client.patch(self.item(self.rascunho, campo), {'nome': 'Alterado'}).status_code, 409)
        self.assertEqual(self.client.patch(self.item(self.rascunho, campo), {'ementa': 'Alterada'}).status_code, 409)
        self.assertEqual(self.client.patch(self.item(self.rascunho, campo), {'codigo': 'COD02'}).status_code, 400)
        self.catalogo.refresh_from_db()
        self.assertEqual(self.catalogo.nome, 'Nome original')
        self.assertEqual(self.catalogo.ementa, 'Ementa original')
        outra = self.adicionar(self.rascunho, ' nov 02 ')
        nova = next(d for d in outra.data['disciplinas'] if d['codigo'] == 'NOV02')
        edicao = self.client.patch(self.item(self.rascunho, nova), {'nome': 'Nome editado', 'ementa': 'Nova ementa'})
        self.assertEqual(edicao.status_code, 200)
        persistida = Disciplina.objects.get(pk=nova['id_disciplina'])
        self.assertEqual((persistida.nome, persistida.ementa, persistida.codigo), ('Nome editado', 'Nova ementa', 'NOV02'))

    def test_protecao_de_nome_por_oferta_sem_outra_associacao(self):
        resposta = self.adicionar(self.rascunho, 'NOV01')
        item = resposta.data['disciplinas'][0]
        ItemOferta.objects.create(id_oferta=self.publicar(), id_disciplina_id=item['id_disciplina'])
        resposta = self.client.patch(self.item(self.rascunho, item), {'nome': 'Não pode alterar'})
        self.assertEqual(resposta.status_code, 409)
        self.assertEqual(self.client.patch(self.item(self.rascunho, item), {'horas': 80}).status_code, 200)

    def test_codigo_cadastrado_entre_consulta_e_gravacao_exige_confirmacao(self):
        self.assertIsNone(self.client.get(f'{self.base}catalogo/?codigo=NOV01').data['disciplina'])
        outra_matriz = Matriz.objects.create(id_curso=self.curso, titulo='Outro rascunho', ano=2026)
        criacao = self.adicionar(outra_matriz, 'NOV01')
        self.assertEqual(criacao.status_code, 201)
        disciplina = criacao.data['disciplinas'][0]

        conflito = self.adicionar(self.rascunho, 'NOV01', nome='Nome alternativo')
        self.assertEqual(conflito.status_code, 409)
        self.assertIn('confirme o reaproveitamento', conflito.data['detail'])
        self.assertFalse(MatrizDisciplina.objects.filter(id_matriz=self.rascunho).exists())
        self.assertEqual(Disciplina.objects.filter(id_curso=self.curso, codigo='NOV01').count(), 1)

        associacao = self.adicionar(
            self.rascunho, 'NOV01', nome='Nome alternativo',
            id_disciplina_reaproveitada=disciplina['id_disciplina'],
        )
        self.assertEqual(associacao.status_code, 201)
        item = associacao.data['disciplinas'][0]
        self.assertEqual((item['id_disciplina'], item['nome']), (disciplina['id_disciplina'], disciplina['nome']))

    def test_confirmacao_de_outro_codigo_ou_curso_nao_cria_ou_reaproveita(self):
        outra = Disciplina.objects.create(id_curso=self.outro_curso, codigo='LEG01', nome='Outro catálogo')
        for codigo, confirmado in [('NOV01', self.catalogo.pk), ('LEG01', outra.pk)]:
            with self.subTest(codigo=codigo):
                self.assertEqual(self.adicionar(
                    self.rascunho, codigo, id_disciplina_reaproveitada=confirmado,
                ).status_code, 409)
        self.assertFalse(Disciplina.objects.filter(codigo='NOV01').exists())
        self.assertFalse(MatrizDisciplina.objects.filter(id_matriz=self.rascunho).exists())

    def test_pre_requisitos_validam_ambos_os_lados_e_revertem_escrita(self):
        primeiro = self.adicionar(self.rascunho, 'NOV01').data['disciplinas'][0]
        pk = primeiro['id_item_matriz']
        for requisitos in ([pk, pk], [self.item_vigente.pk], [2147483647]):
            self.assertEqual(self.adicionar(
                self.rascunho, 'NOV02', semestre=2, pre_requisitos=requisitos,
            ).status_code, 400)
        self.assertEqual(self.adicionar(self.rascunho, 'NOV02', pre_requisitos=[pk]).status_code, 400)
        self.assertFalse(Disciplina.objects.filter(codigo='NOV02').exists())
        segundo = self.adicionar(
            self.rascunho, 'NOV02', semestre=2, pre_requisitos=[pk], min_creditos=10,
        ).data['disciplinas'][1]
        self.assertEqual(segundo['pre_requisitos'], [pk])
        self.assertEqual(segundo['min_creditos'], 10)
        self.assertEqual(self.client.patch(self.item(self.rascunho, primeiro), {'semestre': 2}).status_code, 400)
        self.assertEqual(self.client.patch(self.item(self.rascunho, segundo), {'semestre': 1}).status_code, 400)
        self.assertEqual(self.client.patch(
            self.item(self.rascunho, segundo), {'pre_requisitos': [segundo['id_item_matriz']]},
        ).status_code, 400)
        self.assertEqual(self.client.delete(self.item(self.rascunho, primeiro)).status_code, 409)
        self.assertEqual(PreRequisito.objects.count(), 1)

    def test_regras_de_vigencia_e_revalidacao_posterior(self):
        rota = self.rota(self.rascunho, 'vigencia/')
        self.assertEqual(self.client.patch(self.rota(self.rascunho), {'qtd_optativas_necessarias': 1}).status_code, 200)
        self.assertEqual(self.client.post(rota).status_code, 409)
        optativa = self.adicionar(self.rascunho, 'OP01', tipo='OPTATIVA').data['disciplinas'][0]
        self.assertEqual(self.client.post(rota).status_code, 409)
        self.client.patch(self.rota(self.rascunho), {'qtd_optativas_necessarias': 2})
        self.adicionar(self.rascunho, 'OB01', semestre=2)
        self.assertEqual(self.client.post(rota).status_code, 409)
        self.client.patch(self.rota(self.rascunho), {'qtd_optativas_necessarias': 1})
        invalido = PreRequisito.objects.create(
            id_item_dependente_id=optativa['id_item_matriz'], id_item_requisito=self.item_vigente,
        )
        self.assertEqual(self.client.post(rota).status_code, 409)
        invalido.delete()
        self.assertEqual(self.client.post(rota).status_code, 200)
        self.assertEqual(self.client.post(rota).status_code, 409)
        self.assertEqual(self.client.patch(self.rota(self.rascunho), {'qtd_optativas_necessarias': 2}).status_code, 400)
        self.assertEqual(self.client.patch(
            self.item(self.rascunho, optativa), {'tipo': 'OBRIGATORIA'},
        ).status_code, 400)
        self.assertEqual(self.client.delete(self.item(self.rascunho, optativa)).status_code, 409)

    def test_exclusao_sem_vinculos_preserva_catalogo_e_remove_associacoes(self):
        a = self.adicionar(self.rascunho, 'P01').data['disciplinas'][0]
        self.adicionar(self.rascunho, 'P02', semestre=2, pre_requisitos=[a['id_item_matriz']])
        self.assertEqual(self.client.delete(self.rota(self.rascunho)).status_code, 204)
        self.assertFalse(Matriz.objects.filter(pk=self.rascunho.pk).exists())
        self.assertFalse(MatrizDisciplina.objects.filter(id_matriz=self.rascunho).exists())
        self.assertEqual(PreRequisito.objects.count(), 0)
        self.assertTrue(Disciplina.objects.filter(codigo='P01').exists())

    def test_historico_de_ofertas_impede_exclusao_e_permite_arquivamento_explicito(self):
        oferta = self.publicar()
        oferta.status = 'ENCERRADA'
        oferta.save(update_fields=['status'])
        ItemOferta.objects.create(id_oferta=oferta, id_disciplina=self.catalogo)
        item = self.adicionar(self.rascunho, 'LEG01', id_disciplina_reaproveitada=self.catalogo.pk).data['disciplinas'][0]
        self.assertEqual(self.client.post(self.rota(self.rascunho, 'vigencia/')).status_code, 200)
        self.assertEqual(self.client.delete(self.item(self.rascunho, item)).status_code, 409)
        resposta = self.client.delete(self.rota(self.rascunho))
        self.assertEqual(resposta.status_code, 409)
        self.assertEqual(resposta.data['codigo'], 'matriz_protegida')
        self.rascunho.refresh_from_db()
        self.assertEqual(self.rascunho.status, 'VIGENTE')
        self.assertEqual(self.client.post(self.rota(self.rascunho, 'arquivamento/')).status_code, 200)
        detalhe = self.client.get(self.rota(self.rascunho)).data
        self.assertEqual(detalhe['status'], 'ARQUIVADA')
        self.assertTrue(detalhe['vinculos']['ofertas'])
        self.assertIsNotNone(detalhe['acoes']['arquivar'])
        self.assertEqual(self.client.delete(self.rota(self.rascunho)).status_code, 409)
        self.assertEqual(self.client.patch(self.rota(self.rascunho), {'ano': 2028}).status_code, 409)
        self.assertEqual(self.adicionar(self.rascunho, 'NOV01').status_code, 409)

    def test_edicao_curricular_preserva_planejamento_progresso_e_acesso_arquivado(self):
        plano = Planejamento.objects.create(id_aluno=self.aluno, id_matriz=self.vigente, nome='Meu plano')
        semestre = SemestrePlanejamento.objects.create(id_planejamento=plano, nome='Primeiro', ordem=1)
        item = ItemPlanejamento.objects.create(
            id_semestre_planejamento=semestre, id_item_matriz=self.item_vigente, ordem=1,
        )
        progresso = Progresso.objects.create(id_aluno=self.aluno, id_item_matriz=self.item_vigente, situacao='CURSADA')
        rota = self.rota(self.vigente, f'disciplinas/{self.item_vigente.pk}/')
        self.assertEqual(self.client.patch(rota, {'creditos': 6, 'horas': 90}).status_code, 200)
        self.item_vigente.refresh_from_db()
        self.assertEqual((self.item_vigente.id_disciplina_id, self.item_vigente.creditos, self.item_vigente.horas),
                         (self.catalogo.pk, 6, 90))
        self.assertEqual(self.client.delete(rota).status_code, 409)
        self.assertEqual(self.client.delete(self.rota(self.vigente)).status_code, 409)
        links = self.client.get(self.rota(self.vigente)).data['vinculos']
        self.assertTrue(all(links[campo] for campo in ('alunos', 'planejamentos', 'progresso')))
        self.assertEqual(self.client.post(self.rota(self.vigente, 'arquivamento/')).status_code, 200)
        item.refresh_from_db()
        progresso.refresh_from_db()
        plano.refresh_from_db()
        self.assertEqual((item.id_item_matriz_id, progresso.id_item_matriz_id, plano.id_matriz_id),
                         (self.item_vigente.pk, self.item_vigente.pk, self.vigente.pk))
        self.client.force_authenticate(self.usuario_aluno)
        catalogo = self.client.get(f'/api/v1/matrizes/{self.vigente.pk}/disciplinas/')
        self.assertEqual(catalogo.status_code, 200)
        self.assertEqual(catalogo.data['resultados'][0]['creditos'], 6)

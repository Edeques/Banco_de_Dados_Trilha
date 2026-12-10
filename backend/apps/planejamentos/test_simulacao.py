
from types import SimpleNamespace

from django.test import SimpleTestCase

from .simulacao import simular_planejamento


class SimulacaoPlanejamentoTest(SimpleTestCase):

    def setUp(self):
        self.itens = [
            self.criar_disciplina(1, 6),
            self.criar_disciplina(2, 4),
            self.criar_disciplina(3, 6),
            self.criar_disciplina(4, 4),
            self.criar_disciplina(5, 6),
            self.criar_disciplina(
                6, 4, tipo='OPTATIVA', min_creditos=20
            ),
            self.criar_disciplina(7, 4, tipo='OPTATIVA'),
            self.criar_disciplina(8, 4, tipo='OPTATIVA'),
        ]

        self.requisitos = {
            3: [1],
            5: [3],
        }

    @staticmethod
    def criar_disciplina(
        pk,
        creditos,
        tipo='OBRIGATORIA',
        min_creditos=0,
    ):
        return SimpleNamespace(
            pk=pk,
            creditos=creditos,
            horas=creditos * 17,
            tipo=tipo,
            min_creditos=min_creditos,
        )

    @staticmethod
    def criar_semestre(ordem, *disciplinas):
        return {
            'id_semestre_planejamento': ordem,
            'ordem': ordem,
            'disciplinas': [
                {
                    'id_item_planejamento': pk,
                    'id_item_matriz': pk,
                }
                for pk in disciplinas
            ],
        }

    def simular(self, semestres, cursadas=None):
        return simular_planejamento(
            itens=self.itens,
            requisitos=self.requisitos,
            cursadas_reais=(
                cursadas if cursadas is not None else set()
            ),
            semestres=semestres,
            meta_optativas=3,
        )

    def obter_disciplina(self, resultado, id_item):
        for semestre in resultado['semestres']:
            for disciplina in semestre['disciplinas']:
                if disciplina['id_item_matriz'] == id_item:
                    return disciplina

        self.fail('Disciplina nao encontrada na simulacao.')

    # CT-01
    def test_planejamento_vazio(self):
        resultado = self.simular([])

        self.assertEqual(resultado['creditos_projetados'], 0)
        self.assertEqual(resultado['novos_creditos_projetados'], 0)
        self.assertFalse(resultado['possui_pendencias'])
        self.assertFalse(resultado['curriculo_concluido'])
        self.assertIsNone(resultado['semestre_conclusao'])
        self.assertEqual(resultado['semestres'], [])

    # CT-02
    def test_disciplina_sem_pre_requisitos(self):
        resultado = self.simular([
            self.criar_semestre(1, 1),
        ])

        disciplina = self.obter_disciplina(resultado, 1)

        self.assertTrue(disciplina['requisitos_atendidos'])
        self.assertEqual(disciplina['avisos'], [])
        self.assertEqual(resultado['creditos_projetados'], 6)

    # CT-03
    def test_pre_requisito_ja_cursado(self):
        resultado = self.simular(
            [self.criar_semestre(1, 3)],
            cursadas={1},
        )

        disciplina = self.obter_disciplina(resultado, 3)

        self.assertTrue(disciplina['requisitos_atendidos'])
        self.assertEqual(resultado['creditos_reais_concluidos'], 6)
        self.assertEqual(resultado['creditos_projetados'], 12)

    # CT-04
    def test_pre_requisito_em_semestre_anterior(self):
        resultado = self.simular([
            self.criar_semestre(1, 1),
            self.criar_semestre(2, 3),
            self.criar_semestre(3, 5),
        ])

        self.assertFalse(resultado['possui_pendencias'])
        self.assertEqual(resultado['creditos_projetados'], 18)

        disciplina = self.obter_disciplina(resultado, 5)
        self.assertTrue(disciplina['requisitos_atendidos'])

    # CT-05
    def test_pre_requisito_no_mesmo_semestre(self):
        for ordem in [(1, 3), (3, 1)]:
            with self.subTest(ordem=ordem):
                resultado = self.simular([
                    self.criar_semestre(1, *ordem),
                ])

                disciplina = self.obter_disciplina(resultado, 3)

                self.assertFalse(
                    disciplina['requisitos_atendidos']
                )
                self.assertEqual(
                    disciplina['pre_requisitos_pendentes'], [1]
                )
                self.assertEqual(
                    resultado['creditos_projetados'], 6
                )
                self.assertEqual(
                    disciplina['avisos'][0]['codigo'],
                    'PRE_REQUISITOS_PENDENTES',
                )

    # CT-06
    def test_pre_requisito_em_semestre_posterior(self):
        resultado = self.simular([
            self.criar_semestre(1, 3),
            self.criar_semestre(2, 1),
        ])

        disciplina = self.obter_disciplina(resultado, 3)

        self.assertFalse(disciplina['requisitos_atendidos'])
        self.assertEqual(
            disciplina['pre_requisitos_pendentes'], [1]
        )
        self.assertEqual(resultado['creditos_projetados'], 6)

    # CT-07
    def test_pre_requisito_ausente(self):
        resultado = self.simular([
            self.criar_semestre(1, 3),
        ])

        disciplina = self.obter_disciplina(resultado, 3)

        self.assertFalse(disciplina['requisitos_atendidos'])
        self.assertEqual(
            disciplina['pre_requisitos_pendentes'], [1]
        )
        self.assertEqual(resultado['creditos_projetados'], 0)

    # CT-08
    def test_creditos_minimos_atingidos(self):
        resultado = self.simular([
            self.criar_semestre(1, 1, 2),
            self.criar_semestre(2, 3, 4),
            self.criar_semestre(3, 6),
        ])

        disciplina = self.obter_disciplina(resultado, 6)

        self.assertTrue(disciplina['requisitos_atendidos'])
        self.assertEqual(disciplina['creditos_disponiveis'], 20)
        self.assertEqual(disciplina['deficit_creditos'], 0)
        self.assertEqual(resultado['creditos_projetados'], 24)

    # CT-09
    def test_creditos_minimos_insuficientes(self):
        resultado = self.simular([
            self.criar_semestre(1, 1, 2),
            self.criar_semestre(2, 3, 4, 6),
        ])

        disciplina = self.obter_disciplina(resultado, 6)

        self.assertFalse(disciplina['requisitos_atendidos'])
        self.assertEqual(disciplina['creditos_disponiveis'], 10)
        self.assertEqual(disciplina['deficit_creditos'], 10)
        self.assertEqual(resultado['creditos_projetados'], 20)

        self.assertEqual(
            disciplina['avisos'][0]['codigo'],
            'CREDITOS_INSUFICIENTES',
        )

    # CT-10
    def test_disciplina_ja_cursada_sem_duplicar_creditos(self):
        resultado = self.simular(
            [self.criar_semestre(1, 1, 3)],
            cursadas={1},
        )

        disciplina = self.obter_disciplina(resultado, 1)

        self.assertTrue(disciplina['ja_cursada'])
        self.assertTrue(disciplina['requisitos_atendidos'])
        self.assertEqual(resultado['creditos_reais_concluidos'], 6)
        self.assertEqual(resultado['creditos_projetados'], 12)
        self.assertEqual(resultado['novos_creditos_projetados'], 6)

    # CT-11
    def test_pendencias_na_cadeia_de_dependencias(self):
        resultado = self.simular([
            self.criar_semestre(1, 3),
            self.criar_semestre(2, 5),
        ])

        self.assertEqual(
            resultado['quantidade_disciplinas_com_pendencias'], 2
        )
        self.assertEqual(resultado['creditos_projetados'], 0)

        disciplina = self.obter_disciplina(resultado, 5)

        self.assertEqual(
            disciplina['pre_requisitos_pendentes'], [3]
        )

    # CT-12
    def test_projecao_de_conclusao_do_curriculo(self):
        resultado = self.simular([
            self.criar_semestre(1, 1, 2),
            self.criar_semestre(2, 3, 4),
            self.criar_semestre(3, 5, 6),
            self.criar_semestre(4, 7, 8),
            self.criar_semestre(5),
        ])

        self.assertTrue(resultado['curriculo_concluido'])
        self.assertEqual(resultado['semestre_conclusao'], 4)
        self.assertEqual(resultado['percentual_projetado'], 100)
        self.assertEqual(resultado['creditos_projetados'], 38)
        self.assertEqual(resultado['horas_projetadas'], 646)
        self.assertEqual(resultado['obrigatorias_pendentes'], [])
        self.assertEqual(resultado['optativas_faltantes'], 0)

    # CT-13
    def test_meta_de_optativas_nao_atingida(self):
        resultado = self.simular([
            self.criar_semestre(1, 1, 2),
            self.criar_semestre(2, 3, 4),
            self.criar_semestre(3, 5, 6),
        ])

        self.assertFalse(resultado['curriculo_concluido'])
        self.assertIsNone(resultado['semestre_conclusao'])
        self.assertEqual(resultado['obrigatorias_pendentes'], [])
        self.assertEqual(resultado['optativas_faltantes'], 2)
        self.assertEqual(resultado['creditos_projetados'], 30)
        self.assertEqual(resultado['percentual_projetado'], 75)

    # CT-14
    def test_curriculo_previamente_concluido(self):
        resultado = self.simular(
            [],
            cursadas=set(range(1, 9)),
        )

        self.assertTrue(resultado['curriculo_concluido'])
        self.assertEqual(resultado['semestre_conclusao'], 0)
        self.assertEqual(resultado['creditos_reais_concluidos'], 38)
        self.assertEqual(resultado['novos_creditos_projetados'], 0)

    # CT-15
    def test_semestres_avaliados_em_ordem_cronologica(self):
        resultado = self.simular([
            self.criar_semestre(3, 5),
            self.criar_semestre(1, 1),
            self.criar_semestre(2, 3),
        ])

        self.assertEqual(
            [s['ordem'] for s in resultado['semestres']],
            [1, 2, 3],
        )
        self.assertFalse(resultado['possui_pendencias'])
        self.assertEqual(resultado['creditos_projetados'], 18)

    # CT-16
    def test_simulacao_nao_modifica_progresso_real(self):
        cursadas_reais = {1}

        resultado = self.simular(
            [
                self.criar_semestre(1, 3),
                self.criar_semestre(2, 5),
            ],
            cursadas=cursadas_reais,
        )

        self.assertEqual(cursadas_reais, {1})
        self.assertEqual(resultado['creditos_reais_concluidos'], 6)
        self.assertEqual(resultado['creditos_projetados'], 18)
        self.assertEqual(resultado['novos_creditos_projetados'], 12)

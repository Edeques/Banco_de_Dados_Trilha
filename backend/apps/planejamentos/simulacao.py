
from collections import defaultdict

from apps.matrizes.models import (
    Matriz,
    MatrizDisciplina,
    PreRequisito,
)

from apps.progresso.regras_academicas import (
    avaliar_requisitos,
    resumir_progresso,
    total_creditos_concluidos,
)


def simular_planejamento(
    itens,
    requisitos,
    semestres,
    meta_optativas,
):
    """
    Avalia um planejamento acadêmico sem alterar o progresso real.

    Cada semestre considera somente disciplinas previstas
    em semestres anteriores do próprio planejamento.

    O progresso do Fluxograma não interfere nesta simulação.
    Disciplinas com requisitos pendentes permanecem no plano,
    mas não geram novas conclusões projetadas.
    """

    itens = list(itens)
    por_id = {item.pk: item for item in itens}

    # A simulação começa sem conclusões externas ao planejamento.
    concluidas = set()

    resumo_inicial = resumir_progresso(
        itens,
        concluidas,
        set(),
        meta_optativas,
    )

    # Zero significa que o currículo já está concluído.
    # None significa que ainda não há previsão de conclusão.
    semestre_conclusao = (
        0 if resumo_inicial['curriculo_concluido'] else None
    )

    resultados_semestres = []
    quantidade_pendencias = 0

    for semestre in sorted(
        semestres,
        key=lambda registro: registro['ordem'],
    ):
        concluidas_inicio = set(concluidas)

        creditos_inicio = total_creditos_concluidos(
            itens,
            concluidas_inicio,
        )

        novas_conclusoes = set()
        resultados_disciplinas = []

        for disciplina in semestre['disciplinas']:
            id_item = disciplina['id_item_matriz']
            item = por_id[id_item]

            avaliacao = avaliar_requisitos(
                item,
                sorted(requisitos.get(id_item, [])),
                concluidas_inicio,
                creditos_inicio,
            )

            requisitos_atendidos = avaliacao.atendidos

            avisos = []

            if avaliacao.pendentes:
                avisos.append({
                    'codigo': 'PRE_REQUISITOS_PENDENTES',
                    'mensagem': (
                        'Existem pré-requisitos não '
                        'concluídos antes deste semestre.'
                    ),
                })

            if avaliacao.deficit:
                avisos.append({
                    'codigo': 'CREDITOS_INSUFICIENTES',
                    'mensagem': (
                        f'Mínimo de {avaliacao.minimo} '
                        'créditos concluídos. '
                        f'Disponíveis: '
                        f'{avaliacao.creditos_disponiveis}.'
                    ),
                })

            if requisitos_atendidos:
                novas_conclusoes.add(id_item)
            else:
                quantidade_pendencias += 1

            resultados_disciplinas.append({
                'id_item_planejamento': (
                    disciplina['id_item_planejamento']
                ),
                'id_item_matriz': id_item,
                'requisitos_atendidos': requisitos_atendidos,
                'pre_requisitos_pendentes': avaliacao.pendentes,
                'min_creditos': avaliacao.minimo,
                'creditos_disponiveis': (
                    avaliacao.creditos_disponiveis
                ),
                'deficit_creditos': avaliacao.deficit,
                'avisos': avisos,
            })

        # As aprovações projetadas somente ficam disponíveis
        # depois da avaliação de todas as disciplinas.
        concluidas.update(novas_conclusoes)

        resumo_semestre = resumir_progresso(
            itens,
            concluidas,
            set(),
            meta_optativas,
        )

        if (
            semestre_conclusao is None
            and resumo_semestre['curriculo_concluido']
        ):
            semestre_conclusao = semestre['ordem']

        resultados_semestres.append({
            'id_semestre_planejamento': (
                semestre['id_semestre_planejamento']
            ),
            'ordem': semestre['ordem'],
            'creditos_disponiveis_no_inicio': creditos_inicio,
            'creditos_projetados_ao_final': (
                resumo_semestre['creditos_concluidos']
            ),
            'novos_creditos_projetados': (
                resumo_semestre['creditos_concluidos']
                - creditos_inicio
            ),
            'curriculo_concluido': (
                resumo_semestre['curriculo_concluido']
            ),
            'possui_pendencias': any(
                not disciplina['requisitos_atendidos']
                for disciplina in resultados_disciplinas
            ),
            'disciplinas': resultados_disciplinas,
        })

    resumo_final = resumir_progresso(
        itens,
        concluidas,
        set(),
        meta_optativas,
    )

    obrigatorias_pendentes = [
        item.pk
        for item in itens
        if item.tipo != 'OPTATIVA'
        and item.pk not in concluidas
    ]

    optativas_faltantes = max(
        0,
        meta_optativas - resumo_final['optativas_concluidas'],
    )

    return {
        'creditos_projetados': resumo_final['creditos_concluidos'],
        'novos_creditos_projetados': resumo_final['creditos_concluidos'],
        'horas_projetadas': resumo_final['horas_cumpridas'],
        'percentual_projetado': resumo_final['percentual'],
        'possui_pendencias': quantidade_pendencias > 0,
        'quantidade_disciplinas_com_pendencias': (
            quantidade_pendencias
        ),
        'curriculo_concluido': resumo_final['curriculo_concluido'],
        'semestre_conclusao': semestre_conclusao,
        'obrigatorias_pendentes': obrigatorias_pendentes,
        'optativas_faltantes': optativas_faltantes,
        'semestres': resultados_semestres,
    }


def obter_simulacao_planejamento(planejamento):
    """
    Recupera os dados necessários e executa a simulação.

    Deve receber um planejamento previamente autorizado
    pelos serviços de planejamento.
    """

    id_matriz = planejamento.id_matriz_id

    meta_optativas = Matriz.objects.values_list(
        'qtd_optativas_necessarias',
        flat=True,
    ).get(pk=id_matriz)

    itens = list(
        MatrizDisciplina.objects.filter(
            id_matriz_id=id_matriz,
        ).order_by('pk')
    )

    requisitos = defaultdict(list)

    relacoes = PreRequisito.objects.filter(
        id_item_dependente__id_matriz_id=id_matriz,
    ).order_by(
        'id_item_requisito_id',
    ).values_list(
        'id_item_dependente_id',
        'id_item_requisito_id',
    )

    for dependente, requisito in relacoes:
        requisitos[dependente].append(requisito)

    semestres = []

    # Reutiliza os relacionamentos carregados antecipadamente
    # por obter_detalhe_planejamento().
    for semestre in planejamento.semestreplanejamento_set.all():
        disciplinas = []

        for item in semestre.itemplanejamento_set.all():
            disciplinas.append({
                'id_item_planejamento': item.pk,
                'id_item_matriz': item.id_item_matriz_id,
            })

        semestres.append({
            'id_semestre_planejamento': semestre.pk,
            'ordem': semestre.ordem,
            'disciplinas': disciplinas,
        })

    return simular_planejamento(
        itens=itens,
        requisitos=requisitos,
        semestres=semestres,
        meta_optativas=meta_optativas,
    )

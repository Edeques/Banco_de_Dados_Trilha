from dataclasses import dataclass

from .models import Situacao


def total_creditos_concluidos(itens, cursadas):
    return sum(item.creditos for item in itens if item.pk in cursadas)


@dataclass(frozen=True)
class Requisitos:
    pendentes: list[int]
    creditos_disponiveis: int
    minimo: int

    @property
    def deficit(self):
        return max(0, self.minimo - self.creditos_disponiveis)

    @property
    def atendidos(self):
        return not self.pendentes and self.deficit == 0


def avaliar_requisitos(item, requisitos, cursadas, creditos_concluidos):
    return Requisitos(
        pendentes=[pk for pk in requisitos if pk == item.pk or pk not in cursadas],
        creditos_disponiveis=creditos_concluidos - (item.creditos if item.pk in cursadas else 0),
        minimo=item.min_creditos,
    )


def impedimento_transicao(item, nova, itens, requisitos, situacoes):
    antiga = situacoes[item.pk]
    if antiga == nova:
        return None

    cursadas = {pk for pk, situacao in situacoes.items() if situacao == Situacao.CURSADA}
    creditos = total_creditos_concluidos(itens, cursadas)
    avaliacao = avaliar_requisitos(item, requisitos[item.pk], cursadas, creditos)
    if nova != Situacao.A_CURSAR and not avaliacao.atendidos:
        motivos = []
        if avaliacao.pendentes:
            motivos.append('Conclua os pré-requisitos pendentes.')
        if avaliacao.deficit:
            motivos.append(
                f'Mínimo de {avaliacao.minimo} créditos concluídos. '
                f'Você possui {avaliacao.creditos_disponiveis} sem contar esta disciplina.'
            )
        return ' '.join(motivos)

    if antiga != Situacao.CURSADA:
        return None

    cursadas_sem_item = cursadas - {item.pk}
    for outra in itens:
        if outra.pk == item.pk or situacoes[outra.pk] == Situacao.A_CURSAR:
            continue
        relacoes = requisitos[outra.pk]
        if item.pk in relacoes:
            return f'{outra.id_disciplina.nome} depende desta disciplina. Revise a dependente primeiro.'
        antes = avaliar_requisitos(outra, relacoes, cursadas, creditos)
        depois = avaliar_requisitos(outra, relacoes, cursadas_sem_item, creditos - item.creditos)
        if depois.deficit > antes.deficit:
            return f'A redução de créditos afeta {outra.id_disciplina.nome}. Revise essa disciplina primeiro.'
    return None


def resumir_progresso(itens, cursadas, selecionadas, meta):
    obrigatorias = [item for item in itens if item.tipo != 'OPTATIVA']
    optativas = [item for item in itens if item.tipo == 'OPTATIVA']
    obrigatorias_feitas = sum(item.pk in cursadas for item in obrigatorias)
    optativas_feitas = sum(item.pk in cursadas for item in optativas)
    exigidas = len(obrigatorias) + meta
    cumpridas = obrigatorias_feitas + min(meta, optativas_feitas)
    return {
        'percentual': cumpridas * 100 // exigidas if exigidas else 100,
        'curriculo_concluido': cumpridas == exigidas,
        'creditos_concluidos': total_creditos_concluidos(itens, cursadas),
        'horas_cumpridas': sum(item.horas for item in itens if item.pk in cursadas),
        'obrigatorias_concluidas': obrigatorias_feitas,
        'obrigatorias_total': len(obrigatorias),
        'optativas_concluidas': optativas_feitas,
        'optativas_selecionadas': sum(item.pk in selecionadas for item in optativas),
        'optativas_necessarias': meta,
    }

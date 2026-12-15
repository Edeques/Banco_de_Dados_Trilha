from django.db import transaction
from django.db.models import F, Max, Prefetch
from django.shortcuts import get_object_or_404
from django.core.exceptions import ValidationError

from .excecoes import (
    ConflitoSemestre,
    ConflitoItemPlanejamento
)

from apps.matrizes.models import Matriz, MatrizDisciplina
from apps.usuarios.models import Aluno

from .models import (
    Planejamento,
    SemestrePlanejamento,
    ItemPlanejamento
)


def listar_planejamentos(usuario):
    return Planejamento.objects.filter(
        id_aluno_id=usuario.pk,
        id_matriz__id_curso_id=usuario.id_curso_id,
        id_matriz_id=F('id_aluno__id_matriz_ativa_id'),
    ).order_by(
        '-atualizado_em',
        '-id_planejamento'
    )


def _bloquear_aluno(usuario):
    return get_object_or_404(
        Aluno.objects.select_for_update().only('id_matriz_ativa'),
        pk=usuario.pk,
    )


def obter_planejamento(usuario, id_planejamento, bloquear=False):
    if bloquear:
        # Sincroniza com a troca de matriz antes de validar e bloquear o plano.
        _bloquear_aluno(usuario)

    planejamentos = listar_planejamentos(usuario)
    if bloquear:
        planejamentos = planejamentos.select_for_update(of=('self',))
    return get_object_or_404(
        planejamentos,
        pk=id_planejamento
    )


def obter_detalhe_planejamento(usuario, id_planejamento):
    itens = ItemPlanejamento.objects.order_by('ordem', 'id_item_planejamento')

    semestres = (
        SemestrePlanejamento.objects
        .order_by('ordem')
        .prefetch_related(
            Prefetch(
                'itemplanejamento_set',
                queryset=itens
            )
        )
    )

    planejamentos = listar_planejamentos(
        usuario
    ).prefetch_related(
        Prefetch(
            'semestreplanejamento_set',
            queryset=semestres
        )
    )

    return get_object_or_404(
        planejamentos,
        pk=id_planejamento
    )


@transaction.atomic
def criar_planejamento(usuario, nome, id_matriz):

    aluno = _bloquear_aluno(usuario)

    if id_matriz != aluno.id_matriz_ativa_id:

        raise ValidationError({
            'id_matriz': (
                'Só é possível criar planejamentos '
                'na sua matriz curricular ativa. '
                'Atualize a página e tente novamente.'
            )
        })

    matriz = get_object_or_404(
        Matriz.objects.select_for_update(),
        pk=aluno.id_matriz_ativa_id,
        id_curso_id=usuario.id_curso_id
    )

    if matriz.status != 'VIGENTE':

        raise ValidationError({
            'id_matriz': (
                'Sua matriz curricular ativa precisa '
                'estar vigente para criar planejamentos.'
            )
        })

    return Planejamento.objects.create(
        id_aluno_id=usuario.pk,
        id_matriz=matriz,
        nome=nome
    )


@transaction.atomic
def editar_planejamento(usuario, id_planejamento, nome):
    planejamento = obter_planejamento(
        usuario,
        id_planejamento,
        bloquear=True
    )

    planejamento.nome = nome

    planejamento.save(
        update_fields=[
            'nome',
            'atualizado_em'
        ]
    )

    return planejamento


@transaction.atomic
def excluir_planejamento(usuario, id_planejamento):
    planejamento = obter_planejamento(
        usuario,
        id_planejamento,
        bloquear=True
    )

    planejamento.delete()



def obter_semestre(
    planejamento,
    id_semestre_planejamento
):
    return get_object_or_404(
        SemestrePlanejamento.objects.filter(
            id_planejamento=planejamento
        ),
        pk=id_semestre_planejamento
    )



def _verificar_ordem_disponivel(
    planejamento,
    ordem,
    semestre=None
):
    semestres = SemestrePlanejamento.objects.filter(
        id_planejamento=planejamento,
        ordem=ordem
    )

    if semestre is not None:
        semestres = semestres.exclude(
            pk=semestre.pk
        )

    if semestres.exists():
        raise ConflitoSemestre(
            'Já existe um semestre com essa ordem '
            'neste planejamento.'
        )



def _atualizar_data_planejamento(planejamento):
    planejamento.save(
        update_fields=['atualizado_em']
    )



@transaction.atomic
def criar_semestre(usuario, id_planejamento, nome, ordem):
    planejamento = obter_planejamento(
        usuario,
        id_planejamento,
        bloquear=True
    )

    _verificar_ordem_disponivel(
        planejamento,
        ordem
    )

    semestre = SemestrePlanejamento.objects.create(
        id_planejamento=planejamento,
        nome=nome,
        ordem=ordem
    )

    _atualizar_data_planejamento(planejamento)

    semestre.disciplinas_ordenadas = []
    return semestre



@transaction.atomic
def editar_semestre(
    usuario,
    id_planejamento,
    id_semestre_planejamento,
    nome=None,
    ordem=None
):
    planejamento = obter_planejamento(
        usuario,
        id_planejamento,
        bloquear=True
    )

    semestre = obter_semestre(
        planejamento,
        id_semestre_planejamento
    )

    campos_alterados = []

    if nome is not None and nome != semestre.nome:
        semestre.nome = nome

        campos_alterados.append('nome')

    if ordem is not None and ordem != semestre.ordem:
        _verificar_ordem_disponivel(
            planejamento,
            ordem,
            semestre=semestre
        )

        semestre.ordem = ordem

        campos_alterados.append('ordem')

    if campos_alterados:
        semestre.save(
            update_fields=campos_alterados
        )

        _atualizar_data_planejamento(
            planejamento
        )

    return semestre



@transaction.atomic
def excluir_semestre(
    usuario,
    id_planejamento,
    id_semestre_planejamento
):
    planejamento = obter_planejamento(
        usuario,
        id_planejamento,
        bloquear=True
    )

    semestre = obter_semestre(
        planejamento,
        id_semestre_planejamento
    )

    possui_disciplinas = ItemPlanejamento.objects.filter(
        id_semestre_planejamento=semestre
    ).exists()

    if possui_disciplinas:
        raise ConflitoSemestre(
            'Não é possível excluir um semestre '
            'que possui disciplinas.'
        )

    semestre.delete()

    # Atualizar em ordem crescente mantém cada posição de destino livre.
    restantes = SemestrePlanejamento.objects.filter(
        id_planejamento=planejamento,
    ).order_by('ordem')
    for nova_ordem, restante in enumerate(restantes, start=1):
        if restante.ordem == nova_ordem:
            continue

        campos = ['ordem']
        if restante.nome == f'Semestre {restante.ordem}':
            restante.nome = f'Semestre {nova_ordem}'
            campos.append('nome')
        restante.ordem = nova_ordem
        restante.save(update_fields=campos)

    _atualizar_data_planejamento(planejamento)


def _proxima_ordem_itens(id_semestre):

    resultado = ItemPlanejamento.objects.filter(
        id_semestre_planejamento_id=id_semestre
    ).aggregate(
        maior_ordem=Max('ordem')
    )

    maior_ordem = resultado['maior_ordem'] or 0

    return maior_ordem + 1



def _compactar_ordens_itens(id_semestre):

    itens = list(
        ItemPlanejamento.objects
        .filter(
            id_semestre_planejamento_id=id_semestre
        )
        .order_by(
            'ordem',
            'id_item_planejamento'
        )
    )

    for nova_ordem, item in enumerate(
        itens,
        start=1
    ):

        if item.ordem != nova_ordem:

            item.ordem = nova_ordem

            item.save(
                update_fields=['ordem']
            )



def listar_itens_planejamento(
    usuario,
    id_planejamento
):
    planejamento = obter_planejamento(
        usuario,
        id_planejamento
    )

    return ItemPlanejamento.objects.filter(
        id_semestre_planejamento__id_planejamento=planejamento
    ).order_by(
        'id_semestre_planejamento__ordem',
        'ordem',
        'id_item_planejamento'
    )



def obter_item_planejamento(
    planejamento,
    id_item_planejamento
):
    return get_object_or_404(
        ItemPlanejamento.objects.filter(
            id_semestre_planejamento__id_planejamento=planejamento
        ),
        pk=id_item_planejamento
    )



def _verificar_item_disponivel(
    planejamento,
    item_matriz
):
    existe = ItemPlanejamento.objects.filter(
        id_semestre_planejamento__id_planejamento=planejamento,
        id_item_matriz=item_matriz
    ).exists()

    if existe:
        raise ConflitoItemPlanejamento(
            'Esta disciplina já está presente '
            'neste planejamento.'
        )



@transaction.atomic
def adicionar_item_planejamento(
    usuario,
    id_planejamento,
    id_semestre_planejamento,
    id_item_matriz
):
    planejamento = obter_planejamento(
        usuario,
        id_planejamento,
        bloquear=True
    )

    semestre = obter_semestre(
        planejamento,
        id_semestre_planejamento
    )

    item_matriz = get_object_or_404(
        MatrizDisciplina.objects.select_for_update(of=('self',), no_key=True).filter(
            id_matriz_id=planejamento.id_matriz_id,
            id_disciplina__id_curso_id=usuario.id_curso_id
        ),
        pk=id_item_matriz
    )

    _verificar_item_disponivel(
        planejamento,
        item_matriz
    )

    item = ItemPlanejamento.objects.create(
        id_semestre_planejamento=semestre,
        id_item_matriz=item_matriz,
        ordem=_proxima_ordem_itens(semestre.pk)
    )

    _atualizar_data_planejamento(
        planejamento
    )

    return item



@transaction.atomic
def movimentar_item_planejamento(
    usuario,
    id_planejamento,
    id_item_planejamento,
    id_semestre_planejamento
):
    planejamento = obter_planejamento(
        usuario,
        id_planejamento,
        bloquear=True
    )

    item = obter_item_planejamento(
        planejamento,
        id_item_planejamento
    )

    semestre_destino = obter_semestre(
        planejamento,
        id_semestre_planejamento
    )

    if (
        item.id_semestre_planejamento_id
        == semestre_destino.pk
    ):
        return item

    id_semestre_origem = (
        item.id_semestre_planejamento_id
    )

    nova_ordem = _proxima_ordem_itens(
        semestre_destino.pk
    )

    item.id_semestre_planejamento = semestre_destino
    item.ordem = nova_ordem

    item.save(
        update_fields=[
            'id_semestre_planejamento',
            'ordem'
        ]
    )

    _compactar_ordens_itens(
        id_semestre_origem
    )

    _atualizar_data_planejamento(
        planejamento
    )

    return item



@transaction.atomic
def excluir_item_planejamento(
    usuario,
    id_planejamento,
    id_item_planejamento
):
    planejamento = obter_planejamento(
        usuario,
        id_planejamento,
        bloquear=True
    )

    item = obter_item_planejamento(
        planejamento,
        id_item_planejamento
    )

    id_semestre = item.id_semestre_planejamento_id

    item.delete()

    _compactar_ordens_itens(
        id_semestre
    )

    _atualizar_data_planejamento(
        planejamento
    )



@transaction.atomic
def reordenar_itens_semestre(
    usuario,
    id_planejamento,
    id_semestre_planejamento,
    itens
):

    # Obter e bloquear o planejamento do aluno

    planejamento = obter_planejamento(usuario, id_planejamento, bloquear=True)


    # Verificar se o semestre pertence ao planejamento

    semestre = get_object_or_404(
        SemestrePlanejamento,
        pk=id_semestre_planejamento,
        id_planejamento=planejamento
    )


    # Recuperar as disciplinas atuais do semestre

    itens_atuais = list(
        ItemPlanejamento.objects
        .filter(
            id_semestre_planejamento=semestre
        )
        .order_by(
            'ordem',
            'id_item_planejamento'
        )
    )

    ids_atuais = [
        item.pk
        for item in itens_atuais
    ]


    # Verificar se a lista contém todos os itens,
    # sem incluir itens de outros semestres

    if (
        len(itens) != len(ids_atuais) or
        set(itens) != set(ids_atuais)
    ):

        raise ConflitoSemestre(
            'A lista informada não corresponde '
            'às disciplinas atuais do semestre.'
        )


    # Somente atualizar quando a ordem for diferente

    itens_ordenados = itens_atuais
    if itens != ids_atuais:

        itens_por_id = {
            item.pk: item
            for item in itens_atuais
        }


        # Fase 1 - Atribuir posições temporárias

        maior_ordem = max(
            item.ordem
            for item in itens_atuais
        )

        for indice, item in enumerate(
            itens_atuais,
            start=1
        ):

            item.ordem = maior_ordem + indice

        ItemPlanejamento.objects.bulk_update(
            itens_atuais,
            ['ordem']
        )


        # Fase 2 - Atribuir posições definitivas

        itens_ordenados = []

        for ordem, id_item in enumerate(
            itens,
            start=1
        ):

            item = itens_por_id[id_item]

            item.ordem = ordem

            itens_ordenados.append(item)

        ItemPlanejamento.objects.bulk_update(
            itens_ordenados,
            ['ordem']
        )


        # Atualizar a data do planejamento

        _atualizar_data_planejamento(
            planejamento
        )


    semestre.disciplinas_ordenadas = itens_ordenados
    return semestre

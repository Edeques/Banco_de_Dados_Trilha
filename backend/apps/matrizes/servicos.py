from django.db.models import Q
from django.shortcuts import get_object_or_404

from apps.usuarios.models import Aluno
from apps.progresso.models import Progresso
from apps.planejamentos.models import Planejamento

from .models import Matriz, MatrizDisciplina


def listar_matrizes_publicas(id_curso):
    return Matriz.objects.filter(
        id_curso_id=id_curso,
        status='VIGENTE'
    ).order_by('-ano', '-versao', 'titulo', 'id_matriz')


def listar_matrizes_usuario(usuario, papel):
    matrizes = Matriz.objects.filter(
        id_curso_id=usuario.id_curso_id
    )

    if papel == 'ALUNO':
        matrizes_ativas = Aluno.objects.filter(
            id_usuario=usuario
        ).values('id_matriz_ativa_id')

        matrizes_progresso = Progresso.objects.filter(
            id_aluno_id=usuario.pk
        ).values('id_item_matriz__id_matriz_id')

        matrizes_planejamentos = Planejamento.objects.filter(
            id_aluno_id=usuario.pk
        ).values('id_matriz_id')

        vinculos = (
            Q(pk__in=matrizes_ativas)
            | Q(pk__in=matrizes_progresso)
            | Q(pk__in=matrizes_planejamentos)
        )

        matrizes = matrizes.filter(
            Q(status='VIGENTE')
            | (Q(status='ARQUIVADA') & vinculos)
        )

    elif papel != 'COORDENADOR':
        return matrizes.none()

    return matrizes.order_by(
        '-ano',
        '-versao',
        'titulo',
        'id_matriz'
    )


def listar_disciplinas_matriz(
    usuario,
    papel,
    id_matriz
):

    matriz = get_object_or_404(
        listar_matrizes_usuario(usuario, papel),
        pk=id_matriz
    )

    return (
        MatrizDisciplina.objects
        .filter(
            id_matriz=matriz
        )
        .select_related(
            'id_disciplina'
        )
        .order_by(
            'semestre',
            'id_disciplina__nome',
            'id_item_matriz'
        )
    )
from django.db import transaction
from django.shortcuts import get_object_or_404
from rest_framework.exceptions import APIException, ValidationError

from apps.matrizes.models import Matriz
from apps.ofertas.servicos import OfertaPublicada, bloquear_curso, consultar_ofertas

from .models import Aluno


class VinculoDesatualizado(APIException):
    status_code = 409
    default_detail = {'matriz_ativa': 'Sua matriz ativa mudou. Consulte o perfil antes de trocar novamente.'}


def bloquear_aluno_do_curso(usuario):
    # A trava de curso estabiliza oferta e currículo. A trava do aluno
    # sincroniza a releitura do vínculo com a criação de planejamentos.
    bloquear_curso(usuario.id_curso_id)
    return get_object_or_404(
        Aluno.objects.select_related('id_matriz_ativa').select_for_update(of=('self',)),
        pk=usuario.pk,
        id_usuario__id_curso_id=usuario.id_curso_id,
        id_matriz_ativa__id_curso_id=usuario.id_curso_id,
    )


@transaction.atomic
def trocar_matriz_ativa(usuario, id_matriz_ativa, id_matriz_anterior):
    aluno = bloquear_aluno_do_curso(usuario)
    if aluno.id_matriz_ativa_id != id_matriz_anterior:
        raise VinculoDesatualizado()
    if consultar_ofertas(usuario.id_curso_id)[0].exists():
        raise OfertaPublicada({
            'id_matriz_ativa': 'A troca de matriz está bloqueada enquanto houver oferta publicada neste curso.',
        })
    matriz = Matriz.objects.filter(
        pk=id_matriz_ativa, id_curso_id=usuario.id_curso_id, status='VIGENTE'
    ).first()
    if matriz is None:
        raise ValidationError({'id_matriz_ativa': 'Escolha uma matriz vigente do seu curso.'})
    if matriz.pk != aluno.id_matriz_ativa_id:
        aluno.id_matriz_ativa = matriz
        aluno.save(update_fields=['id_matriz_ativa'])
    return aluno

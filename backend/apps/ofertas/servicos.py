from django.db import transaction
from django.db.models import Case, Q, Value, When
from django.utils import timezone
from rest_framework.exceptions import APIException

from apps.cursos.models import Curso

from .models import ItemOferta, Oferta, STATUS_OCUPAM_PERIODO


class OfertaPublicada(APIException):
    status_code = 409
    default_code = 'oferta_publicada'


def bloquear_curso(id_curso):
    """Serializa escritas acadêmicas e atualiza as ofertas sob a mesma trava."""
    Curso.objects.select_for_update(no_key=True).only('pk').get(pk=id_curso)
    agora = timezone.now()
    _transicoes_pendentes(id_curso, agora).update(status=Case(
        When(data_encerramento__lte=agora, then=Value('ENCERRADA')),
        default=Value('PUBLICADA'),
    ))
    return agora


def _transicoes_pendentes(id_curso, agora):
    return Oferta.objects.filter(id_curso_id=id_curso, status__in=STATUS_OCUPAM_PERIODO).filter(
        Q(data_encerramento__lte=agora) | Q(status='AGENDADA', data_publicacao__lte=agora)
    )


def sincronizar_ofertas(id_curso):
    """Aplica transições vencidas antes de atender a requisição do curso."""
    if _transicoes_pendentes(id_curso, timezone.now()).exists():
        with transaction.atomic():
            bloquear_curso(id_curso)


def consultar_ofertas(id_curso):
    ofertas = Oferta.objects.filter(id_curso_id=id_curso)
    publicadas = ofertas.filter(status='PUBLICADA').filter(
        Q(data_encerramento__isnull=True) | Q(data_encerramento__gt=timezone.now())
    )
    return publicadas, ItemOferta.objects.filter(id_oferta__in=ofertas)

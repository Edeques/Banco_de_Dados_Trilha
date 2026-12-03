from django.db.models import Q
from django.utils import timezone
from rest_framework.exceptions import APIException

from apps.cursos.models import Curso

from .models import ItemOferta, Oferta


class OfertaPublicada(APIException):
    status_code = 409
    default_code = 'oferta_publicada'


def bloquear_curso(id_curso):
    """Serializa escritas acadêmicas e futuras publicações do curso."""
    Curso.objects.select_for_update(no_key=True).only('pk').get(pk=id_curso)


def consultar_ofertas(id_curso):
    ofertas = Oferta.objects.filter(id_curso_id=id_curso)
    publicadas = ofertas.filter(status='PUBLICADA').filter(
        Q(data_encerramento__isnull=True) | Q(data_encerramento__gt=timezone.now())
    )
    return publicadas, ItemOferta.objects.filter(id_oferta__in=ofertas)

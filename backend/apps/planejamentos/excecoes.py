from rest_framework import status
from rest_framework.exceptions import APIException


class ConflitoSemestre(Exception):
    pass


class ConflitoItemPlanejamento(Exception):
    pass


class ConflitoPlanejamento(APIException):

    status_code = status.HTTP_409_CONFLICT

    default_detail = (
        'A operação é incompatível com o estado '
        'atual do planejamento.'
    )

    default_code = 'conflito_planejamento'
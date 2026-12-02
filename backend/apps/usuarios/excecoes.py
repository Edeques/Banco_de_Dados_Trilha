from rest_framework import status
from rest_framework.exceptions import APIException


class ConflitoEmail(APIException):

    status_code = status.HTTP_409_CONFLICT

    default_detail = {
        'email': 'Este e-mail já está cadastrado.'
    }

    default_code = 'email_duplicado'
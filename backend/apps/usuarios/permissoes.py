from django.core.exceptions import ValidationError

from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import IsAuthenticated

from .servicos import obter_papel


def obter_papel_autorizado(usuario):
    try:
        return obter_papel(usuario)

    except ValidationError:
        raise PermissionDenied(
            'O usuário possui uma especialização inválida.'
        )


def obter_papel_da_requisicao(request):
    if not hasattr(request, '_papel_trilha'):
        request._papel_trilha = obter_papel_autorizado(request.user)
    return request._papel_trilha


class UsuarioTrilhaAutenticado(IsAuthenticated):

    papeis_permitidos = ('ALUNO', 'COORDENADOR')

    message = 'Você não possui permissão para esta operação.'

    def has_permission(self, request, view):
        if not super().has_permission(request, view):
            return False

        if not request.user.is_active:
            return False

        papel = obter_papel_da_requisicao(request)

        return papel in self.papeis_permitidos


class SomenteAluno(UsuarioTrilhaAutenticado):

    papeis_permitidos = ('ALUNO',)

    message = 'Esta operação é exclusiva de alunos.'


class SomenteCoordenador(UsuarioTrilhaAutenticado):

    papeis_permitidos = ('COORDENADOR',)

    message = 'Esta operação é exclusiva de coordenadores.'

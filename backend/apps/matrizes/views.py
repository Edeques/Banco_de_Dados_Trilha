from django.shortcuts import get_object_or_404

from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import AllowAny
from rest_framework.exceptions import ValidationError, NotFound

from apps.cursos.models import Curso
from apps.usuarios.permissoes import (
    UsuarioTrilhaAutenticado,
    obter_papel_autorizado
)


from .serializers import (
    MatrizSerializer,
    FiltroMatrizSerializer,
    MatrizDisciplinaSerializer
)

from .servicos import (
    listar_matrizes_publicas,
    listar_matrizes_usuario,
    listar_disciplinas_matriz
)


class ListaMatrizesView(APIView):

    permission_classes = [AllowAny]

    def get(self, request):
        filtro = FiltroMatrizSerializer(
            data=request.query_params
        )

        filtro.is_valid(raise_exception=True)

        id_curso = filtro.validated_data.get('id_curso')

        if request.user.is_authenticated:
            papel = obter_papel_autorizado(request.user)

            if (
                id_curso is not None
                and id_curso != request.user.id_curso_id
            ):
                raise NotFound('Curso não encontrado.')

            matrizes = listar_matrizes_usuario(
                request.user,
                papel
            )

        else:
            if id_curso is None:
                raise ValidationError({
                    'id_curso': 'Informe o curso.'
                })

            get_object_or_404(
                Curso,
                pk=id_curso
            )

            matrizes = listar_matrizes_publicas(
                id_curso
            )

        serializador = MatrizSerializer(
            matrizes,
            many=True
        )

        return Response({
            'resultados': serializador.data
        })



class ListaDisciplinasMatrizView(APIView):

    permission_classes = [
        UsuarioTrilhaAutenticado
    ]

    def get(
        self,
        request,
        id_matriz
    ):

        papel = obter_papel_autorizado(
            request.user
        )

        disciplinas = listar_disciplinas_matriz(
            request.user,
            papel,
            id_matriz
        )

        serializador = MatrizDisciplinaSerializer(
            disciplinas,
            many=True
        )

        return Response({
            'resultados': serializador.data
        })
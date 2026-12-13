from django.core.exceptions import (
    ValidationError as DjangoValidationError
)

from django.db import IntegrityError

from rest_framework import status
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import AllowAny
from rest_framework.exceptions import ValidationError
from rest_framework_simplejwt.views import (
    TokenObtainPairView,
    TokenRefreshView
)

from .models import Usuario

from .serializers import (
    CadastroAlunoSerializer,
    PerfilUsuarioSerializer,
    LoginSerializer,
    RenovacaoTokenSerializer,
    EdicaoPerfilSerializer,
    TrocaMatrizAtivaSerializer,
)

from apps.ofertas.servicos import sincronizar_ofertas

from .permissoes import SomenteAluno, UsuarioTrilhaAutenticado, obter_papel_da_requisicao
from .vinculo_academico import trocar_matriz_ativa
from .excecoes import ConflitoEmail
from .servicos import (
    cadastrar_aluno,
    atualizar_nome_usuario
)


class CadastroAlunoView(APIView):

    authentication_classes = []
    permission_classes = [AllowAny]

    def post(self, request):
        serializador = CadastroAlunoSerializer(
            data=request.data
        )

        serializador.is_valid(raise_exception=True)

        dados = serializador.validated_data

        if Usuario.objects.filter(
            email__iexact=dados['email']
        ).exists():
            raise ConflitoEmail()

        try:
            usuario = cadastrar_aluno(**dados)

        except DjangoValidationError as erro:
            if Usuario.objects.filter(
                email__iexact=dados['email']
            ).exists():
                raise ConflitoEmail() from erro

            if hasattr(erro, 'message_dict'):
                raise ValidationError(
                    erro.message_dict
                ) from erro

            raise ValidationError({
                'detail': erro.messages
            }) from erro

        except IntegrityError as erro:
            diagnostico = getattr(
                erro.__cause__,
                'diag',
                None
            )

            restricao = getattr(
                diagnostico,
                'constraint_name',
                None
            )

            if restricao in {
                'usuario_email_key',
                'uq_usuario_email_normalizado'
            }:
                raise ConflitoEmail() from erro

            raise

        perfil = PerfilUsuarioSerializer(usuario)

        return Response(
            perfil.data,
            status=status.HTTP_201_CREATED
        )




class LoginView(TokenObtainPairView):

    serializer_class = LoginSerializer


class RenovacaoTokenView(TokenRefreshView):

    serializer_class = RenovacaoTokenSerializer


class PerfilUsuarioView(APIView):

    permission_classes = [UsuarioTrilhaAutenticado]

    def get(self, request):
        serializador = PerfilUsuarioSerializer(
            request.user,
            context={'papel': obter_papel_da_requisicao(request)}
        )

        return Response(serializador.data)

    def patch(self, request):
        serializador = EdicaoPerfilSerializer(
            data=request.data
        )

        serializador.is_valid(
            raise_exception=True
        )

        try:
            usuario = atualizar_nome_usuario(
                request.user,
                **serializador.validated_data
            )

        except DjangoValidationError as erro:
            raise ValidationError(
                erro.message_dict
            ) from erro

        resposta = PerfilUsuarioSerializer(
            usuario,
            context={'papel': obter_papel_da_requisicao(request)}
        )

        return Response(
            resposta.data,
            status=status.HTTP_200_OK
        )


class MatrizAtivaView(APIView):
    permission_classes = [SomenteAluno]

    def patch(self, request):
        serializador = TrocaMatrizAtivaSerializer(data=request.data)
        serializador.is_valid(raise_exception=True)
        sincronizar_ofertas(request.user.id_curso_id)
        aluno = trocar_matriz_ativa(request.user, **serializador.validated_data)
        resposta = PerfilUsuarioSerializer(request.user, context={'papel': 'ALUNO', 'aluno': aluno})
        return Response(resposta.data)

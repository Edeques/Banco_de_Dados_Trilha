from rest_framework.response import Response
from rest_framework.views import APIView

from apps.ofertas.servicos import sincronizar_ofertas
from apps.usuarios.permissoes import SomenteAluno

from .serializers import EdicaoSituacaoSerializer, SelecaoOptativaSerializer
from .servicos import atualizar_progresso, consultar_progresso


def responder_progresso(visao):
    return Response(visao, headers={'Cache-Control': 'private, no-store'})


class ProgressoView(APIView):
    permission_classes = [SomenteAluno]

    def get(self, request):
        sincronizar_ofertas(request.user.id_curso_id)
        return responder_progresso(consultar_progresso(request.user))


class EdicaoProgressoView(APIView):
    permission_classes = [SomenteAluno]
    serializer_class = EdicaoSituacaoSerializer

    def patch(self, request, id_item_matriz):
        serializador = self.serializer_class(data=request.data)
        serializador.is_valid(raise_exception=True)
        sincronizar_ofertas(request.user.id_curso_id)
        return responder_progresso(atualizar_progresso(request.user, id_item_matriz, **serializador.validated_data))


class SelecaoOptativaView(EdicaoProgressoView):
    serializer_class = SelecaoOptativaSerializer

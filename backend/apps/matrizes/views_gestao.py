from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.usuarios.permissoes import SomenteCoordenador

from . import gestao
from .serializers import (
    CodigoDisciplinaSerializer, CriacaoItemCurricularSerializer, CriacaoMatrizSerializer,
    DadosItemCurricularSerializer, DadosMatrizSerializer,
)


def _validar(serializador, dados, *, parcial=False):
    instancia = serializador(data=dados, partial=parcial)
    instancia.is_valid(raise_exception=True)
    return instancia.validated_data


class GestaoView(APIView):
    permission_classes = [SomenteCoordenador]


class GestaoMatrizesView(GestaoView):
    def get(self, request):
        return Response(
            {'resultados': gestao.listar_gestao(request.user.id_curso_id)},
            headers={'Cache-Control': 'no-store'},
        )

    def post(self, request):
        dados = _validar(CriacaoMatrizSerializer, request.data)
        return Response(gestao.criar_matriz(request.user.id_curso_id, dados), status.HTTP_201_CREATED)


class GestaoMatrizView(GestaoView):
    def get(self, request, id_matriz):
        return Response(gestao.detalhar_matriz(
            request.user.id_curso_id, id_matriz, incluir_modelo=request.query_params.get('modelo') == '1',
        ), headers={'Cache-Control': 'no-store'})

    def patch(self, request, id_matriz):
        dados = _validar(DadosMatrizSerializer, request.data, parcial=True)
        return Response(gestao.editar_matriz(request.user.id_curso_id, id_matriz, dados))

    def delete(self, request, id_matriz):
        gestao.excluir_matriz(request.user.id_curso_id, id_matriz)
        return Response(status=status.HTTP_204_NO_CONTENT)


class SituacaoMatrizView(GestaoView):
    situacao = None

    def post(self, request, id_matriz):
        return Response(gestao.alterar_situacao(request.user.id_curso_id, id_matriz, self.situacao))


class GestaoDisciplinasView(GestaoView):
    def post(self, request, id_matriz):
        dados = _validar(CriacaoItemCurricularSerializer, request.data)
        return Response(gestao.salvar_item(request.user.id_curso_id, id_matriz, dados), status.HTTP_201_CREATED)


class GestaoDisciplinaView(GestaoView):
    def patch(self, request, id_matriz, id_item):
        dados = _validar(DadosItemCurricularSerializer, request.data, parcial=True)
        return Response(gestao.salvar_item(request.user.id_curso_id, id_matriz, dados, id_item))

    def delete(self, request, id_matriz, id_item):
        return Response(gestao.excluir_item(request.user.id_curso_id, id_matriz, id_item))


class ConsultaCodigoDisciplinaView(GestaoView):
    def get(self, request):
        dados = _validar(CodigoDisciplinaSerializer, request.query_params)
        return Response({'disciplina': gestao.consultar_codigo(request.user.id_curso_id, dados['codigo'])})

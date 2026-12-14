from rest_framework.response import Response
from rest_framework.views import APIView

from apps.usuarios.permissoes import SomenteCoordenador, UsuarioTrilhaAutenticado, obter_papel_da_requisicao
from . import gestao
from .serializers import DadosOfertaSerializer, EncontroSerializer, FiltroOfertaSerializer, ItemOfertaSerializer, RevisaoOfertaSerializer
from .servicos import sincronizar_ofertas


def validar(classe, dados, parcial=False):
    s = classe(data=dados, partial=parcial)
    s.is_valid(raise_exception=True)
    return s.validated_data


def responder(dados=None, status=200):
    return Response(dados, status=status, headers={'Cache-Control': 'private, no-store'})


class ConsultaOfertaView(APIView):
    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        sincronizar_ofertas(request.user.id_curso_id)

    def get_permissions(self):
        return [UsuarioTrilhaAutenticado() if self.request.method in ('GET', 'HEAD', 'OPTIONS') else SomenteCoordenador()]


class OfertasView(ConsultaOfertaView):
    def get(self, request):
        filtros = validar(FiltroOfertaSerializer, request.query_params)
        return responder({'resultados': gestao.consultar(request.user, obter_papel_da_requisicao(request),
                                                       semestre=filtros.get('semestre_letivo'))})

    def post(self, request):
        return responder(gestao.criar(request.user, validar(DadosOfertaSerializer, request.data)), 201)


class OfertaView(ConsultaOfertaView):
    def get(self, request, id_oferta):
        return responder(gestao.consultar(request.user, obter_papel_da_requisicao(request), id_oferta))

    def patch(self, request, id_oferta):
        return responder(gestao.editar(request.user, id_oferta, validar(DadosOfertaSerializer, request.data, True)))

    def delete(self, request, id_oferta):
        dados = validar(RevisaoOfertaSerializer, request.data)
        gestao.excluir(request.user, id_oferta, dados.get('revisao'))
        return responder(status=204)


class CatalogoOfertaView(APIView):
    permission_classes = [SomenteCoordenador]

    def get(self, request):
        return responder(gestao.catalogo(request.user))


class SituacaoOfertaView(APIView):
    permission_classes = [SomenteCoordenador]
    acao = None

    def post(self, request, id_oferta):
        dados = validar(RevisaoOfertaSerializer, request.data)
        sincronizar_ofertas(request.user.id_curso_id)
        return responder(gestao.mudar_situacao(request.user, id_oferta, self.acao, dados.get('revisao')))


class DisciplinasOfertaView(ConsultaOfertaView):
    def get(self, request, id_oferta):
        return responder({'resultados': gestao.consultar(request.user, obter_papel_da_requisicao(request), id_oferta)['disciplinas']})

    def post(self, request, id_oferta):
        return responder(gestao.incluir_disciplina(request.user, id_oferta, validar(ItemOfertaSerializer, request.data)), 201)


class DisciplinaOfertaView(APIView):
    permission_classes = [SomenteCoordenador]

    def delete(self, request, id_oferta, id_item_oferta):
        gestao.excluir_disciplina(request.user, id_oferta, id_item_oferta)
        return responder(status=204)


class EncontrosOfertaView(APIView):
    permission_classes = [SomenteCoordenador]

    def post(self, request, id_oferta, id_item_oferta):
        return responder(gestao.salvar_encontro(request.user, id_oferta, id_item_oferta, validar(EncontroSerializer, request.data)), 201)


class EncontroOfertaView(APIView):
    permission_classes = [SomenteCoordenador]

    def patch(self, request, id_oferta, id_item_oferta, id_encontro):
        return responder(gestao.salvar_encontro(request.user, id_oferta, id_item_oferta,
                                               validar(EncontroSerializer, request.data, True), id_encontro))

    def delete(self, request, id_oferta, id_item_oferta, id_encontro):
        gestao.salvar_encontro(request.user, id_oferta, id_item_oferta, {}, id_encontro, excluir=True)
        return responder(status=204)

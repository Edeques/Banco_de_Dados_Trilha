from django.core.exceptions import (
    ValidationError as DjangoValidationError
)

from rest_framework import status
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.exceptions import ValidationError
from django.db import IntegrityError

from .excecoes import (
    ConflitoSemestre,
    ConflitoItemPlanejamento,
    ConflitoPlanejamento
)

from apps.usuarios.permissoes import SomenteAluno

from .serializers import (
    PlanejamentoSerializer,
    DetalhePlanejamentoSerializer,
    CriacaoPlanejamentoSerializer,
    EdicaoPlanejamentoSerializer,
    SemestrePlanejamentoSerializer,
    CriacaoSemestreSerializer,
    EdicaoSemestreSerializer,
    ItemPlanejamentoSerializer,
    CriacaoItemPlanejamentoSerializer,
    MovimentacaoItemPlanejamentoSerializer,
    ReordenacaoItensSerializer
)

from .servicos import (
    listar_planejamentos,
    obter_detalhe_planejamento,
    criar_planejamento,
    editar_planejamento,
    excluir_planejamento,
    criar_semestre,
    editar_semestre,
    excluir_semestre,
    listar_itens_planejamento,
    adicionar_item_planejamento,
    movimentar_item_planejamento,
    excluir_item_planejamento,
    reordenar_itens_semestre
)




class ListaPlanejamentosView(APIView):

    permission_classes = [SomenteAluno]

    def get(self, request):
        planejamentos = listar_planejamentos(
            request.user
        )

        serializador = PlanejamentoSerializer(
            planejamentos,
            many=True
        )

        return Response({
            'resultados': serializador.data
        })

    def post(self, request):
        serializador = CriacaoPlanejamentoSerializer(
            data=request.data
        )

        serializador.is_valid(
            raise_exception=True
        )

        try:
            planejamento = _executar_operacao_planejamento(
            criar_planejamento,
            request.user,
            **serializador.validated_data
        )

        except DjangoValidationError as erro:
            raise ValidationError(
                erro.message_dict
            ) from erro

        resposta = PlanejamentoSerializer(
            planejamento
        )

        return Response(
            resposta.data,
            status=status.HTTP_201_CREATED
        )


class DetalhePlanejamentoView(APIView):

    permission_classes = [SomenteAluno]

    def get(self, request, id_planejamento):
        planejamento = obter_detalhe_planejamento(
            request.user,
            id_planejamento
        )

        serializador = DetalhePlanejamentoSerializer(
            planejamento
        )

        return Response(serializador.data)

    def patch(self, request, id_planejamento):
        serializador = EdicaoPlanejamentoSerializer(
            data=request.data
        )

        serializador.is_valid(
            raise_exception=True
        )

        planejamento = _executar_operacao_planejamento(
            editar_planejamento,
            request.user,
            id_planejamento,
            **serializador.validated_data
        )

        resposta = PlanejamentoSerializer(
            planejamento
        )

        return Response(resposta.data)

    def delete(self, request, id_planejamento):
        excluir_planejamento(
            request.user,
            id_planejamento
        )

        return Response(
            status=status.HTTP_204_NO_CONTENT
        )



def _executar_operacao_planejamento(
    operacao,
    *args,
    **kwargs
):
    try:
        return operacao(*args, **kwargs)

    except (
        ConflitoSemestre,
        ConflitoItemPlanejamento
    ) as erro:
        raise ConflitoPlanejamento(
            str(erro)
        ) from erro

    except IntegrityError as erro:
        causa = erro.__cause__

        nome_restricao = getattr(
            getattr(causa, 'diag', None),
            'constraint_name',
            None
        )

        if nome_restricao == 'uq_planejamento_nome_aluno_matriz':
            raise ConflitoPlanejamento(
                'Já existe um planejamento com esse nome para esta matriz curricular.'
            ) from erro
        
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

        if restricao == 'uq_semestre_ordem':
            raise ConflitoPlanejamento(
                'Já existe um semestre com essa ordem '
                'neste planejamento.'
            ) from erro

        if restricao == 'uq_item_plan_semestre':
            raise ConflitoPlanejamento(
                'Esta disciplina já está presente '
                'neste semestre.'
            ) from erro

        if nome_restricao == 'uq_item_ordem_semestre':

            raise ConflitoPlanejamento(
                'Não foi possível atualizar a ordem das disciplinas. Tente novamente.'
            ) from erro

        raise




class CriacaoSemestreView(APIView):

    permission_classes = [SomenteAluno]

    def post(self, request, id_planejamento):
        serializador = CriacaoSemestreSerializer(
            data=request.data
        )

        serializador.is_valid(
            raise_exception=True
        )

        semestre = _executar_operacao_planejamento(
            criar_semestre,
            request.user,
            id_planejamento,
            **serializador.validated_data
        )

        resposta = SemestrePlanejamentoSerializer(
            semestre
        )

        return Response(
            resposta.data,
            status=status.HTTP_201_CREATED
        )



class DetalheSemestreView(APIView):

    permission_classes = [SomenteAluno]

    def patch(
        self,
        request,
        id_planejamento,
        id_semestre_planejamento
    ):
        serializador = EdicaoSemestreSerializer(
            data=request.data
        )

        serializador.is_valid(
            raise_exception=True
        )

        semestre = _executar_operacao_planejamento(
            editar_semestre,
            request.user,
            id_planejamento,
            id_semestre_planejamento,
            **serializador.validated_data
        )

        resposta = SemestrePlanejamentoSerializer(
            semestre
        )

        return Response(resposta.data)

    def delete(
        self,
        request,
        id_planejamento,
        id_semestre_planejamento
    ):
        _executar_operacao_planejamento(
            excluir_semestre,
            request.user,
            id_planejamento,
            id_semestre_planejamento
        )

        return Response(
            status=status.HTTP_204_NO_CONTENT
        )



class ListaItensPlanejamentoView(APIView):

    permission_classes = [SomenteAluno]

    def get(self, request, id_planejamento):
        itens = listar_itens_planejamento(
            request.user,
            id_planejamento
        )

        serializador = ItemPlanejamentoSerializer(
            itens,
            many=True
        )

        return Response({
            'resultados': serializador.data
        })

    def post(self, request, id_planejamento):
        serializador = CriacaoItemPlanejamentoSerializer(
            data=request.data
        )

        serializador.is_valid(
            raise_exception=True
        )

        item = _executar_operacao_planejamento(
            adicionar_item_planejamento,
            request.user,
            id_planejamento,
            **serializador.validated_data
        )

        resposta = ItemPlanejamentoSerializer(item)

        return Response(
            resposta.data,
            status=status.HTTP_201_CREATED
        )



class DetalheItemPlanejamentoView(APIView):

    permission_classes = [SomenteAluno]

    def patch(
        self,
        request,
        id_planejamento,
        id_item_planejamento
    ):
        serializador = (
            MovimentacaoItemPlanejamentoSerializer(
                data=request.data
            )
        )

        serializador.is_valid(
            raise_exception=True
        )

        item = _executar_operacao_planejamento(
            movimentar_item_planejamento,
            request.user,
            id_planejamento,
            id_item_planejamento,
            **serializador.validated_data
        )

        resposta = ItemPlanejamentoSerializer(item)

        return Response(resposta.data)

    def delete(
        self,
        request,
        id_planejamento,
        id_item_planejamento
    ):
        _executar_operacao_planejamento(
            excluir_item_planejamento,
            request.user,
            id_planejamento,
            id_item_planejamento
        )

        return Response(
            status=status.HTTP_204_NO_CONTENT
        )
    



class ReordenacaoItensSemestreView(APIView):

    permission_classes = [SomenteAluno]

    def put(
        self,
        request,
        id_planejamento,
        id_semestre_planejamento
    ):

        serializador = ReordenacaoItensSerializer(
            data=request.data
        )

        serializador.is_valid(
            raise_exception=True
        )

        semestre = _executar_operacao_planejamento(
            reordenar_itens_semestre,
            request.user,
            id_planejamento,
            id_semestre_planejamento,
            **serializador.validated_data
        )

        resposta = SemestrePlanejamentoSerializer(
            semestre
        )

        return Response(
            resposta.data,
            status=status.HTTP_200_OK
        )
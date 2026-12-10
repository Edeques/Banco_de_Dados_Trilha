from rest_framework import serializers

from .models import (
    Planejamento,
    SemestrePlanejamento,
    ItemPlanejamento
)

from .simulacao import obter_simulacao_planejamento


class PlanejamentoSerializer(serializers.ModelSerializer):

    class Meta:
        model = Planejamento

        fields = [
            'id_planejamento',
            'id_aluno',
            'id_matriz',
            'nome',
            'criado_em',
            'atualizado_em'
        ]

        read_only_fields = fields


class ItemPlanejamentoSerializer(serializers.ModelSerializer):

    class Meta:
        model = ItemPlanejamento

        fields = [
            'id_item_planejamento',
            'id_semestre_planejamento',
            'id_item_matriz',
            'ordem'
        ]

        read_only_fields = fields


class SemestrePlanejamentoSerializer(serializers.ModelSerializer):

    disciplinas = serializers.SerializerMethodField()

    def get_disciplinas(self, semestre):
        itens = getattr(semestre, 'disciplinas_ordenadas', None)
        if itens is None:
            itens = semestre.itemplanejamento_set.all()
        return ItemPlanejamentoSerializer(itens, many=True).data

    class Meta:
        model = SemestrePlanejamento

        fields = [
            'id_semestre_planejamento',
            'id_planejamento',
            'nome',
            'ordem',
            'disciplinas'
        ]

        read_only_fields = fields



class DetalhePlanejamentoSerializer(PlanejamentoSerializer):

    semestres = SemestrePlanejamentoSerializer(
        source='semestreplanejamento_set',
        many=True,
        read_only=True
    )

    simulacao = serializers.SerializerMethodField()

    def get_simulacao(self, planejamento):
        return obter_simulacao_planejamento(planejamento)

    class Meta(PlanejamentoSerializer.Meta):

        fields = PlanejamentoSerializer.Meta.fields + [
            'semestres',
            'simulacao'
        ]

        read_only_fields = fields



class CriacaoPlanejamentoSerializer(serializers.Serializer):

    nome = serializers.CharField(
        max_length=255
    )

    id_matriz = serializers.IntegerField(
        min_value=1,
        max_value=2147483647
    )

    def validate(self, dados):
        campos_invalidos = (
            set(self.initial_data) - set(self.fields)
        )

        if campos_invalidos:
            raise serializers.ValidationError({
                campo: 'Este campo não é permitido.'
                for campo in campos_invalidos
            })

        return dados


class EdicaoPlanejamentoSerializer(serializers.Serializer):

    nome = serializers.CharField(
        max_length=255
    )

    def validate(self, dados):
        campos_invalidos = (
            set(self.initial_data) - set(self.fields)
        )

        if campos_invalidos:
            raise serializers.ValidationError({
                campo: 'Este campo não pode ser alterado.'
                for campo in campos_invalidos
            })

        return dados



class CriacaoSemestreSerializer(serializers.Serializer):

    nome = serializers.CharField(
        max_length=255
    )

    ordem = serializers.IntegerField(
        min_value=1,
        max_value=2147483647
    )

    def validate(self, dados):
        campos_invalidos = (
            set(self.initial_data) - set(self.fields)
        )

        if campos_invalidos:
            raise serializers.ValidationError({
                campo: 'Este campo não é permitido.'
                for campo in campos_invalidos
            })

        return dados



class EdicaoSemestreSerializer(serializers.Serializer):

    nome = serializers.CharField(
        max_length=255,
        required=False
    )

    ordem = serializers.IntegerField(
        min_value=1,
        max_value=2147483647,
        required=False
    )

    def validate(self, dados):
        campos_invalidos = (
            set(self.initial_data) - set(self.fields)
        )

        if campos_invalidos:
            raise serializers.ValidationError({
                campo: 'Este campo não pode ser alterado.'
                for campo in campos_invalidos
            })

        if not dados:
            raise serializers.ValidationError(
                'Informe pelo menos um campo para alteração.'
            )

        return dados



class CriacaoItemPlanejamentoSerializer(serializers.Serializer):

    id_semestre_planejamento = serializers.IntegerField(
        min_value=1,
        max_value=2147483647
    )

    id_item_matriz = serializers.IntegerField(
        min_value=1,
        max_value=2147483647
    )

    def validate(self, dados):
        campos_invalidos = (
            set(self.initial_data) - set(self.fields)
        )

        if campos_invalidos:
            raise serializers.ValidationError({
                campo: 'Este campo não é permitido.'
                for campo in campos_invalidos
            })

        return dados



class MovimentacaoItemPlanejamentoSerializer(serializers.Serializer):

    id_semestre_planejamento = serializers.IntegerField(
        min_value=1,
        max_value=2147483647
    )

    def validate(self, dados):
        campos_invalidos = (
            set(self.initial_data) - set(self.fields)
        )

        if campos_invalidos:
            raise serializers.ValidationError({
                campo: 'Este campo não pode ser alterado.'
                for campo in campos_invalidos
            })

        return dados




class ReordenacaoItensSerializer(
    serializers.Serializer
):

    itens = serializers.ListField(
        child=serializers.IntegerField(
            min_value=1,
            max_value=2147483647
        ),
        allow_empty=True
    )

    def validate_itens(self, itens):

        if len(itens) != len(set(itens)):

            raise serializers.ValidationError(
                'A lista não pode possuir itens repetidos.'
            )

        return itens

    def validate(self, dados):

        campos_invalidos = (
            set(self.initial_data) - set(self.fields)
        )

        if campos_invalidos:

            raise serializers.ValidationError({
                campo: 'Este campo não é permitido.'
                for campo in campos_invalidos
            })

        return dados

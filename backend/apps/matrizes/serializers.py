from rest_framework import serializers

from .models import Matriz, MatrizDisciplina

class MatrizSerializer(serializers.ModelSerializer):

    class Meta:
        model = Matriz

        fields = [
            'id_matriz',
            'id_curso',
            'titulo',
            'ano',
            'qtd_optativas_necessarias',
            'status'
        ]

        read_only_fields = fields


def normalizar_codigo(codigo):
    return ''.join(codigo.split()).upper()


class CodigoDisciplinaSerializer(serializers.Serializer):
    codigo = serializers.CharField()

    def validate_codigo(self, valor):
        codigo = normalizar_codigo(valor)
        if not codigo or len(codigo) > 50:
            raise serializers.ValidationError('Informe um código com até 50 caracteres.')
        return codigo


def inteiro(minimo=0, **opcoes):
    return serializers.IntegerField(min_value=minimo, max_value=2147483647, **opcoes)


CAMPOS_COPIA = {'id_matriz_origem', 'ids_itens_origem', 'revisao_curriculo'}


class DadosMatrizSerializer(serializers.Serializer):
    titulo = serializers.CharField(max_length=255)
    ano = inteiro(1)
    qtd_optativas_necessarias = inteiro(default=0)

    def validate(self, attrs):
        if self.partial and CAMPOS_COPIA.intersection(self.initial_data):
            raise serializers.ValidationError('O modelo de origem só pode ser usado na criação da matriz.')
        return attrs


class CriacaoMatrizSerializer(DadosMatrizSerializer):
    id_matriz_origem = inteiro(1, required=False)
    ids_itens_origem = serializers.ListField(child=inteiro(1), required=False)
    revisao_curriculo = serializers.RegexField(r'\A[0-9a-f]{64}\Z', required=False)

    def validate(self, attrs):
        campos = CAMPOS_COPIA.intersection(attrs)
        if campos and campos != CAMPOS_COPIA:
            raise serializers.ValidationError(
                'Informe a matriz de origem, os itens selecionados e a revisão consultada.'
            )
        ids = attrs.get('ids_itens_origem', [])
        if len(ids) != len(set(ids)):
            raise serializers.ValidationError({
                'ids_itens_origem': 'Selecione cada disciplina uma única vez.'
            })
        return attrs


class DadosItemCurricularSerializer(CodigoDisciplinaSerializer):
    nome = serializers.CharField(max_length=255, required=False, allow_blank=True)
    ementa = serializers.CharField(required=False, allow_blank=True, allow_null=True)
    semestre = inteiro(1)
    creditos = inteiro()
    tipo = serializers.ChoiceField(choices=['OBRIGATORIA', 'OPTATIVA'])
    horas = inteiro()
    min_creditos = inteiro(default=0)
    pre_requisitos = serializers.ListField(child=inteiro(1), default=list)


class CriacaoItemCurricularSerializer(DadosItemCurricularSerializer):
    id_disciplina_reaproveitada = inteiro(1, required=False)


class FiltroMatrizSerializer(serializers.Serializer):

    id_curso = serializers.IntegerField(
        min_value=1,
        max_value=2147483647,
        required=False
    )



class MatrizDisciplinaSerializer(
    serializers.ModelSerializer
):

    codigo = serializers.CharField(
        source='id_disciplina.codigo',
        read_only=True
    )

    nome = serializers.CharField(
        source='id_disciplina.nome',
        read_only=True
    )

    class Meta:

        model = MatrizDisciplina

        fields = [
            'id_item_matriz',
            'id_matriz',
            'id_disciplina',
            'codigo',
            'nome',
            'semestre',
            'creditos',
            'tipo',
            'horas'
        ]

        read_only_fields = fields

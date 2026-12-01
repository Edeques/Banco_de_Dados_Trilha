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
            'versao',
            'qtd_optativas_necessarias',
            'status'
        ]

        read_only_fields = fields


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
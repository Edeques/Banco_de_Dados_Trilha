from rest_framework import serializers

from .models import Situacao


class EscritaAcademicaSerializer(serializers.Serializer):
    def validate(self, dados):
        campos_invalidos = set(self.initial_data) - set(self.fields)
        if campos_invalidos:
            raise serializers.ValidationError({
                campo: 'Este campo não pode ser alterado.' for campo in campos_invalidos
            })
        return dados


class EdicaoSituacaoSerializer(EscritaAcademicaSerializer):
    situacao = serializers.ChoiceField(choices=Situacao.values)


class SelecaoOptativaSerializer(EscritaAcademicaSerializer):
    optativa_selecionada = serializers.BooleanField()

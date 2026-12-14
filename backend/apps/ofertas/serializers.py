from datetime import date

from rest_framework import serializers

from .horarios import HORARIOS_UECE


class CamposEstritos(serializers.Serializer):
    def to_internal_value(self, data):
        if isinstance(data, dict):
            extras = set(data) - set(self.fields)
            if extras:
                raise serializers.ValidationError({campo: 'Campo não permitido.' for campo in extras})
        return super().to_internal_value(data)


class EncontroSerializer(CamposEstritos):
    dia_semana = serializers.IntegerField(min_value=1, max_value=6)
    horario_inicio = serializers.TimeField(input_formats=['%H:%M', '%H:%M:%S'])
    horario_fim = serializers.TimeField(input_formats=['%H:%M', '%H:%M:%S'])

    def validate(self, attrs):
        if self.parent is not None and not {'dia_semana', 'horario_inicio', 'horario_fim'} <= attrs.keys():
            raise serializers.ValidationError('Informe todos os campos do encontro.')
        for campo in ('horario_inicio', 'horario_fim'):
            valor = attrs.get(campo)
            if valor and (valor.second or valor.microsecond):
                raise serializers.ValidationError({campo: 'Informe o horário com precisão de minutos.'})
        if 'horario_inicio' in attrs and 'horario_fim' in attrs:
            if attrs['horario_inicio'] >= attrs['horario_fim']:
                raise serializers.ValidationError({'horario_fim': 'O fim deve ser posterior ao início.'})
            if (attrs['horario_inicio'], attrs['horario_fim']) not in HORARIOS_UECE:
                raise serializers.ValidationError({'horario_inicio': 'Selecione um dos horários oficiais dos turnos da UECE.'})
        return attrs


class ItemOfertaSerializer(CamposEstritos):
    id_disciplina = serializers.IntegerField(min_value=1)
    encontros = EncontroSerializer(many=True, required=False)

    def validate(self, attrs):
        if 'id_disciplina' not in attrs:
            raise serializers.ValidationError({'id_disciplina': 'Informe a disciplina.'})
        return attrs


class DadosOfertaSerializer(CamposEstritos):
    semestre_letivo = serializers.RegexField(r'^[0-9]{4}\.[12]$', max_length=6)
    # Datas civis em Fortaleza; o serviço define os limites do período.
    data_publicacao = serializers.DateField(required=False, allow_null=True, input_formats=['%Y-%m-%d'])
    data_encerramento = serializers.DateField(required=False, allow_null=True, input_formats=['%Y-%m-%d'])
    disciplinas = ItemOfertaSerializer(many=True, required=False)
    revisao = serializers.CharField(required=False, max_length=64)

    def validate_semestre_letivo(self, valor):
        if int(valor[:4]) < 1:
            raise serializers.ValidationError('Informe um ano válido.')
        return valor

    def validate_data_encerramento(self, valor):
        if valor == date.max:
            raise serializers.ValidationError('Data de encerramento inválida.')
        return valor


class FiltroOfertaSerializer(CamposEstritos):
    semestre_letivo = serializers.RegexField(r'^[0-9]{4}\.[12]$', required=False)


class RevisaoOfertaSerializer(CamposEstritos):
    revisao = serializers.CharField(required=False, max_length=64)

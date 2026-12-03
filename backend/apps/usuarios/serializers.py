from django.contrib.auth import authenticate

from rest_framework import serializers
from rest_framework.exceptions import AuthenticationFailed

from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.authentication import JWTAuthentication

from .models import Usuario, Aluno
from .permissoes import obter_papel_autorizado



class CadastroAlunoSerializer(serializers.Serializer):

    nome = serializers.CharField(
        max_length=255
    )

    email = serializers.EmailField(
        max_length=254
    )

    senha = serializers.CharField(
        write_only=True,
        trim_whitespace=False
    )

    id_curso = serializers.IntegerField(
        min_value=1,
        max_value=2147483647
    )

    id_matriz_ativa = serializers.IntegerField(
        min_value=1,
        max_value=2147483647
    )

    def validate_email(self, valor):
        return Usuario.objects.normalize_email(valor)

    def validate(self, dados):
        if 'papel' in self.initial_data:
            raise serializers.ValidationError({
                'papel': (
                    'O cadastro público é exclusivo de alunos. '
                    'Não informe o papel do usuário.'
                )
            })

        return dados



class PerfilUsuarioSerializer(serializers.ModelSerializer):

    papel = serializers.SerializerMethodField()

    class Meta:
        model = Usuario

        fields = [
            'id_usuario',
            'nome',
            'email',
            'papel',
            'id_curso'
        ]

        read_only_fields = fields

    def get_papel(self, usuario):
        if 'papel' in self.context:
            return self.context['papel']
        return obter_papel_autorizado(usuario)

    def to_representation(self, instancia):
        dados = super().to_representation(instancia)

        if dados['papel'] == 'ALUNO':
            aluno = self.context.get('aluno') or Aluno.objects.get(
                id_usuario=instancia
            )

            dados['id_matriz_ativa'] = (
                aluno.id_matriz_ativa_id
            )

        return dados



class LoginSerializer(serializers.Serializer):

    email = serializers.EmailField(
        max_length=254
    )

    senha = serializers.CharField(
        write_only=True,
        trim_whitespace=False
    )

    def validate(self, dados):
        email = Usuario.objects.normalize_email(
            dados['email']
        )

        usuario = authenticate(
            request=self.context.get('request'),
            email=email,
            password=dados['senha']
        )

        if usuario is None or not usuario.is_active:
            raise AuthenticationFailed(
                'E-mail ou senha incorretos.'
            )

        perfil = PerfilUsuarioSerializer(usuario).data

        refresh = RefreshToken.for_user(usuario)

        return {
            'access': str(refresh.access_token),
            'refresh': str(refresh),
            'perfil': perfil
        }



class RenovacaoTokenSerializer(serializers.Serializer):

    refresh = serializers.CharField(
        write_only=True,
        trim_whitespace=False
    )

    def validate(self, dados):
        refresh = RefreshToken(
            dados['refresh']
        )

        autenticacao = JWTAuthentication()

        usuario = autenticacao.get_user(refresh)

        obter_papel_autorizado(usuario)

        return {
            'access': str(refresh.access_token)
        }




class EdicaoDadosUsuarioSerializer(serializers.Serializer):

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


class EdicaoPerfilSerializer(EdicaoDadosUsuarioSerializer):
    nome = serializers.CharField(max_length=255)


class TrocaMatrizAtivaSerializer(EdicaoDadosUsuarioSerializer):
    id_matriz_ativa = serializers.IntegerField(min_value=1, max_value=2147483647)
    id_matriz_anterior = serializers.IntegerField(min_value=1, max_value=2147483647)

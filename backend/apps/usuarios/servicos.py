from django.db import transaction
from django.core.exceptions import ValidationError
from django.contrib.auth.password_validation import validate_password

from apps.cursos.models import Curso
from apps.matrizes.models import Matriz

from .models import Usuario, Aluno, Coordenador



def _obter_curso(id_curso):
    try:
        return Curso.objects.get(pk=id_curso)

    except Curso.DoesNotExist:
        raise ValidationError({
            'id_curso': 'Curso não encontrado.'
        })




def _normalizar_nome(nome):
    nome = ' '.join(nome.split())

    if not nome:
        raise ValidationError({
            'nome': 'O nome é obrigatório.'
        })

    if len(nome) < 3:
        raise ValidationError({
            'nome': 'O nome deve possuir pelo menos 3 caracteres.'
        })

    if len(nome) > 255:
        raise ValidationError({
            'nome': 'O nome deve possuir no máximo 255 caracteres.'
        })

    return nome



def _criar_usuario(nome, email, senha, curso):
    nome = _normalizar_nome(nome)

    email = Usuario.objects.normalize_email(email)

    if not email:
        raise ValidationError({
            'email': 'O e-mail é obrigatório.'
        })

    if not senha:
        raise ValidationError({
            'senha': 'A senha é obrigatória.'
        })

    usuario = Usuario(
        nome=nome,
        email=email,
        id_curso=curso
    )

    usuario.full_clean(exclude=['password'])

    validate_password(
        senha,
        user=usuario
    )

    return Usuario.objects.create_user(
        nome=usuario.nome,
        email=usuario.email,
        password=senha,
        id_curso=curso
    )



@transaction.atomic
def cadastrar_aluno(nome, email, senha, id_curso, id_matriz_ativa):
    curso = _obter_curso(id_curso)

    try:
        matriz = (
            Matriz.objects
            .select_for_update()
            .get(
                pk=id_matriz_ativa,
                id_curso=curso,
                status='VIGENTE'
            )
        )

    except Matriz.DoesNotExist:
        raise ValidationError({
            'id_matriz_ativa': (
                'Selecione uma matriz vigente '
                'pertencente ao curso informado.'
            )
        })

    usuario = _criar_usuario(
        nome=nome,
        email=email,
        senha=senha,
        curso=curso
    )

    Aluno.objects.create(
        id_usuario=usuario,
        id_matriz_ativa=matriz
    )

    return usuario



@transaction.atomic
def criar_coordenador(nome, email, senha, id_curso):
    curso = _obter_curso(id_curso)

    usuario = _criar_usuario(
        nome=nome,
        email=email,
        senha=senha,
        curso=curso
    )

    Coordenador.objects.create(
        id_usuario=usuario
    )

    return usuario



def obter_papel(usuario):
    # Consulte os dois vínculos no mesmo instante, inclusive para detectar papéis ambíguos.
    vinculos = Usuario.objects.filter(pk=usuario.pk).values_list('aluno__pk', 'coordenador__pk').first()
    id_aluno, id_coordenador = vinculos or (None, None)

    if id_aluno is not None and id_coordenador is None:
        return 'ALUNO'

    if id_coordenador is not None and id_aluno is None:
        return 'COORDENADOR'

    raise ValidationError(
        'O usuário possui uma especialização inválida.'
    )




@transaction.atomic
def atualizar_nome_usuario(usuario, nome):
    nome = _normalizar_nome(nome)

    if usuario.nome != nome:
        usuario.nome = nome

        usuario.save(
            update_fields=['nome']
        )

    return usuario

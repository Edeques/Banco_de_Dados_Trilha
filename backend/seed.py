import os
from getpass import getpass

import django

os.environ.setdefault(
    'DJANGO_SETTINGS_MODULE',
    'config.settings'
)

django.setup()

from django.conf import settings
from django.db import transaction
from django.core.exceptions import ValidationError

from apps.cursos.models import Curso
from apps.matrizes.models import Matriz
from apps.usuarios.models import Usuario

from apps.usuarios.servicos import (
    cadastrar_aluno,
    criar_coordenador,
    obter_papel
)


def _verificar_usuario(email, papel, curso):
    usuario = Usuario.objects.filter(
        email__iexact=email
    ).first()

    if usuario is None:
        return False

    if (
        obter_papel(usuario) != papel
        or usuario.id_curso_id != curso.pk
    ):
        raise ValidationError(
            f'O usuário {email} possui uma associação incompatível.'
        )

    return True


@transaction.atomic
def popular_banco():
    mensagens = []

    curso, criado = Curso.objects.get_or_create(
        codigo='CC01',
        defaults={
            'nome': 'Ciência da Computação'
        }
    )

    if curso.nome != 'Ciência da Computação':
        raise ValidationError(
            'O código CC01 pertence a outro curso.'
        )

    mensagens.append(
        'Curso criado.' if criado
        else 'Curso já existente.'
    )

    matriz, criada = Matriz.objects.get_or_create(
        id_curso=curso,
        titulo='Matriz demonstrativa 2026',
        ano=2026,
        versao=1,
        defaults={
            'qtd_optativas_necessarias': 3,
            'status': 'VIGENTE'
        }
    )

    if matriz.status != 'VIGENTE':
        raise ValidationError(
            'A matriz demonstrativa não está vigente.'
        )

    mensagens.append(
        'Matriz demonstrativa criada.' if criada
        else 'Matriz demonstrativa já existente.'
    )

    email_coordenador = 'coordenador.trilha@example.com'

    if not _verificar_usuario(
        email_coordenador,
        'COORDENADOR',
        curso
    ):
        senha = getpass('Senha do coordenador: ')

        criar_coordenador(
            nome='Carlos Silva',
            email=email_coordenador,
            senha=senha,
            id_curso=curso.pk
        )

        mensagens.append('Coordenador criado.')

    else:
        mensagens.append('Coordenador já existente.')

    email_aluno = 'aluno.trilha@example.com'

    if not _verificar_usuario(
        email_aluno,
        'ALUNO',
        curso
    ):
        senha = getpass('Senha do aluno: ')

        cadastrar_aluno(
            nome='Ana Rodrigues',
            email=email_aluno,
            senha=senha,
            id_curso=curso.pk,
            id_matriz_ativa=matriz.pk
        )

        mensagens.append('Aluno criado.')

    else:
        mensagens.append('Aluno já existente.')

    return mensagens


if __name__ == '__main__':
    if not settings.DEBUG:
        raise SystemExit(
            'O seed só pode ser executado em desenvolvimento.'
        )

    print('Preparando dados demonstrativos do Trilha...')

    try:
        mensagens = popular_banco()

    except ValidationError as erro:
        print('Não foi possível popular o banco.')

        for mensagem in erro.messages:
            print(f'- {mensagem}')

        raise SystemExit(1)

    for mensagem in mensagens:
        print(f'- {mensagem}')

    print('Processo concluído com sucesso.')
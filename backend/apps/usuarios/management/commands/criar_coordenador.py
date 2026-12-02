from getpass import getpass

from django.core.management.base import (
    BaseCommand,
    CommandError
)

from django.core.exceptions import ValidationError
from django.db import IntegrityError

from apps.usuarios.servicos import criar_coordenador


class Command(BaseCommand):

    help = 'Cria uma conta de coordenador vinculada a um curso.'

    def add_arguments(self, parser):
        parser.add_argument(
            '--nome',
            type=str,
            required=True,
            help='Nome completo do coordenador.'
        )

        parser.add_argument(
            '--email',
            type=str,
            required=True,
            help='E-mail do coordenador.'
        )

        parser.add_argument(
            '--id-curso',
            type=int,
            required=True,
            help='Identificador do curso.'
        )

    def handle(self, *args, **options):
        nome = options['nome']
        email = options['email']
        id_curso = options['id_curso']

        if not 1 <= id_curso <= 2147483647:
            raise CommandError(
                'Informe um identificador de curso válido.'
            )

        senha = getpass('Senha do coordenador: ')

        confirmacao = getpass('Confirme a senha: ')

        if senha != confirmacao:
            raise CommandError(
                'As senhas informadas não coincidem.'
            )

        try:
            usuario = criar_coordenador(
                nome=nome,
                email=email,
                senha=senha,
                id_curso=id_curso
            )

        except ValidationError as erro:
            raise CommandError(
                '\n'.join(erro.messages)
            ) from erro

        except IntegrityError as erro:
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

            if restricao in {
                'usuario_email_key',
                'uq_usuario_email_normalizado'
            }:
                raise CommandError(
                    'Este e-mail já está cadastrado.'
                ) from erro

            raise CommandError(
                'Não foi possível criar o coordenador '
                'devido a um erro de integridade.'
            ) from erro

        self.stdout.write(
            self.style.SUCCESS(
                'Coordenador criado com sucesso.'
            )
        )

        self.stdout.write(
            f'Identificador: {usuario.pk}'
        )

        self.stdout.write(
            f'Nome: {usuario.nome}'
        )

        self.stdout.write(
            f'E-mail: {usuario.email}'
        )

        self.stdout.write(
            f'Curso: {usuario.id_curso.nome}'
        )
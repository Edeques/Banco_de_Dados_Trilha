from secrets import token_urlsafe
from uuid import uuid4

from django.db import transaction

from apps.cursos.models import Curso
from apps.disciplinas.models import Disciplina
from apps.matrizes.models import Matriz, MatrizDisciplina
from apps.usuarios.servicos import cadastrar_aluno


identificador = uuid4().hex[:8]

email = f'aluno-teste-{identificador}@example.com'

senha = token_urlsafe(24)


disciplinas_teste = [
    ('CC001', 'Programação I', 1, 4, 68, 'OBRIGATORIA'),
    ('CC002', 'Cálculo I', 1, 6, 102, 'OBRIGATORIA'),
    ('CC003', 'Matemática Discreta', 1, 4, 68, 'OBRIGATORIA'),
    ('CC004', 'Estruturas de Dados', 2, 4, 68, 'OBRIGATORIA'),
    ('CC005', 'Banco de Dados', 2, 4, 68, 'OBRIGATORIA'),
    ('CC006', 'Tópicos Especiais', 3, 2, 34, 'OPTATIVA'),
]


with transaction.atomic():

    curso = Curso.objects.create(
        codigo=f'TESTE-US01-{identificador}',
        nome=f'Curso de Teste US-01 ({identificador})'
    )

    matriz = Matriz.objects.create(
        id_curso=curso,
        titulo='Matriz Curricular de Teste',
        ano=2026,
        versao=1,
        qtd_optativas_necessarias=1,
        status='VIGENTE'
    )

    for (
        codigo,
        nome,
        semestre,
        creditos,
        horas,
        tipo
    ) in disciplinas_teste:

        disciplina = Disciplina.objects.create(
            id_curso=curso,
            codigo=codigo,
            nome=nome
        )

        MatrizDisciplina.objects.create(
            id_matriz=matriz,
            id_disciplina=disciplina,
            semestre=semestre,
            creditos=creditos,
            horas=horas,
            tipo=tipo,
            min_creditos=0
        )

    aluno = cadastrar_aluno(
        nome='Aluno de Teste US-01',
        email=email,
        senha=senha,
        id_curso=curso.pk,
        id_matriz_ativa=matriz.pk
    )


print('Dados de teste criados com sucesso.')
print()

print('Código do curso:', curso.codigo)
print('ID do curso:', curso.pk)
print('ID da matriz:', matriz.pk)
print('ID do aluno:', aluno.pk)

print()

print('E-mail:', email)
print('Senha temporária:', senha)

print()

print(
    'Quantidade de disciplinas:',
    MatrizDisciplina.objects.filter(
        id_matriz=matriz
    ).count()
)
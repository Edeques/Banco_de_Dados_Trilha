from secrets import token_urlsafe
from uuid import uuid4

from django.db import transaction

from rest_framework.test import APIClient

from apps.cursos.models import Curso
from apps.disciplinas.models import Disciplina
from apps.matrizes.models import Matriz, MatrizDisciplina
from apps.usuarios.models import Usuario, Aluno
from apps.planejamentos.models import Planejamento
from apps.progresso.models import Progresso

from apps.usuarios.servicos import (
    cadastrar_aluno,
    criar_coordenador
)


cliente = APIClient(HTTP_HOST='localhost')

identificador = uuid4().hex[:10]
senha_teste = token_urlsafe(24)


def verificar(descricao, resposta, esperado):

    print(f'{descricao}: {resposta.status_code}')

    assert resposta.status_code == esperado, (
        f'{descricao}: esperava {esperado}, '
        f'recebeu {resposta.status_code}'
    )

    return resposta.data


def consultar(descricao, matriz, esperado):

    return verificar(
        descricao,
        cliente.get(
            f'/api/v1/matrizes/{matriz.pk}/disciplinas/'
        ),
        esperado
    )


def criar_matriz(curso, titulo, status='VIGENTE'):

    return Matriz.objects.create(
        id_curso=curso,
        titulo=titulo,
        ano=2026,
        versao=1,
        qtd_optativas_necessarias=1,
        status=status
    )


def adicionar_disciplina(
    matriz,
    disciplina,
    semestre,
    tipo='OBRIGATORIA'
):

    return MatrizDisciplina.objects.create(
        id_matriz=matriz,
        id_disciplina=disciplina,
        semestre=semestre,
        creditos=4,
        tipo=tipo,
        horas=68,
        min_creditos=0
    )


with transaction.atomic():

    # Preparar os cursos

    curso = Curso.objects.create(
        codigo=f'TA-{identificador}',
        nome='Curso A de teste'
    )

    outro_curso = Curso.objects.create(
        codigo=f'TB-{identificador}',
        nome='Curso B de teste'
    )


    # Preparar as matrizes

    matriz_ativa = criar_matriz(
        curso,
        'Matriz ativa'
    )

    matriz_vigente = criar_matriz(
        curso,
        'Outra matriz vigente'
    )

    matriz_rascunho = criar_matriz(
        curso,
        'Matriz em rascunho',
        'RASCUNHO'
    )

    matriz_arquivada = criar_matriz(
        curso,
        'Matriz arquivada sem vínculo',
        'ARQUIVADA'
    )

    matriz_planejamento = criar_matriz(
        curso,
        'Matriz vinculada a planejamento'
    )

    matriz_progresso = criar_matriz(
        curso,
        'Matriz vinculada a progresso',
        'ARQUIVADA'
    )

    matriz_vazia = criar_matriz(
        curso,
        'Matriz sem disciplinas'
    )

    matriz_outro_curso = criar_matriz(
        outro_curso,
        'Matriz de outro curso'
    )


    # Preparar as disciplinas do catálogo

    disciplina_a = Disciplina.objects.create(
        id_curso=curso,
        codigo=f'A-{identificador}',
        nome='Algoritmos'
    )

    disciplina_b = Disciplina.objects.create(
        id_curso=curso,
        codigo=f'B-{identificador}',
        nome='Banco de Dados'
    )

    disciplina_c = Disciplina.objects.create(
        id_curso=curso,
        codigo=f'C-{identificador}',
        nome='Calculo'
    )


    # Inserir em ordem diferente da ordem esperada

    item_c = adicionar_disciplina(
        matriz_ativa,
        disciplina_c,
        2,
        'OPTATIVA'
    )

    item_b = adicionar_disciplina(
        matriz_ativa,
        disciplina_b,
        1
    )

    item_a = adicionar_disciplina(
        matriz_ativa,
        disciplina_a,
        1
    )


    # Associar a mesma disciplina a outra matriz

    item_outra_matriz = adicionar_disciplina(
        matriz_vigente,
        disciplina_a,
        3
    )

    item_matriz_planejamento = adicionar_disciplina(
        matriz_planejamento,
        disciplina_a,
        1
    )

    item_matriz_progresso = adicionar_disciplina(
        matriz_progresso,
        disciplina_a,
        1
    )


    # Preparar os usuários

    aluno = cadastrar_aluno(
        nome='Aluno de Teste',
        email=f'aluno-{identificador}@example.com',
        senha=senha_teste,
        id_curso=curso.pk,
        id_matriz_ativa=matriz_ativa.pk
    )

    outro_aluno = cadastrar_aluno(
        nome='Outro Aluno de Teste',
        email=f'outro-{identificador}@example.com',
        senha=senha_teste,
        id_curso=curso.pk,
        id_matriz_ativa=matriz_vigente.pk
    )

    coordenador = criar_coordenador(
        nome='Coordenador de Teste',
        email=f'coord-{identificador}@example.com',
        senha=senha_teste,
        id_curso=curso.pk
    )


    # Teste 1 - Consulta sem autenticação

    consultar(
        'Consulta sem autenticação',
        matriz_ativa,
        401
    )


    cliente.force_authenticate(user=aluno)


    # Teste 2 - Consultar a matriz ativa

    resposta = consultar(
        'Consulta da matriz ativa',
        matriz_ativa,
        200
    )

    disciplinas = resposta['resultados']

    assert len(disciplinas) == 3


    # Teste 3 - Conferir a ordenação

    assert [
        disciplina['id_item_matriz']
        for disciplina in disciplinas
    ] == [
        item_a.pk,
        item_b.pk,
        item_c.pk
    ]

    print('Ordenação do catálogo correta: True')


    # Teste 4 - Conferir os dados retornados

    primeira = disciplinas[0]

    assert primeira == {
        'id_item_matriz': item_a.pk,
        'id_matriz': matriz_ativa.pk,
        'id_disciplina': disciplina_a.pk,
        'codigo': disciplina_a.codigo,
        'nome': disciplina_a.nome,
        'semestre': 1,
        'creditos': 4,
        'tipo': 'OBRIGATORIA',
        'horas': 68
    }

    assert disciplinas[2]['tipo'] == 'OPTATIVA'

    print('Dados curriculares corretos: True')


    # Teste 5 - Outra matriz vigente

    resposta = consultar(
        'Consulta de outra matriz vigente',
        matriz_vigente,
        200
    )

    assert len(resposta['resultados']) == 1

    assert (
        resposta['resultados'][0]['id_item_matriz']
        == item_outra_matriz.pk
    )

    assert (
        resposta['resultados'][0]['semestre']
        == 3
    )

    print('Disciplinas isoladas por matriz: True')


    # Teste 6 - Matriz em rascunho

    consultar(
        'Aluno consulta matriz em rascunho',
        matriz_rascunho,
        404
    )


    # Teste 7 - Matriz arquivada sem vínculo

    consultar(
        'Aluno consulta arquivada sem vínculo',
        matriz_arquivada,
        404
    )


    # Teste 8 - Matriz de outro curso

    consultar(
        'Aluno consulta matriz de outro curso',
        matriz_outro_curso,
        404
    )


    # Teste 9 - Matriz sem disciplinas

    resposta = consultar(
        'Consulta de matriz vazia',
        matriz_vazia,
        200
    )

    assert resposta['resultados'] == []

    print('Lista vazia retornada corretamente: True')


        # Teste 10 - Criar planejamento na matriz ativa

    # Simular uma alteração da matriz ativa.
    # O endpoint correspondente será criado na US-02.

    Aluno.objects.filter(
        pk=aluno.pk
    ).update(
        id_matriz_ativa=matriz_planejamento
    )

    planejamento = verificar(
        'Criar planejamento na matriz ativa',
        cliente.post(
            '/api/v1/me/planejamentos/',
            {
                'nome': 'Plano Histórico',
                'id_matriz': matriz_planejamento.pk
            },
            format='json'
        ),
        201
    )

    assert (
        planejamento['id_matriz']
        == matriz_planejamento.pk
    )


    # Retornar à matriz ativa original

    Aluno.objects.filter(
        pk=aluno.pk
    ).update(
        id_matriz_ativa=matriz_ativa
    )


    # Teste 11 - Verificar as matrizes arquivadas

    matriz_ativa.status = 'ARQUIVADA'

    matriz_ativa.save(
        update_fields=['status']
    )

    resposta = consultar(
        'Matriz ativa arquivada',
        matriz_ativa,
        200
    )

    assert len(resposta['resultados']) == 3


    matriz_planejamento.status = 'ARQUIVADA'

    matriz_planejamento.save(
        update_fields=['status']
    )

    resposta = consultar(
        'Matriz arquivada com planejamento próprio',
        matriz_planejamento,
        200
    )

    assert (
        resposta['resultados'][0]['id_item_matriz']
        == item_matriz_planejamento.pk
    )


    # Teste 12 - Matriz arquivada com progresso

    Progresso.objects.create(
        id_aluno_id=aluno.pk,
        id_item_matriz=item_matriz_progresso,
        situacao='CURSADA'
    )

    resposta = consultar(
        'Matriz arquivada com progresso próprio',
        matriz_progresso,
        200
    )

    assert (
        resposta['resultados'][0]['id_item_matriz']
        == item_matriz_progresso.pk
    )


    # Teste 13 - Vínculos não compartilhados
    # com outros alunos

    cliente.force_authenticate(
        user=outro_aluno
    )

    consultar(
        'Matriz ativa arquivada de outro aluno',
        matriz_ativa,
        404
    )

    consultar(
        'Matriz vinculada ao plano de outro aluno',
        matriz_planejamento,
        404
    )

    consultar(
        'Matriz vinculada ao progresso de outro aluno',
        matriz_progresso,
        404
    )


    # Teste 14 - Consultas pelo coordenador

    cliente.force_authenticate(
        user=coordenador
    )

    consultar(
        'Coordenador consulta matriz vigente',
        matriz_vigente,
        200
    )

    consultar(
        'Coordenador consulta matriz em rascunho',
        matriz_rascunho,
        200
    )

    consultar(
        'Coordenador consulta matriz arquivada',
        matriz_arquivada,
        200
    )

    consultar(
        'Coordenador consulta matriz de outro curso',
        matriz_outro_curso,
        404
    )


    # Teste 15 - Matriz inexistente

    verificar(
        'Consulta de matriz inexistente',
        cliente.get(
            '/api/v1/matrizes/0/disciplinas/'
        ),
        404
    )


    # Teste 16 - Consulta somente de leitura

    assert MatrizDisciplina.objects.filter(
        id_matriz=matriz_ativa
    ).count() == 3

    assert Planejamento.objects.filter(
        pk=planejamento['id_planejamento']
    ).exists()

    print('Registros originais preservados: True')


    # Reverter registros temporários

    cliente.force_authenticate(user=None)

    transaction.set_rollback(True)


# Confirmar a reversão dos registros

assert not Usuario.objects.filter(
    pk__in=[
        aluno.pk,
        outro_aluno.pk,
        coordenador.pk
    ]
).exists()

assert not Curso.objects.filter(
    pk__in=[
        curso.pk,
        outro_curso.pk
    ]
).exists()

assert not Matriz.objects.filter(
    id_curso_id__in=[
        curso.pk,
        outro_curso.pk
    ]
).exists()

assert not Disciplina.objects.filter(
    id_curso_id=curso.pk
).exists()

assert not Planejamento.objects.filter(
    pk=planejamento['id_planejamento']
).exists()

assert not Progresso.objects.filter(
    id_aluno_id=aluno.pk
).exists()

print('Registros temporários revertidos: True')
print('Todos os testes passaram.')
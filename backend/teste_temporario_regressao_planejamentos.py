from secrets import token_urlsafe
from uuid import uuid4

from django.db import transaction
from rest_framework.test import APIClient

from apps.cursos.models import Curso
from apps.disciplinas.models import Disciplina
from apps.matrizes.models import Matriz, MatrizDisciplina
from apps.usuarios.models import Usuario, Aluno
from apps.usuarios.servicos import criar_coordenador

from apps.planejamentos.models import (
    Planejamento,
    SemestrePlanejamento,
    ItemPlanejamento
)


identificador = uuid4().hex[:10]
senha = token_urlsafe(24)

api = '/api/v1/'
rota_planos = f'{api}me/planejamentos/'


def requisitar(
    cliente,
    descricao,
    metodo,
    rota,
    esperado,
    dados=None
):

    operacao = getattr(cliente, metodo.lower())

    if dados is None:
        resposta = operacao(rota)
    else:
        resposta = operacao(
            rota,
            dados,
            format='json'
        )

    print(f'{descricao}: {resposta.status_code}')

    assert resposta.status_code == esperado, (
        f'{descricao}: esperava {esperado}, '
        f'recebeu {resposta.status_code}'
    )

    return resposta.data


def autenticar(cliente, email):

    cliente.credentials()

    resposta = requisitar(
        cliente,
        'Login',
        'POST',
        f'{api}auth/login/',
        200,
        {
            'email': email,
            'senha': senha
        }
    )

    cliente.credentials(
        HTTP_AUTHORIZATION=(
            f"Bearer {resposta['access']}"
        )
    )

    return resposta


with transaction.atomic():

    # ==================================================
    # 1. Preparar registros acadêmicos temporários
    # ==================================================

    curso = Curso.objects.create(
        codigo=f'TESTE-{identificador}',
        nome='Curso de regressão'
    )

    matriz_ativa = Matriz.objects.create(
        id_curso=curso,
        titulo='Matriz ativa',
        ano=2026,
        versao=1,
        status='VIGENTE'
    )

    matriz_plano = Matriz.objects.create(
        id_curso=curso,
        titulo='Matriz do planejamento',
        ano=2026,
        versao=1,
        status='VIGENTE'
    )

    itens_matriz = []

    for numero in range(1, 4):

        disciplina = Disciplina.objects.create(
            id_curso=curso,
            codigo=f'T{identificador}{numero}',
            nome=f'Disciplina {numero}'
        )

        item = MatrizDisciplina.objects.create(
            id_matriz=matriz_plano,
            id_disciplina=disciplina,
            semestre=numero,
            creditos=4,
            horas=68,
            tipo='OBRIGATORIA',
            min_creditos=0
        )

        itens_matriz.append(item)

    item_outra_matriz = (
        MatrizDisciplina.objects.create(
            id_matriz=matriz_ativa,
            id_disciplina=disciplina,
            semestre=1,
            creditos=4,
            horas=68,
            tipo='OBRIGATORIA',
            min_creditos=0
        )
    )


    cliente = APIClient(HTTP_HOST='localhost')
    cliente_outro = APIClient(HTTP_HOST='localhost')
    cliente_coord = APIClient(HTTP_HOST='localhost')

    email_aluno = (
        f'aluno-{identificador}@example.com'
    )

    email_outro = (
        f'outro-{identificador}@example.com'
    )

    email_coord = (
        f'coord-{identificador}@example.com'
    )


    # ==================================================
    # 2. Cadastro e autenticação
    # ==================================================

    requisitar(
        cliente,
        'Planejamentos sem autenticação',
        'GET',
        rota_planos,
        401
    )

    for email in [email_aluno, email_outro]:

        requisitar(
            cliente,
            'Cadastrar aluno pela API',
            'POST',
            f'{api}auth/cadastro/',
            201,
            {
                'nome': 'Aluno de Regressão',
                'email': email,
                'senha': senha,
                'id_curso': curso.pk,
                'id_matriz_ativa': matriz_ativa.pk
            }
        )

    coordenador = criar_coordenador(
        nome='Coordenador de Regressão',
        email=email_coord,
        senha=senha,
        id_curso=curso.pk
    )

    login = autenticar(
        cliente,
        email_aluno
    )

    assert login['perfil']['papel'] == 'ALUNO'

    id_aluno = login['perfil']['id_usuario']

    perfil = requisitar(
        cliente,
        'Consultar perfil com JWT',
        'GET',
        f'{api}me/',
        200
    )

    assert perfil['id_usuario'] == id_aluno
    assert perfil['id_matriz_ativa'] == matriz_ativa.pk


    # ==================================================
    # 3. Consultar catálogo curricular
    # ==================================================

    rota_catalogo = (
        f'{api}matrizes/'
        f'{matriz_plano.pk}/disciplinas/'
    )

    catalogo = requisitar(
        cliente,
        'Consultar catálogo com JWT',
        'GET',
        rota_catalogo,
        200
    )

    assert [
        item['id_item_matriz']
        for item in catalogo['resultados']
    ] == [
        item.pk
        for item in itens_matriz
    ]


    # ==================================================
    # 4. Criar e renomear planejamentos
    # ==================================================

        # Impedir criação em matriz vigente não ativa

    requisitar(
        cliente,
        'Impedir criação em matriz vigente não ativa',
        'POST',
        rota_planos,
        400,
        {
            'nome': 'Plano Não Permitido',
            'id_matriz': matriz_plano.pk
        }
    )

    assert not Planejamento.objects.filter(
        id_aluno_id=id_aluno
    ).exists()

    print('Criação indevida impedida: True')


    # Criar um planejamento na matriz ativa original

    plano_original = requisitar(
        cliente,
        'Criar plano na matriz ativa original',
        'POST',
        rota_planos,
        201,
        {
            'nome': 'Plano Principal',
            'id_matriz': matriz_ativa.pk
        }
    )

    assert (
        plano_original['id_matriz']
        == matriz_ativa.pk
    )


    # Simular a alteração da matriz ativa

    Aluno.objects.filter(
        pk=id_aluno
    ).update(
        id_matriz_ativa=matriz_plano
    )


    perfil_atualizado = requisitar(
        cliente,
        'Consultar perfil após alteração da matriz',
        'GET',
        f'{api}me/',
        200
    )

    assert (
        perfil_atualizado['id_matriz_ativa']
        == matriz_plano.pk
    )


    # Rejeitar a matriz antiga enviada por um
    # frontend que ainda possui o perfil desatualizado

    requisitar(
        cliente,
        'Impedir criação usando a antiga matriz ativa',
        'POST',
        rota_planos,
        400,
        {
            'nome': 'Plano Desatualizado',
            'id_matriz': matriz_ativa.pk
        }
    )


    # Confirmar que o planejamento antigo não mudou

    assert (
        Planejamento.objects.get(
            pk=plano_original['id_planejamento']
        ).id_matriz_id
        == matriz_ativa.pk
    )

    print('Matriz do planejamento anterior preservada: True')


    dados_plano = {
        'nome': 'Plano Principal',
        'id_matriz': matriz_plano.pk
    }

    plano = requisitar(
        cliente,
        'Criar planejamento',
        'POST',
        rota_planos,
        201,
        dados_plano
    )

    id_plano = plano['id_planejamento']
    
    assert plano['id_matriz'] == matriz_plano.pk

    print('Criação na nova matriz ativa: True')
    print('Mesmo nome em matrizes diferentes permitido: True')

    rota_plano = f'{rota_planos}{id_plano}/'

    requisitar(
        cliente,
        'Impedir nome duplicado',
        'POST',
        rota_planos,
        409,
        {
            'nome': '  plano principal  ',
            'id_matriz': matriz_plano.pk
        }
    )

    segundo_plano = requisitar(
        cliente,
        'Criar segundo planejamento',
        'POST',
        rota_planos,
        201,
        {
            'nome': 'Plano Alternativo',
            'id_matriz': matriz_plano.pk
        }
    )

    id_segundo = segundo_plano['id_planejamento']

    rota_segundo = (
        f'{rota_planos}{id_segundo}/'
    )

    requisitar(
        cliente,
        'Impedir renomeação para nome ocupado',
        'PATCH',
        rota_segundo,
        409,
        {'nome': 'Plano Principal'}
    )

    requisitar(
        cliente,
        'Renomear planejamento',
        'PATCH',
        rota_plano,
        200,
        {'nome': 'Plano Revisado'}
    )


    # ==================================================
    # 5. Criar e editar semestres
    # ==================================================

    rota_semestres = f'{rota_plano}semestres/'
    rota_itens = f'{rota_plano}disciplinas/'

    semestres = []

    for ordem in [1, 2]:

        semestre = requisitar(
            cliente,
            f'Criar semestre {ordem}',
            'POST',
            rota_semestres,
            201,
            {
                'nome': f'Semestre {ordem}',
                'ordem': ordem
            }
        )

        semestres.append(
            semestre['id_semestre_planejamento']
        )

    semestre_a, semestre_b = semestres

    requisitar(
        cliente,
        'Impedir semestre com ordem duplicada',
        'POST',
        rota_semestres,
        409,
        {
            'nome': 'Semestre repetido',
            'ordem': 1
        }
    )

    requisitar(
        cliente,
        'Impedir alteração para ordem ocupada',
        'PATCH',
        f'{rota_semestres}{semestre_b}/',
        409,
        {'ordem': 1}
    )

    requisitar(
        cliente,
        'Renomear semestre',
        'PATCH',
        f'{rota_semestres}{semestre_a}/',
        200,
        {'nome': 'Primeiro semestre'}
    )


    # ==================================================
    # 6. Adicionar disciplinas
    # ==================================================

    ids_itens = []

    for item_matriz in itens_matriz:

        item = requisitar(
            cliente,
            'Adicionar disciplina',
            'POST',
            rota_itens,
            201,
            {
                'id_semestre_planejamento': semestre_a,
                'id_item_matriz': item_matriz.pk
            }
        )

        ids_itens.append(
            item['id_item_planejamento']
        )

    item_a, item_b, item_c = ids_itens

    requisitar(
        cliente,
        'Impedir disciplina duplicada em outro semestre',
        'POST',
        rota_itens,
        409,
        {
            'id_semestre_planejamento': semestre_b,
            'id_item_matriz': itens_matriz[0].pk
        }
    )

    requisitar(
        cliente,
        'Impedir disciplina de outra matriz',
        'POST',
        rota_itens,
        404,
        {
            'id_semestre_planejamento': semestre_b,
            'id_item_matriz': item_outra_matriz.pk
        }
    )


    # ==================================================
    # 7. Mover e reordenar disciplinas
    # ==================================================

    requisitar(
        cliente,
        'Mover disciplina',
        'PATCH',
        f'{rota_itens}{item_b}/',
        200,
        {
            'id_semestre_planejamento': semestre_b
        }
    )

    requisitar(
        cliente,
        'Reordenar disciplinas',
        'PUT',
        f'{rota_semestres}{semestre_a}/ordenacao/',
        200,
        {'itens': [item_c, item_a]}
    )

    requisitar(
        cliente,
        'Impedir exclusão de semestre ocupado',
        'DELETE',
        f'{rota_semestres}{semestre_a}/',
        409
    )


    # ==================================================
    # 8. Renovar JWT e recuperar planejamento
    # ==================================================

    renovacao = requisitar(
        cliente,
        'Renovar access token',
        'POST',
        f'{api}auth/refresh/',
        200,
        {'refresh': login['refresh']}
    )

    novo_cliente = APIClient(
        HTTP_HOST='localhost'
    )

    novo_cliente.credentials(
        HTTP_AUTHORIZATION=(
            f"Bearer {renovacao['access']}"
        )
    )

    detalhe = requisitar(
        novo_cliente,
        'Recuperar planejamento após renovação',
        'GET',
        rota_plano,
        200
    )

    assert detalhe['nome'] == 'Plano Revisado'

    primeiro = detalhe['semestres'][0]
    segundo = detalhe['semestres'][1]

    assert primeiro['nome'] == 'Primeiro semestre'

    assert [
        item['id_item_planejamento']
        for item in primeiro['disciplinas']
    ] == [item_c, item_a]

    assert [
        item['ordem']
        for item in primeiro['disciplinas']
    ] == [1, 2]

    assert [
        item['id_item_planejamento']
        for item in segundo['disciplinas']
    ] == [item_b]

    print(
        'Dados recuperados após renovação: True'
    )


    # ==================================================
    # 9. Verificar isolamento entre usuários
    # ==================================================

    autenticar(
        cliente_outro,
        email_outro
    )

    resposta = requisitar(
        cliente_outro,
        'Listar planejamentos de outro aluno',
        'GET',
        rota_planos,
        200
    )

    assert resposta['resultados'] == []

    requisitar(
        cliente_outro,
        'Outro aluno consulta planejamento privado',
        'GET',
        rota_plano,
        404
    )

    requisitar(
        cliente_outro,
        'Outro aluno tenta editar planejamento',
        'PATCH',
        rota_plano,
        404,
        {'nome': 'Alteração indevida'}
    )

    requisitar(
        cliente_outro,
        'Outro aluno tenta excluir planejamento',
        'DELETE',
        rota_plano,
        404
    )

    autenticar(
        cliente_coord,
        email_coord
    )

    requisitar(
        cliente_coord,
        'Coordenador consulta planejamentos',
        'GET',
        rota_planos,
        403
    )

    requisitar(
        cliente_coord,
        'Coordenador consulta catálogo curricular',
        'GET',
        rota_catalogo,
        200
    )


    # ==================================================
    # 10. Verificar planejamento histórico
    # ==================================================

    requisitar(
        novo_cliente,
        'Excluir planejamento da matriz anterior',
        'DELETE',
        (
            f"{rota_planos}"
            f"{plano_original['id_planejamento']}/"
        ),
        204
    )


    requisitar(
        novo_cliente,
        'Excluir planejamento alternativo',
        'DELETE',
        rota_segundo,
        204
    )

    # Simular arquivamento da matriz.
    # O endpoint administrativo será implementado
    # posteriormente na US-03.

    matriz_plano.status = 'ARQUIVADA'

    matriz_plano.save(
        update_fields=['status']
    )

    requisitar(
        novo_cliente,
        'Consultar catálogo histórico próprio',
        'GET',
        rota_catalogo,
        200
    )

    requisitar(
        novo_cliente,
        'Consultar planejamento histórico',
        'GET',
        rota_plano,
        200
    )

    requisitar(
        novo_cliente,
        'Editar planejamento histórico',
        'PATCH',
        rota_plano,
        200,
        {'nome': 'Plano Histórico'}
    )

    requisitar(
        novo_cliente,
        'Impedir novo plano em matriz arquivada',
        'POST',
        rota_planos,
        400,
        {
            'nome': 'Novo Plano',
            'id_matriz': matriz_plano.pk
        }
    )

    # Retornar a uma matriz vigente para que
    # apenas o planejamento histórico mantenha
    # o vínculo com a matriz arquivada.

    Aluno.objects.filter(
        pk=id_aluno
    ).update(
        id_matriz_ativa=matriz_ativa
    )


    detalhe_historico = requisitar(
        novo_cliente,
        'Consultar plano após nova mudança de matriz',
        'GET',
        rota_plano,
        200
    )

    assert (
        detalhe_historico['id_matriz']
        == matriz_plano.pk
    )

    print('Vínculo histórico preservado: True')


    requisitar(
        cliente_outro,
        'Outro aluno consulta catálogo histórico',
        'GET',
        rota_catalogo,
        404
    )


    # ==================================================
    # 11. Remover disciplinas e excluir planejamento
    # ==================================================

    requisitar(
        novo_cliente,
        'Remover disciplina do segundo semestre',
        'DELETE',
        f'{rota_itens}{item_b}/',
        204
    )

    requisitar(
        novo_cliente,
        'Excluir semestre vazio',
        'DELETE',
        f'{rota_semestres}{semestre_b}/',
        204
    )

    requisitar(
        novo_cliente,
        'Excluir planejamento principal',
        'DELETE',
        rota_plano,
        204
    )

    assert not Planejamento.objects.filter(
        pk=id_plano
    ).exists()

    assert not SemestrePlanejamento.objects.filter(
        id_planejamento_id=id_plano
    ).exists()

    assert not ItemPlanejamento.objects.filter(
        pk__in=ids_itens
    ).exists()

    print('Exclusão em cascata correta: True')

    assert Matriz.objects.filter(
        pk=matriz_plano.pk
    ).exists()

    assert MatrizDisciplina.objects.filter(
        id_matriz=matriz_plano
    ).count() == 3

    assert Disciplina.objects.filter(
        id_curso=curso
    ).count() == 3

    print('Catálogo curricular preservado: True')


    # O aluno não possui mais vínculo com essa matriz.

    requisitar(
        novo_cliente,
        'Catálogo arquivado sem vínculo restante',
        'GET',
        rota_catalogo,
        404
    )

    requisitar(
        cliente_coord,
        'Coordenador mantém acesso ao catálogo',
        'GET',
        rota_catalogo,
        200
    )

    resposta = requisitar(
        novo_cliente,
        'Listar planejamentos após exclusão',
        'GET',
        rota_planos,
        200
    )

    assert resposta['resultados'] == []


    # ==================================================
    # 12. Confirmar proteção sem JWT
    # ==================================================

    novo_cliente.credentials()

    requisitar(
        novo_cliente,
        'Consulta após remover credenciais',
        'GET',
        rota_planos,
        401
    )


    # ==================================================
    # 13. Reverter registros temporários
    # ==================================================

    transaction.set_rollback(True)


assert not Curso.objects.filter(
    pk=curso.pk
).exists()

assert not Usuario.objects.filter(
    email__in=[
        email_aluno,
        email_outro,
        email_coord
    ]
).exists()

assert not Matriz.objects.filter(
    pk__in=[
        matriz_ativa.pk,
        matriz_plano.pk
    ]
).exists()

assert not Disciplina.objects.filter(
    id_curso_id=curso.pk
).exists()

assert not Planejamento.objects.filter(
    pk__in=[
        id_plano,
        id_segundo,
        plano_original['id_planejamento']
    ]
).exists()

assert not ItemPlanejamento.objects.filter(
    pk__in=ids_itens
).exists()

print('Registros temporários revertidos: True')
print('Todos os testes de regressão passaram.')
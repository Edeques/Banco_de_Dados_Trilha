from secrets import token_urlsafe
from uuid import uuid4

from django.db import IntegrityError, transaction

from rest_framework.test import APIClient

from apps.cursos.models import Curso
from apps.disciplinas.models import Disciplina
from apps.matrizes.models import Matriz, MatrizDisciplina
from apps.usuarios.models import Usuario

from apps.usuarios.servicos import (
    cadastrar_aluno,
    criar_coordenador
)

from apps.planejamentos.models import (
    Planejamento,
    ItemPlanejamento
)


cliente = APIClient(HTTP_HOST='localhost')

identificador = uuid4().hex[:10]
senha_teste = token_urlsafe(24)

rota = '/api/v1/me/planejamentos/'


def verificar(descricao, resposta, esperado):

    print(f'{descricao}: {resposta.status_code}')

    assert resposta.status_code == esperado, (
        f'{descricao}: esperava {esperado}, '
        f'recebeu {resposta.status_code}'
    )

    return resposta.data


def verificar_ordem(id_semestre, itens_esperados):

    itens = list(
        ItemPlanejamento.objects
        .filter(
            id_semestre_planejamento_id=id_semestre
        )
        .order_by('ordem')
        .values_list(
            'id_item_planejamento',
            'ordem'
        )
    )

    esperado = [
        (id_item, ordem)
        for ordem, id_item in enumerate(
            itens_esperados,
            start=1
        )
    ]

    assert itens == esperado, (
        f'Ordem esperada: {esperado}; '
        f'Ordem encontrada: {itens}'
    )

    print(
        f'Ordem do semestre {id_semestre}: '
        f'{itens}'
    )


with transaction.atomic():

    # Preparar registros temporários

    curso = Curso.objects.create(
        codigo=f'TESTE-{identificador}',
        nome='Curso de teste'
    )

    matriz = Matriz.objects.create(
        id_curso=curso,
        titulo='Matriz de teste',
        ano=2026,
        versao=1,
        qtd_optativas_necessarias=0,
        status='VIGENTE'
    )

    itens_matriz = []

    for numero in range(1, 5):

        disciplina = Disciplina.objects.create(
            id_curso=curso,
            codigo=f'T{identificador[:6]}{numero}',
            nome=f'Disciplina {numero}'
        )

        item_matriz = MatrizDisciplina.objects.create(
            id_matriz=matriz,
            id_disciplina=disciplina,
            semestre=1,
            creditos=4,
            tipo='OBRIGATORIA',
            horas=68,
            min_creditos=0
        )

        itens_matriz.append(item_matriz)


    aluno = cadastrar_aluno(
        nome='Aluno de Teste',
        email=f'ordem-{identificador}@example.com',
        senha=senha_teste,
        id_curso=curso.pk,
        id_matriz_ativa=matriz.pk
    )

    cliente.force_authenticate(user=aluno)


    # Criar planejamento

    planejamento = verificar(
        'Criar planejamento',
        cliente.post(
            rota,
            {
                'nome': 'Plano de Teste',
                'id_matriz': matriz.pk
            },
            format='json'
        ),
        201
    )

    id_plano = planejamento['id_planejamento']

    rota_plano = f'{rota}{id_plano}/'

    rota_semestres = f'{rota_plano}semestres/'
    rota_itens = f'{rota_plano}disciplinas/'


    # Criar dois semestres

    semestre_a = verificar(
        'Criar semestre 1',
        cliente.post(
            rota_semestres,
            {
                'nome': 'Semestre 1',
                'ordem': 1
            },
            format='json'
        ),
        201
    )

    semestre_b = verificar(
        'Criar semestre 2',
        cliente.post(
            rota_semestres,
            {
                'nome': 'Semestre 2',
                'ordem': 2
            },
            format='json'
        ),
        201
    )

    id_semestre_a = (
        semestre_a['id_semestre_planejamento']
    )

    id_semestre_b = (
        semestre_b['id_semestre_planejamento']
    )


    def adicionar(
        item_matriz,
        id_semestre,
        ordem_esperada
    ):

        resposta = verificar(
            'Adicionar disciplina',
            cliente.post(
                rota_itens,
                {
                    'id_semestre_planejamento': (
                        id_semestre
                    ),
                    'id_item_matriz': item_matriz.pk
                },
                format='json'
            ),
            201
        )

        assert resposta['ordem'] == ordem_esperada

        return resposta['id_item_planejamento']


    # Teste 1 - Inclusão consecutiva

    item_a = adicionar(
        itens_matriz[0],
        id_semestre_a,
        1
    )

    item_b = adicionar(
        itens_matriz[1],
        id_semestre_a,
        2
    )

    item_c = adicionar(
        itens_matriz[2],
        id_semestre_a,
        3
    )

    item_d = adicionar(
        itens_matriz[3],
        id_semestre_b,
        1
    )

    verificar_ordem(
        id_semestre_a,
        [item_a, item_b, item_c]
    )

    verificar_ordem(
        id_semestre_b,
        [item_d]
    )

    print('Inclusão consecutiva: True')


    # Teste 2 - Movimentar disciplina

    resposta = verificar(
        'Mover disciplina para outro semestre',
        cliente.patch(
            f'{rota_itens}{item_b}/',
            {
                'id_semestre_planejamento': (
                    id_semestre_b
                )
            },
            format='json'
        ),
        200
    )

    assert resposta['id_item_planejamento'] == item_b
    assert resposta['ordem'] == 2

    verificar_ordem(
        id_semestre_a,
        [item_a, item_c]
    )

    verificar_ordem(
        id_semestre_b,
        [item_d, item_b]
    )

    print('Movimentação e compactação: True')


    # Teste 3 - Movimentar para o próprio semestre

    verificar(
        'Mover para o próprio semestre',
        cliente.patch(
            f'{rota_itens}{item_d}/',
            {
                'id_semestre_planejamento': (
                    id_semestre_b
                )
            },
            format='json'
        ),
        200
    )

    verificar_ordem(
        id_semestre_b,
        [item_d, item_b]
    )

    print('Ordem preservada no próprio semestre: True')


    # Teste 4 - Remover a primeira disciplina

    verificar(
        'Remover primeira disciplina',
        cliente.delete(
            f'{rota_itens}{item_a}/'
        ),
        204
    )

    verificar_ordem(
        id_semestre_a,
        [item_c]
    )

    print('Compactação após remoção: True')


    # Teste 5 - Adicionar novamente

    novo_item_a = adicionar(
        itens_matriz[0],
        id_semestre_a,
        2
    )

    verificar_ordem(
        id_semestre_a,
        [item_c, novo_item_a]
    )

    print('Reinclusão ao final do semestre: True')


    # Teste 6 - Consultar lista de disciplinas

    resposta = verificar(
        'Listar disciplinas',
        cliente.get(rota_itens),
        200
    )

    ids_retornados = [
        item['id_item_planejamento']
        for item in resposta['resultados']
    ]

    assert ids_retornados == [
        item_c,
        novo_item_a,
        item_d,
        item_b
    ]

    print('Listagem respeita a ordem: True')


    # Teste 7 - Consultar detalhes

    resposta = verificar(
        'Consultar detalhes do planejamento',
        cliente.get(rota_plano),
        200
    )

    ordens_esperadas = {
        id_semestre_a: [
            item_c,
            novo_item_a
        ],
        id_semestre_b: [
            item_d,
            item_b
        ]
    }

    for semestre in resposta['semestres']:

        id_semestre = (
            semestre['id_semestre_planejamento']
        )

        itens = semestre['disciplinas']

        assert [
            item['id_item_planejamento']
            for item in itens
        ] == ordens_esperadas[id_semestre]

        assert [
            item['ordem']
            for item in itens
        ] == list(
            range(1, len(itens) + 1)
        )

    print('Detalhamento respeita a ordem: True')


    # Teste 8 - Proibir posições repetidas no banco

    try:

        with transaction.atomic():

            ItemPlanejamento.objects.filter(
                pk=novo_item_a
            ).update(
                ordem=1
            )

    except IntegrityError as erro:

        restricao = getattr(
            getattr(
                erro.__cause__,
                'diag',
                None
            ),
            'constraint_name',
            None
        )

        assert restricao == (
            'uq_item_ordem_semestre'
        )

        print('Posições repetidas proibidas: True')

    else:

        raise AssertionError(
            'O banco permitiu posições repetidas.'
        )


    # Teste 9 - Proibir posição zero

    try:

        with transaction.atomic():

            ItemPlanejamento.objects.filter(
                pk=item_c
            ).update(
                ordem=0
            )

    except IntegrityError as erro:

        restricao = getattr(
            getattr(
                erro.__cause__,
                'diag',
                None
            ),
            'constraint_name',
            None
        )

        assert restricao == 'chk_item_ordem'

        print('Posição zero proibida: True')

    else:

        raise AssertionError(
            'O banco permitiu posição zero.'
        )


    # Teste 10 - Preservar posições válidas

    verificar_ordem(
        id_semestre_a,
        [item_c, novo_item_a]
    )

    verificar_ordem(
        id_semestre_b,
        [item_d, item_b]
    )


    # Teste 11 - Preservar a matriz original

    assert MatrizDisciplina.objects.filter(
        id_matriz=matriz,
        semestre=1
    ).count() == 4

    print('Matriz curricular preservada: True')

        # Teste 12 - Preparar a reordenação

    rota_ordenacao = (
        f'{rota_semestres}'
        f'{id_semestre_a}/ordenacao/'
    )

    def reordenar(descricao, dados, esperado):

        return verificar(
            descricao,
            cliente.put(
                rota_ordenacao,
                dados,
                format='json'
            ),
            esperado
        )


    def obter_data_atualizacao():

        return Planejamento.objects.get(
            pk=id_plano
        ).atualizado_em


    # Teste 13 - Inverter duas disciplinas

    data_anterior = obter_data_atualizacao()

    resposta = reordenar(
        'Inverter duas disciplinas',
        {
            'itens': [
                novo_item_a,
                item_c
            ]
        },
        200
    )

    verificar_ordem(
        id_semestre_a,
        [novo_item_a, item_c]
    )

    assert [
        item['id_item_planejamento']
        for item in resposta['disciplinas']
    ] == [
        novo_item_a,
        item_c
    ]

    assert [
        item['ordem']
        for item in resposta['disciplinas']
    ] == [1, 2]

    assert obter_data_atualizacao() > data_anterior

    print('Data de atualização modificada: True')


    # Teste 14 - Adicionar um terceiro item
    # ao semestre A por movimentação

    verificar(
        'Mover terceiro item para o semestre 1',
        cliente.patch(
            f'{rota_itens}{item_b}/',
            {
                'id_semestre_planejamento': (
                    id_semestre_a
                )
            },
            format='json'
        ),
        200
    )

    verificar_ordem(
        id_semestre_a,
        [
            novo_item_a,
            item_c,
            item_b
        ]
    )


    # Teste 15 - Reordenar três disciplinas

    ordem_desejada = [
        item_b,
        novo_item_a,
        item_c
    ]

    resposta = reordenar(
        'Reordenar três disciplinas',
        {'itens': ordem_desejada},
        200
    )

    verificar_ordem(
        id_semestre_a,
        ordem_desejada
    )

    verificar_ordem(
        id_semestre_b,
        [item_d]
    )

    print('Reordenação de três itens: True')


    # Teste 16 - Repetir a ordem atual

    data_anterior = obter_data_atualizacao()

    reordenar(
        'Repetir a ordem atual',
        {'itens': ordem_desejada},
        200
    )

    assert (
        obter_data_atualizacao()
        == data_anterior
    )

    print('Data preservada sem alteração: True')


    # Teste 17 - Identificadores repetidos

    reordenar(
        'Identificadores repetidos',
        {
            'itens': [
                item_b,
                item_b,
                item_c
            ]
        },
        400
    )


    # Teste 18 - Identificador inválido

    reordenar(
        'Identificador igual a zero',
        {
            'itens': [
                item_b,
                novo_item_a,
                0
            ]
        },
        400
    )


    # Teste 19 - Campo obrigatório ausente

    reordenar(
        'Campo itens ausente',
        {},
        400
    )


    # Teste 20 - Formato inválido

    reordenar(
        'Formato inválido da lista',
        {'itens': 'lista inválida'},
        400
    )


    # Teste 21 - Campos adicionais

    reordenar(
        'Campo adicional não permitido',
        {
            'itens': ordem_desejada,
            'nome': 'Nome indevido'
        },
        400
    )


    # Teste 22 - Lista incompleta

    reordenar(
        'Lista incompleta',
        {
            'itens': [
                item_b,
                novo_item_a
            ]
        },
        409
    )


    # Teste 23 - Item de outro semestre

    reordenar(
        'Item de outro semestre',
        {
            'itens': [
                item_b,
                novo_item_a,
                item_d
            ]
        },
        409
    )


    # Teste 24 - Item inexistente

    # item_a foi excluído no teste 4.

    reordenar(
        'Item inexistente',
        {
            'itens': [
                item_b,
                novo_item_a,
                item_a
            ]
        },
        409
    )


    # Teste 25 - Lista vazia para semestre ocupado

    reordenar(
        'Lista vazia para semestre ocupado',
        {'itens': []},
        409
    )


    # Teste 26 - Preservar dados após erros

    verificar_ordem(
        id_semestre_a,
        ordem_desejada
    )

    verificar_ordem(
        id_semestre_b,
        [item_d]
    )

    assert (
        obter_data_atualizacao()
        == data_anterior
    )

    print('Ordem e data preservadas após erros: True')


    # Teste 27 - Consultar o planejamento atualizado

    resposta = verificar(
        'Consultar planejamento reordenado',
        cliente.get(rota_plano),
        200
    )

    semestre_retornado = next(
        semestre
        for semestre in resposta['semestres']
        if (
            semestre['id_semestre_planejamento']
            == id_semestre_a
        )
    )

    assert [
        item['id_item_planejamento']
        for item in semestre_retornado['disciplinas']
    ] == ordem_desejada

    print('Nova ordem recuperada pela API: True')


    # Teste 28 - Reordenar um semestre vazio

    semestre_vazio = verificar(
        'Criar semestre vazio',
        cliente.post(
            rota_semestres,
            {
                'nome': 'Semestre 3',
                'ordem': 3
            },
            format='json'
        ),
        201
    )

    id_semestre_vazio = (
        semestre_vazio['id_semestre_planejamento']
    )

    rota_ordenacao_vazio = (
        f'{rota_semestres}'
        f'{id_semestre_vazio}/ordenacao/'
    )

    data_semestre_vazio = obter_data_atualizacao()

    resposta = verificar(
        'Reordenar semestre vazio',
        cliente.put(
            rota_ordenacao_vazio,
            {'itens': []},
            format='json'
        ),
        200
    )

    assert resposta['disciplinas'] == []

    assert (
        obter_data_atualizacao()
        == data_semestre_vazio
    )


    # Teste 29 - Semestre de outro planejamento

    outro_plano = verificar(
        'Criar outro planejamento',
        cliente.post(
            rota,
            {
                'nome': 'Outro Plano',
                'id_matriz': matriz.pk
            },
            format='json'
        ),
        201
    )

    outro_id_plano = outro_plano['id_planejamento']

    verificar(
        'Semestre não pertence ao planejamento',
        cliente.put(
            f'{rota}{outro_id_plano}/semestres/'
            f'{id_semestre_a}/ordenacao/',
            {'itens': ordem_desejada},
            format='json'
        ),
        404
    )


    # Teste 30 - Outro aluno

    outro_aluno = cadastrar_aluno(
        nome='Outro Aluno de Teste',
        email=f'outro-{identificador}@example.com',
        senha=senha_teste,
        id_curso=curso.pk,
        id_matriz_ativa=matriz.pk
    )

    cliente.force_authenticate(
        user=outro_aluno
    )

    reordenar(
        'Reordenação por outro aluno',
        {'itens': ordem_desejada},
        404
    )


    # Teste 31 - Coordenador

    coordenador = criar_coordenador(
        nome='Coordenador de Teste',
        email=f'coord-{identificador}@example.com',
        senha=senha_teste,
        id_curso=curso.pk
    )

    cliente.force_authenticate(
        user=coordenador
    )

    reordenar(
        'Reordenação por coordenador',
        {'itens': ordem_desejada},
        403
    )


    # Teste 32 - Usuário não autenticado

    cliente.force_authenticate(user=None)

    reordenar(
        'Reordenação sem autenticação',
        {'itens': ordem_desejada},
        401
    )


    # Teste 33 - Verificação final

    verificar_ordem(
        id_semestre_a,
        ordem_desejada
    )

    verificar_ordem(
        id_semestre_b,
        [item_d]
    )

    verificar_ordem(
        id_semestre_vazio,
        []
    )

    assert (
        obter_data_atualizacao()
        == data_semestre_vazio
    )

    assert ItemPlanejamento.objects.filter(
        id_semestre_planejamento__id_planejamento_id=id_plano
    ).count() == 4

    assert MatrizDisciplina.objects.filter(
        id_matriz=matriz,
        semestre=1
    ).count() == 4

    print('Todas as disciplinas preservadas: True')
    print('Matriz original preservada: True')
    print('Regras de autorização respeitadas: True')


    # Reverter registros temporários

    cliente.force_authenticate(user=None)

    transaction.set_rollback(True)


# Confirmar a reversão

assert not Usuario.objects.filter(
    pk=aluno.pk
).exists()

assert not Curso.objects.filter(
    pk=curso.pk
).exists()

assert not Matriz.objects.filter(
    pk=matriz.pk
).exists()

assert not Planejamento.objects.filter(
    pk=id_plano
).exists()

assert not ItemPlanejamento.objects.filter(
    pk__in=[
        item_a,
        item_b,
        item_c,
        item_d,
        novo_item_a
    ]
).exists()

assert not Usuario.objects.filter(
    pk__in=[
        outro_aluno.pk,
        coordenador.pk
    ]
).exists()

assert not Planejamento.objects.filter(
    pk=outro_id_plano
).exists()

print('Registros temporários revertidos: True')
print('Todos os testes passaram.')
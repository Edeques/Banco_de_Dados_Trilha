from collections import defaultdict
from dataclasses import dataclass
from hashlib import sha256
from json import dumps

from django.db import transaction
from django.db.models import Count, Exists, OuterRef, Q
from django.shortcuts import get_object_or_404
from rest_framework.exceptions import APIException, NotFound, ValidationError

from apps.disciplinas.models import Disciplina
from apps.ofertas.models import ItemOferta
from apps.ofertas.servicos import bloquear_curso, consultar_ofertas, sincronizar_ofertas
from apps.planejamentos.models import ItemPlanejamento, Planejamento
from apps.progresso.models import Progresso
from apps.usuarios.models import Aluno

from .models import Matriz, MatrizDisciplina, PreRequisito
from .serializers import MatrizDisciplinaSerializer, MatrizSerializer, normalizar_codigo


class ConflitoCurricular(APIException):
    status_code = 409
    default_code = 'conflito_curricular'


BLOQUEIO_OFERTA = 'Há uma oferta publicada neste curso.'
PRESERVAR_MATRIZ = 'A matriz possui vínculos acadêmicos ou de oferta e precisa ser preservada.'


@dataclass
class Curriculo:
    itens: list[MatrizDisciplina]
    relacoes: list[tuple[int, int]]


def _matrizes(id_curso):
    return Matriz.objects.filter(id_curso_id=id_curso)


def _matrizes_com_vinculos(id_curso):
    return _matrizes(id_curso).annotate(
        alunos_vinculados=Exists(Aluno.objects.filter(id_matriz_ativa_id=OuterRef('pk'))),
        planejamentos_vinculados=Exists(Planejamento.objects.filter(id_matriz_id=OuterRef('pk'))),
    )


def _curriculos(matrizes, *, detalhe=False):
    curriculos = {pk: Curriculo([], []) for pk in matrizes}
    if not curriculos:
        return curriculos
    itens = MatrizDisciplina.objects.filter(id_matriz_id__in=curriculos).annotate(
        progresso_vinculado=Exists(Progresso.objects.filter(id_item_matriz_id=OuterRef('pk'))),
        planejamento_vinculado=Exists(ItemPlanejamento.objects.filter(id_item_matriz_id=OuterRef('pk'))),
    )
    if detalhe:
        itens = itens.select_related('id_disciplina').annotate(
            compartilhado=Exists(
                MatrizDisciplina.objects.filter(id_disciplina_id=OuterRef('id_disciplina_id'))
                .exclude(pk=OuterRef('pk'))
            ),
        ).order_by('semestre', 'id_disciplina__nome', 'pk')
    else:
        itens = itens.select_related('id_disciplina').defer('id_disciplina__ementa')
    for item in itens:
        curriculos[item.id_matriz_id].itens.append(item)
    relacoes = PreRequisito.objects.filter(
        Q(id_item_dependente__id_matriz_id__in=curriculos) | Q(id_item_requisito__id_matriz_id__in=curriculos)
    ).values_list(
        'id_item_dependente__id_matriz_id', 'id_item_requisito__id_matriz_id',
        'id_item_dependente_id', 'id_item_requisito_id',
    ).order_by('id_item_requisito_id')
    for origem, destino, dependente, requisito in relacoes:
        for pk in {origem, destino} & curriculos.keys():
            curriculos[pk].relacoes.append((dependente, requisito))
    return curriculos


def _bloqueio_vigente(matriz, publicada):
    if matriz.status == 'VIGENTE' and publicada:
        return BLOQUEIO_OFERTA
    return None


def _motivo_edicao(matriz, publicada):
    if matriz.status == 'ARQUIVADA':
        return 'Matriz arquivada disponível para consulta.'
    return _bloqueio_vigente(matriz, publicada)


def _validar_curriculo(matriz, curriculo):
    if not matriz.titulo.strip() or matriz.ano < 1 or matriz.qtd_optativas_necessarias < 0:
        return 'Preencha os dados da matriz com valores válidos.'
    if not curriculo.itens:
        return 'Cadastre pelo menos uma disciplina.'
    if any(not _item_valido(matriz, item) for item in curriculo.itens):
        return 'Há disciplinas com dados curriculares inválidos.'
    if not any(item.tipo == 'OBRIGATORIA' for item in curriculo.itens):
        return 'Cadastre pelo menos uma disciplina obrigatória.'
    if sum(item.tipo == 'OPTATIVA' for item in curriculo.itens) < matriz.qtd_optativas_necessarias:
        return 'A quantidade de optativas cadastradas precisa atingir a meta da matriz.'
    if _relacoes_invalidas(curriculo):
        return 'Corrija os pré-requisitos da matriz antes de prosseguir.'
    return None


def _item_valido(matriz, item):
    return (
        item.id_disciplina.id_curso_id == matriz.id_curso_id
        and bool(item.id_disciplina.nome.strip())
        and bool(normalizar_codigo(item.id_disciplina.codigo))
        and item.tipo in {'OBRIGATORIA', 'OPTATIVA'}
        and item.semestre >= 1
        and min(item.creditos, item.horas, item.min_creditos) >= 0
    )


def _relacoes_invalidas(curriculo):
    semestres = {item.pk: item.semestre for item in curriculo.itens}
    # Semestres estritamente decrescentes ao seguir requisitos também impedem ciclos.
    return any(
        dependente not in semestres or requisito not in semestres
        or semestres[requisito] >= semestres[dependente]
        for dependente, requisito in curriculo.relacoes
    )


def _motivo_copia(matriz, curriculo):
    if any(not _item_valido(matriz, item) for item in curriculo.itens):
        return 'A matriz de origem possui disciplinas com dados curriculares inválidos.'
    if _relacoes_invalidas(curriculo):
        return 'A matriz de origem possui pré-requisitos externos ou inválidos.'
    return None


def _revisao_curriculo(matriz, curriculo):
    itens = sorted((
        item.pk, item.id_disciplina_id, item.id_disciplina.id_curso_id,
        item.id_disciplina.codigo, item.id_disciplina.nome, item.id_disciplina.ementa,
        item.semestre, item.creditos, item.horas, item.tipo, item.min_creditos,
    ) for item in curriculo.itens)
    dados = (matriz.pk, itens, sorted(curriculo.relacoes))
    return sha256(dumps(dados, separators=(',', ':')).encode()).hexdigest()


def _completar_pre_requisitos(ids, relacoes):
    requisitos = defaultdict(list)
    for dependente, requisito in relacoes:
        requisitos[dependente].append(requisito)
    incluidos = set(ids)
    pendentes = list(incluidos)
    while pendentes:
        for requisito in requisitos[pendentes.pop()]:
            if requisito not in incluidos:
                incluidos.add(requisito)
                pendentes.append(requisito)
    return incluidos


def _tem_requisitos_externos(curriculo):
    ids = {item.pk for item in curriculo.itens}
    return any(dependente not in ids or requisito not in ids for dependente, requisito in curriculo.relacoes)


def _motivo_vigencia(matriz, curriculo, publicada):
    if matriz.status != 'RASCUNHO':
        return 'Apenas matrizes em rascunho podem se tornar vigentes.'
    return BLOQUEIO_OFERTA if publicada else _validar_curriculo(matriz, curriculo)


def _vinculos(matriz, curriculo, disciplinas_ofertadas):
    return {
        'alunos': matriz.alunos_vinculados,
        'planejamentos': matriz.planejamentos_vinculados or any(
            item.planejamento_vinculado for item in curriculo.itens
        ),
        'progresso': any(item.progresso_vinculado for item in curriculo.itens),
        'ofertas': any(item.id_disciplina_id in disciplinas_ofertadas for item in curriculo.itens),
    }


def _motivo_remocao_item(matriz, item, tem_dependentes, historico, totais):
    if tem_dependentes:
        return 'Outra disciplina utiliza este item como pré-requisito.'
    if item.planejamento_vinculado or item.progresso_vinculado:
        return 'Este item possui vínculos de planejamento ou progresso acadêmico.'
    if matriz.status == 'VIGENTE':
        if item.id_disciplina_id in historico:
            return 'Este item possui vínculo com o histórico de ofertas.'
        obrigatorias, optativas = totais
        if obrigatorias - (item.tipo == 'OBRIGATORIA') < 1:
            return 'A matriz vigente precisa manter pelo menos uma disciplina obrigatória.'
        if optativas - (item.tipo == 'OPTATIVA') < matriz.qtd_optativas_necessarias:
            return 'A matriz vigente precisa manter a quantidade mínima de optativas.'
    return None


def _dados_matriz(matriz, curriculo, publicada, ofertadas, alunos):
    vinculos = _vinculos(matriz, curriculo, ofertadas)
    motivo_edicao = _motivo_edicao(matriz, publicada)
    return {
        **MatrizSerializer(matriz).data,
        'qtd_disciplinas': len(curriculo.itens),
        'qtd_alunos': alunos,
        'vinculos': vinculos,
        'acoes': {
            'editar': motivo_edicao,
            'tornar_vigente': _motivo_vigencia(matriz, curriculo, publicada),
            'excluir': _motivo_exclusao_matriz(matriz, curriculo, publicada, vinculos),
            'arquivar': motivo_edicao,
        },
    }


def _motivo_exclusao_matriz(matriz, curriculo, publicada, vinculos):
    bloqueio = _bloqueio_vigente(matriz, publicada)
    if bloqueio:
        return bloqueio
    if _tem_requisitos_externos(curriculo):
        return 'A matriz possui relações de pré-requisito com outra matriz e precisa ser preservada.'
    if any(vinculos.values()):
        return PRESERVAR_MATRIZ
    return None


def _dados_gestao(id_curso, matrizes, *, detalhe=False):
    sincronizar_ofertas(id_curso)
    curriculos = _curriculos([matriz.pk for matriz in matrizes], detalhe=detalhe)
    publicadas, ofertas = consultar_ofertas(id_curso)
    publicada = publicadas.exists()
    ofertadas = set(ofertas.values_list('id_disciplina_id', flat=True))
    alunos = dict(
        Aluno.objects.filter(id_matriz_ativa_id__in=curriculos)
        .values('id_matriz_ativa_id').annotate(total=Count('pk')).values_list('id_matriz_ativa_id', 'total')
    )
    return [
        _dados_matriz(matriz, curriculos[matriz.pk], publicada, ofertadas, alunos.get(matriz.pk, 0))
        for matriz in matrizes
    ], curriculos, ofertadas, ofertas


def listar_gestao(id_curso):
    matrizes = list(_matrizes_com_vinculos(id_curso).order_by('-ano', 'titulo', 'pk'))
    return _dados_gestao(id_curso, matrizes)[0]


def _historico_ofertas(ofertas):
    return set(
        ofertas.filter(
            Q(id_oferta__status__in=['PUBLICADA', 'ENCERRADA'])
            | Q(id_oferta__status='CANCELADA', id_oferta__data_publicacao__isnull=False,
                id_oferta__cancelada_antes_do_inicio=False)
        ).values_list('id_disciplina_id', flat=True)
    )


def _exigir_vinculo_da_oferta_agendada(matriz, id_disciplina=None):
    if matriz.status != 'VIGENTE':
        return
    vinculos = MatrizDisciplina.objects.filter(id_matriz=matriz)
    if id_disciplina is not None:
        vinculos = vinculos.filter(id_disciplina_id=id_disciplina)
    outros_vinculos = MatrizDisciplina.objects.filter(
        id_matriz__id_curso_id=matriz.id_curso_id, id_matriz__status='VIGENTE',
    ).exclude(id_matriz=matriz)
    itens = consultar_ofertas(matriz.id_curso_id)[1]
    if itens.filter(
        id_oferta__status='AGENDADA', id_disciplina_id__in=vinculos.values('id_disciplina_id'),
    ).exclude(id_disciplina_id__in=outros_vinculos.values('id_disciplina_id')).exists():
        raise ConflitoCurricular(
            'Uma oferta agendada depende deste vínculo. Ajuste a oferta ou vincule a disciplina a outra matriz vigente.'
        )


def _contar_tipos(curriculo):
    return (
        sum(item.tipo == 'OBRIGATORIA' for item in curriculo.itens),
        sum(item.tipo == 'OPTATIVA' for item in curriculo.itens),
    )


def detalhar_matriz(id_curso, id_matriz, *, validar=False, incluir_modelo=False):
    matriz = get_object_or_404(_matrizes_com_vinculos(id_curso), pk=id_matriz)
    resumos, curriculos, ofertadas, ofertas = _dados_gestao(id_curso, [matriz], detalhe=True)
    resumo = resumos[0]
    curriculo = curriculos[matriz.pk]
    if validar and matriz.status == 'VIGENTE':
        motivo = _validar_curriculo(matriz, curriculo)
        if motivo:
            raise ValidationError({'detail': motivo})
    if incluir_modelo:
        resumo['revisao_curriculo'] = _revisao_curriculo(matriz, curriculo)
        resumo['motivo_copia'] = _motivo_copia(matriz, curriculo)
    historico = _historico_ofertas(ofertas)
    requisitos, usados_como_requisito = defaultdict(list), set()
    for dependente, requisito in curriculo.relacoes:
        requisitos[dependente].append(requisito)
        usados_como_requisito.add(requisito)
    motivo_edicao = resumo['acoes']['editar']
    totais = _contar_tipos(curriculo)
    resumo['disciplinas'] = [
        {
            **MatrizDisciplinaSerializer(item).data,
            'ementa': item.id_disciplina.ementa,
            'min_creditos': item.min_creditos,
            'pre_requisitos': requisitos[item.pk],
            'campos_gerais_bloqueados': item.compartilhado or item.id_disciplina_id in ofertadas,
            'motivo_exclusao': motivo_edicao or _motivo_remocao_item(
                matriz, item, item.pk in usados_como_requisito, historico, totais
            ),
        }
        for item in curriculo.itens
        if item.id_disciplina.id_curso_id == id_curso
    ]
    return resumo


def _disciplina_por_codigo(id_curso, codigo):
    # Também reconhece códigos legados, preservando sua identidade e grafia.
    disciplinas = Disciplina.objects.filter(id_curso_id=id_curso)
    ids = [
        pk for pk, existente in disciplinas.values_list('pk', 'codigo')
        if normalizar_codigo(existente) == codigo
    ]
    if len(ids) > 1:
        raise ConflitoCurricular('O catálogo possui mais de uma disciplina com este código normalizado.')
    return disciplinas.get(pk=ids[0]) if ids else None


def consultar_codigo(id_curso, codigo):
    disciplina = _disciplina_por_codigo(id_curso, codigo)
    if disciplina is None:
        return None
    return {
        'id_disciplina': disciplina.pk,
        'codigo': disciplina.codigo,
        'nome': disciplina.nome,
        'ementa': disciplina.ementa,
    }


def _bloquear_matriz(id_curso, id_matriz):
    bloquear_curso(id_curso)
    return get_object_or_404(_matrizes(id_curso).select_for_update(), pk=id_matriz)


def _verificar_oferta(id_curso):
    return consultar_ofertas(id_curso)[0].exists()


def _exigir_acao(motivo):
    if motivo:
        raise ConflitoCurricular(motivo)


def _verificar_titulo(matriz):
    if _matrizes(matriz.id_curso_id).filter(titulo=matriz.titulo, ano=matriz.ano).exclude(pk=matriz.pk).exists():
        raise ValidationError({'titulo': 'Já existe uma matriz com esse nome e ano no curso.'})


def _consultar_modelo(id_curso, id_origem, ids, revisao):
    # O curso já está bloqueado. As demais escritas curriculares seguem a mesma ordem.
    origem = _matrizes(id_curso).select_for_update().filter(pk=id_origem).first()
    if origem is None:
        raise NotFound('Matriz de origem indisponível. Atualize a listagem de matrizes.')
    curriculo = _curriculos([origem.pk], detalhe=True)[origem.pk]
    if revisao != _revisao_curriculo(origem, curriculo):
        raise ConflitoCurricular('O currículo da origem mudou. Consulte a matriz novamente.')
    if not set(ids).issubset(item.pk for item in curriculo.itens):
        raise ValidationError({'ids_itens_origem': 'Selecione apenas itens da matriz de origem.'})
    _exigir_acao(_motivo_copia(origem, curriculo))
    return curriculo, _completar_pre_requisitos(ids, curriculo.relacoes)


def _copiar_curriculo(matriz, curriculo, incluidos):
    antigas = [item for item in curriculo.itens if item.pk in incluidos]
    novas = MatrizDisciplina.objects.bulk_create([
        MatrizDisciplina(
            id_matriz=matriz, id_disciplina_id=item.id_disciplina_id,
            semestre=item.semestre, creditos=item.creditos, horas=item.horas,
            tipo=item.tipo, min_creditos=item.min_creditos,
        )
        for item in antigas
    ])
    novos_ids = {antigo.pk: novo.pk for antigo, novo in zip(antigas, novas, strict=True)}
    PreRequisito.objects.bulk_create([
        PreRequisito(id_item_dependente_id=novos_ids[dependente], id_item_requisito_id=novos_ids[requisito])
        for dependente, requisito in curriculo.relacoes if dependente in incluidos
    ])


@transaction.atomic
def criar_matriz(id_curso, dados):
    bloquear_curso(id_curso)
    dados = dict(dados)
    id_origem = dados.pop('id_matriz_origem', None)
    ids = dados.pop('ids_itens_origem', [])
    revisao = dados.pop('revisao_curriculo', None)
    matriz = Matriz(id_curso_id=id_curso, **dados)
    _verificar_titulo(matriz)
    modelo = _consultar_modelo(id_curso, id_origem, ids, revisao) if id_origem is not None else None
    matriz.save()
    if modelo is not None:
        _copiar_curriculo(matriz, *modelo)
    return detalhar_matriz(id_curso, matriz.pk)


@transaction.atomic
def editar_matriz(id_curso, id_matriz, dados):
    matriz = _bloquear_matriz(id_curso, id_matriz)
    _exigir_acao(_motivo_edicao(matriz, _verificar_oferta(id_curso)))
    for campo, valor in dados.items():
        setattr(matriz, campo, valor)
    _verificar_titulo(matriz)
    matriz.save(update_fields=dados.keys())
    return detalhar_matriz(id_curso, id_matriz, validar=True)


@transaction.atomic
def alterar_situacao(id_curso, id_matriz, situacao):
    matriz = _bloquear_matriz(id_curso, id_matriz)
    publicada = _verificar_oferta(id_curso)
    if situacao == 'VIGENTE':
        curriculo = _curriculos([id_matriz])[id_matriz]
        _exigir_acao(_motivo_vigencia(matriz, curriculo, publicada))
    else:
        _exigir_acao(_motivo_edicao(matriz, publicada))
        _exigir_vinculo_da_oferta_agendada(matriz)
    matriz.status = situacao
    matriz.save(update_fields=['status'])
    return detalhar_matriz(id_curso, id_matriz)


def _bloquear_itens(matriz, id_item=None):
    itens = MatrizDisciplina.objects.select_for_update(of=('self',)).filter(id_matriz=matriz).order_by('pk')
    if id_item is not None:
        get_object_or_404(itens, pk=id_item, id_disciplina__id_curso_id=matriz.id_curso_id)
        return
    return list(itens.values_list('pk', flat=True))


@transaction.atomic
def excluir_matriz(id_curso, id_matriz):
    matriz = _bloquear_matriz(id_curso, id_matriz)
    _exigir_acao(_bloqueio_vigente(matriz, _verificar_oferta(id_curso)))
    ids = _bloquear_itens(matriz)
    matriz = _matrizes_com_vinculos(id_curso).get(pk=id_matriz)
    curriculo = _curriculos([id_matriz])[id_matriz]
    ofertadas = set(consultar_ofertas(id_curso)[1].values_list('id_disciplina_id', flat=True))
    motivo = _motivo_exclusao_matriz(matriz, curriculo, False, _vinculos(matriz, curriculo, ofertadas))
    if motivo:
        raise ConflitoCurricular({'detail': motivo, 'codigo': 'matriz_protegida'})
    MatrizDisciplina.objects.filter(pk__in=ids).delete()
    matriz.delete()


def _validar_requisitos(itens, relacoes, item, requisitos, semestre_anterior):
    if len(requisitos) != len(set(requisitos)):
        raise ValidationError({'pre_requisitos': 'Selecione cada pré-requisito uma única vez.'})
    semestres = {
        registro.pk: registro.semestre for registro in itens
        if registro.id_disciplina.id_curso_id == item.id_disciplina.id_curso_id
    }
    if any(
        pk == item.pk or pk not in semestres or semestres[pk] >= item.semestre
        for pk in requisitos
    ):
        raise ValidationError({'pre_requisitos': 'Selecione disciplinas da mesma matriz em semestres anteriores.'})
    if semestre_anterior is not None and semestre_anterior != item.semestre and any(
        requisito == item.pk and (dependente not in semestres or semestres[dependente] <= item.semestre)
        for dependente, requisito in relacoes
    ):
        raise ValidationError({'semestre': 'O semestre precisa ser anterior aos das disciplinas dependentes.'})


def _associar_disciplina(matriz, codigo, gerais, id_confirmado):
    disciplina = _disciplina_por_codigo(matriz.id_curso_id, codigo)
    if id_confirmado is not None and (disciplina is None or disciplina.pk != id_confirmado):
        raise ConflitoCurricular('O catálogo mudou. Consulte o código novamente antes de reaproveitar a disciplina.')
    if disciplina is None:
        if not gerais.get('nome'):
            raise ValidationError({'nome': 'Informe o nome da nova disciplina.'})
        return Disciplina.objects.create(id_curso_id=matriz.id_curso_id, codigo=codigo, **gerais)
    if MatrizDisciplina.objects.filter(id_matriz=matriz, id_disciplina=disciplina).exists():
        raise ValidationError({'codigo': 'Esta disciplina já está cadastrada na matriz.'})
    if id_confirmado is None:
        raise ConflitoCurricular('Já existe uma disciplina com esse código. Consulte o catálogo e confirme o reaproveitamento.')
    return disciplina


def _editar_disciplina_geral(item, codigo, gerais):
    disciplina = item.id_disciplina
    if codigo is not None and codigo != normalizar_codigo(disciplina.codigo):
        raise ValidationError({'codigo': 'O código da disciplina é imutável.'})
    if gerais.get('nome') == '':
        raise ValidationError({'nome': 'Informe o nome da disciplina.'})
    alterados = {campo: valor for campo, valor in gerais.items() if (
        (getattr(disciplina, campo) or '') != (valor or '')
    )}
    if alterados:
        if (
            MatrizDisciplina.objects.filter(id_disciplina=disciplina).exclude(pk=item.pk).exists()
            or ItemOferta.objects.filter(id_disciplina=disciplina).exists()
        ):
            raise ConflitoCurricular('Nome e ementa são protegidos pelos vínculos da disciplina.')
        for campo, valor in alterados.items():
            setattr(disciplina, campo, valor)
        disciplina.save(update_fields=alterados.keys())


@transaction.atomic
def salvar_item(id_curso, id_matriz, dados, id_item=None):
    matriz = _bloquear_matriz(id_curso, id_matriz)
    _exigir_acao(_motivo_edicao(matriz, _verificar_oferta(id_curso)))
    dados = dict(dados)
    codigo = dados.pop('codigo', None)
    id_confirmado = dados.pop('id_disciplina_reaproveitada', None)
    requisitos = dados.pop('pre_requisitos', None)
    gerais = {campo: dados.pop(campo) for campo in ('nome', 'ementa') if campo in dados}
    curriculo = _curriculos([id_matriz])[id_matriz]
    semestre_anterior = None
    if id_item is None:
        disciplina = _associar_disciplina(matriz, codigo, gerais, id_confirmado)
        item = MatrizDisciplina(id_matriz=matriz, id_disciplina=disciplina)
    else:
        item = get_object_or_404(
            MatrizDisciplina.objects.select_related('id_disciplina'),
            pk=id_item, id_matriz=matriz, id_disciplina__id_curso_id=id_curso,
        )
        semestre_anterior = item.semestre
        _editar_disciplina_geral(item, codigo, gerais)
    for campo, valor in dados.items():
        setattr(item, campo, valor)
    if requisitos is None:
        requisitos = [req for dep, req in curriculo.relacoes if dep == item.pk]
    _validar_requisitos(curriculo.itens, curriculo.relacoes, item, requisitos, semestre_anterior)
    item.save()
    atuais = {req for dep, req in curriculo.relacoes if dep == item.pk}
    novos = set(requisitos)
    if atuais - novos:
        PreRequisito.objects.filter(id_item_dependente=item, id_item_requisito_id__in=atuais - novos).delete()
    PreRequisito.objects.bulk_create([
        PreRequisito(id_item_dependente=item, id_item_requisito_id=req) for req in sorted(novos - atuais)
    ])
    return detalhar_matriz(id_curso, id_matriz, validar=True)


@transaction.atomic
def excluir_item(id_curso, id_matriz, id_item):
    matriz = _bloquear_matriz(id_curso, id_matriz)
    _exigir_acao(_motivo_edicao(matriz, _verificar_oferta(id_curso)))
    _bloquear_itens(matriz, id_item)
    curriculo = _curriculos([id_matriz])[id_matriz]
    item = next(item for item in curriculo.itens if item.pk == id_item)
    tem_dependentes = any(requisito == id_item for _, requisito in curriculo.relacoes)
    historico = _historico_ofertas(consultar_ofertas(id_curso)[1]) if matriz.status == 'VIGENTE' else set()
    _exigir_acao(_motivo_remocao_item(matriz, item, tem_dependentes, historico, _contar_tipos(curriculo)))
    _exigir_vinculo_da_oferta_agendada(matriz, item.id_disciplina_id)
    MatrizDisciplina.objects.filter(pk=id_item).delete()
    return detalhar_matriz(id_curso, id_matriz, validar=True)

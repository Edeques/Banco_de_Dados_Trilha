"""Regras de oferta por curso. Toda escrita usa a mesma trava do currículo."""
from datetime import datetime, time, timedelta
from hashlib import sha256
import json
from zoneinfo import ZoneInfo

from django.db import transaction
from django.db.models import Prefetch
from django.shortcuts import get_object_or_404
from rest_framework.exceptions import APIException, ValidationError

from apps.disciplinas.models import Disciplina
from apps.matrizes.models import Matriz, MatrizDisciplina
from apps.usuarios.models import Aluno

from .models import Encontro, ItemOferta, Oferta, STATUS_OCUPAM_PERIODO
from .horarios import HORARIOS_UECE
from .servicos import bloquear_curso, consultar_ofertas

FUSO = ZoneInfo('America/Fortaleza')


class ConflitoOferta(APIException):
    status_code = 409
    default_code = 'conflito_oferta'


def inicio_data(dia):
    return datetime.combine(dia, time.min, FUSO) if dia else None


def limite_data(dia):
    return inicio_data(dia + timedelta(days=1)) if dia else None


def dia_final(limite):
    return (limite.astimezone(FUSO) - timedelta(microseconds=1)).date().isoformat() if limite else None


def _ofertas(curso):
    encontros = Encontro.objects.order_by('dia_semana', 'horario_inicio', 'horario_fim', 'pk')
    itens = ItemOferta.objects.select_related('id_disciplina').defer('id_disciplina__ementa').order_by(
        'id_disciplina__codigo', 'pk',
    ).prefetch_related(
        Prefetch('encontro_set', queryset=encontros, to_attr='encontros_consulta'),
    )
    return Oferta.objects.filter(id_curso_id=curso).order_by('-criada_em', '-pk').prefetch_related(
        Prefetch('itemoferta_set', queryset=itens, to_attr='itens_consulta'),
    )


def _encontro(e):
    return {'id_encontro': e.pk, 'dia_semana': e.dia_semana,
            'horario_inicio': e.horario_inicio.strftime('%H:%M'), 'horario_fim': e.horario_fim.strftime('%H:%M')}


def _item(i, academico=None):
    d = i.id_disciplina
    resultado = {'id_item_oferta': i.pk, 'id_disciplina': d.pk, 'codigo': d.codigo, 'nome': d.nome,
                 'encontros': [_encontro(e) for e in i.encontros_consulta]}
    if academico is not None:
        resultado.update(academico)
    return resultado


def _representar(o, academico=None, id_matriz_ativa=None):
    itens = []
    for item in o.itens_consulta:
        if academico is None:
            itens.append(_item(item))
            continue
        dados = academico.get(item.id_disciplina_id)
        # No modo de matrícula, o aluno só recebe disciplinas da matriz ativa
        # que estejam A_CURSAR e com pré-requisitos/créditos atendidos.
        if dados and dados['situacao'] == 'A_CURSAR' and dados['requisitos_atendidos']:
            itens.append(_item(item, dados))
    resultado = {'id_oferta': o.pk, 'id_curso': o.id_curso_id, 'semestre_letivo': o.semestre_letivo,
                 'status': o.status, 'data_publicacao': o.data_publicacao.isoformat() if o.data_publicacao else None,
                 'dia_publicacao': o.data_publicacao.astimezone(FUSO).date().isoformat() if o.data_publicacao else None,
                 'data_encerramento': o.data_encerramento.isoformat() if o.data_encerramento else None,
                 'dia_encerramento': dia_final(o.data_encerramento), 'disciplinas': itens}
    if academico is not None:
        resultado['id_matriz_ativa'] = id_matriz_ativa
    else:
        resultado['revisao'] = sha256(json.dumps(resultado, sort_keys=True).encode()).hexdigest()
    return resultado


def _detalhe(curso, id_oferta):
    return _representar(get_object_or_404(_ofertas(curso), pk=id_oferta))


def _academico(usuario):
    # A oferta usa id_disciplina; o progresso usa id_item_matriz. Cruzamento explícito.
    from apps.progresso.servicos import VisaoProgresso
    aluno = get_object_or_404(Aluno.objects.select_related('id_matriz_ativa'), pk=usuario.pk,
                             id_matriz_ativa__id_curso_id=usuario.id_curso_id)
    visao = VisaoProgresso(aluno, aluno.id_matriz_ativa, True, para_matricula=True)
    return aluno.id_matriz_ativa_id, visao.dados_matricula()


@transaction.atomic
def consultar(usuario, papel, id_oferta=None, semestre=None):
    curso = usuario.id_curso_id
    bloquear_curso(curso)
    ofertas = _ofertas(curso)
    academico = None
    if papel == 'ALUNO':
        ofertas = ofertas.filter(pk__in=consultar_ofertas(curso)[0].values('pk'))
        # Não consultar progresso quando não há uma oferta acessível.
        if id_oferta is not None:
            oferta = get_object_or_404(ofertas, pk=id_oferta)
            id_matriz, academico = _academico(usuario)
            return _representar(oferta, academico, id_matriz)
        if semestre:
            ofertas = ofertas.filter(semestre_letivo=semestre)
        lista = list(ofertas)
        if not lista:
            return []
        id_matriz, academico = _academico(usuario)
        return [_representar(o, academico, id_matriz) for o in lista]
    if id_oferta is not None:
        return _representar(get_object_or_404(ofertas, pk=id_oferta))
    if semestre:
        ofertas = ofertas.filter(semestre_letivo=semestre)
    return [_representar(o, academico) for o in ofertas]


@transaction.atomic
def catalogo(usuario):
    curso = usuario.id_curso_id
    bloquear_curso(curso)
    matrizes = list(Matriz.objects.filter(id_curso_id=curso, status='VIGENTE').order_by('-ano', 'titulo').values(
        'id_matriz', 'titulo', 'status', 'ano'))
    disciplinas = {}
    associacoes = MatrizDisciplina.objects.filter(
        id_matriz__id_curso_id=curso, id_matriz__status='VIGENTE',
        id_disciplina__id_curso_id=curso,
    ).order_by(
        'id_disciplina__codigo', 'id_disciplina_id', 'id_matriz__titulo', 'id_matriz_id',
    ).values_list(
        'id_disciplina_id', 'id_disciplina__codigo', 'id_disciplina__nome',
        'id_matriz_id', 'id_matriz__titulo', 'tipo',
    )
    for id_disciplina, codigo, nome, matriz, titulo, tipo in associacoes:
        disciplina = disciplinas.setdefault(id_disciplina, {
            'id_disciplina': id_disciplina, 'codigo': codigo, 'nome': nome,
            'ids_matrizes': [], 'matrizes_vigentes': [],
        })
        disciplina['ids_matrizes'].append(matriz)
        disciplina['matrizes_vigentes'].append({
            'id_matriz': matriz,
            'titulo': titulo,
            'tipo': tipo,
        })
    return {'matrizes': matrizes, 'disciplinas': list(disciplinas.values())}


def _obter(usuario, id_oferta):
    agora = bloquear_curso(usuario.id_curso_id)
    return get_object_or_404(Oferta, pk=id_oferta, id_curso_id=usuario.id_curso_id), agora


def _editavel(o):
    if o.status not in ('RASCUNHO', *STATUS_OCUPAM_PERIODO):
        raise ConflitoOferta('Ofertas encerradas ou canceladas são somente para consulta.')


def _revisao(o, revisao):
    if revisao is not None and _detalhe(o.id_curso_id, o.pk)['revisao'] != revisao:
        raise ConflitoOferta('A oferta foi alterada. Atualize os dados antes de continuar.')


def _validar_encontros(encontros):
    chaves = set()
    for e in encontros:
        chave = (e['dia_semana'], e['horario_inicio'], e['horario_fim'])
        if not 1 <= chave[0] <= 6 or chave[1] >= chave[2]:
            raise ValidationError({'encontros': 'Informe um dia de segunda a sábado e horários válidos.'})
        if (chave[1], chave[2]) not in HORARIOS_UECE:
            raise ValidationError({'encontros': 'Selecione um dos horários oficiais dos turnos da UECE.'})
        if chave in chaves:
            raise ValidationError({'encontros': 'Não repita o mesmo encontro da disciplina.'})
        chaves.add(chave)


def _validar_itens(curso, itens):
    ids = [i['id_disciplina'] for i in itens]
    if len(set(ids)) != len(ids):
        raise ValidationError({'disciplinas': 'Não repita disciplinas na oferta.'})
    if set(Disciplina.objects.filter(id_curso_id=curso, pk__in=ids).values_list('pk', flat=True)) != set(ids):
        raise ValidationError({'disciplinas': 'Selecione somente disciplinas do seu curso.'})
    vinculadas_vigentes = set(MatrizDisciplina.objects.filter(
        id_disciplina_id__in=ids, id_matriz__id_curso_id=curso, id_matriz__status='VIGENTE',
    ).values_list('id_disciplina_id', flat=True).distinct())
    if vinculadas_vigentes != set(ids):
        raise ValidationError({'disciplinas': 'Só é permitido ofertar disciplinas vinculadas a pelo menos uma matriz vigente do curso.'})
    for i in itens:
        _validar_encontros(i.get('encontros', []))


def _validar_confirmada(o, agora):
    if o.status == 'RASCUNHO':
        return
    if o.status == 'AGENDADA' and (
        o.data_publicacao is None or o.data_publicacao < inicio_data(agora.astimezone(FUSO).date())
    ):
        raise ValidationError({'data_publicacao': 'Informe uma data de início igual ou posterior ao dia de hoje.'})
    if not o.data_encerramento or o.data_encerramento <= agora:
        raise ValidationError({'data_encerramento': 'Informe uma data de encerramento igual ou posterior ao dia de hoje.'})
    if o.data_publicacao and o.data_encerramento <= o.data_publicacao:
        raise ValidationError({'data_encerramento': 'O encerramento deve ser igual ou posterior ao início.'})
    itens = list(ItemOferta.objects.filter(id_oferta=o).prefetch_related('encontro_set'))
    if not itens:
        raise ValidationError({'disciplinas': 'Selecione pelo menos uma disciplina.'})
    dados = [{'id_disciplina': i.id_disciplina_id, 'encontros': [
        {'dia_semana': e.dia_semana, 'horario_inicio': e.horario_inicio, 'horario_fim': e.horario_fim}
        for e in i.encontro_set.all()]} for i in itens]
    _validar_itens(o.id_curso_id, dados)
    if any(not i['encontros'] for i in dados):
        raise ValidationError({'encontros': 'Cada disciplina precisa de pelo menos um encontro.'})


def _ativar_se_iniciada(o, agora):
    if o.status == 'AGENDADA' and o.data_publicacao <= agora:
        o.status = 'PUBLICADA'


def _sincronizar_encontros(dados_por_item):
    existentes = {
        (item, dia, inicio, fim): pk
        for pk, item, dia, inicio, fim in Encontro.objects.filter(
            id_item_oferta_id__in=dados_por_item,
        ).values_list('pk', 'id_item_oferta_id', 'dia_semana', 'horario_inicio', 'horario_fim')
    }
    desejados = {
        (item, dados['dia_semana'], dados['horario_inicio'], dados['horario_fim']): dados
        for item, encontros in dados_por_item.items() for dados in encontros
    }
    Encontro.objects.filter(pk__in=[pk for chave, pk in existentes.items() if chave not in desejados]).delete()
    Encontro.objects.bulk_create([
        Encontro(id_item_oferta_id=chave[0], **dados)
        for chave, dados in desejados.items() if chave not in existentes
    ])


def _sincronizar_itens(o, dados):
    _validar_itens(o.id_curso_id, dados)
    desejados = {i['id_disciplina']: i.get('encontros', []) for i in dados}
    existentes = dict(ItemOferta.objects.filter(id_oferta=o).values_list('id_disciplina_id', 'pk'))
    ItemOferta.objects.filter(pk__in=[
        pk for disciplina, pk in existentes.items() if disciplina not in desejados
    ]).delete()
    novos = ItemOferta.objects.bulk_create([
        ItemOferta(id_oferta=o, id_disciplina_id=disciplina)
        for disciplina in desejados if disciplina not in existentes
    ])
    existentes.update((item.id_disciplina_id, item.pk) for item in novos)
    _sincronizar_encontros({
        existentes[disciplina]: encontros for disciplina, encontros in desejados.items()
    })


@transaction.atomic
def criar(usuario, dados):
    bloquear_curso(usuario.id_curso_id)
    o = Oferta.objects.create(id_curso_id=usuario.id_curso_id, id_criador_id=usuario.pk,
        semestre_letivo=dados['semestre_letivo'], data_publicacao=inicio_data(dados.get('data_publicacao')),
        data_encerramento=limite_data(dados.get('data_encerramento')))
    _sincronizar_itens(o, dados.get('disciplinas', []))
    return _detalhe(o.id_curso_id, o.pk)


@transaction.atomic
def editar(usuario, id_oferta, dados):
    o, agora = _obter(usuario, id_oferta)
    _editavel(o)
    _revisao(o, dados.get('revisao'))
    if 'semestre_letivo' in dados:
        if o.status == 'PUBLICADA' and dados['semestre_letivo'] != o.semestre_letivo:
            raise ConflitoOferta('O semestre de uma oferta publicada não pode ser alterado.')
        o.semestre_letivo = dados['semestre_letivo']
    if 'data_publicacao' in dados:
        if o.status == 'PUBLICADA':
            dia_atual = o.data_publicacao.astimezone(FUSO).date() if o.data_publicacao else None
            if dados['data_publicacao'] != dia_atual:
                raise ConflitoOferta('A data de início de uma oferta publicada não pode ser alterada.')
        else:
            o.data_publicacao = inicio_data(dados['data_publicacao'])
    if 'data_encerramento' in dados:
        o.data_encerramento = limite_data(dados['data_encerramento'])
    if 'disciplinas' in dados:
        _sincronizar_itens(o, dados['disciplinas'])
    _validar_confirmada(o, agora)
    _ativar_se_iniciada(o, agora)
    o.save(update_fields=['semestre_letivo', 'data_publicacao', 'data_encerramento', 'status'])
    return _detalhe(o.id_curso_id, o.pk)


@transaction.atomic
def mudar_situacao(usuario, id_oferta, acao, revisao=None):
    o, agora = _obter(usuario, id_oferta)
    _revisao(o, revisao)
    if acao == 'publicacao':
        if o.status != 'RASCUNHO':
            raise ConflitoOferta('Somente um rascunho pode ser agendado.')
        if Oferta.objects.filter(id_curso_id=o.id_curso_id, status__in=STATUS_OCUPAM_PERIODO).exists():
            raise ConflitoOferta('Já existe uma oferta agendada ou publicada neste curso.')
        o.status = 'AGENDADA'
        _validar_confirmada(o, agora)
        _ativar_se_iniciada(o, agora)
    else:
        if o.status not in STATUS_OCUPAM_PERIODO:
            raise ConflitoOferta('Somente ofertas agendadas ou publicadas podem ser canceladas.')
        o.cancelada_antes_do_inicio = o.status == 'AGENDADA'
        o.status = 'CANCELADA'
    o.save(update_fields=['status', 'cancelada_antes_do_inicio'])
    return _detalhe(o.id_curso_id, o.pk)


@transaction.atomic
def excluir(usuario, id_oferta, revisao=None):
    o, _ = _obter(usuario, id_oferta)
    _revisao(o, revisao)
    if o.status != 'RASCUNHO':
        raise ConflitoOferta('Somente rascunhos podem ser excluídos.')
    o.delete()  # Itens e encontros do próprio rascunho são dependentes CASCADE.


@transaction.atomic
def incluir_disciplina(usuario, id_oferta, dados):
    o, agora = _obter(usuario, id_oferta)
    _editavel(o)
    _validar_itens(o.id_curso_id, [dados])
    if ItemOferta.objects.filter(id_oferta=o, id_disciplina_id=dados['id_disciplina']).exists():
        raise ConflitoOferta('Esta disciplina já faz parte da oferta.')
    item = ItemOferta.objects.create(id_oferta=o, id_disciplina_id=dados['id_disciplina'])
    Encontro.objects.bulk_create([
        Encontro(id_item_oferta=item, **encontro) for encontro in dados.get('encontros', [])
    ])
    _validar_confirmada(o, agora)
    return next(i for i in _detalhe(o.id_curso_id, o.pk)['disciplinas'] if i['id_item_oferta'] == item.pk)


@transaction.atomic
def excluir_disciplina(usuario, id_oferta, id_item):
    o, agora = _obter(usuario, id_oferta)
    _editavel(o)
    get_object_or_404(ItemOferta, pk=id_item, id_oferta=o).delete()
    _validar_confirmada(o, agora)


@transaction.atomic
def salvar_encontro(usuario, id_oferta, id_item, dados, id_encontro=None, excluir=False):
    o, agora = _obter(usuario, id_oferta)
    _editavel(o)
    item = get_object_or_404(ItemOferta, pk=id_item, id_oferta=o)
    e = get_object_or_404(Encontro, pk=id_encontro, id_item_oferta=item) if id_encontro is not None else Encontro(id_item_oferta=item)
    if excluir:
        e.delete()
    else:
        campos = ('dia_semana', 'horario_inicio', 'horario_fim')
        for k, v in dados.items():
            setattr(e, k, v)
        novos = {k: getattr(e, k) for k in campos}
        existentes = list(Encontro.objects.filter(id_item_oferta=item).exclude(pk=e.pk).values(*campos))
        _validar_encontros([*existentes, novos])
        e.save()
    _validar_confirmada(o, agora)
    return None if excluir else _encontro(e)

from collections import defaultdict

from django.db import transaction
from django.db.models import FilteredRelation, Q
from django.http import Http404
from django.shortcuts import get_object_or_404
from rest_framework.exceptions import APIException, ValidationError

from apps.matrizes.models import MatrizDisciplina, PreRequisito
from apps.matrizes.serializers import MatrizSerializer
from apps.ofertas.servicos import OfertaPublicada, consultar_ofertas, sincronizar_ofertas
from apps.usuarios.models import Aluno
from apps.usuarios.vinculo_academico import bloquear_aluno_do_curso

from .models import Progresso, Situacao
from .regras_academicas import avaliar_requisitos, impedimento_transicao, resumir_progresso, total_creditos_concluidos


class ItemForaDaMatrizAtiva(APIException):
    status_code = 409
    default_detail = {'matriz_ativa': 'A disciplina não faz parte da matriz ativa. Atualize o fluxograma.'}


class VisaoProgresso:
    def __init__(self, aluno, matriz, bloqueado, ofertadas=None, oferta_encerramento=None, *, para_matricula=False):
        self.matriz = matriz
        self.bloqueado = bloqueado
        self.ofertadas = ofertadas or set()
        self.oferta_encerramento = oferta_encerramento
        # A restrição uq_progresso garante no máximo um registro por item e aluno.
        itens = MatrizDisciplina.objects.filter(id_matriz=matriz).annotate(
            registro_aluno=FilteredRelation('progresso', condition=Q(progresso__id_aluno_id=aluno.pk)),
        ).select_related('registro_aluno')
        if not para_matricula:
            itens = itens.select_related('id_disciplina').order_by('semestre', 'id_disciplina__codigo', 'pk')
        self.itens = list(itens)
        self.por_id = {item.pk: item for item in self.itens}
        self.requisitos = defaultdict(list)
        for dependente, requisito in PreRequisito.objects.filter(
            id_item_dependente__id_matriz=matriz
        ).order_by('id_item_requisito_id').values_list('id_item_dependente_id', 'id_item_requisito_id'):
            self.requisitos[dependente].append(requisito)
        # O ORM só define o alias do JOIN quando o aluno já possui progresso no item.
        self.registros = {item.pk: item.registro_aluno for item in self.itens if hasattr(item, 'registro_aluno')}
        self.situacoes = {
            pk: self.registros[pk].situacao if pk in self.registros else Situacao.A_CURSAR
            for pk in self.por_id
        }

    def selecionada(self, item):
        registro = self.registros.get(item.pk)
        return item.tipo == 'OPTATIVA' and bool(registro and (
            registro.optativa_selecionada or registro.situacao in (Situacao.CURSADA, Situacao.CURSANDO)
        ))

    def dados_matricula(self):
        cursadas = {pk for pk, situacao in self.situacoes.items() if situacao == Situacao.CURSADA}
        creditos = total_creditos_concluidos(self.itens, cursadas)
        return {
            item.id_disciplina_id: {
                'id_item_matriz': item.pk, 'situacao': self.situacoes[item.pk],
                'requisitos_atendidos': avaliar_requisitos(item, self.requisitos[item.pk], cursadas, creditos).atendidos,
                'tipo': item.tipo, 'semestre': item.semestre, 'creditos': item.creditos,
            }
            for item in self.itens if self.situacoes[item.pk] == Situacao.A_CURSAR
        }

    def representar(self):
        cursadas = {pk for pk, situacao in self.situacoes.items() if situacao == Situacao.CURSADA}
        selecionadas = {item.pk for item in self.itens if self.selecionada(item)}
        resumo = resumir_progresso(self.itens, cursadas, selecionadas, self.matriz.qtd_optativas_necessarias)
        disciplinas = []
        for item in self.itens:
            ids_requisitos = self.requisitos[item.pk]
            requisitos = avaliar_requisitos(item, ids_requisitos, cursadas, resumo['creditos_concluidos'])
            situacao = self.situacoes[item.pk]
            disciplinas.append({
                'id_item_matriz': item.pk,
                'id_disciplina': item.id_disciplina_id,
                'ofertada': item.id_disciplina_id in self.ofertadas,
                'codigo': item.id_disciplina.codigo,
                'nome': item.id_disciplina.nome,
                'ementa': item.id_disciplina.ementa,
                'semestre': item.semestre,
                'creditos': item.creditos,
                'horas': item.horas,
                'tipo': item.tipo,
                'min_creditos': item.min_creditos,
                'pre_requisitos': ids_requisitos,
                'pre_requisitos_pendentes': requisitos.pendentes,
                'creditos_para_requisitos': requisitos.creditos_disponiveis,
                'requisitos_atendidos': requisitos.atendidos,
                'inconsistente': situacao != Situacao.A_CURSAR and not requisitos.atendidos,
                'situacao': situacao,
                'optativa_selecionada': item.pk in selecionadas,
            })
        return {
            'matriz': MatrizSerializer(self.matriz).data,
            'disciplinas': disciplinas,
            'resumo': resumo,
            'bloqueado_por_oferta': self.bloqueado,
            'oferta_encerramento': self.oferta_encerramento.isoformat() if self.oferta_encerramento else None,
        }


def _situacao_oferta(curso):
    linhas = list(consultar_ofertas(curso)[0].values_list('data_encerramento', 'itemoferta__id_disciplina_id'))
    return bool(linhas), {id_disciplina for _, id_disciplina in linhas if id_disciplina is not None}, linhas[0][0] if linhas else None


def consultar_progresso(usuario):
    aluno = get_object_or_404(
        Aluno.objects.select_related('id_matriz_ativa'),
        pk=usuario.pk,
        id_matriz_ativa__id_curso_id=usuario.id_curso_id,
    )
    bloqueado, ofertadas, prazo = _situacao_oferta(usuario.id_curso_id)
    return VisaoProgresso(aluno, aluno.id_matriz_ativa, bloqueado, ofertadas, prazo).representar()


def atualizar_progresso(usuario, id_item_matriz, *, situacao=None, optativa_selecionada=None):
    try:
        with transaction.atomic():
            visao = _atualizar_registro(usuario, id_item_matriz, situacao, optativa_selecionada)
    except (APIException, Http404):
        # A rejeição reverte a escrita do aluno, mas uma transição de oferta vencida é independente.
        sincronizar_ofertas(usuario.id_curso_id)
        raise
    return visao.representar()


def _atualizar_registro(usuario, id_item_matriz, situacao, optativa_selecionada):
    aluno = bloquear_aluno_do_curso(usuario)
    bloqueado, ofertadas, prazo = _situacao_oferta(usuario.id_curso_id)
    if situacao is not None and bloqueado:
        if not MatrizDisciplina.objects.filter(pk=id_item_matriz, id_matriz_id=aluno.id_matriz_ativa_id).exists():
            raise ItemForaDaMatrizAtiva()
        raise OfertaPublicada({'situacao': 'Há uma oferta publicada neste curso. A situação está bloqueada.'})
    visao = VisaoProgresso(aluno, aluno.id_matriz_ativa, bloqueado, ofertadas, prazo)
    item = visao.por_id.get(id_item_matriz)
    if item is None:
        raise ItemForaDaMatrizAtiva()

    antiga = visao.situacoes[item.pk]
    selecao_anterior = visao.selecionada(item)
    selecionada = selecao_anterior
    if situacao is not None:
        impedimento = impedimento_transicao(item, situacao, visao.itens, visao.requisitos, visao.situacoes)
        if impedimento:
            raise ValidationError({'situacao': impedimento})
        if item.tipo == 'OPTATIVA' and situacao != Situacao.A_CURSAR:
            selecionada = True
    else:
        if item.tipo != 'OPTATIVA':
            raise ValidationError({'optativa_selecionada': 'Esta disciplina não é uma optativa.'})
        if not optativa_selecionada and antiga != Situacao.A_CURSAR:
            raise ValidationError({'optativa_selecionada': 'Volte para A cursar antes de remover esta optativa.'})
        selecionada = optativa_selecionada
        situacao = antiga

    if situacao != antiga or selecionada != selecao_anterior:
        registro = visao.registros.get(item.pk) or Progresso(id_aluno=aluno, id_item_matriz=item)
        registro.situacao = situacao
        registro.optativa_selecionada = selecionada
        registro.save()
        visao.registros[item.pk] = registro
        visao.situacoes[item.pk] = situacao
    return visao

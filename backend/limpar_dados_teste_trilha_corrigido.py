# -*- coding: utf-8 -*-
"""Manutencao administrativa pontual: somente para o banco de teste descrito.
Executar com manage.py shell. Nao altera schema, migrations ou sequencias.
"""
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
import json

from django.core.management import call_command
from django.db import connection, transaction
from apps.cursos.models import Curso
from apps.usuarios.models import Usuario, Aluno, Coordenador
from apps.disciplinas.models import Disciplina
from apps.matrizes.models import Matriz, MatrizDisciplina, PreRequisito
from apps.ofertas.models import Oferta, ItemOferta, Encontro
from apps.planejamentos.models import Planejamento, SemestrePlanejamento, ItemPlanejamento
from apps.progresso.models import Progresso

CURSO_PRESERVADO = 3
CURSO_TESTE = 34
CURSOS_ESPERADOS = {3: 'Ciência da Computação', 34: 'Curso de Teste US-01 (19db62a8)'}
MATRIZES_ESPERADAS = {
    67: ('Matriz Curricular de Teste', 'VIGENTE', 34),
    73: ('Teste', 'VIGENTE', 3),
    76: ('teste2', 'RASCUNHO', 3),
    78: ('Revisão funcional A', 'RASCUNHO', 3),
    3: ('Matriz demonstrativa 2026', 'ARQUIVADA', 3),
    75: ('teste 1', 'RASCUNHO', 3),
    80: ('Teste disciplinas', 'VIGENTE', 3),
    81: ('teste avbrvrv', 'RASCUNHO', 3),
    82: ('teste teste', 'RASCUNHO', 3),
    71: ('Matriz de teste US-03', 'RASCUNHO', 3),
}
APPS = ('cursos', 'usuarios', 'disciplinas', 'matrizes', 'ofertas', 'progresso', 'planejamentos')
ORDEM_EXCLUSAO = (
    ItemPlanejamento, SemestrePlanejamento, Planejamento, Progresso,
    Aluno, Coordenador, Usuario, PreRequisito, MatrizDisciplina, Matriz, Disciplina,
)
MODELOS = (Curso, Oferta, ItemOferta, Encontro, *ORDEM_EXCLUSAO)


def conferir_estado():
    cursos = dict(Curso.objects.values_list('pk', 'nome'))
    matrizes = {pk: (titulo, status, curso) for pk, titulo, status, curso in
                Matriz.objects.values_list('pk', 'titulo', 'status', 'id_curso_id')}
    if cursos != CURSOS_ESPERADOS or matrizes != MATRIZES_ESPERADAS:
        raise RuntimeError('Cursos ou matrizes diferentes da consulta informada. Operacao cancelada.')
    if any(m.objects.exists() for m in (Oferta, ItemOferta, Encontro)):
        raise RuntimeError('Foram encontrados registros de ofertas. Operacao cancelada.')
    alunos = set(Aluno.objects.values_list('pk', flat=True))
    coordenadores = set(Coordenador.objects.values_list('pk', flat=True))
    usuarios = set(Usuario.objects.values_list('pk', flat=True))
    if (len(alunos), len(coordenadores), len(usuarios)) != (6, 1, 7) or alunos & coordenadores or usuarios != alunos | coordenadores:
        raise RuntimeError('Contas diferentes das 6 de aluno e 1 de coordenador informadas. Operacao cancelada.')
    if Usuario.objects.exclude(id_curso_id__in=CURSOS_ESPERADOS).exists():
        raise RuntimeError('Usuario vinculado a curso inesperado. Operacao cancelada.')
    if Disciplina.objects.exclude(id_curso_id__in=CURSOS_ESPERADOS).exists():
        raise RuntimeError('Disciplina vinculada a curso inesperado. Operacao cancelada.')
    # IDs de todas as entidades, inclusive chaves compostas dos requisitos.
    return {m._meta.label_lower: frozenset(m.objects.values_list('pk', flat=True)) for m in MODELOS}


def executar():
    if connection.vendor != 'postgresql':
        raise RuntimeError('Este roteiro foi preparado para o PostgreSQL do Trilha.')
    antes = conferir_estado()
    print('\nPREVIA (somente leitura):')
    for modelo in MODELOS:
        print(f'  {modelo._meta.db_table}: {len(antes[modelo._meta.label_lower])}')
    print('\nSera preservado exclusivamente o curso 3 - Ciencia da Computacao.')
    print('Serao excluidos 7 usuarios (inclusive o coordenador), 10 matrizes,')
    print('o curso 34 e os demais dados academicos de teste listados acima.')
    print('Nenhuma tabela sera apagada; IDs nao serao reiniciados.')
    print('Confirme a autorizacao da equipe, que todos os registros sao descartaveis')
    print('e que a aplicacao esta parada. Tenha um backup recuperavel do banco.')
    if input('\nDigite LIMPAR TESTES para prosseguir (Enter cancela): ').strip() != 'LIMPAR TESTES':
        print('Cancelado. Nenhum dado alterado.')
        return

    pasta = Path.home() / 'trilha_backups'
    pasta.mkdir(exist_ok=True)
    nome = datetime.now(timezone.utc).strftime('trilha_antes_limpeza_%Y%m%d_%H%M%S_%f.json')
    backup = pasta / nome
    with transaction.atomic():
        # Impede escritas concorrentes nas tabelas envolvidas durante a operacao.
        tabelas = ', '.join(connection.ops.quote_name(m._meta.db_table) for m in MODELOS)
        with connection.cursor() as cursor:
            cursor.execute('LOCK TABLE ' + tabelas + ' IN SHARE ROW EXCLUSIVE MODE NOWAIT')
        if conferir_estado() != antes:
            raise RuntimeError('Registros mudaram desde a previa. Nenhum dado excluido.')

        # Exportacao adicional dos dados da aplicacao, antes de qualquer exclusao.
        # Define explicitamente UTF-8, inclusive no Windows.
        with backup.open('w', encoding='utf-8', newline='\n') as arquivo:
            call_command('dumpdata', *APPS, indent=2, stdout=arquivo, verbosity=0)
        registros = json.loads(backup.read_text(encoding='utf-8'))
        contagens = Counter(r['model'] for r in registros)
        esperadas = Counter({k: len(v) for k, v in antes.items() if v})
        if contagens != esperadas:
            raise RuntimeError('Contagem do backup divergente. Nenhum dado excluido.')
        print('Exportacao JSON conferida:', backup)
        for modelo in ORDEM_EXCLUSAO:
            total, _ = modelo.objects.all().delete()
            if total:
                print(f'  {modelo._meta.db_table}: {total} registro(s) removido(s)')
        Curso.objects.filter(pk=CURSO_TESTE).delete()
        if dict(Curso.objects.values_list('pk', 'nome')) != {CURSO_PRESERVADO: CURSOS_ESPERADOS[CURSO_PRESERVADO]}:
            raise RuntimeError('Curso preservado divergente. Revertendo a transacao.')
        if any(m.objects.exists() for m in MODELOS if m is not Curso):
            raise RuntimeError('Restaram registros inesperados. Revertendo a transacao.')
        with connection.cursor() as cursor:
            cursor.execute('SET CONSTRAINTS ALL IMMEDIATE')
    print('\nLIMPEZA CONFIRMADA: um curso, zero contas, zero matrizes e zero dados academicos.')
    print('Guarde o backup de forma privada; ele contem dados de usuarios e hashes de senha.')
    print('Agora crie o coordenador no curso 3 e cadastre uma matriz vigente antes do aluno.')

executar()

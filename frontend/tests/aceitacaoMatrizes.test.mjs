import assert from 'node:assert/strict';
import test from 'node:test';
import {
  agruparMatrizes, avaliarCodigo, completarPreRequisitos, mesmosRequisitos,
  numerosDeFormularioIguais, obterAcaoExclusaoMatriz, obterAcaoVigencia,
} from '../src/funcionalidades/coordenacao/regrasFormularios.ts';

const existente = { id_disciplina: 41, codigo: 'BD01', nome: 'Banco de Dados', ementa: 'Ementa do catálogo' };
const consulta = { revisao: 1, disciplina: existente };
const rascunho = { status: 'RASCUNHO', titulo: 'Currículo 2026', acoes: { tornar_vigente: null } };

test('agrupa matrizes sem alterar a lista e ordena ano e título dentro de cada grupo', () => {
  const matriz = (id, status, ano, titulo) => Object.freeze({ id_matriz: id, status, ano, titulo });
  const lista = Object.freeze([
    matriz(1, 'RASCUNHO', 2025, 'Antiga'), matriz(2, 'ARQUIVADA', 2026, 'Arquivada'),
    matriz(3, 'VIGENTE', 2026, 'Zeta'), matriz(4, 'VIGENTE', 2026, 'Alfa'),
    matriz(5, 'VIGENTE', 2027, 'Recente'),
  ]);
  assert.deepEqual(agruparMatrizes(lista).map(grupo => [grupo.titulo, grupo.itens.map(item => item.id_matriz)]), [
    ['Vigentes', [5, 4, 3]], ['Rascunhos', [1]], ['Arquivadas', [2]],
  ]);
  assert.deepEqual(agruparMatrizes([lista[0]]).map(grupo => grupo.titulo), ['Rascunhos']);
  assert.deepEqual(agruparMatrizes([]), []);
});

test('distingue exclusão, proteção acadêmica, proteção de oferta e arquivamento impedido', () => {
  const motivo = 'A matriz possui vínculos acadêmicos ou de oferta e precisa ser preservada.';
  const matriz = { titulo: 'Matriz A', vinculos: { alunos: true, ofertas: false }, acoes: { excluir: motivo, arquivar: null } };
  assert.deepEqual(obterAcaoExclusaoMatriz(matriz), {
    titulo: 'Arquivar matriz',
    mensagem: 'A matriz não pode ser excluída, pois possui vínculos acadêmicos. Deseja arquivar a matriz e manter os vínculos existentes?',
    botao: 'Arquivar matriz',
    destrutiva: false,
  });
  assert.match(obterAcaoExclusaoMatriz({ ...matriz, vinculos: { ofertas: true } }).mensagem, /acadêmicos ou de oferta/);
  const bloqueada = { ...matriz, acoes: { excluir: 'Há uma oferta publicada neste curso.', arquivar: 'Impedida.' } };
  assert.equal(obterAcaoExclusaoMatriz(bloqueada).botao, null);
  assert.equal(obterAcaoExclusaoMatriz(bloqueada).mensagem, bloqueada.acoes.excluir);
  const livre = { ...matriz, acoes: { excluir: null, arquivar: null } };
  assert.equal(obterAcaoExclusaoMatriz(livre).mensagem, 'Excluir a matriz “Matriz A”. Tem certeza?');
});

test('compara números por valor e pré-requisitos como conjunto, preservando campos vazios', () => {
  assert.equal(numerosDeFormularioIguais('002', '2'), true);
  assert.equal(numerosDeFormularioIguais('', '0'), false);
  assert.equal(numerosDeFormularioIguais('1.5', '1'), false);
  assert.equal(mesmosRequisitos([29, 18], [18, 29]), true);
  assert.equal(mesmosRequisitos([14, 29], [18, 29]), false);
});
test('preenche os dados de catálogo só após confirmar a disciplina encontrada', () => {
  assert.deepEqual(avaliarCodigo(consulta, 1, undefined, []), { tipo: 'confirmar', disciplina: existente });
  assert.deepEqual(avaliarCodigo(consulta, 1, { revisao: 1, id: 41 }, []), {
    tipo: 'confirmada', disciplina: existente,
  });
  assert.equal(avaliarCodigo(consulta, 1, { revisao: 1, id: 98 }, []).tipo, 'confirmar');
});

test('cancelar impede a criação e o reaproveitamento para a consulta atual', () => {
  assert.deepEqual(avaliarCodigo(consulta, 1, { revisao: 1, id: null }, []), { tipo: 'cancelada' });
  assert.deepEqual(avaliarCodigo(consulta, 1, undefined, []), { tipo: 'confirmar', disciplina: existente });
});

test('alterar o código invalida a confirmação e rejeita respostas tardias, mesmo voltando ao código inicial', () => {
  const confirmacao = { revisao: 1, id: 41 };
  assert.equal(avaliarCodigo(consulta, 2, confirmacao, []).tipo, 'consultando');
  assert.equal(avaliarCodigo({ revisao: 2, disciplina: null }, 2, confirmacao, []).tipo, 'nova');
  assert.equal(avaliarCodigo(consulta, 3, confirmacao, []).tipo, 'consultando');
  assert.equal(avaliarCodigo({ ...consulta, revisao: 3 }, 3, confirmacao, []).tipo, 'confirmar');
});

test('disciplina já associada fica bloqueada mesmo se existir uma confirmação', () => {
  assert.deepEqual(avaliarCodigo(consulta, 1, { revisao: 1, id: 41 }, [existente]), { tipo: 'duplicada' });
});

test('vigência bloqueada apresenta o motivo do servidor sem uma ação de escrita', () => {
  const motivo = 'Há uma oferta publicada neste curso.';
  const acao = obterAcaoVigencia({ ...rascunho, acoes: { tornar_vigente: motivo } });
  assert.equal(acao.impedimento, motivo);
  assert.equal(acao.botao, null);
});

test('vigência apta pede confirmação e demais situações não oferecem a ação', () => {
  const acao = obterAcaoVigencia(rascunho);
  assert.equal(acao.impedimento, null);
  assert.equal(acao.botao, 'Tornar vigente');
  assert.match(acao.mensagem, /Currículo 2026/);
  for (const status of ['VIGENTE', 'ARQUIVADA']) {
    assert.equal(obterAcaoVigencia({ ...rascunho, status }), null);
  }
});

const disciplinasModelo = [
  { id_item_matriz: 1, semestre: 1, pre_requisitos: [] },
  { id_item_matriz: 2, semestre: 2, pre_requisitos: [1] },
  { id_item_matriz: 3, semestre: 3, pre_requisitos: [1, 2] },
  { id_item_matriz: 4, semestre: 4, pre_requisitos: [] },
];

test('cópia seletiva inclui requisitos transitivos e mantém as escolhas explícitas independentes', () => {
  const escolhidas = new Set([3, 1]);
  assert.deepEqual(completarPreRequisitos(disciplinasModelo, escolhidas), new Set([1, 2, 3]));
  assert.deepEqual(escolhidas, new Set([3, 1]));
  escolhidas.delete(1);
  assert.deepEqual(completarPreRequisitos(disciplinasModelo, escolhidas), new Set([1, 2, 3]));
  escolhidas.add(1);
  escolhidas.delete(3);
  assert.deepEqual(completarPreRequisitos(disciplinasModelo, escolhidas), new Set([1]));
  assert.deepEqual(completarPreRequisitos(disciplinasModelo, new Set()), new Set());
});

test('prévia rejeita ciclos, referências externas e IDs selecionados que não pertencem à origem', () => {
  assert.equal(completarPreRequisitos(disciplinasModelo, new Set([99])), null);
  for (const pre_requisitos of [[99], [3]]) {
    const origem = [{ ...disciplinasModelo[0], pre_requisitos }, ...disciplinasModelo.slice(1)];
    assert.equal(completarPreRequisitos(origem, new Set([3])), null);
  }
});

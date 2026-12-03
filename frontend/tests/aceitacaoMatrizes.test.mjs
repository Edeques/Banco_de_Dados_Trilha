import assert from 'node:assert/strict';
import test from 'node:test';
import { avaliarCodigo, obterAcaoVigencia } from '../src/funcionalidades/coordenacao/regrasFormularios.ts';

const existente = { id_disciplina: 41, codigo: 'BD01', nome: 'Banco de Dados', ementa: 'Ementa do catálogo' };
const consulta = { revisao: 1, disciplina: existente };
const rascunho = { status: 'RASCUNHO', titulo: 'Currículo 2026', acoes: { tornar_vigente: null } };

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

import assert from 'node:assert/strict';
import test from 'node:test';
import {
  obterPosicaoSoltura,
  ordenarDisciplinas,
  reordenarIdentificadores,
} from '../src/funcionalidades/planejamentos/ordenacaoItens.ts';

const ids = Object.freeze([10, 20, 30, 40]);

test('sobe e desce um item sem alterar a ordem relativa dos demais', () => {
  assert.deepEqual(reordenarIdentificadores(ids, 30, 1), [10, 30, 20, 40]);
  assert.deepEqual(reordenarIdentificadores(ids, 20, 2), [10, 30, 20, 40]);
});

test('insere nas extremidades a partir da posição de soltura', () => {
  const primeira = obterPosicaoSoltura(ids, 30, 10);
  const ultima = obterPosicaoSoltura(ids, 20, null);

  assert.equal(primeira, 0);
  assert.equal(ultima, 3);
  assert.deepEqual(reordenarIdentificadores(ids, 30, primeira), [30, 10, 20, 40]);
  assert.deepEqual(reordenarIdentificadores(ids, 20, ultima), [10, 30, 40, 20]);
});

test('ignora a posição atual e as duas bordas do cartão arrastado', () => {
  assert.equal(reordenarIdentificadores(ids, 20, 1), null);
  assert.equal(obterPosicaoSoltura(ids, 20, 20), null);
  assert.equal(obterPosicaoSoltura(ids, 20, 30), null);
  assert.equal(obterPosicaoSoltura(ids, 40, null), null);
});

test('rejeita identificadores inexistentes e posições inválidas', () => {
  assert.equal(reordenarIdentificadores(ids, 99, 1), null);
  assert.equal(obterPosicaoSoltura(ids, 99, null), null);
  assert.equal(obterPosicaoSoltura(ids, 20, 99), null);
  for (const posicao of [-1, 1.5, ids.length, NaN]) {
    assert.equal(reordenarIdentificadores(ids, 20, posicao), null);
  }
});

test('preserva todos os identificadores, sem duplicatas, e o array original', () => {
  for (const [origem, id] of ids.entries()) {
    for (const [destino] of ids.entries()) {
      if (origem === destino) continue;

      const resultado = reordenarIdentificadores(ids, id, destino);
      assert.notEqual(resultado, ids);
      assert.equal(resultado[destino], id);
      assert.equal(resultado.length, ids.length);
      assert.deepEqual(new Set(resultado), new Set(ids));
    }
  }
  assert.deepEqual(ids, [10, 20, 30, 40]);
  assert.equal(reordenarIdentificadores([10, 10, 20], 20, 0), null);
});

test('ordena o detalhe sem alterar o array nem os dados dos itens', () => {
  const primeiro = Object.freeze({ id_item_planejamento: 10, id_item_matriz: 8, ordem: 1 });
  const segundo = Object.freeze({ id_item_planejamento: 20, id_item_matriz: 3, ordem: 2 });
  const terceiro = Object.freeze({ id_item_planejamento: 30, id_item_matriz: 4, ordem: 2 });
  const disciplinas = Object.freeze([terceiro, primeiro, segundo]);

  assert.deepEqual(ordenarDisciplinas(disciplinas), [primeiro, segundo, terceiro]);
  assert.deepEqual(disciplinas, [terceiro, primeiro, segundo]);
});

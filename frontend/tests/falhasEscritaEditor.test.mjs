import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { ErroApi, requisitarApi } from '../src/infraestrutura/api.ts';

const mensagens = new URL(
  '../src/funcionalidades/planejamentos/mensagensPlanejamentos.ts',
  import.meta.url
);

// O Vite resolve este import sem extensão. Limita a adaptação do Node a esse módulo.
const registro = registerHooks({
  resolve(especificador, contexto, proximo) {
    if (contexto.parentURL === mensagens.href && especificador === '../../infraestrutura/api') {
      return proximo(`${especificador}.ts`, contexto);
    }

    return proximo(especificador, contexto);
  },
});

const { classificarFalhaEscritaEditor } = await import(mensagens.href)
  .finally(() => registro.deregister());

test('exige atualização após conflito e preserva o detalhe retornado pela API', () => {
  const falha = classificarFalhaEscritaEditor(
    new ErroApi(409, { detail: 'O semestre possui disciplinas.' }),
    'excluir o semestre'
  );

  assert.deepEqual(falha, {
    exigeAtualizacao: true,
    mensagem: 'Não foi possível excluir o semestre. O semestre possui disciplinas. ' +
      'Atualize o quadro antes de tentar novamente.',
  });
});

test('exige consulta quando o recurso da escrita não está mais disponível', () => {
  const falha = classificarFalhaEscritaEditor(new ErroApi(404, null), 'remover a disciplina');

  assert.equal(falha.exigeAtualizacao, true);
  assert.match(falha.mensagem, /remover a disciplina.*não está mais disponível.*Atualize o quadro/);
});

test('classifica falhas de rede, expiração da requisição e erros do servidor como incertos', () => {
  for (const erro of [new TypeError('Falha de rede'), new ErroApi(408, null), new ErroApi(502, null)]) {
    const falha = classificarFalhaEscritaEditor(erro, 'criar o semestre');

    assert.equal(falha.exigeAtualizacao, true);
    assert.match(falha.mensagem, /confirmar o resultado.*criar o semestre.*Atualize o quadro/);
  }
});

test('trata uma escrita com resposta de sucesso ilegível como resultado incerto', async contexto => {
  const fetchSimulado = contexto.mock.method(globalThis, 'fetch', async () =>
    new Response('resposta ilegível', { status: 200 })
  );

  await assert.rejects(requisitarApi('/teste/', { metodo: 'PATCH' }), erro => {
    const falha = classificarFalhaEscritaEditor(erro, 'mover a disciplina');

    assert.equal(falha.exigeAtualizacao, true);
    assert.match(falha.mensagem, /confirmar o resultado.*mover a disciplina/);
    return true;
  });
  assert.equal(fetchSimulado.mock.callCount(), 1);
});

test('mantém o erro de validação confirmado e permite corrigir a operação', () => {
  const falha = classificarFalhaEscritaEditor(
    new ErroApi(400, { id_item_matriz: ['Selecione uma disciplina da matriz.'] }),
    'adicionar a disciplina'
  );

  assert.deepEqual(falha, {
    exigeAtualizacao: false,
    mensagem: 'Não foi possível adicionar a disciplina. Selecione uma disciplina da matriz.',
  });
});

test('mantém a rejeição por permissão ou limite de solicitações sem exigir consulta', () => {
  const proibida = classificarFalhaEscritaEditor(new ErroApi(403, null), 'reordenar as disciplinas');
  const limitada = classificarFalhaEscritaEditor(new ErroApi(429, null), 'reordenar as disciplinas');

  assert.equal(proibida.exigeAtualizacao, false);
  assert.match(proibida.mensagem, /permissão/);
  assert.equal(limitada.exigeAtualizacao, false);
  assert.match(limitada.mensagem, /Muitas solicitações/);
});

test('resultado incerto da listagem exige uma leitura antes de uma nova escrita', () => {
  const falha = classificarFalhaEscritaEditor(new TypeError('Falha de rede'), 'excluir o planejamento', 'a lista');
  assert.equal(falha.exigeAtualizacao, true);
  assert.match(falha.mensagem, /confirmar.*excluir o planejamento.*Atualize a lista/);
});

import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';

const src = new URL('../src/', import.meta.url);
const registro = registerHooks({
  resolve(especificador, contexto, proximo) {
    if (contexto.parentURL?.startsWith(src.href) && especificador.startsWith('.') && !especificador.endsWith('.ts')) {
      return proximo(`${especificador}.ts`, contexto);
    }
    return proximo(especificador, contexto);
  },
});
const [sessao, gestao] = await Promise.all([
  import('../src/funcionalidades/autenticacao/sessao.ts'),
  import('../src/funcionalidades/coordenacao/repositorioMatrizes.ts'),
]).finally(() => registro.deregister());

const base = '/api/v1/matrizes/gestao/';
const rota = id => `${base}${id}/`;
const conta = (id = 1, curso = 21) => ({ id_usuario: id, id_curso: curso, papel: 'COORDENADOR' });
const matriz = (id = 10, campos = {}) => ({
  id_matriz: id, id_curso: 21, titulo: `Matriz ${id}`, ano: 2026, status: 'RASCUNHO',
  qtd_optativas_necessarias: 0, qtd_disciplinas: 0, qtd_alunos: 0, acoes: {}, vinculos: {}, disciplinas: [],
  ...campos,
});
const campos = { titulo: 'Revisada', ano: 2027, qtd_optativas_necessarias: 0 };
const json = dados => Response.json(dados);
const sinal = () => new AbortController().signal;

function preparar(contexto, responder) {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage');
  Object.defineProperty(globalThis, 'sessionStorage', {
    configurable: true, value: { setItem() {}, removeItem() {} },
  });
  contexto.after(() => {
    sessao.sair();
    if (original) Object.defineProperty(globalThis, 'sessionStorage', original);
    else delete globalThis.sessionStorage;
  });
  let perfil = conta();
  const chamadas = [];
  contexto.mock.method(globalThis, 'fetch', (url, opcoes) => {
    if (url === '/api/v1/auth/login/') return json({ access: 'simulado', refresh: 'simulado', perfil });
    chamadas.push([opcoes.method, url]);
    return responder(url, opcoes);
  });
  return {
    chamadas,
    async entrar(novo = conta()) {
      perfil = novo;
      await sessao.entrar({ email: 'teste@example.invalid', senha: 'simulada' });
    },
  };
}

test('gestão compartilha leituras e reaproveita lista e detalhe por recurso', async contexto => {
  const { entrar, chamadas } = preparar(contexto, url => {
    if (url === base) return json({ resultados: [matriz(), matriz(11)] });
    return json(url === rota(10) ? matriz() : matriz(11));
  });
  await entrar();
  assert.equal(gestao.obterListaMatrizes(), undefined);
  await Promise.all([gestao.listarMatrizes(sinal()), gestao.listarMatrizes(sinal())]);
  await Promise.all([gestao.detalharMatriz(10, sinal()), gestao.detalharMatriz(10, sinal())]);
  assert.equal(gestao.obterDetalheMatriz(11, true), undefined);
  assert.equal((await gestao.detalharMatriz(11, sinal())).id_matriz, 11);
  await gestao.listarMatrizes(sinal());
  await gestao.detalharMatriz(10, sinal());
  assert.deepEqual(chamadas, [['GET', base], ['GET', rota(10)], ['GET', rota(11)]]);
});

test('lista vencida fica disponível para leitura durante falha e atualização obrigatória', async contexto => {
  let agora = 1000;
  contexto.mock.method(Date, 'now', () => agora);
  let falhar = false;
  const { entrar, chamadas } = preparar(contexto, () => falhar
    ? new Response(null, { status: 503 })
    : json({ resultados: [matriz()] }));
  await entrar();
  const lista = await gestao.listarMatrizes(sinal());
  agora += 15_000;
  assert.equal(gestao.obterListaMatrizes(), undefined);
  assert.equal(gestao.obterListaMatrizes(true), lista);
  falhar = true;
  await assert.rejects(gestao.listarMatrizes(sinal()), { status: 503 });
  assert.equal(gestao.obterListaMatrizes(true), lista);
  falhar = false;
  await Promise.all([
    gestao.listarMatrizes(sinal(), { forcar: true }),
    gestao.listarMatrizes(sinal(), { forcar: true }),
  ]);
  assert.equal(gestao.obterListaMatrizes().length, 1);
  assert.equal(chamadas.length, 3);
});

test('atualiza o detalhe confirmado e expira a lista após criar, editar, mudar situação ou excluir', async contexto => {
  let atual = matriz();
  const { entrar, chamadas } = preparar(contexto, (url, { method }) => {
    if (method === 'GET') return json(url === base ? { resultados: [atual, matriz(11)] } : matriz(11));
    if (method === 'DELETE') return new Response(null, { status: 204 });
    if (url === base) return json(matriz(12, campos));
    if (url === rota(10)) atual = { ...atual, ...campos };
    if (url.endsWith('vigencia/')) atual = { ...atual, status: 'VIGENTE' };
    if (url.endsWith('arquivamento/')) atual = { ...atual, status: 'ARQUIVADA' };
    return json(atual);
  });
  await entrar();
  await gestao.listarMatrizes(sinal());
  const outra = await gestao.detalharMatriz(11, sinal());
  await gestao.salvarMatriz(21, campos);
  assert.equal(gestao.obterDetalheMatriz(12).titulo, campos.titulo);
  assert.equal(gestao.obterListaMatrizes(true)[0].id_matriz, 12);
  await gestao.salvarMatriz(21, campos, 10);
  assert.equal((await gestao.detalharMatriz(10, sinal())).titulo, campos.titulo);
  for (const [acao, status] of [['vigencia', 'VIGENTE'], ['arquivamento', 'ARQUIVADA']]) {
    await gestao.alterarSituacao(21, 10, acao);
    assert.equal(gestao.obterListaMatrizes(), undefined);
    assert.equal(gestao.obterListaMatrizes(true).find(item => item.id_matriz === 10).status, status);
    assert.equal(gestao.obterDetalheMatriz(10).status, status);
    assert.equal(gestao.obterDetalheMatriz(11), outra);
  }
  await gestao.excluirMatriz(21, 10);
  assert.equal(gestao.obterDetalheMatriz(10, true), undefined);
  assert.equal(gestao.obterListaMatrizes(true).some(item => item.id_matriz === 10), false);
  assert.equal(gestao.obterDetalheMatriz(11), undefined);
  assert.equal(gestao.obterDetalheMatriz(11, true), outra);
  assert.equal(chamadas.filter(([metodo]) => metodo === 'GET').length, 2);
});

test('leitura antiga não substitui resposta de escrita e recuperação força GET após resultado incerto', async contexto => {
  const antiga = Promise.withResolvers();
  const iniciou = Promise.withResolvers();
  let perderResposta = false;
  let pendente = true;
  const { entrar, chamadas } = preparar(contexto, (url, opcoes) => {
    if (opcoes.method === 'PATCH') return perderResposta ? new Response('ilegível') : json(matriz(10, campos));
    if (pendente) {
      iniciou.resolve();
      return antiga.promise;
    }
    return json(matriz(10, { ...campos, titulo: 'Confirmada após consulta' }));
  });
  await entrar();
  const leitura = assert.rejects(gestao.detalharMatriz(10, sinal()), { name: 'AbortError' });
  await iniciou.promise;
  await gestao.salvarMatriz(21, campos, 10);
  antiga.resolve(json(matriz()));
  await leitura;
  assert.equal(gestao.obterDetalheMatriz(10).titulo, campos.titulo);

  perderResposta = true;
  pendente = false;
  await assert.rejects(gestao.salvarMatriz(21, campos, 10), gestao.resultadoIncerto);
  assert.equal(gestao.obterDetalheMatriz(10), undefined);
  assert.equal(gestao.obterDetalheMatriz(10, true).titulo, campos.titulo);
  assert.equal((await gestao.detalharMatriz(10, sinal(), { forcar: true })).titulo, 'Confirmada após consulta');
  assert.deepEqual(chamadas.map(([metodo]) => metodo), ['GET', 'PATCH', 'PATCH', 'GET']);
});

test('descarta leituras pendentes no logout e separa outro usuário, novo login e curso', async contexto => {
  const antiga = Promise.withResolvers();
  const iniciou = Promise.withResolvers();
  let curso = 21;
  const { entrar } = preparar(contexto, url => {
    if (url === rota(11)) {
      iniciou.resolve();
      return antiga.promise;
    }
    return json({ resultados: [matriz(10, { id_curso: curso })] });
  });
  await entrar();
  await gestao.listarMatrizes(sinal());
  const rejeitada = assert.rejects(gestao.detalharMatriz(11, sinal()), { name: 'AbortError' });
  await iniciou.promise;
  sessao.sair();
  await entrar();
  assert.equal(gestao.obterListaMatrizes(true), undefined);
  antiga.resolve(json(matriz(11)));
  await rejeitada;
  await gestao.listarMatrizes(sinal());
  sessao.sair();
  await entrar(conta(2));
  assert.equal(gestao.obterListaMatrizes(true), undefined);
  await gestao.listarMatrizes(sinal());
  curso = 22;
  sessao.sair();
  await entrar(conta(2, curso));
  assert.equal(gestao.obterListaMatrizes(true), undefined);
  assert.equal((await gestao.listarMatrizes(sinal()))[0].id_curso, curso);
  assert.equal(gestao.obterDetalheMatriz(11, true), undefined);
});

test('uma resposta de outra matriz é rejeitada e 404 remove o detalhe anteriormente confirmado', async contexto => {
  let retorno = () => json(matriz(11));
  const { entrar } = preparar(contexto, () => retorno());
  await entrar();
  await assert.rejects(gestao.detalharMatriz(10, sinal()), /outra matriz/);
  assert.equal(gestao.obterDetalheMatriz(10, true), undefined);
  retorno = () => json(matriz());
  await gestao.detalharMatriz(10, sinal());
  retorno = () => new Response(null, { status: 404 });
  await assert.rejects(gestao.detalharMatriz(10, sinal(), { forcar: true }), { status: 404 });
  assert.equal(gestao.obterDetalheMatriz(10, true), undefined);
});

test('uma confirmação de escrita do login anterior não expira o cache do novo login', async contexto => {
  const resposta = Promise.withResolvers();
  const iniciou = Promise.withResolvers();
  const { entrar } = preparar(contexto, (_url, { method }) => {
    if (method === 'PATCH') {
      iniciou.resolve();
      return resposta.promise;
    }
    return json(matriz());
  });
  await entrar();
  const rejeitada = assert.rejects(gestao.salvarMatriz(21, campos, 10), { name: 'AbortError' });
  await iniciou.promise;
  sessao.sair();
  await entrar();
  const confirmada = await gestao.detalharMatriz(10, sinal());
  resposta.resolve(json(matriz(10, campos)));
  await rejeitada;
  assert.equal(gestao.obterDetalheMatriz(10), confirmada);
});

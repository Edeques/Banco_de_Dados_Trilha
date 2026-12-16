import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';

const src = new URL('../src/', import.meta.url);
// Resolver os imports do Vite apenas durante a importação dos repositórios no Node.
const registro = registerHooks({
  resolve(especificador, contexto, proximo) {
    if (contexto.parentURL?.startsWith(src.href) && especificador.startsWith('.') && !especificador.endsWith('.ts')) {
      return proximo(`${especificador}.ts`, contexto);
    }
    return proximo(especificador, contexto);
  },
});

const [sessao, catalogo, planejamentos, gestao] = await Promise.all([
  import('../src/funcionalidades/autenticacao/sessao.ts'),
  import('../src/dados/repositorioCatalogo.ts'),
  import('../src/funcionalidades/planejamentos/repositorioPlanejamentos.ts'),
  import('../src/funcionalidades/coordenacao/repositorioMatrizes.ts'),
]).finally(() => registro.deregister());

const json = corpo => Response.json(corpo);
const lista = (...resultados) => json({ resultados });

function preparar(contexto, responder) {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage');
  const armazenamento = new Map();
  Object.defineProperty(globalThis, 'sessionStorage', {
    configurable: true,
    value: {
      getItem: chave => armazenamento.get(chave),
      setItem: (chave, valor) => armazenamento.set(chave, valor),
      removeItem: chave => armazenamento.delete(chave),
    },
  });
  sessao.sair();
  contexto.after(() => {
    sessao.sair();
    if (original) Object.defineProperty(globalThis, 'sessionStorage', original);
    else delete globalThis.sessionStorage;
  });

  let usuario = 1;
  contexto.mock.method(globalThis, 'fetch', async (url, opcoes) => {
    if (url === '/api/v1/auth/login/') {
      return json({ access: `teste-${usuario}`, refresh: 'simulado', perfil: { id_usuario: usuario } });
    }
    if (url === '/api/v1/auth/refresh/') {
      return json({ access: `renovado-${usuario}` });
    }
    return responder(url, opcoes);
  });

  return async (idUsuario = 1) => {
    usuario = idUsuario;
    await sessao.entrar({ email: 'teste@example.invalid', senha: 'simulada' });
  };
}

test('separa matrizes públicas das privadas e preserva o cache em uma renovação do JWT', async contexto => {
  const curso = 81;
  const cabecalhos = [];
  const entrar = preparar(contexto, (url, opcoes) => {
    assert.equal(url, `/api/v1/matrizes/?id_curso=${curso}`);
    const autorizacao = opcoes.headers.get('Authorization');
    cabecalhos.push(autorizacao);
    const vigente = { id_curso: curso, status: 'VIGENTE' };
    return autorizacao ? lista(vigente, { id_curso: curso, status: 'ARQUIVADA' }) : lista(vigente);
  });

  await entrar();
  assert.equal((await catalogo.consultarMatrizesVigentes(curso)).length, 1);
  assert.equal((await catalogo.consultarMatrizesDoUsuario(curso)).length, 2);
  await sessao.renovarSessao();
  assert.equal((await catalogo.consultarMatrizesDoUsuario(curso)).length, 2);
  assert.equal((await catalogo.consultarMatrizesVigentes(curso)).length, 1);
  assert.deepEqual(cabecalhos, [null, 'Bearer teste-1']);
});

test('separa usuários e logins sucessivos do mesmo usuário e mantém cursos públicos', async contexto => {
  let privadas = 0;
  let publicas = 0;
  const entrar = preparar(contexto, (url, opcoes) => {
    if (url === '/api/v1/cursos/') return lista(++publicas);
    assert.equal(url, '/api/v1/matrizes/82/disciplinas/');
    return lista({ acesso: opcoes.headers.get('Authorization'), chamada: ++privadas });
  });

  await entrar(1);
  assert.deepEqual(await catalogo.consultarCursos(), [1]);
  assert.deepEqual(await catalogo.consultarDisciplinasMatriz(82), [{ acesso: 'Bearer teste-1', chamada: 1 }]);
  sessao.sair();
  await assert.rejects(catalogo.consultarDisciplinasMatriz(82), /autenticado/);
  await entrar(2);
  assert.deepEqual(await catalogo.consultarDisciplinasMatriz(82), [{ acesso: 'Bearer teste-2', chamada: 2 }]);
  sessao.sair();
  await entrar(2);
  assert.deepEqual(await catalogo.consultarDisciplinasMatriz(82), [{ acesso: 'Bearer teste-2', chamada: 3 }]);
  assert.deepEqual(await catalogo.consultarCursos(), [1]);
  assert.equal(publicas, 1);
});

test('logout cancela uma leitura privada e impede que uma resposta tardia volte ao cache', async contexto => {
  const antiga = Promise.withResolvers();
  const inicio = Promise.withResolvers();
  let chamadas = 0;
  const entrar = preparar(contexto, (url, opcoes) => {
    assert.equal(url, '/api/v1/matrizes/83/disciplinas/');
    if (++chamadas === 1) {
      inicio.resolve(opcoes.signal);
      return antiga.promise;
    }
    return lista('catálogo da sessão atual');
  });

  await entrar();
  const consulta = catalogo.consultarDisciplinasMatriz(83);
  const sinal = await inicio.promise;
  sessao.sair();
  assert.equal(sinal.aborted, true);
  await assert.rejects(consulta, { name: 'AbortError' });
  await entrar();
  assert.deepEqual(await catalogo.consultarDisciplinasMatriz(83), ['catálogo da sessão atual']);
  antiga.resolve(lista('catálogo da sessão encerrada'));
  await new Promise(setImmediate);
  assert.deepEqual(await catalogo.consultarDisciplinasMatriz(83), ['catálogo da sessão atual']);
  assert.equal(chamadas, 2);
});

test('abertura inicia detalhe e catálogo em paralelo e só reaproveita o catálogo nas reaberturas', async contexto => {
  const detalhe = Promise.withResolvers();
  let detalhes = 0;
  let catalogos = 0;
  const entrar = preparar(contexto, url => {
    if (url === '/api/v1/me/planejamentos/1/') {
      detalhes++;
      return detalhe.promise.then(json);
    }
    assert.equal(url, '/api/v1/matrizes/84/disciplinas/');
    return lista(++catalogos);
  });

  await entrar();
  const { signal } = new AbortController();
  const abertura = planejamentos.consultarDadosEditor(1, 84, signal);
  await new Promise(setImmediate);
  assert.equal(detalhes, 1);
  assert.equal(catalogos, 1);
  detalhe.resolve({ id_matriz: 84 });
  assert.deepEqual(await abertura, { planejamento: { id_matriz: 84 }, catalogo: [1] });
  assert.deepEqual((await planejamentos.consultarDadosEditor(1, 84, signal)).catalogo, [1]);
  assert.deepEqual((await planejamentos.consultarDadosEditor(1, 84, signal, { ignorarCache: true })).catalogo, [2]);
  assert.equal(detalhes, 3);
  assert.equal(catalogos, 2);
});

test('divergência usa a matriz do detalhe mesmo se a consulta especulativa falhar', async contexto => {
  const detalhe = Promise.withResolvers();
  const rotas = [];
  const entrar = preparar(contexto, url => {
    rotas.push(url);
    if (url === '/api/v1/me/planejamentos/2/') return detalhe.promise.then(json);
    if (url === '/api/v1/matrizes/85/disciplinas/') return new Response(null, { status: 404 });
    assert.equal(url, '/api/v1/matrizes/86/disciplinas/');
    return lista({ id_matriz: 86 });
  });

  await entrar();
  const abertura = planejamentos.consultarDadosEditor(2, 85, new AbortController().signal);
  await new Promise(setImmediate);
  detalhe.resolve({ id_matriz: 86 });
  assert.deepEqual(await abertura, { planejamento: { id_matriz: 86 }, catalogo: [{ id_matriz: 86 }] });
  assert.deepEqual(rotas, [
    '/api/v1/me/planejamentos/2/', '/api/v1/matrizes/85/disciplinas/', '/api/v1/matrizes/86/disciplinas/',
  ]);
});

test('falha do detalhe cancela o catálogo pendente e preserva o erro da abertura', async contexto => {
  const detalhe = Promise.withResolvers();
  const inicioCatalogo = Promise.withResolvers();
  const entrar = preparar(contexto, (url, opcoes) => {
    if (url === '/api/v1/me/planejamentos/4/') return detalhe.promise;
    assert.equal(url, '/api/v1/matrizes/88/disciplinas/');
    inicioCatalogo.resolve(opcoes.signal);
    return new Promise((_, rejeitar) => {
      opcoes.signal.addEventListener('abort', () => rejeitar(opcoes.signal.reason), { once: true });
    });
  });

  await entrar();
  const abertura = planejamentos.consultarDadosEditor(4, 88, new AbortController().signal);
  const sinalCatalogo = await inicioCatalogo.promise;
  detalhe.resolve(new Response(null, { status: 404 }));
  await assert.rejects(abertura, { status: 404 });
  assert.equal(sinalCatalogo.aborted, true);
});

test('exclusão com resultado incerto invalida matrizes e catálogos do usuário', async contexto => {
  let matrizes = 0;
  let catalogos = 0;
  const entrar = preparar(contexto, (url, opcoes) => {
    if (url === '/api/v1/matrizes/?id_curso=87') return lista(++matrizes);
    if (url === '/api/v1/matrizes/87/disciplinas/') return lista(++catalogos);
    assert.equal(url, '/api/v1/me/planejamentos/3/');
    assert.equal(opcoes.method, 'DELETE');
    throw new TypeError('resposta perdida');
  });

  await entrar();
  assert.deepEqual(await catalogo.consultarMatrizesDoUsuario(87), [1]);
  assert.deepEqual(await catalogo.consultarDisciplinasMatriz(87), [1]);
  await assert.rejects(planejamentos.excluirPlanejamento(3), /resposta perdida/);
  assert.deepEqual(await catalogo.consultarMatrizesDoUsuario(87), [2]);
  assert.deepEqual(await catalogo.consultarDisciplinasMatriz(87), [2]);
});

const plano = { id_planejamento: 10, id_matriz: 8 };
const rotaPlano = '/api/v1/me/planejamentos/10/';
const semestre = { id_semestre_planejamento: 5, ordem: 1, disciplinas: [] };
const disciplina = { id_item_planejamento: 23, id_item_matriz: 41, id_semestre_planejamento: 5, ordem: 1 };
const detalhe = {
  ...plano,
  atualizado_em: '2026-12-02T16:00:00Z',
  semestres: [{ ...semestre, disciplinas: [disciplina] }],
};

test('escritas do editor usam o detalhe confirmado sem GET', async contexto => {
  const chamadas = [];
  const entrar = preparar(contexto, (url, opcoes) => {
    chamadas.push([opcoes.method, url]);
    const planejamento_atualizado = detalhe;
    if (opcoes.method === 'DELETE') return json({ planejamento_atualizado });
    return json({ ...(url.includes('disciplinas/') ? disciplina : semestre), planejamento_atualizado });
  });

  await entrar();
  const operacoes = [
    () => planejamentos.criarSemestre(10, { nome: 'Teste', ordem: 2 }),
    () => planejamentos.adicionarItemPlanejamento(10, { id_item_matriz: 41, id_semestre_planejamento: 5 }),
    () => planejamentos.reordenarItensSemestre(10, 5, { itens: [23] }),
    () => planejamentos.movimentarItemPlanejamento(10, 23, { id_semestre_planejamento: 6 }),
    () => planejamentos.excluirItemPlanejamento(10, 23),
    () => planejamentos.excluirSemestre(10, 5),
  ];
  for (const escrever of operacoes) {
    assert.deepEqual(await planejamentos.obterPlanejamentoAposEscrita(plano, await escrever()), detalhe);
  }
  assert.deepEqual(chamadas, [
    ['POST', `${rotaPlano}semestres/?incluir_planejamento=1`],
    ['POST', `${rotaPlano}disciplinas/?incluir_planejamento=1`],
    ['PUT', `${rotaPlano}semestres/5/ordenacao/?incluir_planejamento=1`],
    ['PATCH', `${rotaPlano}disciplinas/23/?incluir_planejamento=1`],
    ['DELETE', `${rotaPlano}disciplinas/23/?incluir_planejamento=1`],
    ['DELETE', `${rotaPlano}semestres/5/?incluir_planejamento=1`],
  ]);
});

test('resposta legada, matriz divergente e operações sem detalhe mantêm o GET de confirmação', async contexto => {
  const chamadas = [];
  const entrar = preparar(contexto, (url, opcoes) => {
    chamadas.push([opcoes.method, url]);
    if (opcoes.method === 'POST') return json(semestre);
    if (opcoes.method === 'PATCH') return json(disciplina);
    if (opcoes.method === 'DELETE') return new Response(null, { status: 204 });
    assert.equal(url, rotaPlano);
    return json(detalhe);
  });

  await entrar();
  const criado = await planejamentos.criarSemestre(10, { nome: 'Teste', ordem: 2 });
  assert.deepEqual(await planejamentos.obterPlanejamentoAposEscrita(plano, criado), detalhe);
  assert.deepEqual(await planejamentos.obterPlanejamentoAposEscrita(plano, {
    ...semestre, planejamento_atualizado: { ...detalhe, id_matriz: 99 },
  }), detalhe);
  const movido = await planejamentos.movimentarItemPlanejamento(10, 23, { id_semestre_planejamento: 6 });
  assert.deepEqual(await planejamentos.obterPlanejamentoAposEscrita(plano, movido), detalhe);
  const excluido = await planejamentos.excluirItemPlanejamento(10, 23);
  assert.deepEqual(await planejamentos.obterPlanejamentoAposEscrita(plano, excluido), detalhe);
  assert.deepEqual(chamadas.map(([metodo]) => metodo), ['POST', 'GET', 'GET', 'PATCH', 'GET', 'DELETE', 'GET']);
});

test('escrita de resultado incerto não é reenviada e a recuperação consulta o servidor', async contexto => {
  const chamadas = [];
  const entrar = preparar(contexto, (url, opcoes) => {
    chamadas.push([opcoes.method, url]);
    if (opcoes.method === 'POST') throw new TypeError('resposta perdida');
    return json(detalhe);
  });

  await entrar();
  await assert.rejects(planejamentos.criarSemestre(10, { nome: 'Teste', ordem: 2 }), /resposta perdida/);
  assert.deepEqual(chamadas, [['POST', `${rotaPlano}semestres/?incluir_planejamento=1`]]);
  assert.deepEqual(await planejamentos.consultarPlanejamento(10), detalhe);
  assert.deepEqual(chamadas.map(([metodo]) => metodo), ['POST', 'GET']);
});

test('gestão invalida matrizes públicas e privadas e apenas o catálogo alterado', async contexto => {
  const chamadas = new Map();
  const entrada = { titulo: 'Currículo atualizado', ano: 2026, qtd_optativas_necessarias: 1 };
  const detalhe = { ...entrada, id_matriz: 91, id_curso: 91, status: 'VIGENTE', disciplinas: [], acoes: {} };
  const entrar = preparar(contexto, (url, opcoes) => {
    const chave = `${opcoes.method} ${url} ${opcoes.headers.has('Authorization') ? 'privada' : 'pública'}`;
    chamadas.set(chave, (chamadas.get(chave) ?? 0) + 1);
    if (opcoes.method === 'PATCH') {
      assert.equal(url, '/api/v1/matrizes/gestao/91/');
      assert.deepEqual(JSON.parse(opcoes.body), entrada);
      return json(detalhe);
    }
    return lista(detalhe);
  });

  await entrar();
  async function lerCatalogos() {
    await Promise.all([
      catalogo.consultarMatrizesVigentes(91),
      catalogo.consultarMatrizesDoUsuario(91),
      catalogo.consultarMatrizesVigentes(92),
      catalogo.consultarDisciplinasMatriz(91),
      catalogo.consultarDisciplinasMatriz(92),
    ]);
  }
  await lerCatalogos();
  assert.deepEqual(await gestao.salvarMatriz(91, entrada, 91), detalhe);
  await lerCatalogos();
  assert.deepEqual(Object.fromEntries(chamadas), {
    'GET /api/v1/matrizes/?id_curso=91 pública': 2,
    'GET /api/v1/matrizes/?id_curso=91 privada': 2,
    'GET /api/v1/matrizes/?id_curso=92 pública': 1,
    'GET /api/v1/matrizes/91/disciplinas/ privada': 2,
    'GET /api/v1/matrizes/92/disciplinas/ privada': 1,
    'PATCH /api/v1/matrizes/gestao/91/ privada': 1,
  });
});

test('resposta incerta de gestão expira resultados anteriores sem reenviar a escrita', async contexto => {
  const chamadas = [];
  const vigente = { id_matriz: 93, id_curso: 93, status: 'VIGENTE' };
  const entrar = preparar(contexto, (url, opcoes) => {
    chamadas.push([opcoes.method, url]);
    if (opcoes.method === 'POST') return new Response('resposta ilegível');
    return lista(vigente);
  });
  await entrar();
  await catalogo.consultarMatrizesVigentes(93);
  await catalogo.consultarMatrizesDoUsuario(93);
  await catalogo.consultarDisciplinasMatriz(93);
  await assert.rejects(gestao.alterarSituacao(93, 93, 'vigencia'), gestao.resultadoIncerto);
  await catalogo.consultarMatrizesVigentes(93);
  await catalogo.consultarMatrizesDoUsuario(93);
  await catalogo.consultarDisciplinasMatriz(93);
  assert.deepEqual(chamadas, [
    ['GET', '/api/v1/matrizes/?id_curso=93'],
    ['GET', '/api/v1/matrizes/?id_curso=93'],
    ['GET', '/api/v1/matrizes/93/disciplinas/'],
    ['POST', '/api/v1/matrizes/gestao/93/vigencia/'],
    ['GET', '/api/v1/matrizes/?id_curso=93'],
    ['GET', '/api/v1/matrizes/?id_curso=93'],
    ['GET', '/api/v1/matrizes/93/disciplinas/'],
  ]);
});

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
const [sessao, progresso, catalogo, navegacao, grafo, planejamentos] = await Promise.all([
  import('../src/funcionalidades/autenticacao/sessao.ts'),
  import('../src/funcionalidades/progresso/servicos/repositorioProgresso.ts'),
  import('../src/dados/repositorioCatalogo.ts'),
  import('../src/app/navegacao.ts'),
  import('../src/funcionalidades/fluxograma/servicos/dependencias.ts'),
  import('../src/funcionalidades/planejamentos/repositorioPlanejamentos.ts'),
]).finally(() => registro.deregister());

const perfil = (matriz = 10, usuario = 1) => ({
  papel: 'ALUNO', id_curso: 21, id_matriz_ativa: matriz, id_usuario: usuario,
});
const dados = (matriz = 10, situacao = 'A_CURSAR') => ({
  matriz: { id_matriz: matriz, titulo: `Matriz ${matriz}` },
  disciplinas: [{
    id_item_matriz: matriz * 10, situacao, pre_requisitos: [], pre_requisitos_pendentes: [], optativa_selecionada: false,
  }],
  resumo: { percentual: situacao === 'CURSADA' ? 100 : 0, creditos_concluidos: 0, horas_cumpridas: 0 },
  bloqueado_por_oferta: false,
});
const json = corpo => Response.json(corpo);
const urlProgresso = '/api/v1/me/progresso/';
const urlMatriz = '/api/v1/me/matriz-ativa/';

function preparar(contexto, responder) {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage');
  Object.defineProperty(globalThis, 'sessionStorage', {
    configurable: true, value: { setItem() {}, removeItem() {} },
  });
  sessao.sair();
  contexto.after(() => {
    sessao.sair();
    if (original) Object.defineProperty(globalThis, 'sessionStorage', original);
    else delete globalThis.sessionStorage;
  });
  let conta = perfil();
  contexto.mock.method(globalThis, 'fetch', (url, opcoes) => {
    if (url === '/api/v1/auth/login/') {
      return json({ access: 'simulado', refresh: 'simulado', perfil: conta });
    }
    return responder(url, opcoes);
  });
  return async (nova = perfil()) => {
    conta = nova;
    await sessao.entrar({ email: 'teste@example.invalid', senha: 'simulada' });
  };
}

test('coordenação tem uma página e rejeita estado antigo de Fluxograma e Perfil', () => {
  assert.deepEqual(navegacao.obterPaginas('COORDENADOR').map(p => p.id), ['coordenacao']);
  for (const antiga of ['perfil', 'fluxograma', 'matricula', 'planejamentos']) {
    assert.equal(navegacao.podeNavegar('COORDENADOR', antiga), false);
    assert.equal(navegacao.resolverPagina('COORDENADOR', antiga), 'coordenacao');
  }
  assert.deepEqual(navegacao.obterPaginas('ALUNO').map(p => p.id), ['fluxograma', 'matricula', 'planejamentos', 'perfil']);
});

test('aluno abre no Fluxograma e conserva uma aba permitida', () => {
  assert.equal(navegacao.obterPaginaInicial('ALUNO'), 'fluxograma');
  assert.equal(navegacao.obterPaginaInicial('COORDENADOR'), 'coordenacao');
  assert.equal(navegacao.resolverPagina('ALUNO', 'coordenacao'), 'fluxograma');
  for (const pagina of ['fluxograma', 'matricula', 'planejamentos', 'perfil']) {
    assert.equal(navegacao.resolverPagina('ALUNO', pagina), pagina);
  }
});

test('caminho usa IDs curriculares, relações transitivas e modos direcionais', () => {
  const lista = [[1, []], [2, [1]], [3, [2]], [4, [2]], [5, []]].map(
    ([id_item_matriz, pre_requisitos]) => ({ id_item_matriz, pre_requisitos }),
  );
  const indice = grafo.indexarDependencias(lista);
  const anteriores = grafo.obterCaminho(indice, 3, 'anteriores');
  assert.deepEqual(anteriores.relacoes, [{ origem: 2, destino: 3 }, { origem: 1, destino: 2 }]);
  const posteriores = grafo.obterCaminho(indice, 2, 'posteriores');
  assert.deepEqual([...posteriores.ids], [2, 3, 4]);
  assert.deepEqual([...grafo.obterCaminho(indice, 2, 'completo').ids], [2, 1, 3, 4]);
});

test('ciclos e referências ausentes não repetem arestas nem travam a seleção', () => {
  const lista = [
    { id_item_matriz: 1, pre_requisitos: [3, 1] },
    { id_item_matriz: 2, pre_requisitos: [1, 99] },
    { id_item_matriz: 3, pre_requisitos: [2] },
  ];
  const resultado = grafo.obterCaminho(grafo.indexarDependencias(lista), 1, 'completo');
  assert.equal(resultado.ids.size, 3);
  assert.equal(resultado.relacoes.length, 3);
});

test('setas longas passam direto entre cartões e contornam cartões em foco', () => {
  const caixa = (esquerda, topo) => ({ esquerda, direita: esquerda + 180, topo, altura: 100 });
  const relacao = [{ origem: 1, destino: 3 }];
  const limites = new Map([[1, caixa(20, 100)], [3, caixa(508, 100)]]);
  const coordenadasY = ({ caminho }) => [...caminho.matchAll(/[ML] [\d.]+ ([\d.]+)/g)].map(([, y]) => Number(y));
  const [direta] = grafo.desenharLigacoes(relacao, limites, 64);
  assert.ok(coordenadasY(direta).every(y => y === 150));
  limites.set(2, caixa(264, 100));
  const [contorno] = grafo.desenharLigacoes(relacao, limites, 64);
  assert.ok(coordenadasY(contorno).some(y => y < 100 || y > 200));
});

test('setas com origem compartilhada têm pontos de saída distintos', () => {
  const caixa = (esquerda, topo) => ({ esquerda, direita: esquerda + 180, topo, altura: 100 });
  const limites = new Map([[1, caixa(20, 100)], [2, caixa(264, 100)], [3, caixa(264, 240)], [4, caixa(20, 240)]]);
  const linhas = grafo.desenharLigacoes([2, 3, 4].map(destino => ({ origem: 1, destino })), limites, 64);
  assert.equal(linhas.length, 3);
  assert.equal(new Set(linhas.map(({ y1 }) => y1)).size, 3);
  assert.match(linhas.find(linha => linha.chave === '1-4').caminho, /L 207 290$/);
});

test('consulta compartilhada aplica o snapshot de escrita sem GET adicional e impede escrita duplicada', async contexto => {
  let consultas = 0;
  let escritas = 0;
  const confirmar = Promise.withResolvers();
  const entrar = preparar(contexto, (url, opcoes) => {
    if (url === urlProgresso) {
      consultas++;
      return json(dados());
    }
    escritas++;
    assert.equal(url, `${urlProgresso}disciplinas/100/`);
    assert.equal(opcoes.method, 'PATCH');
    assert.deepEqual(JSON.parse(opcoes.body), { situacao: 'CURSADA' });
    return confirmar.promise;
  });

  await entrar();
  await Promise.all([progresso.consultarProgresso(), progresso.consultarProgresso()]);
  const primeira = progresso.alterarSituacao(100, 'CURSADA');
  assert.deepEqual(progresso.obterProgresso().pendente, { id: 100, situacao: 'CURSADA' });
  assert.equal(progresso.obterProgresso().visao.disciplinas[0].situacao, 'A_CURSAR');
  assert.equal(await progresso.alterarSituacao(100, 'CURSADA'), false);
  confirmar.resolve(json(dados(10, 'CURSADA')));
  assert.equal(await primeira, true);
  assert.equal(progresso.obterProgresso().pendente, null);
  await progresso.consultarProgresso();
  assert.equal(progresso.obterProgresso().visao.resumo.percentual, 100);
  assert.equal(consultas, 1);
  assert.equal(escritas, 1);
});

test('rejeição retira a escolha provisória e identifica a disciplina sem alterar a visão confirmada', async contexto => {
  const visao = dados();
  visao.disciplinas[0].codigo = 'ALG01';
  const entrar = preparar(contexto, url => url === urlProgresso
    ? json(visao)
    : Response.json({ situacao: 'Há dependências.' }, { status: 400 }));
  await entrar();
  await progresso.consultarProgresso();
  const alteracao = progresso.alterarSituacao(100, 'CURSADA');
  assert.ok(progresso.obterProgresso().pendente);
  assert.equal(await alteracao, false);
  const estado = progresso.obterProgresso();
  assert.equal(estado.pendente, null);
  assert.equal(estado.escrevendo, false);
  assert.deepEqual(estado.visao, visao);
  assert.match(estado.erroEscrita, /ALG01.*Há dependências/);
});

test('consulta em cache não publica carregamento e volta a consultar após 30 segundos', async contexto => {
  let agora = 1000;
  contexto.mock.method(Date, 'now', () => agora);
  let leituras = 0;
  const entrar = preparar(contexto, () => {
    leituras++;
    return json(dados());
  });
  await entrar();
  await progresso.consultarProgresso();
  const estados = [];
  const cancelar = progresso.observarProgresso(() => estados.push(progresso.obterProgresso().consultando));
  contexto.after(cancelar);
  await progresso.consultarProgresso();
  assert.deepEqual(estados, []);
  assert.equal(leituras, 1);
  agora += 30_000;
  await progresso.consultarProgresso();
  assert.ok(estados.includes(true));
  assert.equal(leituras, 2);
});

test('oferta filtrada da Matrícula não invalida progresso por disciplinas não elegíveis', async contexto => {
  let leituras = 0;
  const entrar = preparar(contexto, url => {
    if (url !== urlProgresso) return json({});
    leituras++;
    return json({
      ...dados(),
      bloqueado_por_oferta: true,
      oferta_encerramento: null,
      disciplinas: [
        { ...dados().disciplinas[0], id_item_matriz: 100, situacao: 'CURSADA', requisitos_atendidos: true, ofertada: true },
        { ...dados().disciplinas[0], id_item_matriz: 101, situacao: 'A_CURSAR', requisitos_atendidos: true, ofertada: false },
        { ...dados().disciplinas[0], id_item_matriz: 102, situacao: 'A_CURSAR', requisitos_atendidos: false, ofertada: true },
      ],
    });
  });
  await entrar();
  await progresso.consultarProgresso();
  progresso.revalidarAposConsultaOferta([], true, null);
  await progresso.consultarProgresso();
  assert.equal(leituras, 1);
});

test('eventos pareados compartilham retorno mesmo após GET rápido e novos retornos leem oferta externa', async contexto => {
  let leituras = 0;
  let bloqueado = false;
  const entrar = preparar(contexto, () => {
    leituras++;
    return json({ ...dados(), bloqueado_por_oferta: bloqueado });
  });
  await entrar();
  await progresso.consultarProgresso();
  bloqueado = true;
  await progresso.revalidarProgressoAoVoltar('focus');
  await progresso.revalidarProgressoAoVoltar('visibilitychange');
  assert.equal(leituras, 2);
  assert.equal(progresso.obterProgresso().visao.bloqueado_por_oferta, true);
  progresso.registrarVisibilidadeOculta();
  bloqueado = false;
  await progresso.revalidarProgressoAoVoltar('visibilitychange');
  assert.equal(leituras, 3);
  assert.equal(progresso.obterProgresso().visao.bloqueado_por_oferta, false);
  await progresso.consultarProgresso(true);
  assert.equal(leituras, 4);
});

test('resultado incerto requer consulta e nunca repete a mutação perdida', async contexto => {
  let escritas = 0;
  const entrar = preparar(contexto, (url, opcoes) => {
    if (url === urlProgresso) return json(dados(10, escritas ? 'CURSADA' : 'A_CURSAR'));
    if (opcoes.method === 'PATCH') {
      escritas++;
      throw new TypeError('Conexão interrompida');
    }
  });
  await entrar();
  await progresso.consultarProgresso();
  assert.equal(await progresso.alterarSituacao(100, 'CURSADA'), false);
  assert.equal(progresso.obterProgresso().requerConsulta, true);
  assert.equal(await progresso.alterarSituacao(100, 'CURSADA'), false);
  await progresso.consultarProgresso(true);
  assert.equal(progresso.obterProgresso().visao.disciplinas[0].situacao, 'CURSADA');
  assert.equal(progresso.obterProgresso().requerConsulta, false);
  assert.equal(escritas, 1);
});

test('troca exige os IDs esperados, invalida o catálogo privado e carrega a matriz confirmada', async contexto => {
  let matriz = 10;
  let consultasCatalogo = 0;
  const entrar = preparar(contexto, (url, opcoes) => {
    if (url === urlProgresso) return json(dados(matriz));
    if (url === urlMatriz) {
      assert.deepEqual(JSON.parse(opcoes.body), { id_matriz_ativa: 11, id_matriz_anterior: 10 });
      matriz = 11;
      return json(perfil(matriz));
    }
    consultasCatalogo++;
    return json({ resultados: [] });
  });
  await entrar();
  await progresso.consultarProgresso();
  await catalogo.consultarMatrizesDoUsuario(21);
  assert.equal(await progresso.trocarMatrizAtiva(9, 11), false);
  assert.equal(await progresso.trocarMatrizAtiva(10, 11), true);
  assert.equal(sessao.obterEstadoSessao().perfil.id_matriz_ativa, 11);
  assert.equal(progresso.obterProgresso().visao, null);
  await Promise.all([progresso.consultarProgresso(), catalogo.consultarMatrizesDoUsuario(21)]);
  assert.equal(progresso.obterProgresso().visao.matriz.id_matriz, 11);
  assert.equal(consultasCatalogo, 2);
});

test('consulta detecta matriz trocada em outra aba e sincroniza o perfil com /me/', async contexto => {
  const entrar = preparar(contexto, url => url === urlProgresso ? json(dados(11)) : json(perfil(11)));
  await entrar();
  await progresso.consultarProgresso(true);
  assert.equal(sessao.obterEstadoSessao().perfil.id_matriz_ativa, 11);
  assert.equal(progresso.obterProgresso().visao, null);
  await progresso.consultarProgresso();
  assert.equal(progresso.obterProgresso().visao.matriz.id_matriz, 11);
});

test('troca sem resposta confirmada recupera o perfil e o progresso pela consulta, sem novo PATCH', async contexto => {
  let matriz = 10;
  let escritas = 0;
  const entrar = preparar(contexto, url => {
    if (url === urlProgresso) return json(dados(matriz));
    if (url === '/api/v1/me/') return json(perfil(matriz));
    if (url === urlMatriz) {
      escritas++;
      matriz = 11;
      return Response.json({}, { status: 502 });
    }
  });
  await entrar();
  await progresso.consultarProgresso();
  assert.equal(await progresso.trocarMatrizAtiva(10, 11), false);
  assert.equal(await progresso.trocarMatrizAtiva(10, 11), false);
  assert.equal(progresso.obterProgresso().requerConsulta, true);
  await progresso.consultarProgresso(true);
  await progresso.consultarProgresso();
  assert.equal(sessao.obterEstadoSessao().perfil.id_matriz_ativa, 11);
  assert.equal(progresso.obterProgresso().visao.matriz.id_matriz, 11);
  assert.equal(progresso.obterProgresso().erroEscrita, '');
  assert.equal(escritas, 1);
});

test('resposta tardia de progresso não reaparece após trocar de matriz e voltar', async contexto => {
  const respostaAtrasada = Promise.withResolvers();
  const consultar = Promise.withResolvers();
  const entrar = preparar(contexto, url => {
    assert.equal(url, urlProgresso);
    consultar.resolve();
    return respostaAtrasada.promise;
  });
  await entrar();
  const consulta = progresso.consultarProgresso();
  await consultar.promise;
  sessao.confirmarPerfilAluno(sessao.obterContextoAcademico(), perfil(11));
  sessao.confirmarPerfilAluno(sessao.obterContextoAcademico(), perfil(10));
  respostaAtrasada.resolve(json(dados(10, 'CURSADA')));
  await consulta;
  assert.equal(progresso.obterProgresso().visao, null);
});

test('resposta tardia de troca não atualiza outro login do mesmo aluno', async contexto => {
  const atraso = Promise.withResolvers();
  const entrar = preparar(contexto, url => url === urlMatriz ? atraso.promise : json(dados()));
  await entrar();
  await progresso.consultarProgresso();
  const escrita = progresso.trocarMatrizAtiva(10, 11);
  sessao.sair();
  await entrar();
  atraso.resolve(json(perfil(11)));
  assert.equal(await escrita, false);
  assert.equal(sessao.obterEstadoSessao().perfil.id_matriz_ativa, 10);
});

const urlPlanejamentos = '/api/v1/me/planejamentos/';
const planoOriginal = { id_planejamento: 1, id_matriz: 10, semestres: [] };
const planoDaOutraMatriz = { id_planejamento: 2, id_matriz: 11, semestres: [] };

test('Planejar recarrega lista e detalhe por vínculo e recupera o plano original ao retornar', async contexto => {
  const requisicoes = [];
  const entrar = preparar(contexto, url => {
    requisicoes.push(url);
    if (url === urlPlanejamentos) return json({ resultados: [planoOriginal, planoDaOutraMatriz] });
    return json(url === `${urlPlanejamentos}1/` ? planoOriginal : planoDaOutraMatriz);
  });

  await entrar();
  assert.deepEqual(await planejamentos.consultarPlanejamentos(), [planoOriginal]);
  assert.deepEqual(await planejamentos.consultarPlanejamento(1), planoOriginal);
  sessao.confirmarPerfilAluno(sessao.obterContextoAcademico(), perfil(11));
  assert.deepEqual(await planejamentos.consultarPlanejamentos(), [planoDaOutraMatriz]);
  await assert.rejects(planejamentos.consultarPlanejamento(1), { status: 404 });
  assert.deepEqual(await planejamentos.consultarPlanejamento(2), planoDaOutraMatriz);
  sessao.confirmarPerfilAluno(sessao.obterContextoAcademico(), perfil(10));
  assert.deepEqual(await planejamentos.consultarPlanejamentos(), [planoOriginal]);
  assert.deepEqual(await planejamentos.consultarPlanejamento(1), planoOriginal);
  assert.deepEqual(requisicoes, [
    urlPlanejamentos, `${urlPlanejamentos}1/`,
    urlPlanejamentos, `${urlPlanejamentos}1/`, `${urlPlanejamentos}2/`,
    urlPlanejamentos, `${urlPlanejamentos}1/`,
  ]);
});

test('editor com referência desatualizada consulta apenas o catálogo da matriz ativa', async contexto => {
  const rotas = [];
  const entrar = preparar(contexto, url => {
    rotas.push(url);
    if (url === `${urlPlanejamentos}2/`) return json(planoDaOutraMatriz);
    return json({ resultados: [{ id_item_matriz: 101, id_matriz: 11 }] });
  });
  await entrar(perfil(11));
  const dadosEditor = await planejamentos.consultarDadosEditor(2, 10, new AbortController().signal);
  assert.equal(dadosEditor.planejamento.id_matriz, 11);
  assert.deepEqual(rotas, [`${urlPlanejamentos}2/`, '/api/v1/matrizes/11/disciplinas/']);
  await assert.rejects(planejamentos.obterPlanejamentoAposEscrita(planoOriginal, {
    planejamento_atualizado: { ...planoOriginal, atualizado_em: '2026-12-03' },
  }), { status: 404 });
});

test('respostas tardias de lista, detalhe e escrita não sobrevivem à troca nem ao retorno', async contexto => {
  const pendentes = new Map();
  let atrasar = true;
  const entrar = preparar(contexto, (url, opcoes) => {
    if (atrasar) {
      const resposta = Promise.withResolvers();
      pendentes.set(opcoes.method + ' ' + url, { resposta, signal: opcoes.signal });
      return resposta.promise;
    }
    return json(url === urlPlanejamentos ? { resultados: [planoOriginal] } : planoOriginal);
  });
  await entrar();
  const lista = planejamentos.consultarPlanejamentos();
  const detalhe = planejamentos.consultarPlanejamento(1);
  const escrita = planejamentos.editarPlanejamento(1, { nome: 'Alterado' });
  const rejeicoes = Promise.all([lista, detalhe, escrita].map(pendente =>
    assert.rejects(pendente, { name: 'AbortError' })
  ));
  assert.equal(pendentes.size, 3);
  sessao.confirmarPerfilAluno(sessao.obterContextoAcademico(), perfil(11));
  sessao.confirmarPerfilAluno(sessao.obterContextoAcademico(), perfil(10));
  atrasar = false;
  assert.deepEqual(await planejamentos.consultarPlanejamentos(), [planoOriginal]);
  assert.deepEqual(await planejamentos.consultarPlanejamento(1), planoOriginal);
  for (const { resposta, signal } of pendentes.values()) {
    assert.equal(signal.aborted, true);
    resposta.resolve(json({ ...planoOriginal, nome: 'Resposta anterior' }));
  }
  await rejeicoes;
});

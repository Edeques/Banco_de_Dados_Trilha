// Trilha — diagnóstico de consultas US-01, sem dependências adicionais.
// Executar na pasta frontend: node ferramentas/medir-consultas.mjs [--real | --escritas]
import { registerHooks } from 'node:module';
import { performance } from 'node:perf_hooks';
import { setTimeout as esperar } from 'node:timers/promises';
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import assert from 'node:assert/strict';

const args = process.argv.slice(2);
const real = args.includes('--real');
const escritas = args.includes('--escritas');
if (args.some(a => a !== '--real' && a !== '--escritas') || (real && escritas)) {
  console.error('Uso: node ferramentas/medir-consultas.mjs [--real | --escritas]');
  process.exit(1);
}
const base = 'http://127.0.0.1:8000';
const repeticoes = 3;
const src = new URL('../src/', import.meta.url);
const hooks = registerHooks({
  resolve(especificador, contexto, proximo) {
    if (contexto.parentURL?.startsWith(src.href) && especificador.startsWith('.') && !especificador.endsWith('.ts')) {
      return proximo(`${especificador}.ts`, contexto);
    }
    return proximo(especificador, contexto);
  },
});
const [sessao, catalogo, planos] = await Promise.all([
  import('../src/funcionalidades/autenticacao/sessao.ts'),
  import('../src/dados/repositorioCatalogo.ts'),
  import('../src/funcionalidades/planejamentos/repositorioPlanejamentos.ts'),
]).finally(() => hooks.deregister());

const armazenamento = new Map();
const anterior = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage');
Object.defineProperty(globalThis, 'sessionStorage', {
  configurable: true,
  value: {
    getItem: chave => armazenamento.get(chave) ?? null,
    setItem: (chave, valor) => armazenamento.set(chave, valor),
    removeItem: chave => armazenamento.delete(chave),
  },
});
const fetchOriginal = globalThis.fetch;
let chamadas = [];
const perfilDemo = { id_usuario: 1, papel: 'ALUNO', id_curso: 3, id_matriz_ativa: 84 };
const planoDemo = { id_planejamento: 51, id_matriz: 84, id_aluno: 1, nome: 'Teste simulado', semestres: [] };
const matrizDemo = { id_matriz: 84, id_curso: 3, status: 'VIGENTE' };
const semestreDemo = { id_semestre_planejamento: 5, ordem: 1, disciplinas: [] };
const itemDemo = { id_item_planejamento: 23, id_semestre_planejamento: 5, id_item_matriz: 41, ordem: 1 };
const detalheDemo = { ...planoDemo, atualizado_em: '2026-12-02T16:00:00Z', semestres: [semestreDemo] };
const semestreOcupado = { ...semestreDemo, disciplinas: [itemDemo] };
const rotaPlano = '/api/v1/me/planejamentos/51/';
const incluir = '?incluir_planejamento=1';
const escritasSimuladas = new Map([
  [`POST ${rotaPlano}semestres/${incluir}`, { ms: 1550, recurso: semestreDemo, semestre: semestreDemo, status: 201 }],
  [`POST ${rotaPlano}disciplinas/${incluir}`, { ms: 1700, recurso: itemDemo, semestre: semestreOcupado, status: 201 }],
  [`PUT ${rotaPlano}semestres/5/ordenacao/${incluir}`, { ms: 1750, recurso: semestreOcupado, semestre: semestreOcupado, status: 200 }],
]);
let incluirDetalheSimulado = false;
let planoSimulado = detalheDemo;

async function simulador(rota, opcoes) {
  const escrita = escritasSimuladas.get(`${opcoes.method} ${rota}`);
  if (escritas && escrita) {
    await esperar(escrita.ms);
    planoSimulado = { ...detalheDemo, semestres: [escrita.semestre] };
    const corpo = incluirDetalheSimulado
      ? { ...escrita.recurso, planejamento_atualizado: planoSimulado }
      : escrita.recurso;
    return Response.json(corpo, { status: escrita.status });
  }
  const tabela = {
    '/api/v1/auth/login/': [1700, { access: 'simulado', refresh: 'simulado', perfil: perfilDemo }],
    '/api/v1/cursos/': [680, { resultados: [{ id_curso: 3 }] }],
    '/api/v1/matrizes/?id_curso=3': [932, { resultados: [matrizDemo] }],
    '/api/v1/me/planejamentos/': [938, { resultados: [planoDemo] }],
    [rotaPlano]: [1140, planoSimulado],
    '/api/v1/matrizes/84/disciplinas/': [1220, { resultados: [] }],
  };
  const entrada = tabela[rota];
  if (!entrada) throw new Error('Rota não prevista no simulador.');
  await esperar(entrada[0], undefined, { signal: opcoes.signal });
  return Response.json(entrada[1]);
}
// A lista de rotas e métodos impede escritas acadêmicas acidentais.
globalThis.fetch = async (rota, opcoes = {}) => {
  const metodo = opcoes.method ?? 'GET';
  const leitura = metodo === 'GET' && /^\/api\/v1\/(?:cursos\/|matrizes\/\?id_curso=\d+|matrizes\/\d+\/disciplinas\/|me\/planejamentos\/(?:\d+\/)?)$/.test(rota);
  const autenticacao = metodo === 'POST' && ['/api/v1/auth/login/', '/api/v1/auth/refresh/'].includes(rota);
  const escritaSimulada = !real && escritas && escritasSimuladas.has(`${metodo} ${rota}`);
  if (!leitura && !autenticacao && !escritaSimulada) throw new Error('Operação fora do diagnóstico.');
  chamadas.push({ metodo, rota });
  if (!real) return simulador(rota, opcoes);
  const limite = AbortSignal.timeout(20_000);
  const signal = opcoes.signal ? AbortSignal.any([opcoes.signal, limite]) : limite;
  return fetchOriginal(new URL(rota, base), { ...opcoes, signal, redirect: 'error' });
};

async function credenciais() {
  if (!real) return { email: 'teste@example.invalid', senha: 'simulada' };
  if (!process.stdin.isTTY || !process.stdout.isTTY) throw new Error('Use um terminal interativo para o modo real.');
  let ocultar = false;
  const saida = new Writable({ write(chunk, encoding, done) {
    if (!ocultar) process.stdout.write(chunk, encoding);
    done();
  } });
  const rl = createInterface({ input: process.stdin, output: saida, terminal: true, historySize: 0 });
  rl.on('SIGINT', () => { rl.close(); process.exit(130); });
  try {
    console.log('Somente conta de teste, com autorização da equipe para leituras no ambiente conectado.');
    if ((await rl.question('Confirmar ambiente autorizado? Digite SIM: ')).trim() !== 'SIM') throw new Error('Diagnóstico real cancelado.');
    const email = (await rl.question('E-mail da conta de teste: ')).trim();
    process.stdout.write('Senha da conta de teste (entrada oculta): ');
    ocultar = true;
    const senha = await rl.question('');
    ocultar = false;
    process.stdout.write('\n');
    if (!email || !senha) throw new Error('Informe os dados da conta de teste.');
    return { email, senha };
  } finally { rl.close(); }
}

const resultados = new Map();
async function medir(nome, executar, esperado, esperadoTotal) {
  chamadas = [];
  const inicio = performance.now();
  const valor = await executar();
  const ms = performance.now() - inicio;
  const gets = chamadas.filter(c => c.metodo === 'GET').length;
  if (esperado !== undefined) assert.equal(gets, esperado, `Quantidade de GETs inesperada em ${nome}`);
  if (esperadoTotal !== undefined) assert.equal(chamadas.length, esperadoTotal, `Quantidade de HTTPs inesperada em ${nome}`);
  const grupo = resultados.get(nome) ?? [];
  grupo.push({ ms, gets, total: chamadas.length });
  resultados.set(nome, grupo);
  return valor;
}
function exibir() {
  const linhas = [...resultados].map(([cenario, amostras]) => {
    const tempos = amostras.map(a => a.ms).sort((a, b) => a - b);
    return { cenario, amostras: tempos.length, 'mediana (ms)': +tempos[Math.floor(tempos.length / 2)].toFixed(2), 'maior (ms)': +tempos.at(-1).toFixed(2), 'GETs por amostra': amostras.map(a => a.gets).join('/'), 'HTTP por amostra': amostras.map(a => a.total).join('/') };
  });
  console.table(linhas);
  console.log('GETs = leituras; HTTP inclui login/renovação. Tempos medidos nos repositórios, não na renderização React.');
}

async function medirLeituras(curso) {
  await medir('Perfil: cursos + matrizes (frio)', () => Promise.all([catalogo.consultarCursos(), catalogo.consultarMatrizesDoUsuario(curso)]), 2);
  for (let i = 0; i < repeticoes; i++) {
    await medir('Perfil: cursos + matrizes (cache)', () => Promise.all([catalogo.consultarCursos(), catalogo.consultarMatrizesDoUsuario(curso)]), 0);
  }
  const lista = await medir('Listagem de planejamentos', () => planos.consultarPlanejamentos(), 1);
  if (!lista.length) throw new Error('A conta de teste precisa de pelo menos um planejamento existente.');
  const plano = lista[0]; // Usa o primeiro planejamento que a API listou; não cria dados.
  const id = plano.id_planejamento;
  const matriz = plano.id_matriz;
  for (let i = 0; i < repeticoes; i++) {
    console.log(`Amostra ${i + 1}/${repeticoes}: consultas do editor...`);
    // Alterna a ordem para reduzir o viés de aquecimento da conexão.
    const serie = async () => medir('Editor: série, sem cache', async () => {
      const detalhe = await planos.consultarPlanejamento(id);
      return catalogo.consultarDisciplinasMatriz(detalhe.id_matriz, undefined, { ignorarCache: true });
    }, 2);
    const paralelo = async () => medir('Editor: paralelo, sem cache', () => planos.consultarDadosEditor(id, matriz, new AbortController().signal, { ignorarCache: true }), 2);
    if (i % 2 === 0) { await serie(); await paralelo(); }
    else { await paralelo(); await serie(); }
    catalogo.invalidarVinculosDeMatrizes();
    await planos.consultarDadosEditor(id, matriz, new AbortController().signal);
    await medir('Editor: reabertura com cache', () => planos.consultarDadosEditor(id, matriz, new AbortController().signal), 1);
  }
}

async function medirEscritas() {
  const id = planoDemo.id_planejamento;
  const operacoes = [
    ['Criar semestre', () => planos.criarSemestre(id, { nome: 'Semestre', ordem: 1 })],
    ['Incluir disciplina', () => planos.adicionarItemPlanejamento(id, { id_semestre_planejamento: 5, id_item_matriz: 41 })],
    ['Reordenar disciplinas', () => planos.reordenarItensSemestre(id, 5, { itens: [23] })],
  ];
  for (const [acao, escrever] of operacoes) {
    const executar = async () => planos.obterPlanejamentoAposEscrita(planoDemo, await escrever());
    incluirDetalheSimulado = false;
    await medir(`${acao}: resposta anterior`, executar, 1, 2);
    incluirDetalheSimulado = true;
    await medir(`${acao}: com detalhe`, executar, 0, 1);
  }
}

try {
  console.log(`\nTRILHA — Diagnóstico de consultas (${real ? 'DJANGO LOCAL REAL' : 'API SIMULADA, SEM REDE'})\n`);
  await sessao.restaurarSessao();
  const dados = await credenciais();
  await medir('Login', () => sessao.entrar(dados));
  dados.senha = ''; dados.email = '';
  const estado = sessao.obterEstadoSessao();
  if (estado.situacao !== 'autenticado' || estado.perfil.papel !== 'ALUNO') throw new Error('Use uma conta de aluno.');
  if (escritas) await medirEscritas();
  else await medirLeituras(estado.perfil.id_curso);
  exibir();
  console.log('Concluído: contagens esperadas verificadas. Nenhuma escrita acadêmica realizada.');
  if (!real) console.log('Latências simuladas. Use este modo para comparar a quantidade de requisições.');
} catch (erro) {
  exibir();
  // Não imprimir respostas HTTP, cabeçalhos, credenciais ou tokens.
  if (erro instanceof assert.AssertionError) console.error(erro.message);
  else if (typeof erro?.status === 'number') console.error(`Diagnóstico interrompido: HTTP ${erro.status}. Confira a conta e o Django.`);
  else if (erro?.name === 'TimeoutError' || erro?.name === 'AbortError' || erro instanceof TypeError) console.error('Diagnóstico interrompido: falha de conexão, cancelamento ou tempo limite.');
  else console.error('Diagnóstico interrompido: confira o ambiente autorizado, a conta de aluno e a existência de um planejamento.');
  process.exitCode = 1;
} finally {
  sessao.sair(); armazenamento.clear(); globalThis.fetch = fetchOriginal;
  if (anterior) Object.defineProperty(globalThis, 'sessionStorage', anterior);
  else delete globalThis.sessionStorage;
}

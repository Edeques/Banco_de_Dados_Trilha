import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve, extname } from 'node:path';
import { setTimeout as esperar } from 'node:timers/promises';

const dist = resolve('dist');
const navegador = process.env.TRILHA_TESTE_NAVEGADOR ||
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
assert.ok(existsSync(join(dist, 'index.html')), 'Execute npm run build em frontend antes da simulação.');
assert.ok(existsSync(navegador), 'Aponte TRILHA_TESTE_NAVEGADOR para o executável do Edge ou Chrome.');

let papel = 'ALUNO';
let matrizAtiva = 10;
let mudancas = 0;
let bloqueado = false;
let ofertaSimulada = null;
let progressoPendente;
let ofertasPendentes;
const historico = { 10: {}, 11: {} };
const matrizes = [
  { id_matriz: 10, id_curso: 1, titulo: 'Currículo 2026', status: 'ARQUIVADA', ano: 2026, qtd_optativas_necessarias: 1 },
  { id_matriz: 11, id_curso: 1, titulo: 'Currículo 2027', status: 'VIGENTE', ano: 2027, qtd_optativas_necessarias: 0 },
  { id_matriz: 12, id_curso: 1, titulo: 'Currículo 2028', status: 'RASCUNHO', ano: 2028, qtd_optativas_necessarias: 0 },
];
const modelos = matrizes.map(matriz => ({
  ...matriz,
  qtd_disciplinas: matriz.id_matriz === 10 ? 3 : matriz.id_matriz === 11 ? 1 : 0,
  qtd_alunos: 0,
  vinculos: { alunos: false, planejamentos: false, progresso: false, ofertas: false },
  acoes: { editar: null, tornar_vigente: null, excluir: null, arquivar: null },
}));
const acoesLivres = { ...modelos[2].acoes };
const motivoAcademico = 'A matriz possui vínculos acadêmicos ou de oferta e precisa ser preservada.';
const motivoOferta = 'Há uma oferta publicada neste curso.';
modelos[2].acoes.tornar_vigente = 'Cadastre as disciplinas obrigatórias.';
modelos.push(
  { ...modelos[2], id_matriz: 13, titulo: 'Alfa 2028', acoes: acoesLivres },
  { ...modelos[0], id_matriz: 14, titulo: 'Matriz com alunos', status: 'VIGENTE',
    vinculos: { ...modelos[0].vinculos, alunos: true }, acoes: { ...acoesLivres, excluir: motivoAcademico } },
  { ...modelos[0], id_matriz: 15, titulo: 'Matriz em oferta', status: 'VIGENTE',
    acoes: { ...acoesLivres, editar: motivoOferta, excluir: motivoOferta, arquivar: motivoOferta } },
  { ...modelos[2], id_matriz: 16, titulo: 'Zeta 2028', acoes: acoesLivres },
);
const leiturasModelo = [];
const criacoes = [];
const requisicoesAluno = [];
const enviosAcesso = { login: 0, cadastro: 0, refresh: 0 };
let respostaAcessoPendente;
let matrizesAcessoPendentes;
let falharCursos = false;
let criacaoPendente;
let recusarEdicao = false;
const operacoesMatrizes = [];
const leiturasGestao = [];
const atrasoGestaoMs = 300;
let falharLista = false;
let consultaPendente;
let perderResposta = false;
let detalheEditavel;
const requisicoesEdicao = [];
const rotaMatrizEditavel = '/api/v1/matrizes/gestao/11/';
const rotaDisciplinaEditavel = `${rotaMatrizEditavel}disciplinas/111/`;
const rotaDisciplinasEditavel = `${rotaMatrizEditavel}disciplinas/`;
const rotaDisciplinaReaproveitada = `${rotaDisciplinasEditavel}112/`;
const disciplinaCatalogo = { id_disciplina: 91, codigo: 'CAT02', nome: 'Disciplina reaproveitada', ementa: 'Ementa do catálogo.' };

function detalheModelo(matriz) {
  const itens = matriz.id_matriz === 10 ? [
    [101, 'ALG01', 'Algoritmos', []],
    [102, 'EST01', 'Estruturas', [101]],
    [103, 'BD01', 'Banco de dados', [102]],
  ] : matriz.id_matriz === 11 ? [[111, 'NOV01', 'Disciplina da nova matriz', []]] : [];
  return {
    ...matriz, revisao_curriculo: String(matriz.id_matriz).padStart(64, '0'), motivo_copia: null,
    disciplinas: itens.map(([id, codigo, nome, pre_requisitos], indice) => ({
      id_item_matriz: id, id_disciplina: id, id_matriz: matriz.id_matriz,
      codigo, nome, pre_requisitos, semestre: indice + 1,
      creditos: 4, horas: 60, min_creditos: 0, tipo: 'OBRIGATORIA',
    })),
  };
}

const perfil = () => ({
  papel, id_usuario: papel === 'ALUNO' ? 1 : 2, id_curso: 1, id_matriz_ativa: matrizAtiva,
  nome: papel === 'ALUNO' ? 'Aluna de teste' : 'Coord de teste', email: 'simulado@example.invalid',
});
function progresso() {
  const disciplinas = (matrizAtiva === 10 ? [
    [101,'ALG01','Algoritmos',1,'OBRIGATORIA',[]], [102,'EST01','Estruturas',2,'OBRIGATORIA',[101]],
    [103,'BD01','Banco de dados',3,'OBRIGATORIA',[102]], [104,'OPT01','Robótica',4,'OPTATIVA',[101]],
    [105,'OPT02','Interação Humano-Computador',4,'OPTATIVA',[]],
  ] : [[111,'NOV01','Disciplina da nova matriz',1,'OBRIGATORIA',[]]]).map(([id,codigo,nome,semestre,tipo,reqs]) => {
    const { situacao = 'A_CURSAR', optativa_selecionada = false } = historico[matrizAtiva][id] ?? {};
    const pendentes = reqs.filter(req => historico[matrizAtiva][req]?.situacao !== 'CURSADA');
    return {
      id_item_matriz:id, id_disciplina:id, ofertada: ofertaSimulada?.status === 'PUBLICADA' && ofertaSimulada.disciplinas.some(d => d.id_disciplina === id), codigo, nome, semestre, tipo, ementa:'Ementa para teste.',
      creditos:4, horas:id === 101 ? 0 : 60, min_creditos:0, pre_requisitos:reqs, pre_requisitos_pendentes:pendentes,
      creditos_para_requisitos:0, requisitos_atendidos:!pendentes.length, inconsistente:false, situacao, optativa_selecionada,
    };
  });
  const obrigatorias = disciplinas.filter(d => d.tipo === 'OBRIGATORIA');
  const optativas = disciplinas.filter(d => d.tipo === 'OPTATIVA');
  const feitas = disciplinas.filter(d => d.situacao === 'CURSADA');
  return { disciplinas, matriz: matrizes.find(m => m.id_matriz === matrizAtiva), bloqueado_por_oferta: bloqueado,
    resumo: {
      percentual: 25 * feitas.length, curriculo_concluido: false, creditos_concluidos: 4 * feitas.length,
      horas_cumpridas: feitas.reduce((s,d)=>s+d.horas,0), obrigatorias_total: obrigatorias.length,
      obrigatorias_concluidas: obrigatorias.filter(d=>d.situacao==='CURSADA').length,
      optativas_concluidas: optativas.filter(d=>d.situacao==='CURSADA').length,
      optativas_selecionadas: optativas.filter(d=>d.optativa_selecionada).length, optativas_necessarias: matrizAtiva === 10 ? 1 : 0,
    },
  };
}

const servidor = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  if (!url.pathname.startsWith('/api/')) {
    if (url.pathname === '/favicon.ico') return res.writeHead(204).end();
    if (url.pathname !== '/' && !/^\/assets\/[\w.-]+\.(js|css)$/.test(url.pathname)) {
      return res.writeHead(404).end();
    }
    const arquivo = join(dist, url.pathname === '/' ? 'index.html' : url.pathname);
    const tipos = { '.js':'text/javascript', '.css':'text/css', '.html':'text/html' };
    try {
      const conteudo = await readFile(arquivo);
      return res.writeHead(200, { 'content-type': tipos[extname(arquivo)] }).end(conteudo);
    } catch {
      return res.writeHead(404).end();
    }
  }
  if (papel === 'ALUNO') requisicoesAluno.push({ metodo: req.method, caminho: url.pathname });
  const partes = [];
  for await (const parte of req) partes.push(parte);
  const corpo = partes.length ? JSON.parse(Buffer.concat(partes)) : {};
  const json = (dados, status = 200) => res.writeHead(status, { 'content-type':'application/json' }).end(JSON.stringify(dados));
  const mutacaoMatriz = url.pathname.match(/^\/api\/v1\/matrizes\/gestao\/(\d+)\/(?:(vigencia|arquivamento)\/)?$/);
  if (mutacaoMatriz && ['POST', 'DELETE'].includes(req.method)) {
    const indice = modelos.findIndex(item => item.id_matriz === Number(mutacaoMatriz[1]));
    if (indice === -1) return json({ detail: 'Matriz indisponível.' }, 404);
    operacoesMatrizes.push(url.pathname);
    if (req.method === 'DELETE') {
      modelos.splice(indice, 1);
      return res.writeHead(204).end();
    }
    const situacao = mutacaoMatriz[2] === 'vigencia' ? 'VIGENTE' : 'ARQUIVADA';
    modelos[indice] = { ...modelos[indice], status: situacao,
      acoes: { ...acoesLivres, editar: situacao === 'ARQUIVADA' ? 'Matriz arquivada.' : null } };
    return json(detalheModelo(modelos[indice]));
  }
  const operacaoAcesso = url.pathname.match(/^\/api\/v1\/auth\/(login|cadastro|refresh)\/$/)?.[1];
  if (req.method === 'POST' && operacaoAcesso) {
    enviosAcesso[operacaoAcesso]++;
    if (respostaAcessoPendente?.operacao === operacaoAcesso) await respostaAcessoPendente.promise;
  }
  if (req.method === 'GET' && url.pathname.startsWith('/api/v1/matrizes/gestao/') && !url.search) {
    leiturasGestao.push(url.pathname);
  }
  if (detalheEditavel && !url.search && [
    rotaMatrizEditavel, rotaDisciplinaEditavel, rotaDisciplinasEditavel, rotaDisciplinaReaproveitada,
  ].includes(url.pathname)) {
    requisicoesEdicao.push({ metodo: req.method, caminho: url.pathname, corpo });
    if (url.pathname === rotaMatrizEditavel && req.method === 'GET') return json(detalheEditavel);
    if (url.pathname === rotaMatrizEditavel && req.method === 'PATCH') {
      if (recusarEdicao) {
        recusarEdicao = false;
        detalheEditavel = { ...detalheEditavel, titulo: 'Currículo alterado no servidor' };
        return json({ detail: 'Conflito simulado.' }, 409);
      }
      detalheEditavel = { ...detalheEditavel, ...corpo };
      Object.assign(modelos.find(item => item.id_matriz === 11), corpo);
      return json(detalheEditavel);
    }
    if (url.pathname === rotaDisciplinaEditavel && req.method === 'PATCH') {
      detalheEditavel.disciplinas[0] = { ...detalheEditavel.disciplinas[0], ...corpo };
      return json(detalheEditavel);
    }
    if (url.pathname === rotaDisciplinasEditavel && req.method === 'POST') {
      detalheEditavel.disciplinas.push({
        ...disciplinaCatalogo, ...corpo, id_item_matriz: 112, id_matriz: 11, campos_gerais_bloqueados: true,
        motivo_exclusao: null,
      });
      detalheEditavel.qtd_disciplinas = detalheEditavel.disciplinas.length;
      return json(detalheEditavel, 201);
    }
    if (url.pathname === rotaDisciplinaReaproveitada && req.method === 'DELETE') {
      detalheEditavel.disciplinas = detalheEditavel.disciplinas.filter(item => item.id_item_matriz !== 112);
      detalheEditavel.qtd_disciplinas = detalheEditavel.disciplinas.length;
      return json(detalheEditavel);
    }
    return json({ detail: 'Operação não prevista na simulação de edição.' }, 409);
  }
  switch (url.pathname) {
    case '/api/v1/auth/login/':
      if (corpo.senha === 'invalida') return json({ detail: 'Credenciais inválidas.' }, 401);
      return json({ access:'simulado', refresh:'simulado', perfil:perfil() });
    case '/api/v1/auth/refresh/': return json({ access: 'renovado-simulado' });
    case '/api/v1/auth/cadastro/':
      if (corpo.email === 'ocupado@example.invalid') return json({ detail: 'E-mail já cadastrado.' }, 409);
      return json({ ...perfil(), email: corpo.email.toLowerCase() }, 201);
    case '/api/v1/me/': return json(perfil());
    case '/api/v1/cursos/':
      if (falharCursos) return json({ detail: 'Falha simulada.' }, 503);
      return json({ resultados:[{id_curso:1,codigo:'CC',nome:'Ciência da Computação — UECE'}] });
    case '/api/v1/matrizes/':
      if (matrizesAcessoPendentes) await matrizesAcessoPendentes.promise;
      return json({ resultados: req.headers.authorization && papel === 'ALUNO'
        ? [...matrizes, ...Array.from({ length: 24 }, (_, i) => ({ ...matrizes[1], id_matriz: 200 + i, titulo: `Matriz de teste ${i + 1} — nome curricular longo para verificar o menu de seleção` }))]
        : matrizes });
    case '/api/v1/matrizes/gestao/catalogo/':
      return json({ disciplina: url.searchParams.get('codigo') === 'CAT02' ? disciplinaCatalogo : null });
    case '/api/v1/matrizes/gestao/': {
      if (req.method === 'GET' && falharLista) {
        falharLista = false;
        await esperar(atrasoGestaoMs);
        return json({ detail: 'Falha simulada na atualização.' }, 503);
      }
      if (req.method !== 'POST') return json({ resultados:modelos });
      if (criacaoPendente) await criacaoPendente.promise;
      if (corpo.titulo === 'Rascunho recusado') return json({ titulo: 'Título recusado no teste.' }, 400);
      criacoes.push(corpo);
      const id = 20 + criacoes.length;
      const idOrigem = corpo.id_matriz_origem;
      const disciplinas = idOrigem === 10 ? detalheModelo(modelos.find(matriz => matriz.id_matriz === 10)).disciplinas.map(item => ({
        ...item, id_matriz: id, id_item_matriz: item.id_item_matriz + 100,
        pre_requisitos: item.pre_requisitos.map(idRequisito => idRequisito + 100),
      })) : [];
      const { titulo, ano, qtd_optativas_necessarias } = corpo;
      const resumo = {
        ...modelos[2], id_matriz: id, titulo, ano, qtd_optativas_necessarias, qtd_disciplinas: disciplinas.length,
        status: 'RASCUNHO', acoes: acoesLivres,
      };
      modelos.unshift(resumo);
      if (perderResposta) {
        res.writeHead(201, { 'content-type': 'application/json' });
        res.write('{"id_matriz":');
        await esperar(50);
        return res.destroy();
      }
      return json({ ...resumo, disciplinas }, 201);
    }
    case '/api/v1/ofertas/': {
      if (ofertasPendentes) await ofertasPendentes.promise;
      if (papel === 'ALUNO') {
        if (ofertaSimulada?.status !== 'PUBLICADA') return json({ resultados: [] });
        const elegiveis = progresso().disciplinas.filter(d => d.situacao === 'A_CURSAR' && d.requisitos_atendidos);
        const disciplinas = ofertaSimulada.disciplinas.flatMap(d => {
          const p = elegiveis.find(i => i.id_disciplina === d.id_disciplina);
          return p ? [{ ...d, id_item_matriz: p.id_item_matriz, situacao: p.situacao, requisitos_atendidos: p.requisitos_atendidos, tipo: p.tipo, creditos: p.creditos, semestre: p.semestre }] : [];
        });
        return json({ resultados: [{ ...ofertaSimulada, id_matriz_ativa: matrizAtiva, disciplinas }] });
      }
      return json({ resultados: ofertaSimulada ? [ofertaSimulada] : [] });
    }
    case '/api/v1/me/planejamentos/': return json({ resultados:[] });
    case '/api/v1/me/progresso/': return json(progresso());
    case '/api/v1/me/matriz-ativa/':
      assert.equal(corpo.id_matriz_anterior, matrizAtiva);
      matrizAtiva = corpo.id_matriz_ativa;
      mudancas++;
      return json(perfil());
    default: {
      const idModelo = Number(url.pathname.match(/^\/api\/v1\/matrizes\/gestao\/(\d+)\/$/)?.[1]);
      if (idModelo) {
        if (req.method === 'GET' && !url.search) {
          await esperar(atrasoGestaoMs);
          const matriz = modelos.find(item => item.id_matriz === idModelo);
          return matriz ? json(detalheModelo(matriz)) : json({ detail: 'Matriz indisponível' }, 404);
        }
        leiturasModelo.push(idModelo);
        if (url.searchParams.get('modelo') !== '1') return json({ detail: 'Consulta inesperada' }, 400);
        if (consultaPendente?.id === idModelo) {
          const pendente = consultaPendente;
          consultaPendente = undefined;
          pendente.chegou.resolve();
          await pendente.liberar.promise;
        }
        const modelo = modelos.find(matriz => matriz.id_matriz === idModelo);
        return modelo ? json(detalheModelo(modelo)) : json({ detail: 'Matriz indisponível' }, 404);
      }
      const gravar = url.pathname.match(/^\/api\/v1\/me\/progresso\/(disciplinas|optativas)\/(\d+)\/$/);
      if (!gravar) return json({ detail:'Rota inesperada' }, 404);
      const id = Number(gravar[2]);
      if (bloqueado && gravar[1] === 'disciplinas') return json({ situacao:'Oferta publicada' }, 409);
      if (progressoPendente) {
        const erro = await progressoPendente.promise;
        if (erro) return json({ situacao: erro }, 400);
      }
      historico[matrizAtiva][id] = { ...historico[matrizAtiva][id], ...corpo };
      return json(progresso());
    }
  }
});
await new Promise((ok, erro) => { servidor.once('error', erro); servidor.listen(0,'127.0.0.1', ok); });

const diretorio = await mkdtemp(join(tmpdir(), 'trilha-fluxograma-'));
const proc = spawn(navegador, [
  '--headless=new','--disable-gpu','--no-first-run','--no-default-browser-check','--disable-background-networking',
  '--remote-debugging-port=0','--window-size=1360,920',`--user-data-dir=${diretorio}`,'about:blank',
], { windowsHide:true, stdio:'ignore' });
let erroProcesso;
proc.on('error', erro => { erroProcesso = erro; });
let ws;
try {
  const arquivoPorta = join(diretorio, 'DevToolsActivePort');
  for (let i = 0; !existsSync(arquivoPorta) && i < 100; i++) {
    if (erroProcesso) throw erroProcesso;
    await esperar(80);
  }
  const [porta] = (await readFile(arquivoPorta, 'utf8')).split('\n');
  const abas = await (await fetch(`http://127.0.0.1:${porta}/json/list`)).json();
  ws = new WebSocket(abas.find(aba => aba.type === 'page').webSocketDebuggerUrl);
  await new Promise(ok => ws.addEventListener('open', ok, { once: true }));
  let sequencia = 0;
  const respostas = new Map();
  const excecoes = [];
  ws.addEventListener('message', evento => {
    const msg = JSON.parse(evento.data);
    if (msg.method === 'Runtime.exceptionThrown') excecoes.push(msg.params.exceptionDetails.text);
    if (!msg.id) return;
    const pendente = respostas.get(msg.id);
    respostas.delete(msg.id);
    if (msg.error) pendente.reject(new Error(JSON.stringify(msg.error)));
    else pendente.resolve(msg.result);
  });
  async function cdp(method, params = {}) {
    const id = ++sequencia;
    const pendente = Promise.withResolvers();
    respostas.set(id, pendente);
    ws.send(JSON.stringify({ id, method, params }));
    return pendente.promise;
  }
  async function js(expression) {
    const resposta = await cdp('Runtime.evaluate', {expression, returnByValue:true, userGesture:true});
    if (resposta.exceptionDetails) throw new Error(resposta.exceptionDetails.exception?.description ?? resposta.exceptionDetails.text);
    return resposta.result.value;
  }
  async function aguardar(expression) {
    for (let i = 0; i < 90; i++) {
      if (await js(`(()=>{try{return Boolean(${expression})}catch{return false}})()`)) return;
      await esperar(40);
    }
    throw new Error(`Tempo esgotado: ${expression}`);
  }
  const clique = async (texto, selector = 'button, summary') => {
    await aguardar(`!document.querySelector('.carregamento-sobreposto[open]')`);
    return js(`[...document.querySelectorAll(${JSON.stringify(selector)})].find(e=>e.textContent.trim()===${JSON.stringify(texto)}).click()`);
  };
  const g = seletor => `document.querySelector(${JSON.stringify(seletor)})`;
  async function cliqueReal(seletor) {
    await js(`${g(seletor)}.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' })`);
    await aguardar(`(() => {
      const alvo = ${g(seletor)};
      const r = alvo.getBoundingClientRect();
      return alvo.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
    })()`);
    const ponto = await js(`(()=>{const r=${g(seletor)}.getBoundingClientRect(); return {x:r.left+r.width/2,y:r.top+r.height/2}})()`);
    await cdp('Input.dispatchMouseEvent', {type:'mouseMoved', ...ponto});
    await cdp('Input.dispatchMouseEvent', {type:'mousePressed', button:'left', buttons:1, clickCount:1, ...ponto});
    await cdp('Input.dispatchMouseEvent', {type:'mouseReleased', button:'left', buttons:0, clickCount:1, ...ponto});
  }
  async function login(senha = 'simulada') {
    await aguardar(g('#login-email'));
    await js(`${g('#login-email')}.value='simulado@example.invalid'; ${g('#login-senha')}.value=${JSON.stringify(senha)}; ${g('form')}.requestSubmit()`);
  }
  async function pressionarTecla(key, windowsVirtualKeyCode) {
    await cdp('Input.dispatchKeyEvent', { type: 'rawKeyDown', key, code: key, windowsVirtualKeyCode });
    await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key, code: key, windowsVirtualKeyCode });
  }
  const seletorSobreposto = '.carregamento-sobreposto';
  const seletorNotificacao = '.notificacao-temporaria';
  const larguraPainel = `${g('.acesso-painel')}.getBoundingClientRect().width`;
  async function medirAcesso(cadastro) {
    const medicoes = [];
    for (const [width, height] of [[1366, 768], [1920, 1080], [390, 844], [320, 568]]) {
      await cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 600 });
      const medidas = await js(`(() => {
        const altura = elemento => elemento.getBoundingClientRect().height;
        return {
          viewport: [innerWidth, innerHeight],
          painel: ${larguraPainel},
          padding: parseFloat(getComputedStyle(${g('.acesso-painel')}).paddingInlineStart),
          simbolo: altura(${g('.acesso-marca__simbolo')}),
          marca: parseFloat(getComputedStyle(${g('.acesso-marca')}).marginBottom),
          gap: parseFloat(getComputedStyle(${g('.acesso-formulario')}).rowGap),
          campos: Array.from(document.querySelectorAll('.campo-flutuante__entrada, .seletor-opcoes__controle'), altura),
          botoes: Array.from(document.querySelectorAll('.botao-acesso'), altura),
          semCorteHorizontal: document.documentElement.scrollWidth <= innerWidth,
        };
      })()`);
      assert.deepEqual(medidas.viewport, [width, height]);
      const celular = width <= 560;
      assert.equal(medidas.painel, celular ? width - 28 : 420);
      assert.equal(medidas.padding, celular ? 20 : 34);
      assert.equal(medidas.simbolo, 46);
      assert.equal(medidas.marca, celular ? 22 : 26);
      assert.equal(medidas.gap, cadastro ? (celular ? 14 : 17) : 16);
      assert.deepEqual(medidas.campos, Array(cadastro ? 5 : 2).fill(50));
      assert.deepEqual(medidas.botoes, Array(cadastro ? 1 : 2).fill(48));
      assert.ok(medidas.semCorteHorizontal);
      medicoes.push(`${width}x${height}=${medidas.painel}px`);
    }
    console.log(`${cadastro ? 'Cadastro' : 'Login'}: painel ${medicoes.join(', ')}; campos e seletores 50px, botões 48px, símbolo 46px`);
  }
  async function aparenciaAcesso() {
    await cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1, y: 1 });
    await aguardar(`Array.from(document.querySelectorAll('.botao-acesso'), botao =>
      botao.getAnimations({ subtree: true }).every(animacao =>
        !(animacao instanceof CSSTransition) || (!animacao.pending && animacao.playState !== 'running')
      )
    ).every(Boolean)`);
    return js(`Array.from(document.querySelectorAll('.botao-acesso'), botao => {
      const estilo = getComputedStyle(botao);
      const interior = getComputedStyle(botao.firstElementChild);
      return [botao.textContent.trim(), botao.offsetHeight, estilo.opacity, estilo.backgroundImage,
        estilo.boxShadow, interior.color, interior.backgroundColor];
    })`);
  }
  function segurarResposta(operacao) {
    const pendente = Promise.withResolvers();
    respostaAcessoPendente = { operacao, promise: pendente.promise };
    return () => {
      respostaAcessoPendente = undefined;
      pendente.resolve();
    };
  }
  async function verificarEnvioPendente(operacao, aparencia, anterior) {
    await aguardar(g(`${seletorSobreposto}:modal`));
    assert.deepEqual(await aparenciaAcesso(), aparencia);
    assert.ok(await js(`${g('form')}.inert && ${g('form button[type=submit]')}.disabled`));
    assert.ok(await js(`(() => {
      const dialogo = ${g(seletorSobreposto)};
      const r = dialogo.getBoundingClientRect();
      return dialogo.querySelectorAll('.carregamento-sobreposto__circulos > span').length === 5
        && dialogo.querySelector('[role=status]').textContent.trim()
        && r.top === 0 && r.left === 0 && Math.abs(r.width - innerWidth) <= 1
        && Math.abs(r.height - innerHeight) <= 1 && document.elementFromPoint(4, 4) === dialogo;
    })()`));
    await pressionarTecla('Tab', 9);
    assert.ok(await js(`!${g('form')}.contains(document.activeElement)`));
    await pressionarTecla('Enter', 13);
    await pressionarTecla('Escape', 27);
    await js(`${g('form')}.requestSubmit(); ${g('form')}.requestSubmit()`);
    assert.ok(await js(`!!${g(`${seletorSobreposto}:modal`)}`));
    assert.equal(enviosAcesso[operacao], anterior + 1);
  }
  async function prepararCadastro() {
    await clique('Criar conta', '.acesso-convite-cadastro button');
    await aguardar(g('summary#cadastro-curso'));
    await js(`${g('summary#cadastro-curso')}.focus(); ${g('summary#cadastro-curso')}.click()`);
    await aguardar(`${g('#cadastro-curso')}.closest('details').open`);
    await pressionarTecla('Escape', 27);
    await aguardar(`!${g('#cadastro-curso')}.closest('details').open`);
    await js(`${g('summary#cadastro-curso')}.click(); ${g('[aria-labelledby="cadastro-curso-rotulo"] button')}.click()`);
  }
  async function enviarCadastro(email, senha = 'simulada-segura') {
    await js(`
      ${g('#cadastro-nome')}.value='Aluna simulada';
      ${g('#cadastro-email')}.value=${JSON.stringify(email)};
      ${g('#cadastro-senha')}.value=${JSON.stringify(senha)};
      ${g('form')}.requestSubmit();
    `);
  }
  async function selecionarMatrizCadastro() {
    await aguardar(g('summary#cadastro-matriz'));
    await js(`${g('summary#cadastro-matriz')}.click(); ${g('[aria-labelledby="cadastro-matriz-rotulo"] button')}.click()`);
  }
  async function verificarEstiloAutofill(rotuloEmail) {
    await js(`${g('#login-email')}.blur()`);
    await aguardar(`parseFloat(getComputedStyle(${rotuloEmail}).top) > 20`);
    await cdp('DOM.enable');
    await cdp('CSS.enable');
    const { root } = await cdp('DOM.getDocument');
    const { nodeId } = await cdp('DOM.querySelector', { nodeId: root.nodeId, selector: '#login-email' });
    await cdp('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: ['autofill'] });
    await esperar(250);
    const simulouAutofill = await js(`parseFloat(getComputedStyle(${rotuloEmail}).top) < 7`);
    await cdp('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: [] });
    if (simulouAutofill) {
      console.log('Rótulo flutua com o estado :autofill forçado no DevTools');
    } else {
      console.log('Edge headless sem emulação visual de :autofill; atributos autocomplete e campo pré-preenchido verificados');
    }
  }
  async function verificarAcesso() {
    await aguardar(g('#login-email'));
    await medirAcesso(false);
    await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    const rotuloEmail = g('label[for=login-email]');
    const topoRotuloVazio = await js(`getComputedStyle(${rotuloEmail}).top`);
    await cliqueReal('#login-email');
    await aguardar(`document.activeElement === ${g('#login-email')}`);
    await aguardar(`parseFloat(getComputedStyle(${rotuloEmail}).top) < 7`);
    assert.notEqual(topoRotuloVazio, '6px');
    assert.equal(await js(`${g('#login-email')}.autocomplete`), 'username');
    assert.equal(await js(`${g('#login-senha')}.autocomplete`), 'current-password');
    await verificarEstiloAutofill(rotuloEmail);
    await js(`${g('#login-senha')}.value='simulada'; ${g('[aria-controls=login-senha]')}.click()`);
    assert.equal(await js(`${g('#login-senha')}.type`), 'text');
    await js(`${g('[aria-controls=login-senha]')}.click()`);
    assert.equal(await js(`${g('#login-senha')}.type`), 'password');
    await js(`${g('form')}.requestSubmit()`);
    await aguardar(`${g('[role=alert]')}.textContent.includes('Informe seu e-mail')`);
    assert.equal(enviosAcesso.login, 0);
    assert.equal(await js(`!!${g(seletorSobreposto)}`), false);
    await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    const botoesLogin = await aparenciaAcesso();
    const liberarInvalido = segurarResposta('login');
    await login('invalida');
    await verificarEnvioPendente('login', botoesLogin, 0);
    assert.equal(await js(`getComputedStyle(${g('.carregamento-sobreposto__circulos > span')}).animationDuration`), '1.5s');
    await cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    assert.equal(await js(`getComputedStyle(${g('.carregamento-sobreposto__circulos > span')}).animationName`), 'none');
    await cdp('Emulation.setEmulatedMedia', { features: [] });
    liberarInvalido();
    await aguardar(`!${g(seletorSobreposto)} && ${g('[role=alert]')}.textContent.includes('incorretos')`);

    falharCursos = true;
    await clique('Criar conta', '.acesso-convite-cadastro button');
    await aguardar(`${g('form [role=alert]')}.textContent.includes('Verifique sua conexão e atualize a página.')`);
    assert.ok(await js(`${g('#cadastro-curso')}.disabled`));
    assert.equal(await js(`${g('form')}.textContent.includes('Recarregar cursos')`), false);
    await clique('Entrar', '.acesso-alternar-formulario button');
    falharCursos = false;

    matrizesAcessoPendentes = Promise.withResolvers();
    await prepararCadastro();
    await aguardar(g('#cadastro-matriz[data-carregando]'));
    assert.equal(await js(`!!${g(seletorSobreposto)}`), false);
    matrizesAcessoPendentes.resolve();
    matrizesAcessoPendentes = undefined;
    await selecionarMatrizCadastro();
    await medirAcesso(true);
    await cdp('Emulation.setDeviceMetricsOverride', { width: 320, height: 420, deviceScaleFactor: 1, mobile: true });
    await js(`${g('.acesso-alternar-formulario button')}.scrollIntoView({block:'end'})`);
    assert.ok(await js('scrollY > 0'));
    assert.equal(await js(`${g('#cadastro-senha')}.autocomplete`), 'new-password');
    await enviarCadastro('ocupado@example.invalid', 'curta');
    await aguardar(`${g('form [role=alert]')}.textContent.includes('8 caracteres')`);
    assert.equal(enviosAcesso.cadastro, 0);
    assert.equal(await js(`!!${g(seletorSobreposto)}`), false);
    await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    const botoesCadastro = await aparenciaAcesso();
    const liberarConflito = segurarResposta('cadastro');
    await enviarCadastro('ocupado@example.invalid');
    await verificarEnvioPendente('cadastro', botoesCadastro, 0);
    assert.ok(await js(`${g('.acesso-alternar-formulario button')}.disabled && !!${g('summary#cadastro-matriz')}`));
    liberarConflito();
    await aguardar(`!${g(seletorSobreposto)} && ${g('form [role=alert]')}.textContent.includes('já cadastrado')`);
    assert.equal(await js(`!!${g(seletorNotificacao)}`), false);

    const liberarCadastro = segurarResposta('cadastro');
    await enviarCadastro('Nova@example.invalid');
    await verificarEnvioPendente('cadastro', botoesCadastro, 1);
    liberarCadastro();
    await aguardar(`${g(seletorNotificacao)} && !${g(seletorSobreposto)}`);
    assert.equal(await js(`${g('#login-email')}.value`), 'nova@example.invalid');
    assert.equal(await js('document.activeElement.id'), 'login-senha');
    await aguardar(`parseFloat(getComputedStyle(${g('label[for=login-email]')}).top) < 7`);
    assert.match(await js(`${g(`${seletorNotificacao} [role=status]`)}.textContent`), /Conta criada com sucesso/);
    assert.equal(await js(`!!${g('form .aviso-acesso--sucesso')}`), false);
    const dimensoesComAviso = await js(`JSON.stringify(${g('.acesso-painel')}.getBoundingClientRect())`);
    await clique('×', `${seletorNotificacao} button`);
    await aguardar(`!${g(seletorNotificacao)}`);
    assert.equal(await js(`JSON.stringify(${g('.acesso-painel')}.getBoundingClientRect())`), dimensoesComAviso);

    await prepararCadastro();
    await selecionarMatrizCadastro();
    await enviarCadastro('segunda@example.invalid');
    await aguardar(g(seletorNotificacao));
    await esperar(3000);
    assert.ok(await js(`!!${g(seletorNotificacao)}`));
    await aguardar(`!${g(seletorNotificacao)}`);
    assert.equal(await js(`${g('#login-email')}.value`), 'segunda@example.invalid');
    assert.equal(enviosAcesso.cadastro, 3);

    const liberarLogin = segurarResposta('login');
    await login();
    await verificarEnvioPendente('login', botoesLogin, 1);
    liberarLogin();
    console.log('Login e cadastro: validações locais e da API, sobreposição bloqueante, botões estáveis, notificação por 4s e fechamento antecipado');
  }
  async function selecionarMatriz() {
    await clique('Trocar matriz');
    await aguardar(g('dialog[open] summary'));
    await js(`${g('dialog summary')}.click()`);
    await aguardar(`document.querySelectorAll('dialog .seletor-opcoes__menu button').length === 25`);
    assert.ok(await js(`${g('dialog .seletor-opcoes__menu')}.scrollHeight > ${g('dialog .seletor-opcoes__menu')}.clientHeight`));
    assert.equal(await js(`getComputedStyle(${g('dialog .seletor-opcoes__menu')}).position`), 'static');
    assert.match(await js(`${g('.perfil-troca-matriz__atual')}.textContent`), /Matriz atual/);
    await js(`${g('dialog .seletor-opcoes__menu button')}.click()`);
    await aguardar(`${g('dialog')}.textContent.includes('Currículo 2026') && ${g('dialog')}.textContent.includes('Currículo 2027') && ${g('dialog')}.textContent.includes('serão preservados')`);
  }
  await cdp('Runtime.enable');
  await cdp('Page.navigate', {url:`http://127.0.0.1:${servidor.address().port}/`});
  await verificarAcesso();
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1366, height: 768, deviceScaleFactor: 1, mobile: false });
  await aguardar(`${g('[data-disciplina-id="101"]')} && !${g(seletorSobreposto)}`);
  assert.equal(await js(`${g('nav button[aria-current="page"]')}.textContent.trim()`), 'Fluxograma');
  await cdp('Page.reload');
  await aguardar(`performance.getEntriesByType('navigation')[0]?.type === 'reload' && ${g('[data-disciplina-id="101"]')}`);
  assert.equal(await js(`${g('nav button[aria-current="page"]')}.textContent.trim()`), 'Fluxograma');
  assert.equal(enviosAcesso.refresh, 1);
  console.log('Aluno inicia no Fluxograma após login e restauração da sessão');
  const navegacaoAluno = 'nav[aria-label="Navegação do aluno"] button';
  assert.deepEqual(
    await js(`Array.from(document.querySelectorAll(${JSON.stringify(navegacaoAluno)}), botao => botao.textContent.trim())`),
    ['Fluxograma', 'Matrícula', 'Planejar', 'Perfil'],
  );
  const requisicoesAntesDasAbas = requisicoesAluno.length;
  await clique('Matrícula', navegacaoAluno);
  await aguardar(g('#titulo-sem-oferta'));
  assert.equal(await js(`${g('#titulo-sem-oferta')}.textContent.trim()`), 'Nenhuma oferta publicada');
  assert.deepEqual(requisicoesAluno.slice(requisicoesAntesDasAbas), [{ metodo: 'GET', caminho: '/api/v1/ofertas/' }]);
  const requisicoesAntesPlanejar = requisicoesAluno.length;
  await clique('Planejar', navegacaoAluno);
  await aguardar(`${g('.tela-planejamentos .planejamentos-estado h2')}.textContent.trim() === 'Nenhum planejamento criado'`);
  await aguardar(`${g('nav button[aria-current="page"]')}.textContent.trim() === 'Planejar'`);
  assert.deepEqual(requisicoesAluno.slice(requisicoesAntesPlanejar).map(r => r.metodo + ' ' + r.caminho).sort(),
    ['GET /api/v1/matrizes/', 'GET /api/v1/me/planejamentos/']);
  // A oferta contém itens liberados, um bloqueado e um de outra matriz.
  ofertaSimulada = { id_oferta: 99, id_curso: 1, semestre_letivo: '2027.1', status: 'PUBLICADA',
    data_publicacao: new Date().toISOString(), dia_publicacao: '2027-01-19', data_encerramento: new Date(Date.now() + 86400000).toISOString(), dia_encerramento: '2027-01-20', revisao: 'simulada',
    disciplinas: [ [101, 'ALG01', 'Algoritmos', '08:00', '10:00'], [103, 'BD01', 'Banco de dados', '08:00', '10:00'],
      [105, 'OPT02', 'Interação Humano-Computador', '14:00', '16:00'], [111, 'NOV01', 'Outra matriz', '08:00', '10:00'] ]
      .map(([id, codigo, nome, horario_inicio, horario_fim]) => ({ id_item_oferta: id + 200, id_disciplina: id, codigo, nome,
        encontros: [{ id_encontro: id + 300, dia_semana: 1, horario_inicio, horario_fim }] })) };
  bloqueado = true;
  await clique('Matrícula', navegacaoAluno);
  await aguardar(`document.querySelectorAll('.matricula-disciplina').length === 2`);
  assert.match(await js(`${g('.matricula-oferta__grade')}.textContent`), /Interação Humano-Computador/);
  assert.doesNotMatch(await js(`${g('.matricula-oferta__grade')}.textContent`), /Banco de dados/);
  assert.doesNotMatch(await js(`${g('.matricula-oferta__grade')}.textContent`), /Outra matriz/);
  ofertasPendentes = Promise.withResolvers();
  await js("window.dispatchEvent(new Event('focus'))");
  await aguardar(g(`${seletorSobreposto}[aria-label="Atualizando oferta de matrícula…"]:modal`));
  assert.equal(await js("document.querySelectorAll('.matricula-disciplina').length"), 2);
  ofertasPendentes.resolve();
  ofertasPendentes = undefined;
  await aguardar(`!${g(seletorSobreposto)}`);
  assert.match(await js(`${g('.matricula-periodo')}.textContent`), /Início.*19\/01\/2027.*Encerramento.*20\/01\/2027/);
  async function selecionarTurno(turno) {
    await js(`(() => {
      const campo = ${g('#matricula-turno')};
      campo.value = ${JSON.stringify(turno)};
      campo.dispatchEvent(new Event('change', { bubbles: true }));
    })()`);
  }
  await selecionarTurno('manha');
  await aguardar(`document.querySelectorAll('.matricula-disciplina').length === 1 && ${g('.matricula-oferta__grade')}.textContent.includes('Algoritmos')`);
  await selecionarTurno('tarde');
  await aguardar(`document.querySelectorAll('.matricula-disciplina').length === 1 && ${g('.matricula-oferta__grade')}.textContent.includes('Interação Humano-Computador')`);
  await selecionarTurno('todos');
  await aguardar(`document.querySelectorAll('.matricula-disciplina').length === 2`);
  await clique('Fluxograma', navegacaoAluno);
  const tagLiberada = g('[data-disciplina-id="101"] .fluxo-ofertada');
  const cartaoLiberado = g('[data-disciplina-id="101"] .fluxo-cartao__interior');
  const tagBloqueada = g('[data-disciplina-id="103"] .fluxo-ofertada');
  const cartaoBloqueado = g('[data-disciplina-id="103"] .fluxo-cartao__interior');
  await aguardar(`${tagLiberada} && ${tagBloqueada} && !${g('[data-disciplina-id="102"] .fluxo-ofertada')} &&
    getComputedStyle(${cartaoLiberado}).backgroundColor === getComputedStyle(${tagLiberada}).backgroundColor`);
  assert.equal(await js(`getComputedStyle(${cartaoBloqueado}).backgroundColor`), 'rgb(253, 227, 227)');
  ofertaSimulada = null;
  bloqueado = false;
  await clique('Matrícula', navegacaoAluno);
  await aguardar(g('#titulo-sem-oferta'));
  await clique('Fluxograma', navegacaoAluno);
  await aguardar(`${cartaoLiberado} && !${tagLiberada} && getComputedStyle(${cartaoLiberado}).backgroundColor === 'rgb(255, 255, 255)'`);
  console.log('Oferta da matriz ativa, optativa não selecionada, filtros de turno e marca visual no fluxograma');
  await clique('Perfil', navegacaoAluno);
  await aguardar(`${g('#titulo-cracha')}.textContent.trim() === 'Aluno'`);
  assert.match(await js(`${g('.perfil-cracha__dados')}.textContent`), /Nome\s*Aluna de teste/);
  assert.equal(await js(`${g('.perfil-cracha')}.getBoundingClientRect().width`), 430);
  assert.match(await js(`${g('.perfil-cracha')}.textContent`), /Arquivada/);
  assert.equal(await js(`!!${g('.perfil-cracha__identidade :is(input, [contenteditable], #titulo-cracha button)')}`), false);
  assert.equal(await js(`
    Array.from(document.querySelectorAll('main :is(button, input, a, [role=button])')).some(elemento =>
      /editar nome|alterar nome/i.test(elemento.textContent + ' ' + (elemento.getAttribute('aria-label') ?? '')))
  `), false);
  await aguardar(g('.perfil-progresso-anel'));
  assert.ok(await js(`!!${g('.perfil-progresso-preenchimento')}`));
  const painelProgresso = '.perfil-cracha__progresso';
  const detalhesProgresso = '.perfil-cracha__progresso-detalhes';
  await cdp('Input.dispatchMouseEvent', {type:'mouseMoved', x:1, y:1});
  await aguardar(`${g(detalhesProgresso)}.getAttribute('aria-hidden') === 'true'`);
  await js(`${g(painelProgresso)}.scrollIntoView({block:'center',behavior:'instant'})`);
  const centroProgresso = await js(`(() => { const r = ${g(painelProgresso)}.getBoundingClientRect(); return {x:r.left+r.width/2,y:r.top+r.height/2}; })()`);
  await cdp('Input.dispatchMouseEvent', {type:'mouseMoved', ...centroProgresso});
  await aguardar(`${g(detalhesProgresso)}.getAttribute('aria-hidden') === 'false'`);
  assert.match(await js(`${g(detalhesProgresso)}.textContent`), /\d+\/\d+Obrigatórias\d+\/\d+Optativas/);
  await cdp('Input.dispatchMouseEvent', {type:'mouseMoved', x:1, y:1});
  await aguardar(`${g(detalhesProgresso)}.getAttribute('aria-hidden') === 'true'`);
  await js(`${g('.perfil-progresso-controle')}.focus(); ${g('.perfil-progresso-controle')}.click()`);
  await aguardar(`${g(detalhesProgresso)}.getAttribute('aria-hidden') === 'false'`);
  await pressionarTecla('Escape', 27);
  await aguardar(`${g(detalhesProgresso)}.getAttribute('aria-hidden') === 'true'`);
  console.log('Quatro abas, Matrícula ativa sem oferta, Planejar com lista vazia e nome informativo');

  await selecionarMatriz();
  await clique('Cancelar', 'dialog button');
  assert.equal(mudancas, 0);
  await aguardar(`!${g('dialog[open]')}`);
  console.log('Perfil exibe matriz arquivada e cancelar não grava');
  await clique('Trocar matriz');
  await aguardar(g('dialog[open] summary'));
  await cliqueReal('dialog[open] summary');
  await aguardar(g('dialog details[open]'));
  await aguardar(`document.activeElement === ${g('dialog summary')}`);
  await pressionarTecla('Escape', 27);
  await aguardar(`${g('dialog[open]')} && !${g('dialog details[open]')}`);
  await pressionarTecla('Escape', 27);
  await aguardar(`!${g('dialog[open]')}`);
  assert.equal(mudancas, 0);

  await clique('Fluxograma', 'nav button');
  await aguardar(g('[data-disciplina-id="102"]'));
  assert.equal(await js(`document.querySelectorAll('.fluxo-ligacoes__caminho').length`), 0);
  await js(`${g('[data-disciplina-id="102"]')}.click()`);
  await aguardar(`document.querySelectorAll('.fluxo-ligacoes__caminho').length === 2`);
  assert.equal(await js(`${g('.fluxograma-aluno__titulo h1')}.textContent`), 'Fluxograma curricular');
  assert.equal(await js(`!!${g('.fluxograma-aluno__titulo p')}`), false);
  assert.equal(await js(`${g('.fluxo-foco__codigo')}.textContent`), 'EST01');
  assert.equal(await js(`${g('.fluxo-foco__titulo strong')}.textContent`), 'Estruturas');
  assert.equal(await js(`!!${g('.fluxo-foco__detalhes')}`), false);
  assert.equal(await js(`getComputedStyle(${g('.fluxo-foco')}).backgroundColor`), 'rgb(234, 245, 236)');
  assert.equal(await js(`getComputedStyle(${g('.fluxo-tela-cheia')}).backgroundColor`), 'rgb(22, 141, 59)');
  assert.equal(await js(`${g('.fluxo-zoom input')}.getBoundingClientRect().height`), 19);
  await clique('Pré-requisitos');
  await aguardar(`document.querySelectorAll('.fluxo-ligacoes__caminho').length === 1`);
  assert.equal(await js(`${g('[data-disciplina-id="101"]')}.dataset.relacionada`), 'true');
  await clique('Disciplinas posteriores');
  await aguardar(`${g('[data-disciplina-id="103"]')}.dataset.relacionada === 'true'`);
  await clique('Caminho completo');
  await aguardar(`document.querySelectorAll('.fluxo-ligacoes__caminho').length === 2`);

  const x = await js(`${g('.fluxo-cartao')}.getBoundingClientRect().width`);
  await js(`const faixa=${g('input[type=range]')}; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(faixa, 120); faixa.dispatchEvent(new Event('input',{bubbles:true})); faixa.dispatchEvent(new Event('change',{bubbles:true}))`);
  await aguardar(`${g('.fluxo-acoes output')}.textContent === '120%'`);
  assert.ok(await js(`${g('.fluxo-cartao')}.getBoundingClientRect().width`) > x);
  await cliqueReal('.fluxo-acoes button');
  await aguardar(`${g('.fluxo-painel')}.dataset.telaCheia === 'true'`);
  const telaCheiaNativa = await js(`document.fullscreenElement === ${g('.fluxo-painel')}`);
  assert.ok(telaCheiaNativa || await js(`getComputedStyle(${g('.fluxo-painel')}).position === 'fixed'`));
  await cliqueReal('.fluxo-acoes button');
  await aguardar(`${g('.fluxo-painel')}.dataset.telaCheia === 'false'`);
  console.log(`Setas somente no foco, três modos, zoom e tela cheia (${telaCheiaNativa ? 'nativa' : 'fallback CSS'})`);
  const desktop = await cdp('Page.captureScreenshot', {format:'png'});
  await writeFile(join(diretorio, 'fluxograma-desktop.png'), Buffer.from(desktop.data,'base64'));

  // O segundo acionamento do cartão abre o modal, como no protótipo.
  if (!await js(`${g('[data-disciplina-id="102"]')}.getAttribute('aria-pressed') === 'true'`)) {
    await js(`${g('[data-disciplina-id="102"]')}.click()`);
    await aguardar(`${g('[data-disciplina-id="102"]')}.getAttribute('aria-pressed') === 'true'`);
  }
  await js(`${g('[data-disciplina-id="102"]')}.click()`);
  await aguardar(g('dialog[open] .fluxo-detalhes'));
  assert.equal(await js(`${g('.fluxo-detalhes__requisitos li')}.textContent`), 'Algoritmos');
  assert.ok(await js(`Array.from(document.querySelectorAll('dialog input[type=radio]')).slice(0,2).every(el => el.disabled)`));
  await clique('Fechar detalhes', 'dialog button');
  await aguardar(`!${g('dialog[open]')}`);
  await js(`${g('[data-disciplina-id="101"]')}.click()`);
  await aguardar(`${g('[data-disciplina-id="101"]')}.getAttribute('aria-pressed') === 'true'`);
  await js(`${g('[data-disciplina-id="101"]')}.click()`);
  await aguardar(g('dialog[open] .fluxo-detalhes'));
  assert.ok(await js(`${g('.fluxo-detalhes__meta')}.textContent.includes('0 h')`));
  progressoPendente = Promise.withResolvers();
  await js(`${g('dialog input[type=radio]')}.click()`);
  await aguardar(`${g('dialog input[type=radio]')}.checked && ${g(`${seletorSobreposto}[aria-label="Salvando situação da disciplina…"]:modal`)}`);
  progressoPendente.resolve('Há dependências.');
  await aguardar(`${g('dialog [role=alert]')}.textContent.includes('Há dependências.')`);
  progressoPendente = undefined;
  assert.equal(await js("Array.from(document.querySelectorAll('dialog input[type=radio]')).findIndex(radio => radio.checked)"), 2);
  progressoPendente = Promise.withResolvers();
  const antesDeAlterar = requisicoesAluno.length;
  await js(`${g('dialog input[type=radio]')}.click()`);
  await aguardar(g(`${seletorSobreposto}[aria-label="Salvando situação da disciplina…"]:modal`));
  assert.ok(await js(`${g('dialog input[type=radio]')}.checked && ${g('dialog input[type=radio]')}.matches(':disabled')`));
  assert.equal(await js(`${g('[data-disciplina-id="102"]')}.dataset.estado`), 'bloqueada');
  progressoPendente.resolve();
  progressoPendente = undefined;
  await aguardar(`${g('[data-disciplina-id="102"]')}.dataset.estado === 'liberada'`);
  assert.deepEqual(requisicoesAluno.slice(antesDeAlterar), [{ metodo: 'PATCH', caminho: '/api/v1/me/progresso/disciplinas/101/' }]);
  await aguardar(`!${g(seletorSobreposto)}`);
  await clique('Fechar detalhes', 'dialog button');
  await aguardar(`!${g('dialog[open]')}`);
  const optativa = 'input[aria-label="Selecionar optativa Robótica"]';
  assert.equal(await js(`${g('.fluxo-optativas__contagem strong')}.textContent`), '0');
  assert.equal(await js(`${g('.fluxo-optativas__barra i')}.style.width`), '0%');
  progressoPendente = Promise.withResolvers();
  await js(`${g(optativa)}.closest("label").querySelector(".fluxo-optativa__nome").click()`);
  await aguardar(`${g(optativa)}.checked && ${g(optativa)}.disabled && ${g(`${seletorSobreposto}[aria-label="Salvando seleção de optativa…"]:modal`)}`);
  assert.equal(await js(`${g('.fluxo-optativas__barra i')}.style.width`), '0%');
  progressoPendente.resolve();
  progressoPendente = undefined;
  await aguardar(g('[data-disciplina-id="104"]'));
  await aguardar(`${g('.fluxo-optativas__barra i')}.style.width === '100%'`);
  assert.equal(await js(`${g('.fluxo-optativas__contagem strong')}.textContent`), '1');
  await aguardar(`!${g(seletorSobreposto)}`);
  bloqueado = true;
  await js(`window.dispatchEvent(new Event('focus'))`);
  await aguardar(`${g('.fluxo-aviso')}.textContent.includes('alteração de situação fica indisponível')`);
  await aguardar(`!${g(optativa)}.disabled`);
  await js(`${g(optativa)}.click()`);
  await aguardar(`!${g('[data-disciplina-id="104"]')}`);
  await aguardar(`${g('.fluxo-optativas__barra i')}.style.width === '0%'`);
  bloqueado = false;
  await js(`window.dispatchEvent(new Event('focus'))`);
  await aguardar(`!${g('.fluxo-aviso')}`);
  await clique('Perfil', 'nav button');
  await aguardar(`${g('.perfil-cracha__progresso')}.textContent.includes('4 créditos concluídos · 0 h')`);
  console.log('Situação, carga zero, seleção e remoção durante oferta, atualização do Perfil');

  await cdp('Emulation.setDeviceMetricsOverride',{ width:390, height:844, deviceScaleFactor:1, mobile:true });
  await clique('Fluxograma', 'nav button');
  await aguardar(g('.fluxo-rolagem'));
  assert.ok(await js('document.documentElement.scrollWidth <= innerWidth'));
  assert.ok(await js(`${g('.fluxo-rolagem')}.scrollWidth > ${g('.fluxo-rolagem')}.clientWidth`));
  const captura = await cdp('Page.captureScreenshot', {format:'png'});
  await writeFile(join(diretorio, 'fluxograma-390.png'), Buffer.from(captura.data,'base64'));
  await clique('Perfil', 'nav button');
  await selecionarMatriz();
  await clique('Confirmar troca', 'dialog button');
  await aguardar(`${g('.perfil-cracha__dados')}.textContent.includes('Currículo 2027')`);
  assert.equal(await js(`${g('nav button[aria-current="page"]')}.textContent.trim()`), 'Perfil');
  assert.equal(mudancas, 1);
  await clique('Fluxograma', 'nav button');
  await aguardar(g('[data-disciplina-id="111"]'));
  assert.equal(await js(`!!${g('[data-disciplina-id="101"]')}`), false);
  assert.deepEqual(requisicoesAluno.filter(({ metodo, caminho }) =>
    caminho.startsWith('/api/v1/me/planejamentos/') || (metodo === 'PATCH' && caminho === '/api/v1/me/')),
  [{ metodo: 'GET', caminho: '/api/v1/me/planejamentos/' }]);
  console.log('390 px com rolagem interna, confirmação de matriz e atualização do fluxograma');

  await clique('Sair da conta');
  papel = 'COORDENADOR';
  await login();
  await aguardar(`${g('#coord-titulo')}.textContent === 'Matrizes'`);
  assert.equal(await js(`!!${g('.cabecalho-trilha__navegacao')}`), false);
  await aguardar(`${g('.cabecalho-trilha')}.textContent.includes('Ciência da Computação')`);
  await aguardar(`! ${g('.coord-acao-primaria')}.disabled`);
  const abrirMatriz = titulo => `Array.from(document.querySelectorAll('.coord-abrir-matriz'))
    .find(botao => botao.querySelector('strong').textContent === ${JSON.stringify(titulo)}).click()`;
  const voltarMatrizes = () => clique('Voltar', 'button[aria-label="Voltar às matrizes"]');
  const abrirRascunho = abrirMatriz('Currículo 2028');
  await js(abrirRascunho);
  await aguardar(`${g('#coord-titulo')}.textContent === 'Matriz curricular' && ${g('.coord-vazio[role=status]')}`);
  await aguardar(`${g('#coord-titulo')}.textContent === 'Currículo 2028' && ${g('#matriz-titulo')}`);
  await voltarMatrizes();
  assert.ok(await js(`!!${g('.coord-matrizes')} && !${g('.coord-atualizando')}`));
  await js(abrirRascunho);
  assert.ok(await js(`${g('#coord-titulo')}.textContent === 'Currículo 2028' && !${g('.coord-atualizando')}`));
  assert.deepEqual(leiturasGestao, ['/api/v1/matrizes/gestao/', '/api/v1/matrizes/gestao/12/']);
  await voltarMatrizes();
  console.log(`Gestão: 2 GETs para listar, abrir, voltar e reabrir. Atraso simulado de ${atrasoGestaoMs} ms na abertura fria.`);

  assert.deepEqual(await js(`Array.from(document.querySelectorAll('.coord-grupo-matrizes'), grupo =>
    [grupo.querySelector('h2').id, grupo.querySelector('h2 span').textContent])`), [
    ['coord-grupo-VIGENTE', '3'], ['coord-grupo-RASCUNHO', '3'], ['coord-grupo-ARQUIVADA', '1'],
  ]);
  assert.deepEqual(await js(`Array.from(document.querySelectorAll('#coord-grupo-RASCUNHO + .coord-matrizes strong'),
    elemento => elemento.textContent)`), ['Alfa 2028', 'Currículo 2028', 'Zeta 2028']);
  const acaoCartao = (titulo, seletor) => js(`Array.from(document.querySelectorAll('.coord-cartao'))
    .find(cartao => cartao.querySelector('strong').textContent === ${JSON.stringify(titulo)})
    .querySelector(${JSON.stringify(seletor)}).click()`);
  await acaoCartao('Currículo 2028', '.coord-vigencia');
  await aguardar(`${g('.aviso-acesso--advertencia')}.textContent.includes('disciplinas obrigatórias')`);
  assert.equal(await js(`!!${g('dialog[open]')}`), false);
  assert.deepEqual(operacoesMatrizes, []);
  await clique('×', `${seletorNotificacao} button`);
  await aguardar(`!${g(seletorNotificacao)}`);

  await acaoCartao('Alfa 2028', '.coord-vigencia');
  await aguardar(`${g('dialog[open]')}.textContent.includes('Disponibilizar a matriz “Alfa 2028” para novos cadastros?')`);
  await clique('Tornar vigente', 'dialog button');
  await aguardar(`${g('#coord-grupo-VIGENTE + .coord-matrizes')}.textContent.includes('Alfa 2028')`);
  await acaoCartao('Matriz com alunos', '.coord-excluir-matriz');
  await aguardar(`${g('dialog[open] h2')}.textContent === 'Arquivar matriz'`);
  assert.match(await js(`${g('dialog[open] .coord-confirmacao > p')}.textContent`), /pois possui vínculos acadêmicos/);
  await clique('Arquivar matriz', 'dialog button');
  await aguardar(`${g('#coord-grupo-ARQUIVADA + .coord-matrizes')}.textContent.includes('Matriz com alunos')`);
  await acaoCartao('Matriz em oferta', '.coord-excluir-matriz');
  await aguardar(`${g(seletorNotificacao)}.textContent.includes(${JSON.stringify(motivoOferta)})`);
  assert.equal(await js(`!!${g('dialog[open]')}`), false);
  await clique('×', `${seletorNotificacao} button`);
  await aguardar(`!${g(seletorNotificacao)}`);
  await acaoCartao('Zeta 2028', '.coord-excluir-matriz');
  await aguardar(`${g('dialog[open]')}.textContent.includes('Excluir a matriz “Zeta 2028”. Tem certeza?')`);
  assert.equal(await js(`document.querySelectorAll('.dialogo-trilha__fechar').length`), 0);
  const botaoExcluirModal = 'dialog[open] .coord-confirmacao .botao--destrutivo';
  const pontoExcluir = await js(`(()=>{const r=${g(botaoExcluirModal)}.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()`);
  await cdp('Input.dispatchMouseEvent', {type:'mouseMoved', ...pontoExcluir});
  await aguardar(`getComputedStyle(${g(botaoExcluirModal)}).color === 'rgb(255, 255, 255)' && getComputedStyle(${g(botaoExcluirModal)}).backgroundColor === 'rgb(128, 31, 37)'`);
  await clique('Excluir matriz', 'dialog button');
  await aguardar(`!${g('.coord-grupos-matrizes')}.textContent.includes('Zeta 2028')`);
  assert.deepEqual(operacoesMatrizes, [
    '/api/v1/matrizes/gestao/13/vigencia/', '/api/v1/matrizes/gestao/14/arquivamento/', '/api/v1/matrizes/gestao/16/',
  ]);
  await js(abrirMatriz('Matriz em oferta'));
  await aguardar(`${g('.coord-dados-matriz')}.textContent.includes('Meta de optativas')`);
  assert.ok(await js(`${g('#matriz-titulo')}?.readOnly && ${g('#matriz-ano')}?.readOnly && ${g('#matriz-meta')}?.readOnly`));
  await voltarMatrizes();
  await aguardar(`! ${g('.coord-acao-primaria')}.disabled`);
  console.log('Grupos ordenados, vigência permitida e impedida, exclusão, arquivamento e dados de matriz para consulta');

  await clique('Ofertas de matrícula');
  await aguardar(`${g('#titulo-ofertas')}.textContent === 'Ofertas de matrícula' && ${g('.oferta-vazio')}`);
  ofertasPendentes = Promise.withResolvers();
  await js("window.dispatchEvent(new Event('focus'))");
  await aguardar(`${g('.ofertas-tela .oferta-ajuda[role=status]')}.textContent.includes('Atualizando')`);
  assert.equal(await js(`!!${g(seletorSobreposto)}`), false);
  assert.ok(await js(`${g('.oferta-cabecalho button')}.disabled`));
  ofertasPendentes.resolve();
  ofertasPendentes = undefined;
  await aguardar(`!${g('.oferta-cabecalho button')}.disabled`);
  await voltarMatrizes();
  await aguardar(`! ${g('.coord-acao-primaria')}.disabled`);
  await clique('+ Nova matriz');
  await aguardar(g('#coord-matriz-origem'));
  assert.deepEqual(leiturasModelo, []);
  async function abrirOrigens() {
    await js(`${g('#coord-matriz-origem')}.focus()`);
    assert.ok(await js(`document.activeElement === ${g('#coord-matriz-origem')}`));
    await cdp('Input.dispatchKeyEvent', {type:'rawKeyDown', key:' ', code:'Space', windowsVirtualKeyCode:32});
    await cdp('Input.dispatchKeyEvent', {type:'keyUp', key:' ', code:'Space', windowsVirtualKeyCode:32});
    await aguardar(g('.seletor-opcoes__detalhes[open]'));
  }
  async function escolherModelo(titulo) {
    await abrirOrigens();
    await js(`[...document.querySelectorAll('.coord-modelo .seletor-opcoes__opcao')].find(
      botao => botao.querySelector('.seletor-opcoes__descricao > span').textContent === ${JSON.stringify(titulo)}
    ).click()`);
  }
  const pendente = { id: 10, chegou: Promise.withResolvers(), liberar: Promise.withResolvers() };
  consultaPendente = pendente;
  await escolherModelo('Currículo 2026');
  await Promise.race([
    pendente.chegou.promise,
    esperar(4000, null, {ref:false}).then(() => { throw new Error('Consulta de origem não iniciada.'); }),
  ]);
  await aguardar(`${g('.coord-modelo')}.textContent.includes('Carregando disciplinas') && ${g('button[type=submit]')}.disabled`);
  await escolherModelo('Currículo 2027');
  await aguardar(`${g('.coord-modelo-lista')}.textContent.includes('Disciplina da nova matriz')`);
  await clique('Selecionar todas');
  await aguardar(`${g('.coord-modelo-contagem')}.textContent.includes('1 disciplina escolhida')`);
  pendente.liberar.resolve();
  await escolherModelo('Currículo 2026');
  await aguardar(`${g('.coord-modelo-lista')}.textContent.includes('Banco de dados')`);
  assert.equal(await js(`document.querySelectorAll('.coord-modelo input:checked').length`), 0);
  assert.deepEqual(leiturasModelo, [10, 11, 10]);
  assert.ok(await js('document.documentElement.scrollWidth <= innerWidth'));

  const marcar = indice => js(`document.querySelectorAll('.coord-modelo input[type=checkbox]')[${indice}].click()`);
  function contagem(escolhidas, automaticos, total) {
    const numeros = [escolhidas, automaticos, total].map(String);
    return aguardar(`JSON.stringify(${g('.coord-modelo-contagem')}.textContent.match(/[0-9]+/g)) === ${JSON.stringify(JSON.stringify(numeros))}`);
  }
  await marcar(2);
  await contagem(1, 2, 3);
  assert.equal(await js(`${g('.coord-modelo-revisao summary strong')}.textContent`), '3');
  await js(`${g('.coord-modelo-revisao summary')}.click()`);
  assert.equal(await js(`document.querySelectorAll('.coord-modelo-revisao[open] li').length`), 3);
  await marcar(0);
  await contagem(2, 1, 3);
  await marcar(2);
  await contagem(1, 0, 1);
  await clique('Selecionar todas');
  await contagem(3, 0, 3);
  await clique('Desmarcar todas');
  await contagem(0, 0, 0);
  await marcar(2);

  function preencherCampo(seletor, valor) {
    return js(`(() => {
      const campo = ${g(seletor)};
      const prototipo = campo instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(prototipo, 'value').set.call(campo, ${JSON.stringify(valor)});
      campo.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
  }
  async function preencherMatriz(titulo) {
    await preencherCampo('#matriz-titulo', titulo);
    await preencherCampo('#matriz-ano', '2029');
    await preencherCampo('#matriz-meta', '3');
  }
  await voltarMatrizes();
  await aguardar(`${g('dialog[open] h2')}.textContent === 'Alterações não salvas'`);
  await clique('Continuar editando', 'dialog button');
  await contagem(1, 2, 3);
  await preencherMatriz('Cópia seletiva');
  falharLista = true;
  const liberacaoCriacao = Promise.withResolvers();
  criacaoPendente = liberacaoCriacao;
  await clique('Criar matriz', 'button[type=submit]');
  await aguardar(g(`${seletorSobreposto}:modal`));
  assert.equal(await js(`${g('form button[type=submit]')}.textContent.trim()`), 'Criar matriz');
  assert.equal(await js(`${g('#matriz-titulo')}.disabled`), false);
  await js(`${g('form')}.requestSubmit()`);
  criacaoPendente = undefined;
  liberacaoCriacao.resolve();
  const grupoRascunhos = '#coord-grupo-RASCUNHO + .coord-matrizes';
  await aguardar(`${g('#coord-titulo')}.textContent === 'Matrizes' && ${g(grupoRascunhos)}.textContent.includes('Cópia seletiva')`);
  assert.match(await js(`${g(seletorNotificacao)}.textContent`), /Matriz criada/);
  await aguardar(`!${g(seletorSobreposto)}`);
  assert.deepEqual(criacoes, [{
    titulo: 'Cópia seletiva', ano: 2029, qtd_optativas_necessarias: 3,
    id_matriz_origem: 10, ids_itens_origem: [103], revisao_curriculo: '10'.padStart(64, '0'),
  }]);
  assert.deepEqual(leiturasModelo, [10, 11, 10]);
  await aguardar(`${g('.coord-atualizando')} && ${g(grupoRascunhos)}.textContent.includes('Cópia seletiva')`);
  await aguardar(`${g('[role=alert]')} && ${g('.coord-acao-primaria')}.disabled`);
  assert.ok(await js(`${g(grupoRascunhos)}.textContent.includes('Cópia seletiva')`));
  assert.equal(await js(`${g('.coord-ofertas')}.disabled`), false);
  await clique('Tentar novamente');
  await aguardar(`! ${g('.coord-acao-primaria')}.disabled`);
  await js(abrirMatriz('Cópia seletiva'));
  await aguardar(`${g('#coord-titulo')}.textContent === 'Cópia seletiva' && ${g('.coord-disciplinas')}`);
  await voltarMatrizes();
  console.log(`Falha de atualização após ${atrasoGestaoMs} ms simulados mantém a lista e bloqueia escritas até novo GET.`);

  await clique('+ Nova matriz');
  await aguardar(g('#coord-matriz-origem'));
  assert.match(await js(`${g('#coord-matriz-origem')}.textContent`), /Começar do zero/);
  await preencherMatriz('Rascunho com resposta perdida');
  perderResposta = true;
  await clique('Criar matriz', 'button[type=submit]');
  await aguardar(`${g('[role=alert]')}.textContent.includes('Não foi possível confirmar')`);
  assert.equal(await js(`!!${g('button[type=submit]')}`), false);
  assert.ok(await js(`${g('#matriz-titulo')}.value === 'Rascunho com resposta perdida' && ${g('.botao-voltar')}.disabled`));
  await clique('Consultar novamente');
  await aguardar(`${g(grupoRascunhos)}.textContent.includes('Rascunho com resposta perdida')`);
  assert.deepEqual(criacoes[1], { titulo: 'Rascunho com resposta perdida', ano: 2029, qtd_optativas_necessarias: 3 });
  assert.equal(criacoes.length, 2);
  perderResposta = false;
  console.log('US-04 a 390 px: consulta sob demanda, troca de origem, pré-requisitos, abertura do rascunho e recuperação sem reenviar');

  await aguardar(`! ${g('.coord-acao-primaria')}.disabled`);
  await clique('+ Nova matriz');
  await preencherMatriz('Rascunho recusado');
  await preencherCampo('#matriz-ano', '0');
  await clique('Criar matriz', 'button[type=submit]');
  await aguardar(`${g('#coord-erro-campo')}.textContent.includes('Ano deve ser um número inteiro')`);
  assert.equal(await js('document.activeElement.id'), 'matriz-ano');
  assert.equal(await js(`!!${g(seletorSobreposto)}`), false);
  await preencherCampo('#matriz-ano', '2029');
  await preencherCampo('#matriz-meta', '1.5');
  await clique('Criar matriz', 'button[type=submit]');
  await aguardar(`${g('#coord-erro-campo')}.textContent.includes('Meta de optativas deve ser um número inteiro')`);
  await preencherCampo('#matriz-meta', '3');
  await clique('Criar matriz', 'button[type=submit]');
  await aguardar(`${g('[role=alert]')}.textContent.includes('Título recusado no teste.') && !${g(seletorSobreposto)}`);
  assert.equal(await js(`${g('#matriz-titulo')}.value`), 'Rascunho recusado');
  await preencherCampo('#matriz-titulo', '');
  await preencherCampo('#matriz-ano', '');
  await preencherCampo('#matriz-meta', '0');
  await voltarMatrizes();
  await aguardar(g('.coord-grupos-matrizes'));
  assert.equal(await js(`!!${g('dialog[open]')}`), false);
  await clique('+ Nova matriz');
  await preencherMatriz('Rascunho vazio confirmado');
  await clique('Criar matriz', 'button[type=submit]');
  await aguardar(`${g(grupoRascunhos)}.textContent.includes('Rascunho vazio confirmado')`);
  assert.deepEqual(criacoes[2], { titulo: 'Rascunho vazio confirmado', ano: 2029, qtd_optativas_necessarias: 3 });
  assert.match(await js(`${g(seletorNotificacao)}.textContent`), /Matriz criada/);
  await aguardar(`! ${g('.coord-acao-primaria')}.disabled`);

  detalheEditavel = detalheModelo(modelos.find(matriz => matriz.id_matriz === 11));
  const motivoProtecao = 'Este item possui vínculos de planejamento ou progresso acadêmico.';
  detalheEditavel.disciplinas[0].motivo_exclusao = motivoProtecao;
  detalheEditavel.disciplinas[0].campos_gerais_bloqueados = true;
  detalheEditavel.disciplinas[0].ementa = 'Ementa protegida.';
  await js(`Array.from(document.querySelectorAll('.coord-abrir-matriz'))
    .find(botao => botao.querySelector('strong').textContent === 'Currículo 2027').click()`);
  await aguardar(g('.coord-disciplina'));
  assert.ok(await js(`${g('.coord-disciplina')}.textContent.includes('Pré-requisitos:') && !/\\b4 créditos|60 h|Ver ementa/.test(${g('.coord-disciplina')}.textContent)`));
  assert.equal(await js(`document.querySelectorAll('.coord-disciplina-acoes button svg').length`), 2);
  await preencherCampo('#busca-disciplinas', 'sem correspondência');
  await aguardar(`${g('.coord-vazio[role=status]')}.textContent.includes('Nenhuma disciplina encontrada')`);
  await preencherCampo('#busca-disciplinas', 'nov01');
  await aguardar(g('.coord-disciplina'));
  await preencherCampo('#matriz-titulo', 'Currículo revisado');
  await clique('Salvar alterações', 'button[type=submit]');
  await aguardar(`${g('#coord-titulo')}.textContent === 'Currículo revisado'`);

  const editarDisciplina = 'button[aria-label="Editar Disciplina da nova matriz"]';
  await js(`${g(editarDisciplina)}.focus(); ${g(editarDisciplina)}.click()`);
  await aguardar(g('dialog[open] #disc-creditos'));
  assert.ok(await js(`${g('#disc-codigo')}.readOnly && ${g('#disc-nome')}.readOnly && ${g('dialog textarea')}.readOnly`));
  assert.match(await js(`${g('dialog textarea')}.value`), /Ementa protegida/);
  assert.ok(await js(`['#disc-codigo', '#disc-nome', '#disc-ementa'].every(seletor => {
    const descricao = document.querySelector(seletor).getAttribute('aria-describedby');
    return document.getElementById(descricao)?.getAttribute('role') === 'tooltip';
  })`));
  await js(`${g('#disc-creditos')}.value = '6'`);
  await clique('Salvar disciplina', 'dialog button');
  await aguardar(`! ${g('dialog[open]')}`);
  await aguardar(`document.activeElement === ${g(editarDisciplina)}`);

  const excluirDisciplina = 'button[aria-label="Excluir Disciplina da nova matriz"]';
  await js(`${g(excluirDisciplina)}.focus(); ${g(excluirDisciplina)}.click()`);
  await aguardar(`${g(seletorNotificacao)}.textContent.includes(${JSON.stringify(motivoProtecao)})`);
  assert.equal(await js(`!!${g('dialog[open]')}`), false);
  await clique('×', `${seletorNotificacao} button`);
  await aguardar(`!${g(seletorNotificacao)}`);
  await aguardar(`document.activeElement === ${g(excluirDisciplina)}`);
  assert.deepEqual(requisicoesEdicao.map(({ metodo, caminho }) => [metodo, caminho]), [
    ['GET', rotaMatrizEditavel],
    ['PATCH', rotaMatrizEditavel],
    ['PATCH', rotaDisciplinaEditavel],
  ]);
  assert.equal(requisicoesEdicao[1].corpo.titulo, 'Currículo revisado');
  assert.equal(requisicoesEdicao[2].corpo.creditos, 6);
  assert.equal(['codigo', 'nome', 'ementa'].some(campo => campo in requisicoesEdicao[2].corpo), false);
  console.log('Gestão: edições de matriz e disciplina, exclusão protegida e restauração de foco');

  const fecharDialogo = () => pressionarTecla('Escape', 27);
  assert.equal(await js(`document.querySelectorAll('.dialogo-trilha__fechar').length`), 0);
  const doisDialogos = `document.querySelectorAll('dialog[open]').length === 2 && document.body.textContent.includes('Alterações não salvas')`;
  await js(`${g(editarDisciplina)}.click()`);
  await aguardar(g('dialog[open] #disc-creditos'));
  await preencherCampo('#disc-creditos', '7');
  await js(`${g('#disc-tipo')}.focus(); ${g('#disc-tipo')}.click()`);
  await aguardar(g('dialog details[open]'));
  await pressionarTecla('Escape', 27);
  await aguardar(`!${g('dialog details[open]')}`);
  assert.equal(await js(`document.querySelectorAll('dialog[open]').length`), 1);
  await pressionarTecla('Escape', 27);
  await aguardar(doisDialogos);
  await fecharDialogo();
  await aguardar(`document.querySelectorAll('dialog[open]').length === 1 && ${g('#disc-creditos')}.value === '7'`);
  await fecharDialogo();
  await aguardar(doisDialogos);
  await pressionarTecla('Escape', 27);
  await aguardar(`document.querySelectorAll('dialog[open]').length === 1 && ${g('#disc-creditos')}.value === '7'`);
  await clique('Cancelar', 'dialog button');
  await aguardar(doisDialogos);
  await clique('Voltar sem salvar', 'dialog button');
  await aguardar(`!${g('dialog[open]')}`);
  assert.equal(requisicoesEdicao.length, 3);

  await preencherCampo('#busca-disciplinas', '');
  await clique('+ Adicionar disciplina');
  await aguardar(g('#disc-codigo'));
  assert.deepEqual(await js(`Array.from(document.querySelectorAll('.coord-campos-disciplina :is(input[id],summary[id],textarea[id])'), campo => campo.id)`),
    ['disc-codigo','disc-nome','disc-tipo','disc-semestre','disc-creditos','disc-horas','disc-min-creditos','disc-ementa']);
  assert.ok(await js(`(() => {const el=${g('.coord-campos-disciplina')};return el.scrollWidth <= el.clientWidth+1})()`));
  assert.ok(await js(`!${g('#disc-nome')}.readOnly && !${g('dialog textarea')}.readOnly`));
  await preencherCampo('#disc-nome', 'Nome digitado antes do código');
  await preencherCampo('dialog textarea', 'Ementa digitada antes do código');
  await preencherCampo('#disc-codigo', 'CAT02');
  await aguardar(`${g('.coord-reaproveitar')}.textContent.includes('Disciplina reaproveitada')`);
  assert.equal(await js(`${g('#disc-nome')}.value`), 'Nome digitado antes do código');
  assert.equal(await js(`${g('dialog textarea')}.value`), 'Ementa digitada antes do código');
  await clique('Cancelar reaproveitamento', 'dialog button');
  assert.equal(await js(`${g('#disc-nome')}.value`), 'Nome digitado antes do código');
  assert.equal(await js(`${g('dialog textarea')}.value`), 'Ementa digitada antes do código');
  assert.ok(await js(`Array.from(document.querySelectorAll('dialog button')).find(botao => botao.textContent.trim() === 'Salvar disciplina').disabled`));
  await clique('Revisar reaproveitamento', 'dialog button');
  await aguardar(g('.coord-reaproveitar'));
  await clique('Reaproveitar disciplina', 'dialog button');
  assert.ok(await js(`${g('#disc-nome')}.readOnly && ${g('dialog textarea')}.readOnly`));
  assert.match(await js(`${g('dialog textarea')}.value`), /Ementa do catálogo/);
  await preencherCampo('#disc-creditos', '4');
  await preencherCampo('#disc-horas', '60');
  await clique('Salvar disciplina', 'dialog button');
  const excluirReaproveitada = 'button[aria-label="Excluir Disciplina reaproveitada"]';
  await aguardar(g(excluirReaproveitada));
  const inclusao = requisicoesEdicao.at(-1);
  assert.equal(inclusao.metodo, 'POST');
  assert.equal(inclusao.corpo.id_disciplina_reaproveitada, 91);
  assert.equal(['nome', 'ementa'].some(campo => campo in inclusao.corpo), false);
  await js(`${g(excluirReaproveitada)}.click()`);
  await aguardar(`${g('dialog[open] h2')}.textContent === 'Excluir disciplina da matriz'`);
  await clique('Excluir disciplina', 'dialog button');
  await aguardar(`!${g(excluirReaproveitada)} && ${g(seletorNotificacao)}.textContent.includes('Alteração salva.')`);
  assert.equal(requisicoesEdicao.at(-1).caminho, rotaDisciplinaReaproveitada);

  recusarEdicao = true;
  await preencherCampo('#matriz-titulo', 'Rascunho local');
  await clique('Salvar alterações', 'button[type=submit]');
  await aguardar(`${g('[role=alert]')}.textContent.includes('Conflito simulado.')`);
  assert.ok(await js(`${g('.botao-voltar')}.disabled`));
  await clique('Consultar novamente');
  await aguardar(`${g('#coord-titulo')}.textContent === 'Currículo alterado no servidor' && ${g('form button[type=submit]')}`);
  assert.equal(await js(`${g('#matriz-titulo')}.value`), 'Rascunho local');
  await clique('Salvar alterações', 'button[type=submit]');
  await aguardar(`${g('#coord-titulo')}.textContent === 'Rascunho local'`);
  await js(`window.notificacaoAnterior = ${g(seletorNotificacao)}; void 0`);
  await preencherCampo('#matriz-titulo', 'Rascunho local revisado');
  await clique('Salvar alterações', 'button[type=submit]');
  await aguardar(`${g('#coord-titulo')}.textContent === 'Rascunho local revisado' && ${g(seletorNotificacao)} !== notificacaoAnterior`);
  await voltarMatrizes();
  await aguardar(`${g('#coord-titulo')}.textContent === 'Matrizes' && ${g(seletorNotificacao)}.textContent.includes('Alteração salva.')`);
  assert.equal(await js(`!!${g('dialog[open]')}`), false);
  await esperar(3000);
  assert.ok(await js(`!!${g(seletorNotificacao)}`));
  await aguardar(`!${g(seletorNotificacao)}`);
  console.log('Alterações não salvas por Escape e Cancelar, preservação na revalidação e notificações repetidas após sucesso');

  await aguardar(`! ${g('.coord-acao-primaria')}.disabled`);
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1366, height: 768, deviceScaleFactor: 1, mobile: false });
  const listaDesktop = await cdp('Page.captureScreenshot', { format: 'png' });
  await writeFile(join(diretorio, 'gestao-1366.png'), Buffer.from(listaDesktop.data, 'base64'));
  await js(abrirMatriz('Currículo 2028'));
  await aguardar(g('#matriz-ano'));
  for (const [width, height] of [[1366, 768], [1920, 1080], [390, 844], [320, 568]]) {
    await cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 600 });
    assert.ok(await js('document.documentElement.scrollWidth <= innerWidth'));
    const [nome, ano, meta] = await js(`['#matriz-titulo', '#matriz-ano', '#matriz-meta'].map(seletor => {
      const { y, width } = document.querySelector(seletor).getBoundingClientRect();
      return { y, width };
    })`);
    if (width >= 640) {
      assert.equal(nome.y, ano.y);
      assert.equal(ano.y, meta.y);
      assert.ok(nome.width > ano.width && Math.abs(ano.width - meta.width) < 1,
        `Larguras em ${width}px: ${nome.width}, ${ano.width}, ${meta.width}`);
    } else {
      assert.ok(nome.y < ano.y);
    }
    const imagem = await cdp('Page.captureScreenshot', { format: 'png' });
    await writeFile(join(diretorio, `matriz-${width}.png`), Buffer.from(imagem.data, 'base64'));
  }
  await voltarMatrizes();
  await aguardar(g('.coord-grupos-matrizes'));
  const listaMovel = await cdp('Page.captureScreenshot', { format: 'png' });
  await writeFile(join(diretorio, 'gestao-320.png'), Buffer.from(listaMovel.data, 'base64'));
  console.log('Gestão sem transbordamento e campos responsivos em 1366×768, 1920×1080, 390×844 e 320×568');

  assert.deepEqual(excecoes, []);
  console.log('Coordenação abre diretamente, mantém Ofertas, curso e saída');
  console.log(join(diretorio, 'fluxograma-390.png'));
} finally {
  ws?.close();
  proc.kill();
  servidor.closeAllConnections();
  servidor.close();
}

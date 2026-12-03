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
const historico = { 10: {}, 11: {} };
const matrizes = [
  { id_matriz: 10, id_curso: 1, titulo: 'Currículo 2026', status: 'ARQUIVADA', ano: 2026, qtd_optativas_necessarias: 1 },
  { id_matriz: 11, id_curso: 1, titulo: 'Currículo 2027', status: 'VIGENTE', ano: 2027, qtd_optativas_necessarias: 0 },
  { id_matriz: 12, id_curso: 1, titulo: 'Currículo 2028', status: 'RASCUNHO', ano: 2028, qtd_optativas_necessarias: 0 },
];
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
      id_item_matriz:id, codigo, nome, semestre, tipo, ementa:'Ementa para teste.',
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
  const partes = [];
  for await (const parte of req) partes.push(parte);
  const corpo = partes.length ? JSON.parse(Buffer.concat(partes)) : {};
  const json = (dados, status = 200) => res.writeHead(status, { 'content-type':'application/json' }).end(JSON.stringify(dados));
  switch (url.pathname) {
    case '/api/v1/auth/login/': return json({ access:'simulado', refresh:'simulado', perfil:perfil() });
    case '/api/v1/me/': return json(perfil());
    case '/api/v1/cursos/': return json({ resultados:[{id_curso:1,codigo:'CC',nome:'Ciência da Computação — UECE'}] });
    case '/api/v1/matrizes/': return json({ resultados:matrizes });
    case '/api/v1/matrizes/gestao/': return json({ resultados:[] });
    case '/api/v1/me/planejamentos/': return json({ resultados:[] });
    case '/api/v1/me/progresso/': return json(progresso());
    case '/api/v1/me/matriz-ativa/':
      assert.equal(corpo.id_matriz_anterior, matrizAtiva);
      matrizAtiva = corpo.id_matriz_ativa;
      mudancas++;
      return json(perfil());
    default: {
      const gravar = url.pathname.match(/^\/api\/v1\/me\/progresso\/(disciplinas|optativas)\/(\d+)\/$/);
      if (!gravar) return json({ detail:'Rota inesperada' }, 404);
      const id = Number(gravar[2]);
      if (bloqueado && gravar[1] === 'disciplinas') return json({ situacao:'Oferta publicada' }, 409);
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
  const clique = (texto, selector = 'button, summary') => js(
    `[...document.querySelectorAll(${JSON.stringify(selector)})].find(e=>e.textContent.trim()===${JSON.stringify(texto)}).click()`
  );
  const g = seletor => `document.querySelector(${JSON.stringify(seletor)})`;
  async function cliqueReal(seletor) {
    const ponto = await js(`(()=>{const r=${g(seletor)}.getBoundingClientRect(); return {x:r.left+r.width/2,y:r.top+r.height/2}})()`);
    await cdp('Input.dispatchMouseEvent', {type:'mousePressed', button:'left', clickCount:1, ...ponto});
    await cdp('Input.dispatchMouseEvent', {type:'mouseReleased', button:'left', clickCount:1, ...ponto});
  }
  async function login() {
    await aguardar(g('#login-email'));
    await js(`${g('#login-email')}.value='simulado@example.invalid'; ${g('#login-senha')}.value='simulada'; ${g('form')}.requestSubmit()`);
  }
  async function selecionarMatriz() {
    await clique('Trocar matriz');
    await aguardar(g('dialog[open] summary'));
    await js(`${g('dialog summary')}.click()`);
    await aguardar(`document.querySelectorAll('dialog .seletor-opcoes__menu button').length === 1`);
    await js(`${g('dialog .seletor-opcoes__menu button')}.click()`);
    await aguardar(`${g('dialog')}.textContent.includes('Currículo 2026') && ${g('dialog')}.textContent.includes('Currículo 2027') && ${g('dialog')}.textContent.includes('permanecerão preservados')`);
  }
  await cdp('Runtime.enable');
  await cdp('Page.navigate', {url:`http://127.0.0.1:${servidor.address().port}/`});
  await login();
  await aguardar(`${g('.perfil-cracha')}.textContent.includes('Arquivada')`);
  await selecionarMatriz();
  await clique('Cancelar', 'dialog button');
  assert.equal(mudancas, 0);
  await aguardar(`!${g('dialog[open]')}`);
  console.log('Perfil exibe matriz arquivada e cancelar não grava');

  await clique('Fluxograma', 'nav button');
  await aguardar(g('[data-disciplina-id="102"]'));
  assert.equal(await js(`document.querySelectorAll('.fluxo-ligacoes__caminho').length`), 0);
  await js(`${g('[data-disciplina-id="102"]')}.click()`);
  await aguardar(`document.querySelectorAll('.fluxo-ligacoes__caminho').length === 2`);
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

  await js(`${g('[data-disciplina-id="101"]')}.click();`);
  await clique('Ver informações da disciplina');
  await aguardar(g('dialog[open] .fluxo-detalhes'));
  assert.ok(await js(`${g('.fluxo-detalhes__meta')}.textContent.includes('0 h')`));
  await js(`${g('dialog input[type=radio]')}.click()`);
  await aguardar(`document.querySelector('dialog input[type=radio]').checked`);
  await clique('Fechar detalhes', 'dialog button');
  await aguardar(`${g('[data-disciplina-id="102"]')}.dataset.estado === 'liberada'`);
  const optativa = 'input[aria-label="Selecionar optativa Robótica"]';
  await js(`${g(optativa)}.click()`);
  await aguardar(g('[data-disciplina-id="104"]'));
  bloqueado = true;
  await js(`window.dispatchEvent(new Event('focus'))`);
  await aguardar(`${g('.fluxo-aviso')}.textContent.includes('bloqueada')`);
  await aguardar(`!${g(optativa)}.disabled`);
  await js(`${g(optativa)}.click()`);
  await aguardar(`!${g('[data-disciplina-id="104"]')}`);
  bloqueado = false;
  await clique('Atualizar dados', '.fluxo-aviso button');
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
  assert.equal(mudancas, 1);
  await clique('Fluxograma', 'nav button');
  await aguardar(g('[data-disciplina-id="111"]'));
  assert.equal(await js(`!!${g('[data-disciplina-id="101"]')}`), false);
  console.log('390 px com rolagem interna, confirmação de matriz e atualização do fluxograma');

  await clique('Sair da conta');
  papel = 'COORDENADOR';
  await login();
  await aguardar(`document.querySelector('main h1')?.textContent.includes('Gestão de matrizes curriculares')`);
  assert.equal(await js(`!!${g('.cabecalho-trilha__navegacao')}`), false);
  await aguardar(`${g('.cabecalho-trilha')}.textContent.includes('Ciência da Computação')`);
  await clique('Gestão de ofertas');
  await aguardar(`document.querySelector('main h1')?.textContent.includes('Gestão de ofertas')`);
  assert.deepEqual(excecoes, []);
  console.log('Coordenação abre diretamente, mantém Ofertas, curso e saída');
  console.log(join(diretorio, 'fluxograma-390.png'));
} finally {
  ws?.close();
  proc.kill();
  servidor.closeAllConnections();
  servidor.close();
}

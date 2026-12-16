import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';
import {
  aplicarMascaraDataCivil,
  correspondeTurno,
  criarEncontrosUece,
  dataCivilParaIso,
  HORARIOS_UECE,
  isoParaDataCivil,
  obterHorarioUece,
  validarDadosOferta,
} from '../src/funcionalidades/ofertas/regrasOfertas.ts';

const src = new URL('../src/', import.meta.url);
const registro = registerHooks({
  resolve(especificador, contexto, proximo) {
    if (contexto.parentURL?.startsWith(src.href) && especificador.startsWith('.') && !especificador.endsWith('.ts')) {
      return proximo(`${especificador}.ts`, contexto);
    }
    return proximo(especificador, contexto);
  },
});
const [sessao, ofertas, progresso] = await Promise.all([
  import('../src/funcionalidades/autenticacao/sessao.ts'),
  import('../src/funcionalidades/ofertas/repositorioOfertas.ts'),
  import('../src/funcionalidades/progresso/servicos/repositorioProgresso.ts'),
]).finally(() => registro.deregister());

const encontro = (horario_inicio, horario_fim, dia_semana = 1) => ({ dia_semana, horario_inicio, horario_fim });
const item = (...encontros) => ({ id_disciplina: 1, encontros });
const dados = (...disciplinas) => ({
  semestre_letivo: '2027.1', data_publicacao: '2099-01-10', data_encerramento: '2099-01-20', disciplinas,
});

test('rascunho pode ficar incompleto; agendamento exige período, disciplinas e encontros', () => {
  assert.equal(validarDadosOferta({ ...dados(), data_publicacao: null, data_encerramento: null }, 'RASCUNHO'), '');
  assert.equal(validarDadosOferta(dados(item()), 'RASCUNHO'), '');
  assert.match(validarDadosOferta(dados(), 'AGENDADA'), /disciplina/);
  assert.match(validarDadosOferta(dados(item()), 'AGENDADA'), /encontro/);
  const pronta = dados(item(encontro('07:30', '09:10')));
  assert.match(validarDadosOferta({ ...pronta, data_publicacao: null }, 'AGENDADA'), /início/);
  assert.match(validarDadosOferta({ ...pronta, data_encerramento: null }, 'AGENDADA'), /encerramento/);
  assert.match(validarDadosOferta({ ...pronta, data_encerramento: '2099-01-09' }, 'AGENDADA'), /posterior ao início/);
  assert.match(validarDadosOferta({ ...pronta, data_publicacao: '2000-01-10' }, 'AGENDADA'), /dia de hoje/);
  assert.equal(validarDadosOferta({ ...pronta, data_encerramento: pronta.data_publicacao }, 'AGENDADA'), '');
  assert.equal(validarDadosOferta(pronta, 'AGENDADA'), '');
  assert.equal(validarDadosOferta({ ...pronta, data_publicacao: '2000-01-10' }, 'PUBLICADA'), '');
});

test('recusa duplicatas, domingo, horários fora dos blocos UECE e semestres incorretos', () => {
  const e = encontro('07:30', '09:10');
  assert.match(validarDadosOferta(dados(item(e), item(e)), 'RASCUNHO'), /repita disciplinas/);
  assert.match(validarDadosOferta(dados(item(e, e)), 'RASCUNHO'), /repita o mesmo encontro/);
  for (const horario of [
    encontro('09:10', '07:30'),
    encontro('08:00', '10:00'),
    encontro('07:30', '09:10', 7),
    encontro('18:30', '20:10', 0),
  ]) {
    assert.match(validarDadosOferta(dados(item(horario)), 'RASCUNHO'), /dia e um horário disponível/);
  }
  assert.match(validarDadosOferta({ ...dados(), semestre_letivo: '2027.3' }, 'RASCUNHO'), /semestre/);
});

test('define os horários oficiais da UECE para manhã, tarde e noite', () => {
  assert.deepEqual(HORARIOS_UECE.manha.map(h => [h.codigo, h.inicio, h.fim]), [
    ['AB', '07:30', '09:10'], ['CD', '09:20', '11:00'], ['E', '11:10', '12:00'], ['F', '12:00', '12:50'],
  ]);
  assert.deepEqual(HORARIOS_UECE.tarde.map(h => [h.codigo, h.inicio, h.fim]), [
    ['AB', '13:20', '15:00'], ['CD', '15:10', '16:50'], ['E', '17:00', '17:50'],
  ]);
  assert.deepEqual(HORARIOS_UECE.noite.map(h => [h.codigo, h.inicio, h.fim]), [
    ['AB', '18:30', '20:10'], ['CD', '20:20', '22:00'],
  ]);
});

test('cria encontros para a combinação de vários dias e diferentes horários', () => {
  const horarios = [HORARIOS_UECE.manha[0], HORARIOS_UECE.manha[1]];
  const encontros = criarEncontrosUece([1, 3, 3, 7], horarios);
  assert.deepEqual(encontros, [
    encontro('07:30', '09:10', 1), encontro('09:20', '11:00', 1),
    encontro('07:30', '09:10', 3), encontro('09:20', '11:00', 3),
  ]);
});

test('identifica o turno pelo bloco horário oficial', () => {
  assert.equal(obterHorarioUece(encontro('07:30', '09:10'))?.turno, 'manha');
  assert.equal(obterHorarioUece(encontro('12:00', '12:50'))?.horario.codigo, 'F');
  assert.equal(obterHorarioUece(encontro('13:20', '15:00'))?.turno, 'tarde');
  assert.equal(obterHorarioUece(encontro('18:30', '20:10'))?.turno, 'noite');
  assert.equal(obterHorarioUece(encontro('08:00', '10:00')), null);
});

test('filtro por turno contempla os horários da manhã', () => {
  for (const horario of HORARIOS_UECE.manha) {
    const disciplina = item(encontro(horario.inicio, horario.fim));
    assert.equal(correspondeTurno(disciplina, 'manha'), true, horario.codigo);
    assert.equal(correspondeTurno(disciplina, 'tarde'), false, horario.codigo);
    assert.equal(correspondeTurno(disciplina, 'noite'), false, horario.codigo);
  }
});

test('filtro por turno contempla os horários da tarde e da noite', () => {
  for (const horario of HORARIOS_UECE.tarde) {
    const disciplina = item(encontro(horario.inicio, horario.fim));
    assert.equal(correspondeTurno(disciplina, 'tarde'), true, horario.codigo);
    assert.equal(correspondeTurno(disciplina, 'manha'), false, horario.codigo);
    assert.equal(correspondeTurno(disciplina, 'noite'), false, horario.codigo);
  }
  for (const horario of HORARIOS_UECE.noite) {
    const disciplina = item(encontro(horario.inicio, horario.fim));
    assert.equal(correspondeTurno(disciplina, 'noite'), true, horario.codigo);
    assert.equal(correspondeTurno(disciplina, 'tarde'), false, horario.codigo);
    assert.equal(correspondeTurno(disciplina, 'manha'), false, horario.codigo);
  }
});

test('disciplina com encontros em turnos distintos aparece nos dois filtros', () => {
  const disciplina = item(encontro('07:30', '09:10'), encontro('13:20', '15:00', 3));
  const antes = structuredClone(disciplina);
  assert.equal(correspondeTurno(disciplina, 'manha'), true);
  assert.equal(correspondeTurno(disciplina, 'tarde'), true);
  assert.equal(correspondeTurno(disciplina, 'noite'), false);
  assert.deepEqual(disciplina, antes);
});

test('Todos os turnos não oculta disciplina sem encontros', () => {
  assert.equal(correspondeTurno(item(), 'todos'), true);
  assert.equal(correspondeTurno(item(), 'manha'), false);
  assert.equal(correspondeTurno(item(), 'tarde'), false);
  assert.equal(correspondeTurno(item(), 'noite'), false);
});

test('máscara e conversão da data civil usam DD/MM/AAAA sem deslocamento de fuso', () => {
  assert.equal(aplicarMascaraDataCivil('20122027'), '20/12/2027');
  assert.equal(aplicarMascaraDataCivil('2012/2027'), '20/12/2027');
  assert.equal(dataCivilParaIso('20/12/2027'), '2027-12-20');
  assert.equal(dataCivilParaIso('31/02/2027'), null);
  assert.equal(dataCivilParaIso('20/13/2027'), null);
  assert.equal(dataCivilParaIso('20/12/27'), null);
  assert.equal(isoParaDataCivil('2027-12-20'), '20/12/2027');
  assert.equal(isoParaDataCivil(null), '');
});

const rotaOfertas = '/api/v1/ofertas/';
const coordenador = { papel: 'COORDENADOR', id_curso: 21, id_usuario: 1 };
const aluno = { papel: 'ALUNO', id_curso: 21, id_usuario: 2, id_matriz_ativa: 10 };
const sinal = () => new AbortController().signal;
const inicio = '2080-05-10T03:00:00Z';
const fim = '2080-05-11T03:00:00Z';
const oferta = (status, propriedades) => ({
  id_oferta: 7, id_curso: 21, status, data_publicacao: inicio, data_encerramento: fim,
  disciplinas: [], ...propriedades,
});

async function prepararOfertas(contexto, perfil, responder) {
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
  contexto.mock.method(globalThis, 'fetch', (url, opcoes) => url === '/api/v1/auth/login/'
    ? Response.json({ access: 'simulado', refresh: 'simulado', perfil })
    : responder(url, opcoes));
  await sessao.entrar({ email: 'teste@example.invalid', senha: 'simulada' });
}

test('coordenação expõe cache fresco, revalida transição e invalida a lista após cancelamento', async contexto => {
  let agora = Date.parse(inicio) - 500;
  contexto.mock.method(Date, 'now', () => agora);
  let status = 'AGENDADA';
  const chamadas = [];
  await prepararOfertas(contexto, coordenador, (url, opcoes) => {
    chamadas.push([opcoes.method, url]);
    if (opcoes.method === 'POST') {
      status = 'CANCELADA';
      return Response.json(oferta(status, { revisao: 'cancelada' }));
    }
    return Response.json({ resultados: [oferta(status, { revisao: status })] });
  });

  const agendadas = await ofertas.listarOfertasGestao(sinal());
  assert.equal(ofertas.obterOfertasGestaoEmCache(), agendadas);
  agora += 500;
  status = 'PUBLICADA';
  assert.equal(ofertas.obterOfertasGestaoEmCache(), null);
  const [publicadas] = await Promise.all([ofertas.listarOfertasGestao(sinal()), ofertas.listarOfertasGestao(sinal(), true)]);
  assert.equal(publicadas[0].status, 'PUBLICADA');
  await ofertas.mudarSituacaoOferta(publicadas[0], 'cancelamento');
  assert.equal(ofertas.obterOfertasGestaoEmCache(), null);
  assert.deepEqual(chamadas, [['GET', rotaOfertas], ['GET', rotaOfertas], ['POST', `${rotaOfertas}7/cancelamento/`]]);
});

test('matrícula revalida oferta cancelada mesmo com cache fresco e descarta resultado de outra matriz', async contexto => {
  const agora = Date.parse(inicio);
  contexto.mock.method(Date, 'now', () => agora);
  let resultados = [oferta('PUBLICADA', { id_matriz_ativa: 10 })];
  let consultas = 0;
  let pendente;
  await prepararOfertas(contexto, aluno, url => {
    assert.equal(url, rotaOfertas);
    consultas++;
    return pendente ?? Response.json({ resultados });
  });
  const publicadas = await ofertas.listarOfertasAluno(sinal());
  assert.equal(ofertas.obterOfertasAlunoEmCache(), publicadas);
  resultados = [];
  assert.deepEqual(await ofertas.listarOfertasAluno(sinal(), true), []);
  assert.equal(consultas, 2);

  const resposta = Promise.withResolvers();
  pendente = resposta.promise;
  const anterior = ofertas.listarOfertasAluno(sinal(), true);
  await Promise.resolve();
  sessao.confirmarPerfilAluno(sessao.obterContextoAcademico(), { ...aluno, id_matriz_ativa: 11 });
  assert.equal(ofertas.obterOfertasAlunoEmCache(), null);
  resposta.resolve(Response.json({ resultados: [oferta('PUBLICADA', { id_matriz_ativa: 10 })] }));
  await assert.rejects(anterior, { name: 'AbortError' });
  assert.equal(ofertas.obterOfertasAlunoEmCache(), null);
});

test('matrícula ignora o cache após mudança acadêmica confirmada ou fim do período', async contexto => {
  let agora = Date.parse(inicio);
  contexto.mock.method(Date, 'now', () => agora);
  let consultas = 0;
  await prepararOfertas(contexto, aluno, url => {
    if (url === '/api/v1/me/progresso/') return Response.json({
      matriz: { id_matriz: 10, titulo: 'Matriz simulada' }, disciplinas: [],
      resumo: { percentual: 0, creditos_concluidos: 0, horas_cumpridas: 0 }, bloqueado_por_oferta: false,
    });
    assert.equal(url, rotaOfertas);
    consultas++;
    return Response.json({ resultados: [oferta('PUBLICADA', { id_matriz_ativa: 10 })] });
  });
  await ofertas.listarOfertasAluno(sinal());
  assert.equal(ofertas.obterOfertasAlunoEmCache()[0].status, 'PUBLICADA');
  await progresso.consultarProgresso();
  assert.equal(ofertas.obterOfertasAlunoEmCache(), null);
  await ofertas.listarOfertasAluno(sinal());
  assert.equal(consultas, 2);
  assert.equal(ofertas.obterOfertasAlunoEmCache()[0].status, 'PUBLICADA');
  agora = Date.parse(fim) - 100;
  await ofertas.listarOfertasAluno(sinal(), true);
  agora += 100;
  assert.equal(ofertas.obterOfertasAlunoEmCache(), null);
});

import assert from 'node:assert/strict';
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

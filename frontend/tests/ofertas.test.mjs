import assert from 'node:assert/strict';
import test from 'node:test';
import { correspondeTurno, validarDadosOferta } from '../src/funcionalidades/ofertas/regrasOfertas.ts';

const encontro = (horario_inicio, horario_fim, dia_semana = 1) => ({ dia_semana, horario_inicio, horario_fim });
const item = (...encontros) => ({ id_disciplina: 1, encontros });
const dados = (...disciplinas) => ({ semestre_letivo: '2027.1', data_encerramento: '2027-01-20', disciplinas });

test('rascunho pode ficar vazio ou sem encontros; publicação exige disciplinas, prazo e encontros', () => {
  assert.equal(validarDadosOferta(dados(), false), '');
  assert.equal(validarDadosOferta(dados(item()), false), '');
  assert.match(validarDadosOferta(dados(), true), /disciplina/);
  assert.match(validarDadosOferta(dados(item()), true), /encontro/);
  assert.match(validarDadosOferta({ ...dados(item(encontro('08:00', '10:00'))), data_encerramento: null }, true), /encerramento/);
  assert.equal(validarDadosOferta(dados(item(encontro('08:00', '10:00'))), true), '');
});

test('recusa duplicatas, domingo, horas inválidas e semestres incorretos', () => {
  const e = encontro('08:00', '10:00');
  assert.match(validarDadosOferta(dados(item(e), item(e)), false), /repita disciplinas/);
  assert.match(validarDadosOferta(dados(item(e, e)), false), /repita o mesmo encontro/);
  for (const horario of [encontro('10:00', '08:00'), encontro('08:00', '24:00'), encontro('08:00', '09:00', 7)]) {
    assert.match(validarDadosOferta(dados(item(horario)), false), /horários válidos/);
  }
  assert.match(validarDadosOferta({ ...dados(), semestre_letivo: '2027.3' }, false), /semestre/);
});

test('filtro por interseção com o turno respeita fronteiras do meio-dia e das 18h', () => {
  const manha = item(encontro('08:00', '12:00'));
  const tarde = item(encontro('12:00', '18:00'));
  const noite = item(encontro('18:00', '20:00'));
  assert.equal(correspondeTurno(manha, 'manha'), true);
  assert.equal(correspondeTurno(manha, 'tarde'), false);
  assert.equal(correspondeTurno(tarde, 'manha'), false);
  assert.equal(correspondeTurno(tarde, 'tarde'), true);
  assert.equal(correspondeTurno(noite, 'tarde'), false);
  assert.equal(correspondeTurno(noite, 'todos'), true);
});

test('disciplina com encontros mistos ou que atravessa o meio-dia aparece nos dois filtros sem alterar seus horários', () => {
  for (const d of [item(encontro('08:00', '10:00'), encontro('14:00', '16:00', 3)), item(encontro('11:00', '13:00'))]) {
    const antes = structuredClone(d);
    assert.equal(correspondeTurno(d, 'manha'), true);
    assert.equal(correspondeTurno(d, 'tarde'), true);
    assert.deepEqual(d, antes);
  }
  assert.equal(correspondeTurno(item(), 'todos'), true);
  assert.equal(correspondeTurno(item(), 'manha'), false);
});

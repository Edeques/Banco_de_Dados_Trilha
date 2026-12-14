import type { DadosEncontro, DadosOferta, ItemOferta, SituacaoOferta } from './tipos';

export const DIAS = ['Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];
export const SITUACOES: Record<SituacaoOferta, string> = {
  RASCUNHO: 'Rascunho', AGENDADA: 'Agendada', PUBLICADA: 'Publicada', ENCERRADA: 'Encerrada', CANCELADA: 'Cancelada',
};

export type Turno = 'todos' | 'manha' | 'tarde' | 'noite';
export type TurnoHorario = Exclude<Turno, 'todos'>;

export interface HorarioUece {
  codigo: 'AB' | 'CD' | 'E' | 'F';
  inicio: string;
  fim: string;
}

export const HORARIOS_UECE: Record<TurnoHorario, readonly HorarioUece[]> = {
  manha: [
    { codigo: 'AB', inicio: '07:30', fim: '09:10' },
    { codigo: 'CD', inicio: '09:20', fim: '11:00' },
    { codigo: 'E', inicio: '11:10', fim: '12:00' },
    { codigo: 'F', inicio: '12:00', fim: '12:50' },
  ],
  tarde: [
    { codigo: 'AB', inicio: '13:20', fim: '15:00' },
    { codigo: 'CD', inicio: '15:10', fim: '16:50' },
    { codigo: 'E', inicio: '17:00', fim: '17:50' },
  ],
  noite: [
    { codigo: 'AB', inicio: '18:30', fim: '20:10' },
    { codigo: 'CD', inicio: '20:20', fim: '22:00' },
  ],
};

function minutos(horario: string): number {
  const partes = /^(\d{2}):(\d{2})(?::00)?$/.exec(horario);
  if (!partes) return NaN;
  const h = Number(partes[1]), m = Number(partes[2]);
  return h < 24 && m < 60 ? h * 60 + m : NaN;
}

export function obterHorarioUece(encontro: Pick<DadosEncontro, 'horario_inicio' | 'horario_fim'>):
  { turno: TurnoHorario; horario: HorarioUece } | null {
  for (const turno of Object.keys(HORARIOS_UECE) as TurnoHorario[]) {
    const horario = HORARIOS_UECE[turno].find(item =>
      item.inicio === encontro.horario_inicio && item.fim === encontro.horario_fim,
    );
    if (horario) return { turno, horario };
  }
  return null;
}

export function criarEncontrosUece(dias: number[], horarios: HorarioUece[]): DadosEncontro[] {
  const unicos = [...new Set(dias)].filter(dia => Number.isInteger(dia) && dia >= 1 && dia <= 6);
  return unicos.flatMap(dia_semana => horarios.map(horario => ({
    dia_semana,
    horario_inicio: horario.inicio,
    horario_fim: horario.fim,
  })));
}

const FAIXAS_TURNO: Record<Exclude<Turno, 'todos'>, { inicio: number; fim: number }> = {
  manha: { inicio: 7 * 60 + 30, fim: 12 * 60 + 50 },
  tarde: { inicio: 13 * 60 + 20, fim: 17 * 60 + 50 },
  noite: { inicio: 18 * 60 + 30, fim: 22 * 60 },
};

export function correspondeTurno(item: Pick<ItemOferta, 'encontros'>, turno: Turno): boolean {
  if (turno === 'todos') return true;
  const faixa = FAIXAS_TURNO[turno];
  return item.encontros.some(e => {
    const inicio = minutos(e.horario_inicio), fim = minutos(e.horario_fim);
    return inicio < fim && inicio < faixa.fim && fim > faixa.inicio;
  });
}

export function formatarEncontro(e: DadosEncontro): string {
  const codigo = obterHorarioUece(e)?.horario.codigo;
  return `${DIAS[e.dia_semana - 1] ?? 'Dia inválido'}${codigo ? ` · ${codigo}` : ''} · ${e.horario_inicio.slice(0, 5)}–${e.horario_fim.slice(0, 5)}`;
}

export function aplicarMascaraDataCivil(valor: string): string {
  const digitos = valor.replace(/\D/g, '').slice(0, 8);
  if (digitos.length <= 2) return digitos;
  if (digitos.length <= 4) return `${digitos.slice(0, 2)}/${digitos.slice(2)}`;
  return `${digitos.slice(0, 2)}/${digitos.slice(2, 4)}/${digitos.slice(4)}`;
}

export function dataCivilParaIso(valor: string): string | null {
  if (!valor) return null;
  const partes = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(valor);
  if (!partes) return null;
  const dia = Number(partes[1]);
  const mes = Number(partes[2]);
  const ano = Number(partes[3]);
  const data = new Date(Date.UTC(ano, mes - 1, dia));
  if (data.getUTCFullYear() !== ano || data.getUTCMonth() !== mes - 1 || data.getUTCDate() !== dia) return null;
  return `${String(ano).padStart(4, '0')}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
}

export function isoParaDataCivil(valor: string | null): string {
  if (!valor) return '';
  const dia = valor.slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(dia) ? dia.split('-').reverse().join('/') : '';
}

export function dataCivil(dia: string | null): string {
  return dia ? dia.split('-').reverse().join('/') : 'A definir';
}

export function dataCivilAnteriorAHoje(valor: string | null): boolean {
  if (!valor || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) return false;
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Fortaleza', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date());
  const porTipo = Object.fromEntries(partes.map(parte => [parte.type, parte.value]));
  const hoje = `${porTipo.year}-${porTipo.month}-${porTipo.day}`;
  return valor < hoje;
}

export function validarDadosOferta(dados: DadosOferta, situacao: 'RASCUNHO' | 'AGENDADA' | 'PUBLICADA'): string {
  const confirmada = situacao !== 'RASCUNHO';
  if (!/^\d{4}\.[12]$/.test(dados.semestre_letivo) || Number(dados.semestre_letivo.slice(0, 4)) === 0) return 'Informe um semestre no formato AAAA.1 ou AAAA.2.';
  if (dados.data_publicacao && !/^\d{4}-\d{2}-\d{2}$/.test(dados.data_publicacao)) return 'Informe uma data de início válida.';
  if (situacao === 'AGENDADA' && !dados.data_publicacao) return 'Informe a data de início.';
  if (situacao === 'AGENDADA' && dataCivilAnteriorAHoje(dados.data_publicacao ?? null)) return 'Informe uma data de início igual ou posterior ao dia de hoje.';
  if (confirmada && !dados.data_encerramento) return 'Informe a data de encerramento.';
  if (dados.data_encerramento && !/^\d{4}-\d{2}-\d{2}$/.test(dados.data_encerramento)) return 'Informe uma data de encerramento válida.';
  if (confirmada && dados.data_publicacao && dados.data_encerramento && dados.data_encerramento < dados.data_publicacao) return 'O encerramento deve ser igual ou posterior ao início.';
  if (confirmada && dataCivilAnteriorAHoje(dados.data_encerramento)) return 'Informe uma data de encerramento igual ou posterior ao dia de hoje.';
  if (confirmada && !dados.disciplinas.length) return 'Selecione pelo menos uma disciplina.';
  const ids = new Set<number>();
  for (const item of dados.disciplinas) {
    if (ids.has(item.id_disciplina)) return 'Não repita disciplinas na oferta.';
    ids.add(item.id_disciplina);
    if (confirmada && !item.encontros.length) return 'Cada disciplina precisa de pelo menos um encontro.';
    const chaves = new Set<string>();
    for (const e of item.encontros) {
      if (!Number.isInteger(e.dia_semana) || e.dia_semana < 1 || e.dia_semana > 6 || !obterHorarioUece(e)) {
        return 'Selecione um dia e um horário disponível nos turnos da UECE.';
      }
      const chave = `${e.dia_semana}:${e.horario_inicio}:${e.horario_fim}`;
      if (chaves.has(chave)) return 'Não repita o mesmo encontro da disciplina.';
      chaves.add(chave);
    }
  }
  return '';
}

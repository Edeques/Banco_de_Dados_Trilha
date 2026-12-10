import type { DadosEncontro, DadosOferta, ItemOferta, SituacaoOferta } from './tipos';

export const DIAS = ['Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];
export const SITUACOES: Record<SituacaoOferta, string> = {
  RASCUNHO: 'Rascunho', PUBLICADA: 'Publicada', ENCERRADA: 'Encerrada', CANCELADA: 'Cancelada',
};
export type Turno = 'todos' | 'manha' | 'tarde';

function minutos(horario: string): number {
  const partes = /^(\d{2}):(\d{2})(?::00)?$/.exec(horario);
  if (!partes) return NaN;
  const h = Number(partes[1]), m = Number(partes[2]);
  return h < 24 && m < 60 ? h * 60 + m : NaN;
}

export function correspondeTurno(item: Pick<ItemOferta, 'encontros'>, turno: Turno): boolean {
  if (turno === 'todos') return true;
  return item.encontros.some(e => {
    const inicio = minutos(e.horario_inicio), fim = minutos(e.horario_fim);
    return inicio < fim && (turno === 'manha' ? inicio < 720 : inicio < 1080 && fim > 720);
  });
}

export function formatarEncontro(e: DadosEncontro): string {
  return `${DIAS[e.dia_semana - 1] ?? 'Dia inválido'} · ${e.horario_inicio.slice(0, 5)}–${e.horario_fim.slice(0, 5)}`;
}

export function dataCivil(dia: string | null): string {
  return dia ? dia.split('-').reverse().join('/') : 'A definir';
}

export function validarDadosOferta(dados: DadosOferta, publicada: boolean): string {
  if (!/^\d{4}\.[12]$/.test(dados.semestre_letivo) || Number(dados.semestre_letivo.slice(0, 4)) === 0) return 'Informe um semestre no formato AAAA.1 ou AAAA.2.';
  if (publicada && !dados.data_encerramento) return 'Informe a data de encerramento.';
  if (publicada && !dados.disciplinas.length) return 'Selecione pelo menos uma disciplina.';
  const ids = new Set<number>();
  for (const item of dados.disciplinas) {
    if (ids.has(item.id_disciplina)) return 'Não repita disciplinas na oferta.';
    ids.add(item.id_disciplina);
    if (publicada && !item.encontros.length) return 'Cada disciplina precisa de pelo menos um encontro.';
    const chaves = new Set<string>();
    for (const e of item.encontros) {
      if (!Number.isInteger(e.dia_semana) || e.dia_semana < 1 || e.dia_semana > 6 || !(minutos(e.horario_inicio) < minutos(e.horario_fim))) return 'Informe dias e horários válidos: o fim deve ser posterior ao início.';
      const chave = `${e.dia_semana}:${e.horario_inicio}:${e.horario_fim}`;
      if (chaves.has(chave)) return 'Não repita o mesmo encontro da disciplina.';
      chaves.add(chave);
    }
  }
  return '';
}

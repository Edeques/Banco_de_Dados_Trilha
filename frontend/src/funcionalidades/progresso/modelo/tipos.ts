import type { MatrizApi } from '../../../dados/repositorioCatalogo';

export type SituacaoDisciplina = 'CURSADA' | 'CURSANDO' | 'A_CURSAR';

export interface DisciplinaFluxo {
  id_item_matriz: number;
  id_disciplina?: number;
  ofertada?: boolean;
  codigo: string;
  nome: string;
  ementa: string | null;
  semestre: number;
  creditos: number;
  horas: number;
  tipo: string;
  min_creditos: number;
  pre_requisitos: number[];
  pre_requisitos_pendentes: number[];
  creditos_para_requisitos: number;
  requisitos_atendidos: boolean;
  inconsistente: boolean;
  situacao: SituacaoDisciplina;
  optativa_selecionada: boolean;
}

export interface ResumoProgresso {
  percentual: number;
  curriculo_concluido: boolean;
  creditos_concluidos: number;
  horas_cumpridas: number;
  obrigatorias_concluidas: number;
  obrigatorias_total: number;
  optativas_concluidas: number;
  optativas_selecionadas: number;
  optativas_necessarias: number;
}

export interface VisaoProgresso {
  matriz: MatrizApi;
  disciplinas: DisciplinaFluxo[];
  resumo: ResumoProgresso;
  bloqueado_por_oferta: boolean;
  oferta_encerramento?: string | null;
}

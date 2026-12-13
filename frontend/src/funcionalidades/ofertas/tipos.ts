import type { SituacaoMatriz } from '../curriculo/situacoesMatriz';
import type { SituacaoDisciplina } from '../progresso/modelo/tipos';

export type SituacaoOferta = 'RASCUNHO' | 'AGENDADA' | 'PUBLICADA' | 'ENCERRADA' | 'CANCELADA';
export interface DadosEncontro {
  dia_semana: number;
  horario_inicio: string;
  horario_fim: string;
}
export interface Encontro extends DadosEncontro { id_encontro: number }
export interface DadosItemOferta {
  id_disciplina: number;
  encontros: DadosEncontro[];
}
export interface ItemOferta {
  id_item_oferta: number;
  id_disciplina: number;
  codigo: string;
  nome: string;
  encontros: Encontro[];
}
export interface ItemOfertaAluno extends ItemOferta {
  id_item_matriz: number;
  situacao: SituacaoDisciplina;
  requisitos_atendidos: boolean;
  tipo: string;
  semestre: number;
  creditos: number;
}
export interface OfertaBase<T extends ItemOferta> {
  id_oferta: number;
  id_curso: number;
  semestre_letivo: string;
  status: SituacaoOferta;
  data_publicacao: string | null;
  dia_publicacao: string | null;
  data_encerramento: string | null;
  dia_encerramento: string | null;
  disciplinas: T[];
}
export interface OfertaCoordenacao extends OfertaBase<ItemOferta> { revisao: string }
export interface OfertaAluno extends OfertaBase<ItemOfertaAluno> { id_matriz_ativa: number }
export interface DadosOferta {
  semestre_letivo: string;
  data_publicacao?: string | null;
  data_encerramento: string | null;
  disciplinas: DadosItemOferta[];
  revisao?: string;
}
export interface CatalogoOferta {
  matrizes: { id_matriz: number; titulo: string; status: SituacaoMatriz; ano: number }[];
  disciplinas: {
    id_disciplina: number;
    codigo: string;
    nome: string;
    ids_matrizes: number[];
    matrizes_vigentes: { id_matriz: number; titulo: string; tipo: 'OBRIGATORIA' | 'OPTATIVA' }[];
  }[];
}

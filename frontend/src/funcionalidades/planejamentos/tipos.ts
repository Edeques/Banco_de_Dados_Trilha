// Dados retornados pela API

export interface PlanejamentoApi {
  id_planejamento: number;
  id_aluno: number;
  id_matriz: number;
  nome: string;
  criado_em: string;
  atualizado_em: string;
}


export interface ItemPlanejamentoApi {
  id_item_planejamento: number;
  id_semestre_planejamento: number;
  id_item_matriz: number;
  ordem: number;
}


export interface SemestrePlanejamentoApi {
  id_semestre_planejamento: number;
  id_planejamento: number;
  nome: string;
  ordem: number;
  disciplinas: ItemPlanejamentoApi[];
}


export interface AvisoDisciplinaSimulacaoApi {
  codigo: string;
  mensagem: string;
}

export interface DisciplinaSimuladaPlanejamentoApi {
  id_item_planejamento: number;
  id_item_matriz: number;
  ja_cursada: boolean;
  requisitos_atendidos: boolean;
  pre_requisitos_pendentes: number[];
  min_creditos: number;
  creditos_disponiveis: number;
  deficit_creditos: number;
  avisos: AvisoDisciplinaSimulacaoApi[];
}

export interface SemestreSimuladoPlanejamentoApi {
  id_semestre_planejamento: number;
  ordem: number;
  creditos_disponiveis_no_inicio: number;
  creditos_projetados_ao_final: number;
  novos_creditos_projetados: number;
  curriculo_concluido: boolean;
  possui_pendencias: boolean;
  disciplinas: DisciplinaSimuladaPlanejamentoApi[];
}

export interface SimulacaoPlanejamentoApi {
  creditos_reais_concluidos: number;
  creditos_projetados: number;
  novos_creditos_projetados: number;
  horas_projetadas: number;
  percentual_projetado: number;
  possui_pendencias: boolean;
  quantidade_disciplinas_com_pendencias: number;
  curriculo_concluido: boolean;
  semestre_conclusao: number | null;
  obrigatorias_pendentes: number[];
  optativas_faltantes: number;
  semestres: SemestreSimuladoPlanejamentoApi[];
}

export interface DetalhePlanejamentoApi
  extends PlanejamentoApi {

  semestres: SemestrePlanejamentoApi[];
  simulacao: SimulacaoPlanejamentoApi;
}

export type RespostaEscritaPlanejamento<T> = T & {
  planejamento_atualizado?: DetalhePlanejamentoApi;
};

export type ResultadoEscritaEditor =
  | void
  | RespostaEscritaPlanejamento<ItemPlanejamentoApi | SemestrePlanejamentoApi>;


// Dados enviados para a API

export interface DadosCriacaoPlanejamento {
  nome: string;
  id_matriz: number;
}


export interface DadosEdicaoPlanejamento {
  nome: string;
}


export interface DadosCriacaoSemestre {
  nome: string;
  ordem: number;
}


export type DadosEdicaoSemestre =
  | { nome: string; ordem?: number }
  | { nome?: string; ordem: number };


export interface DadosCriacaoItemPlanejamento {
  id_semestre_planejamento: number;
  id_item_matriz: number;
}


export interface DadosMovimentacaoItemPlanejamento {
  id_semestre_planejamento: number;
}


export interface DadosReordenacaoItens {
  itens: number[];
}

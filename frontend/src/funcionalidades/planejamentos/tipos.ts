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


export interface DetalhePlanejamentoApi
  extends PlanejamentoApi {

  semestres: SemestrePlanejamentoApi[];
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

export const situacoesMatriz = {
  RASCUNHO: { nome: 'Rascunho', classe: 'rascunho' },
  VIGENTE: { nome: 'Vigente', classe: 'vigente' },
  ARQUIVADA: { nome: 'Arquivada', classe: 'arquivada' },
} as const;

export type SituacaoMatriz = keyof typeof situacoesMatriz;

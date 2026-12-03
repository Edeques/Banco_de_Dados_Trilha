import { situacoesMatriz, type SituacaoMatriz } from '../../curriculo/situacoesMatriz';

export function IndicadorSituacaoMatriz({ status }: { status: SituacaoMatriz }) {
  return <span className={`coord-status coord-status--${status}`}>{situacoesMatriz[status].nome}</span>;
}

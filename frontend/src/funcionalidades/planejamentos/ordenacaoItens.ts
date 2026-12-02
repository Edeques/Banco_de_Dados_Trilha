import type { ItemPlanejamentoApi } from './tipos';


export function ordenarDisciplinas(
  disciplinas: readonly ItemPlanejamentoApi[]
): ItemPlanejamentoApi[] {
  return [...disciplinas].sort((a, b) =>
    a.ordem - b.ordem ||
    a.id_item_planejamento - b.id_item_planejamento
  );
}


export function reordenarIdentificadores(
  identificadores: readonly number[],
  idItem: number,
  posicaoFinal: number
): number[] | null {
  const origem = identificadores.indexOf(idItem);

  if (
    origem === -1 ||
    origem === posicaoFinal ||
    !Number.isInteger(posicaoFinal) ||
    posicaoFinal < 0 ||
    posicaoFinal >= identificadores.length ||
    new Set(identificadores).size !== identificadores.length
  ) {
    return null;
  }

  const ordenados = [...identificadores];
  ordenados.splice(origem, 1);
  ordenados.splice(posicaoFinal, 0, idItem);

  return ordenados;
}


export function obterPosicaoSoltura(
  ids: readonly number[],
  idItem: number,
  antesDe: number | null
): number | null {
  const origem = ids.indexOf(idItem);
  const limite = antesDe === null ? ids.length : ids.indexOf(antesDe);

  if (origem === -1 || limite === -1) {
    return null;
  }

  // O limite ainda inclui o cartão na posição de origem.
  const posicao = limite > origem ? limite - 1 : limite;
  return posicao === origem ? null : posicao;
}

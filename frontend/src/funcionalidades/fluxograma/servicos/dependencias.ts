import type { DisciplinaFluxo } from '../../progresso/modelo/tipos';

export type ModoDependencias = 'completo' | 'anteriores' | 'posteriores';
export interface Relacao { origem: number; destino: number }

export function indexarDependencias(disciplinas: readonly DisciplinaFluxo[]) {
  const anteriores = new Map<number, Relacao[]>();
  const posteriores = new Map<number, Relacao[]>();
  for (const { id_item_matriz: id } of disciplinas) {
    anteriores.set(id, []);
    posteriores.set(id, []);
  }
  for (const { id_item_matriz: destino, pre_requisitos } of disciplinas) {
    for (const origem of pre_requisitos) {
      if (origem === destino || !posteriores.has(origem)) continue;
      const relacao = { origem, destino };
      anteriores.get(destino)?.push(relacao);
      posteriores.get(origem)?.push(relacao);
    }
  }
  return { anteriores, posteriores };
}

export function obterCaminho(
  { anteriores, posteriores }: ReturnType<typeof indexarDependencias>, foco: number, modo: ModoDependencias,
) {
  const ids = new Set([foco]);
  const relacoes = new Set<Relacao>();
  function percorrer(vizinhos: Map<number, Relacao[]>, proximo: 'origem' | 'destino') {
    const fila = [foco];
    const visitados = new Set(fila);
    for (const atual of fila) {
      for (const relacao of vizinhos.get(atual) ?? []) {
        relacoes.add(relacao);
        const id = relacao[proximo];
        if (visitados.has(id)) continue;
        visitados.add(id);
        ids.add(id);
        fila.push(id);
      }
    }
  }

  if (modo !== 'posteriores') percorrer(anteriores, 'origem');
  if (modo !== 'anteriores') percorrer(posteriores, 'destino');
  return { ids, relacoes: [...relacoes] };
}

interface Limites { esquerda: number; direita: number; topo: number; altura: number }

export function desenharLigacao(a: Limites, b: Limites, topo: number, indice: number, corredor: number) {
  const mesmaColuna = Math.abs(a.esquerda - b.esquerda) < 1;
  const segueDireita = a.esquerda < b.esquerda;
  const saida = mesmaColuna || segueDireita ? 1 : -1;
  const entrada = mesmaColuna ? 1 : -saida;
  const x1 = saida > 0 ? a.direita + 2 : a.esquerda - 2;
  const x2 = entrada > 0 ? b.direita + 2 : b.esquerda - 2;
  const y1 = a.topo + a.altura / 2;
  const y2 = b.topo + b.altura / 2;
  const distancia = Math.abs(x2 - x1);
  const faixa = indice % 4;
  let caminho: string;

  if (!mesmaColuna && distancia <= corredor) {
    const dx = distancia * .45;
    caminho = `C ${x1 + dx * saida} ${y1}, ${x2 + dx * entrada} ${y2}, ${x2} ${y2}`;
  } else {
    const afastamento = 12 + faixa * 4;
    const margemOrigem = x1 + afastamento * saida;
    const margemDestino = x2 + afastamento * entrada;
    const desvio = mesmaColuna ? '' : `V ${topo - 5 - faixa * 4} H ${margemDestino}`;
    caminho = `H ${margemOrigem} ${desvio} V ${y2} H ${x2}`;
  }
  return { x1, y1, caminho: `M ${x1} ${y1} ${caminho}` };
}

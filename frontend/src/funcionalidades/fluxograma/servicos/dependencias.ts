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
interface Ponto { x: number; y: number }
interface Segmento { inicio: Ponto; fim: Ponto; horizontal: boolean }
interface Ponta { id: number; lado: number; caixa: Limites; centroOposto: number; y: number }

const centro = (caixa: Limites) => caixa.topo + caixa.altura / 2;
const distancia = (inicio: Ponto, fim: Ponto) => Math.abs(inicio.x - fim.x) + Math.abs(inicio.y - fim.y);

function segmentos(pontos: Ponto[]) {
  return pontos.slice(0, -1).flatMap((inicio, indice): Segmento[] => {
    const fim = pontos[indice + 1];
    return fim && distancia(inicio, fim) ? [{ inicio, fim, horizontal: inicio.y === fim.y }] : [];
  });
}

function sobreposicao(a: number, b: number, c: number, d: number) {
  return Math.max(0, Math.min(Math.max(a, b), Math.max(c, d)) - Math.max(Math.min(a, b), Math.min(c, d)));
}

function atravessaCartao({ inicio, fim, horizontal }: Segmento, caixa: Limites) {
  const margem = 7;
  const esquerda = caixa.esquerda - margem;
  const direita = caixa.direita + margem;
  const topo = caixa.topo - margem;
  const base = caixa.topo + caixa.altura + margem;
  return horizontal
    ? inicio.y > topo && inicio.y < base && sobreposicao(inicio.x, fim.x, esquerda, direita) > 0
    : inicio.x > esquerda && inicio.x < direita && sobreposicao(inicio.y, fim.y, topo, base) > 0;
}

function penalizarSeta(a: Segmento, b: Segmento) {
  if (a.horizontal && b.horizontal) {
    return Math.abs(a.inicio.y - b.inicio.y) < 7
      ? 45 * sobreposicao(a.inicio.x, a.fim.x, b.inicio.x, b.fim.x) : 0;
  }
  if (!a.horizontal && !b.horizontal) {
    return Math.abs(a.inicio.x - b.inicio.x) < 7
      ? 45 * sobreposicao(a.inicio.y, a.fim.y, b.inicio.y, b.fim.y) : 0;
  }
  const [h, v] = a.horizontal ? [a, b] : [b, a];
  return v.inicio.x > Math.min(h.inicio.x, h.fim.x) && v.inicio.x < Math.max(h.inicio.x, h.fim.x)
    && h.inicio.y > Math.min(v.inicio.y, v.fim.y) && h.inicio.y < Math.max(v.inicio.y, v.fim.y) ? 14 : 0;
}

function registrarPonta(pontasPorLado: Map<string, Ponta[]>, id: number, lado: number, caixa: Limites, oposta: Limites) {
  const chave = `${id}:${lado}`;
  const pontas = pontasPorLado.get(chave) ?? [];
  const ponta = { id, lado, caixa, centroOposto: centro(oposta), y: centro(caixa) };
  pontas.push(ponta);
  pontasPorLado.set(chave, pontas);
  return ponta;
}

function opcoes(inicio: Ponto, fim: Ponto, saida: number, entrada: number, corredor: number, obstaculos: Limites[]) {
  const curto = Math.abs(fim.x - inicio.x) <= corredor;
  const faixasX = [0.5, 0.27, 0.73, 0.14, 0.86];
  if (curto) {
    const largura = inicio.x === fim.x ? saida * Math.min(25, corredor) : fim.x - inicio.x;
    return faixasX.map(faixa => {
      const x = inicio.x + largura * faixa;
      return [inicio, { x, y: inicio.y }, { x, y: fim.y }, fim];
    });
  }

  const faixasY = new Set([inicio.y, fim.y, (inicio.y + fim.y) / 2, inicio.y - 12, inicio.y + 12, fim.y - 12, fim.y + 12]);
  for (const item of obstaculos) {
    faixasY.add(item.topo - 12);
    faixasY.add(item.topo + item.altura + 12);
  }
  return [...faixasY].flatMap(y => faixasX.map(faixa => {
    const espaco = Math.max(10, corredor - 16);
    const xA = inicio.x + saida * (8 + espaco * faixa);
    const xB = fim.x + entrada * (8 + espaco * (1 - faixa));
    return [inicio, { x: xA, y: inicio.y }, { x: xA, y }, { x: xB, y }, { x: xB, y: fim.y }, fim];
  }));
}

export function desenharLigacoes(relacoes: readonly Relacao[], limites: ReadonlyMap<number, Limites>, corredor: number) {
  const pontasPorLado = new Map<string, Ponta[]>();
  const conexoes = relacoes.flatMap(({ origem, destino }) => {
    const a = limites.get(origem);
    const b = limites.get(destino);
    if (!a || !b) return [];
    const mesmaColuna = Math.abs(a.esquerda - b.esquerda) < 1;
    const saida = a.esquerda <= b.esquerda ? 1 : -1;
    const entrada = mesmaColuna ? saida : -saida;
    return [{
      origem: registrarPonta(pontasPorLado, origem, saida, a, b),
      destino: registrarPonta(pontasPorLado, destino, entrada, b, a),
    }];
  });
  for (const pontas of pontasPorLado.values()) {
    pontas.sort((a, b) => a.centroOposto - b.centroOposto);
    const intervalo = Math.min(12, (pontas[0]?.caixa.altura ?? 0) / Math.max(1, pontas.length));
    pontas.forEach((ponta, i) => { ponta.y += (i - (pontas.length - 1) / 2) * intervalo; });
  }

  const usados: Segmento[] = [];
  const ponto = ({ lado, caixa, y }: Ponta): Ponto => ({ x: lado > 0 ? caixa.direita + 7 : caixa.esquerda - 7, y });
  // Trace primeiro as conexões curtas. As longas podem usar o espaço sobre cartões atenuados.
  conexoes.sort((a, b) => distancia(ponto(a.origem), ponto(a.destino)) - distancia(ponto(b.origem), ponto(b.destino)));
  return conexoes.map(({ origem, destino }) => {
    const inicio = ponto(origem);
    const fim = ponto(destino);
    const esquerda = Math.min(inicio.x, fim.x);
    const direita = Math.max(inicio.x, fim.x);
    const obstaculos = [...limites].flatMap(([id, caixa]) =>
      id !== origem.id && id !== destino.id && caixa.direita > esquerda && caixa.esquerda < direita ? [caixa] : []);
    let menorCusto = Infinity;
    let melhores: Segmento[] = [];
    for (const pontos of opcoes(inicio, fim, origem.lado, destino.lado, corredor, obstaculos)) {
      const trechos = segmentos(pontos);
      let custo = trechos.length;
      for (const trecho of trechos) {
        custo += distancia(trecho.inicio, trecho.fim);
        for (const caixa of obstaculos) if (atravessaCartao(trecho, caixa)) custo += 10_000;
        for (const existente of usados) custo += penalizarSeta(trecho, existente);
        if (custo >= menorCusto) break;
      }
      if (custo < menorCusto) {
        menorCusto = custo;
        melhores = trechos;
      }
    }
    usados.push(...melhores);
    const caminho = `M ${inicio.x} ${inicio.y}` + melhores.map(({ fim }) => ` L ${fim.x} ${fim.y}`).join('');
    return { chave: `${origem.id}-${destino.id}`, caminho, x1: inicio.x, y1: inicio.y };
  });
}

import {
  obterIdentidadeSessao,
  requisitarAutenticado,
} from '../autenticacao/sessao';

import {
  consultarDisciplinasMatriz,
  invalidarVinculosDeMatrizes,
} from '../../dados/repositorioCatalogo';

import type {
  PlanejamentoApi,
  DetalhePlanejamentoApi,
  SemestrePlanejamentoApi,
  ItemPlanejamentoApi,
  RespostaEscritaPlanejamento,
  ResultadoEscritaEditor,
  DadosCriacaoPlanejamento,
  DadosEdicaoPlanejamento,
  DadosCriacaoSemestre,
  DadosEdicaoSemestre,
  DadosCriacaoItemPlanejamento,
  DadosMovimentacaoItemPlanejamento,
  DadosReordenacaoItens,
} from './tipos';


const ROTA_PLANEJAMENTOS =
  '/me/planejamentos/';
const INCLUIR_PLANEJAMENTO = '?incluir_planejamento=1';


interface RespostaLista<T> {
  resultados: T[];
}


// Caminhos dos recursos

function rotaPlanejamento(
  idPlanejamento: number
): string {

  return `${ROTA_PLANEJAMENTOS}${idPlanejamento}/`;
}


function rotaSemestres(
  idPlanejamento: number
): string {

  return `${rotaPlanejamento(idPlanejamento)}semestres/`;
}


function rotaItens(
  idPlanejamento: number
): string {

  return `${rotaPlanejamento(idPlanejamento)}disciplinas/`;
}


// Operações de planejamentos

export async function consultarPlanejamentos(
  signal?: AbortSignal
): Promise<PlanejamentoApi[]> {

  const resposta = await requisitarAutenticado<
    RespostaLista<PlanejamentoApi>
  >(
    ROTA_PLANEJAMENTOS,
    { signal }
  );

  return resposta.resultados;
}


export function consultarPlanejamento(
  idPlanejamento: number,
  signal?: AbortSignal
): Promise<DetalhePlanejamentoApi> {

  return requisitarAutenticado<DetalhePlanejamentoApi>(
    rotaPlanejamento(idPlanejamento),
    { signal }
  );
}

export async function obterPlanejamentoAposEscrita(
  planejamento: Pick<PlanejamentoApi, 'id_planejamento' | 'id_matriz'>,
  resposta: ResultadoEscritaEditor
): Promise<DetalhePlanejamentoApi> {
  const detalhe = resposta ? resposta.planejamento_atualizado : undefined;
  if (
    detalhe?.id_planejamento === planejamento.id_planejamento &&
    detalhe.id_matriz === planejamento.id_matriz &&
    typeof detalhe.atualizado_em === 'string' &&
    Array.isArray(detalhe.semestres)
  ) {
    return detalhe;
  }

  return consultarPlanejamento(planejamento.id_planejamento);
}

export async function consultarDadosEditor(
  idPlanejamento: number,
  idMatrizDaListagem: number,
  signal: AbortSignal,
  { ignorarCache = false } = {}
) {
  const controladorCatalogo = new AbortController();
  const sinalCatalogo = AbortSignal.any([signal, controladorCatalogo.signal]);
  const detalhePendente = consultarPlanejamento(idPlanejamento, signal);
  const catalogoPendente = consultarDisciplinasMatriz(idMatrizDaListagem, sinalCatalogo, { ignorarCache })
    .then(catalogo => ({ catalogo }), (erro: unknown) => ({ erro }));

  try {
    const planejamento = await detalhePendente;
    signal.throwIfAborted();

    if (planejamento.id_matriz !== idMatrizDaListagem) {
      controladorCatalogo.abort();
      const catalogo = await consultarDisciplinasMatriz(planejamento.id_matriz, signal, { ignorarCache });
      signal.throwIfAborted();
      return { planejamento, catalogo };
    }

    const resposta = await catalogoPendente;
    signal.throwIfAborted();
    if ('erro' in resposta) {
      throw resposta.erro;
    }
    return { planejamento, catalogo: resposta.catalogo };
  } finally {
    controladorCatalogo.abort();
  }
}


export function criarPlanejamento(
  dados: DadosCriacaoPlanejamento
): Promise<PlanejamentoApi> {

  return requisitarAutenticado<PlanejamentoApi>(
    ROTA_PLANEJAMENTOS,
    {
      metodo: 'POST',
      dados,
    }
  );
}


export function editarPlanejamento(
  idPlanejamento: number,
  dados: DadosEdicaoPlanejamento
): Promise<PlanejamentoApi> {

  return requisitarAutenticado<PlanejamentoApi>(
    rotaPlanejamento(idPlanejamento),
    {
      metodo: 'PATCH',
      dados,
    }
  );
}


export async function excluirPlanejamento(
  idPlanejamento: number
): Promise<void> {

  const identidade = obterIdentidadeSessao();
  try {
    await requisitarAutenticado<void>(rotaPlanejamento(idPlanejamento), { metodo: 'DELETE' });
  } finally {
    // Uma resposta perdida também pode ter removido o último vínculo com uma matriz arquivada.
    if (identidade !== null && identidade === obterIdentidadeSessao()) {
      invalidarVinculosDeMatrizes();
    }
  }
}


// Operações de semestres

export function criarSemestre(
  idPlanejamento: number,
  dados: DadosCriacaoSemestre
): Promise<RespostaEscritaPlanejamento<SemestrePlanejamentoApi>> {

  return requisitarAutenticado<RespostaEscritaPlanejamento<SemestrePlanejamentoApi>>(
    `${rotaSemestres(idPlanejamento)}${INCLUIR_PLANEJAMENTO}`,
    {
      metodo: 'POST',
      dados,
    }
  );
}


export function editarSemestre(
  idPlanejamento: number,
  idSemestre: number,
  dados: DadosEdicaoSemestre
): Promise<SemestrePlanejamentoApi> {

  return requisitarAutenticado<SemestrePlanejamentoApi>(
    `${rotaSemestres(idPlanejamento)}${idSemestre}/`,
    {
      metodo: 'PATCH',
      dados,
    }
  );
}


export function excluirSemestre(
  idPlanejamento: number,
  idSemestre: number
): Promise<void> {

  return requisitarAutenticado<void>(
    `${rotaSemestres(idPlanejamento)}${idSemestre}/`,
    {
      metodo: 'DELETE',
    }
  );
}


// Operações de disciplinas

export async function consultarItensPlanejamento(
  idPlanejamento: number,
  signal?: AbortSignal
): Promise<ItemPlanejamentoApi[]> {

  const resposta = await requisitarAutenticado<
    RespostaLista<ItemPlanejamentoApi>
  >(
    rotaItens(idPlanejamento),
    { signal }
  );

  return resposta.resultados;
}


export function adicionarItemPlanejamento(
  idPlanejamento: number,
  dados: DadosCriacaoItemPlanejamento
): Promise<RespostaEscritaPlanejamento<ItemPlanejamentoApi>> {

  return requisitarAutenticado<RespostaEscritaPlanejamento<ItemPlanejamentoApi>>(
    `${rotaItens(idPlanejamento)}${INCLUIR_PLANEJAMENTO}`,
    {
      metodo: 'POST',
      dados,
    }
  );
}


export function movimentarItemPlanejamento(
  idPlanejamento: number,
  idItemPlanejamento: number,
  dados: DadosMovimentacaoItemPlanejamento
): Promise<ItemPlanejamentoApi> {

  return requisitarAutenticado<ItemPlanejamentoApi>(
    `${rotaItens(idPlanejamento)}${idItemPlanejamento}/`,
    {
      metodo: 'PATCH',
      dados,
    }
  );
}


export function excluirItemPlanejamento(
  idPlanejamento: number,
  idItemPlanejamento: number
): Promise<void> {

  return requisitarAutenticado<void>(
    `${rotaItens(idPlanejamento)}${idItemPlanejamento}/`,
    {
      metodo: 'DELETE',
    }
  );
}


export function reordenarItensSemestre(
  idPlanejamento: number,
  idSemestre: number,
  dados: DadosReordenacaoItens
): Promise<RespostaEscritaPlanejamento<SemestrePlanejamentoApi>> {

  return requisitarAutenticado<RespostaEscritaPlanejamento<SemestrePlanejamentoApi>>(
    `${rotaSemestres(idPlanejamento)}${idSemestre}/ordenacao/${INCLUIR_PLANEJAMENTO}`,
    {
      metodo: 'PUT',
      dados,
    }
  );
}

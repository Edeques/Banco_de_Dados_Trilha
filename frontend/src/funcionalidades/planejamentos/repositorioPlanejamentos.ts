import {
  observarSessao,
  obterContextoAcademico,
  obterEstadoSessao,
  obterIdentidadeSessao,
  requisitarAutenticado,
} from '../autenticacao/sessao';
import { ErroApi, type OpcoesApi } from '../../infraestrutura/api';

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

function obterContextoPlanejamentos() {
  return obterContextoAcademico() ?? obterIdentidadeSessao();
}

let contextoPlanejamentos = obterContextoPlanejamentos();
let controladorPlanejamentos = new AbortController();

observarSessao(() => {
  const contexto = obterContextoPlanejamentos();
  if (contexto === contextoPlanejamentos) return;
  const anterior = controladorPlanejamentos;
  contextoPlanejamentos = contexto;
  controladorPlanejamentos = new AbortController();
  anterior.abort();
});

function sinalDosPlanejamentos(signal?: AbortSignal) {
  const vinculo = controladorPlanejamentos.signal;
  return signal ? AbortSignal.any([signal, vinculo]) : vinculo;
}

function obterMatrizAtiva() {
  const sessao = obterEstadoSessao();
  return sessao.situacao === 'autenticado' && sessao.perfil.papel === 'ALUNO'
    ? sessao.perfil.id_matriz_ativa
    : null;
}

function exigirMatrizAtiva(idMatriz: number) {
  const ativa = obterMatrizAtiva();
  if (ativa !== null && idMatriz !== ativa) {
    throw new ErroApi(404, { detail: 'O planejamento não pertence à matriz ativa.' });
  }
}

async function requisitarPlanejamentos<T>(rota: string, opcoes: Omit<OpcoesApi, 'token'> = {}) {
  const signal = sinalDosPlanejamentos(opcoes.signal);
  signal.throwIfAborted();
  try {
    return await requisitarAutenticado<T>(rota, { ...opcoes, signal });
  } finally {
    signal.throwIfAborted();
  }
}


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

  const resposta = await requisitarPlanejamentos<
    RespostaLista<PlanejamentoApi>
  >(
    ROTA_PLANEJAMENTOS,
    { signal }
  );

  const matrizAtiva = obterMatrizAtiva();
  return matrizAtiva === null
    ? resposta.resultados
    : resposta.resultados.filter(plano => plano.id_matriz === matrizAtiva);
}


export async function consultarPlanejamento(
  idPlanejamento: number,
  signal?: AbortSignal
): Promise<DetalhePlanejamentoApi> {

  const detalhe = await requisitarPlanejamentos<DetalhePlanejamentoApi>(
    rotaPlanejamento(idPlanejamento),
    { signal }
  );
  exigirMatrizAtiva(detalhe.id_matriz);
  return detalhe;
}

export async function obterPlanejamentoAposEscrita(
  planejamento: Pick<PlanejamentoApi, 'id_planejamento' | 'id_matriz'>,
  resposta: ResultadoEscritaEditor
): Promise<DetalhePlanejamentoApi> {
  exigirMatrizAtiva(planejamento.id_matriz);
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
  sinalDaTela: AbortSignal,
  { ignorarCache = false } = {}
) {
  const signal = sinalDosPlanejamentos(sinalDaTela);
  const idMatrizCatalogo = obterMatrizAtiva() ?? idMatrizDaListagem;
  const controladorCatalogo = new AbortController();
  const sinalCatalogo = AbortSignal.any([signal, controladorCatalogo.signal]);
  const detalhePendente = consultarPlanejamento(idPlanejamento, signal);
  const catalogoPendente = consultarDisciplinasMatriz(idMatrizCatalogo, sinalCatalogo, { ignorarCache })
    .then(catalogo => ({ catalogo }), (erro: unknown) => ({ erro }));

  try {
    const planejamento = await detalhePendente;
    signal.throwIfAborted();

    if (planejamento.id_matriz !== idMatrizCatalogo) {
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

  return requisitarPlanejamentos<PlanejamentoApi>(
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

  return requisitarPlanejamentos<PlanejamentoApi>(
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

  const contexto = obterContextoPlanejamentos();
  try {
    await requisitarPlanejamentos<void>(rotaPlanejamento(idPlanejamento), { metodo: 'DELETE' });
  } finally {
    // Uma resposta perdida também pode ter removido o último vínculo com uma matriz arquivada.
    if (contexto !== null && contexto === obterContextoPlanejamentos()) {
      invalidarVinculosDeMatrizes();
    }
  }
}


// Operações de semestres

export function criarSemestre(
  idPlanejamento: number,
  dados: DadosCriacaoSemestre
): Promise<RespostaEscritaPlanejamento<SemestrePlanejamentoApi>> {

  return requisitarPlanejamentos<RespostaEscritaPlanejamento<SemestrePlanejamentoApi>>(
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

  return requisitarPlanejamentos<SemestrePlanejamentoApi>(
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
): Promise<ResultadoEscritaEditor> {

  return requisitarPlanejamentos<ResultadoEscritaEditor>(
    `${rotaSemestres(idPlanejamento)}${idSemestre}/${INCLUIR_PLANEJAMENTO}`,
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

  const resposta = await requisitarPlanejamentos<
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

  return requisitarPlanejamentos<RespostaEscritaPlanejamento<ItemPlanejamentoApi>>(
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
): Promise<RespostaEscritaPlanejamento<ItemPlanejamentoApi>> {

  return requisitarPlanejamentos<RespostaEscritaPlanejamento<ItemPlanejamentoApi>>(
    `${rotaItens(idPlanejamento)}${idItemPlanejamento}/${INCLUIR_PLANEJAMENTO}`,
    {
      metodo: 'PATCH',
      dados,
    }
  );
}


export function excluirItemPlanejamento(
  idPlanejamento: number,
  idItemPlanejamento: number
): Promise<ResultadoEscritaEditor> {

  return requisitarPlanejamentos<ResultadoEscritaEditor>(
    `${rotaItens(idPlanejamento)}${idItemPlanejamento}/${INCLUIR_PLANEJAMENTO}`,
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

  return requisitarPlanejamentos<RespostaEscritaPlanejamento<SemestrePlanejamentoApi>>(
    `${rotaSemestres(idPlanejamento)}${idSemestre}/ordenacao/${INCLUIR_PLANEJAMENTO}`,
    {
      metodo: 'PUT',
      dados,
    }
  );
}

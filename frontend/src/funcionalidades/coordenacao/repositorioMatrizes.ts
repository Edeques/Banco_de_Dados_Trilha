import {
  invalidarGestaoDeMatrizes,
  type MatrizApi,
  type MatrizDisciplinaApi,
} from '../../dados/repositorioCatalogo';
import { ErroApi, resultadoIncerto, type OpcoesApi } from '../../infraestrutura/api';
import { requisitarAutenticado } from '../autenticacao/sessao';

export type DadosMatriz = Pick<MatrizApi, 'titulo' | 'ano' | 'qtd_optativas_necessarias'>;
export interface ModeloCriacaoMatriz {
  id_matriz_origem: number;
  ids_itens_origem: number[];
  revisao_curriculo: string;
}
export type DadosCriacaoMatriz = DadosMatriz | (DadosMatriz & ModeloCriacaoMatriz);
export type TipoDisciplina = 'OBRIGATORIA' | 'OPTATIVA';

export interface DadosDisciplina {
  codigo?: string;
  id_disciplina_reaproveitada?: number;
  nome?: string;
  ementa?: string;
  semestre: number;
  tipo: TipoDisciplina;
  creditos: number;
  horas: number;
  min_creditos: number;
  pre_requisitos: number[];
}

export interface DisciplinaCatalogo {
  id_disciplina: number;
  codigo: string;
  nome: string;
  ementa: string | null;
}

export interface DisciplinaMatriz extends MatrizDisciplinaApi {
  ementa: string | null;
  min_creditos: number;
  pre_requisitos: number[];
  campos_gerais_bloqueados: boolean;
  motivo_exclusao: string | null;
}

export interface ResumoMatriz extends MatrizApi {
  qtd_disciplinas: number;
  qtd_alunos: number;
  vinculos: Record<'alunos' | 'planejamentos' | 'progresso' | 'ofertas', boolean>;
  acoes: Record<'editar' | 'tornar_vigente' | 'excluir' | 'arquivar', string | null>;
}

export interface DetalheMatriz extends ResumoMatriz {
  disciplinas: DisciplinaMatriz[];
}

export interface MatrizModelo extends DetalheMatriz {
  revisao_curriculo: string;
  motivo_copia: string | null;
}

const BASE = '/matrizes/gestao/';

export async function listarMatrizes(signal: AbortSignal) {
  const resposta = await requisitarAutenticado<{ resultados: ResumoMatriz[] }>(BASE, { signal });
  return resposta.resultados;
}

export function detalharMatriz(id: number, signal: AbortSignal) {
  return requisitarAutenticado<DetalheMatriz>(`${BASE}${id}/`, { signal });
}

export async function consultarModeloMatriz(idCurso: number, id: number, signal: AbortSignal) {
  const matriz = await requisitarAutenticado<MatrizModelo>(`${BASE}${id}/?modelo=1`, { signal });
  if (matriz?.id_matriz !== id || matriz.id_curso !== idCurso
    || typeof matriz.revisao_curriculo !== 'string' || !/^[0-9a-f]{64}$/.test(matriz.revisao_curriculo)
    || !Array.isArray(matriz.disciplinas) || (matriz.motivo_copia !== null && typeof matriz.motivo_copia !== 'string')) {
    throw new Error('O servidor retornou um modelo de matriz inválido.');
  }
  return matriz;
}

export async function consultarCodigo(codigo: string, signal: AbortSignal) {
  const consulta = new URLSearchParams({ codigo });
  const resposta = await requisitarAutenticado<{ disciplina: DisciplinaCatalogo | null }>(
    `${BASE}catalogo/?${consulta}`, { signal },
  );
  return resposta.disciplina;
}

export { mensagemApi as mensagemMatrizes, resultadoIncerto } from '../../infraestrutura/api';

async function gravar<T>(
  idCurso: number, rota: string, opcoes: OpcoesApi, idMatriz: number | undefined,
  confirmar: (resposta: unknown) => resposta is T,
): Promise<T> {
  try {
    const resposta = await requisitarAutenticado<unknown>(rota, opcoes);
    if (!confirmar(resposta)) throw new Error('Resposta inesperada após gravação.');
    invalidarGestaoDeMatrizes(idCurso, idMatriz);
    return resposta;
  } catch (erro) {
    if (resultadoIncerto(erro) || (erro instanceof ErroApi && [404, 409].includes(erro.status))) {
      invalidarGestaoDeMatrizes(idCurso, idMatriz);
    }
    throw erro;
  }
}

function gravarDetalhe(idCurso: number, rota: string, opcoes: OpcoesApi, idMatriz?: number) {
  return gravar(idCurso, rota, opcoes, idMatriz, (resposta): resposta is DetalheMatriz => {
    if (!resposta || typeof resposta !== 'object') return false;
    const matriz = resposta as Partial<DetalheMatriz>;
    return Number.isInteger(matriz.id_matriz) && matriz.id_curso === idCurso
      && (idMatriz === undefined || matriz.id_matriz === idMatriz)
      && ['RASCUNHO', 'VIGENTE', 'ARQUIVADA'].some(status => status === matriz.status)
      && Array.isArray(matriz.disciplinas) && !!matriz.acoes;
  });
}

export function salvarMatriz(idCurso: number, dados: DadosCriacaoMatriz, id?: number) {
  return gravarDetalhe(
    idCurso, id === undefined ? BASE : `${BASE}${id}/`,
    { metodo: id === undefined ? 'POST' : 'PATCH', dados }, id,
  );
}

export function alterarSituacao(idCurso: number, id: number, acao: 'vigencia' | 'arquivamento') {
  return gravarDetalhe(idCurso, `${BASE}${id}/${acao}/`, { metodo: 'POST' }, id);
}

export function excluirMatriz(idCurso: number, id: number) {
  return gravar(idCurso, `${BASE}${id}/`, { metodo: 'DELETE' }, id,
    (resposta): resposta is undefined => resposta === undefined);
}

export function salvarDisciplina(idCurso: number, id: number, dados: DadosDisciplina, idItem?: number) {
  const rota = `${BASE}${id}/disciplinas/`;
  return gravarDetalhe(
    idCurso, idItem === undefined ? rota : `${rota}${idItem}/`,
    { metodo: idItem === undefined ? 'POST' : 'PATCH', dados }, id,
  );
}

export function excluirDisciplina(idCurso: number, id: number, idItem: number) {
  return gravarDetalhe(
    idCurso, `${BASE}${id}/disciplinas/${idItem}/`, { metodo: 'DELETE' }, id,
  );
}

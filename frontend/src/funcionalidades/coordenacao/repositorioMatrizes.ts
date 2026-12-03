import {
  invalidarGestaoDeMatrizes,
  type MatrizApi,
  type MatrizDisciplinaApi,
} from '../../dados/repositorioCatalogo';
import { ErroApi, type OpcoesApi } from '../../infraestrutura/api';
import { requisitarAutenticado } from '../autenticacao/sessao';

export type DadosMatriz = Pick<MatrizApi, 'titulo' | 'ano' | 'qtd_optativas_necessarias'>;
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

const BASE = '/matrizes/gestao/';

export async function listarMatrizes(signal: AbortSignal) {
  const resposta = await requisitarAutenticado<{ resultados: ResumoMatriz[] }>(BASE, { signal });
  return resposta.resultados;
}

export function detalharMatriz(id: number, signal: AbortSignal) {
  return requisitarAutenticado<DetalheMatriz>(`${BASE}${id}/`, { signal });
}

export async function consultarCodigo(codigo: string, signal: AbortSignal) {
  const consulta = new URLSearchParams({ codigo });
  const resposta = await requisitarAutenticado<{ disciplina: DisciplinaCatalogo | null }>(
    `${BASE}catalogo/?${consulta}`, { signal },
  );
  return resposta.disciplina;
}

export function resultadoIncerto(erro: unknown): boolean {
  return !(erro instanceof ErroApi) || erro.status === 408 || erro.status >= 500;
}

export function mensagemMatrizes(erro: unknown, padrao: string): string {
  if (erro instanceof ErroApi && erro.corpo && typeof erro.corpo === 'object' && !resultadoIncerto(erro)) {
    for (const valor of Object.values(erro.corpo)) {
      if (typeof valor === 'string') return valor;
      if (Array.isArray(valor) && typeof valor[0] === 'string') return valor[0];
    }
  }
  return padrao;
}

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

export function salvarMatriz(idCurso: number, dados: DadosMatriz, id?: number) {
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

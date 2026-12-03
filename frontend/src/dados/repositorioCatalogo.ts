import { consultarApi } from '../infraestrutura/api';
import { CacheConsultas } from '../infraestrutura/cacheConsultas';
import type { SituacaoMatriz } from '../funcionalidades/curriculo/situacoesMatriz';

import {
  observarSessao,
  obterContextoAcademico,
  obterIdentidadeSessao,
  requisitarAutenticado,
} from '../funcionalidades/autenticacao/sessao';


export interface CursoApi {
  id_curso: number;
  codigo: string;
  nome: string;
}


export interface MatrizApi {
  id_matriz: number;
  id_curso: number;
  titulo: string;
  ano: number;
  qtd_optativas_necessarias: number;
  status: SituacaoMatriz;
}


export interface MatrizDisciplinaApi {
  id_item_matriz: number;
  id_matriz: number;
  id_disciplina: number;
  codigo: string;
  nome: string;
  semestre: number;
  creditos: number;
  tipo: string;
  horas: number;
}


interface RespostaLista<T> {
  resultados: T[];
}

const cursosPublicos = new CacheConsultas<CursoApi[]>();
const matrizesPublicas = new CacheConsultas<MatrizApi[]>();
const matrizesPrivadas = new CacheConsultas<MatrizApi[]>();
const catalogosPrivados = new CacheConsultas<MatrizDisciplinaApi[]>();

let identidadeCache = obterContextoAcademico() ?? obterIdentidadeSessao();

observarSessao(() => {
  const identidade = obterContextoAcademico() ?? obterIdentidadeSessao();
  if (identidade !== identidadeCache) {
    identidadeCache = identidade;
    invalidarVinculosDeMatrizes();
  }
});

export function invalidarVinculosDeMatrizes(): void {
  matrizesPrivadas.invalidar();
  catalogosPrivados.invalidar();
}

export function invalidarGestaoDeMatrizes(idCurso: number, idMatriz?: number): void {
  matrizesPublicas.invalidar(rotaMatrizes(idCurso));
  if (obterIdentidadeSessao() !== null) {
    matrizesPrivadas.invalidar(chavePrivada(idCurso));
    if (idMatriz !== undefined) catalogosPrivados.invalidar(chavePrivada(idMatriz));
  }
}

function rotaMatrizes(idCurso: number): string {
  return `/matrizes/?id_curso=${idCurso}`;
}

function chavePrivada(idRecurso: number): string {
  const identidade = obterContextoAcademico() ?? obterIdentidadeSessao();
  if (identidade === null) {
    throw new Error('É necessário estar autenticado.');
  }
  return `${identidade}:${idRecurso}`;
}


export async function consultarCursos(
  signal?: AbortSignal
): Promise<CursoApi[]> {

  return cursosPublicos.consultar('/cursos/', async sinal => {
    const resposta = await consultarApi<RespostaLista<CursoApi>>('/cursos/', sinal);
    return resposta.resultados;
  }, signal);
}


export async function consultarMatrizesVigentes(
  idCurso: number,
  signal?: AbortSignal
): Promise<MatrizApi[]> {

  const rota = rotaMatrizes(idCurso);
  return matrizesPublicas.consultar(rota, async sinal => {
    const resposta = await consultarApi<RespostaLista<MatrizApi>>(rota, sinal);
    return resposta.resultados.filter(
      matriz => matriz.id_curso === idCurso && matriz.status === 'VIGENTE'
    );
  }, signal);
}




export async function consultarMatrizesDoUsuario(
  idCurso: number,
  signal?: AbortSignal
): Promise<MatrizApi[]> {

  return matrizesPrivadas.consultar(chavePrivada(idCurso), async sinal => {
    const resposta = await requisitarAutenticado<RespostaLista<MatrizApi>>(
      rotaMatrizes(idCurso), { signal: sinal }
    );
    return resposta.resultados;
  }, signal);
}



export async function consultarDisciplinasMatriz(
  idMatriz: number,
  signal?: AbortSignal,
  { ignorarCache = false } = {}
): Promise<MatrizDisciplinaApi[]> {

  async function carregar(sinal?: AbortSignal) {
    const resposta = await requisitarAutenticado<RespostaLista<MatrizDisciplinaApi>>(
      `/matrizes/${idMatriz}/disciplinas/`, { signal: sinal }
    );
    return resposta.resultados;
  }

  return ignorarCache ? carregar(signal) : catalogosPrivados.consultar(chavePrivada(idMatriz), carregar, signal);
}

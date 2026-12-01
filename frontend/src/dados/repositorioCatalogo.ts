import { consultarApi } from '../infraestrutura/api';

import {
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
  versao: number;
  qtd_optativas_necessarias: number;
  status: 'RASCUNHO' | 'VIGENTE' | 'ARQUIVADA';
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


export async function consultarCursos(
  signal?: AbortSignal
): Promise<CursoApi[]> {

  const resposta = await consultarApi<RespostaLista<CursoApi>>(
    '/cursos/',
    signal
  );

  return resposta.resultados;
}


export async function consultarMatrizesVigentes(
  idCurso: number,
  signal?: AbortSignal
): Promise<MatrizApi[]> {

  const resposta = await consultarApi<RespostaLista<MatrizApi>>(
    `/matrizes/?id_curso=${idCurso}`,
    signal
  );

  return resposta.resultados.filter(
    matriz =>
      matriz.id_curso === idCurso &&
      matriz.status === 'VIGENTE'
  );
}




export async function consultarMatrizesDoUsuario(
  idCurso: number,
  signal?: AbortSignal
): Promise<MatrizApi[]> {

  const resposta = await requisitarAutenticado<
    RespostaLista<MatrizApi>
  >(
    `/matrizes/?id_curso=${idCurso}`,
    { signal }
  );

  return resposta.resultados;
}



export async function consultarDisciplinasMatriz(
  idMatriz: number,
  signal?: AbortSignal
): Promise<MatrizDisciplinaApi[]> {

  const resposta = await requisitarAutenticado<
    RespostaLista<MatrizDisciplinaApi>
  >(
    `/matrizes/${idMatriz}/disciplinas/`,
    { signal }
  );

  return resposta.resultados;
}
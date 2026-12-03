const BASE_API = '/api/v1';


export interface OpcoesApi {
  metodo?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  dados?: unknown;
  token?: string;
  signal?: AbortSignal;
}


export class ErroApi extends Error {

  readonly status: number;
  readonly corpo: unknown;

  constructor(status: number, corpo: unknown) {
    super(`A requisição retornou HTTP ${status}.`);

    this.name = 'ErroApi';
    this.status = status;
    this.corpo = corpo;
  }
}


export function resultadoIncerto(erro: unknown): boolean {
  return !(erro instanceof ErroApi) || erro.status === 408 || erro.status >= 500;
}


export function mensagemApi(erro: unknown, padrao: string): string {
  if (erro instanceof ErroApi && erro.corpo && typeof erro.corpo === 'object' && !resultadoIncerto(erro)) {
    for (const valor of Object.values(erro.corpo)) {
      if (typeof valor === 'string') return valor;
      if (Array.isArray(valor) && typeof valor[0] === 'string') return valor[0];
    }
  }
  return padrao;
}


export async function requisitarApi<T>(
  caminho: string,
  opcoes: OpcoesApi = {}
): Promise<T> {

  const cabecalhos = new Headers({
    Accept: 'application/json',
  });

  if (opcoes.dados !== undefined) {
    cabecalhos.set(
      'Content-Type',
      'application/json'
    );
  }

  if (opcoes.token) {
    cabecalhos.set(
      'Authorization',
      `Bearer ${opcoes.token}`
    );
  }

  const resposta = await fetch(
    `${BASE_API}${caminho}`,
    {
      method: opcoes.metodo ?? 'GET',

      headers: cabecalhos,

      body: opcoes.dados === undefined
        ? undefined
        : JSON.stringify(opcoes.dados),

      signal: opcoes.signal,
    }
  );

  if (resposta.status === 204) {
    return undefined as T;
  }

  let corpo: unknown;

  try {
    corpo = await resposta.json();

  } catch (erro) {
    opcoes.signal?.throwIfAborted();

    if (resposta.ok) {
      throw new Error(
        'A API retornou uma resposta inválida.',
        { cause: erro }
      );
    }
  }

  if (!resposta.ok) {
    throw new ErroApi(
      resposta.status,
      corpo
    );
  }

  return corpo as T;
}


export async function consultarApi<T>(
  caminho: string,
  signal?: AbortSignal
): Promise<T> {

  return requisitarApi<T>(
    caminho,
    { signal }
  );
}

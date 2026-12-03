import {
  ErroApi,
  requisitarApi,
  type OpcoesApi,
} from '../../infraestrutura/api';

import {
  realizarLogin,
  renovarToken,
  consultarPerfil,
} from './repositorioAutenticacao';

import type {
  DadosLogin,
  PerfilAluno,
  PerfilUsuario,
} from './tipos';


const CHAVE_REFRESH = 'trilha.refresh';


export type EstadoSessao =
  | { situacao: 'verificando' }
  | { situacao: 'anonimo'; mensagem?: string }
  | { situacao: 'autenticado'; perfil: PerfilUsuario }
  | { situacao: 'erro'; mensagem: string };


let estado: EstadoSessao = {
  situacao: 'verificando',
};

let tokenAcesso: string | null = null;

let geracao = 0;
let revisaoMatriz = 0;

let restauracao: Promise<void> | null = null;

let renovacao: {
  geracao: number;
  promessa: Promise<string>;
} | null = null;


const ouvintes = new Set<() => void>();


// Estado compartilhado da sessão

export function obterEstadoSessao(): EstadoSessao {
  return estado;
}

export function obterIdentidadeSessao(): string | null {
  return estado.situacao === 'autenticado'
    ? `${geracao}:${estado.perfil.id_usuario}`
    : null;
}


export function obterContextoAcademico(): string | null {
  if (estado.situacao !== 'autenticado' || estado.perfil.papel !== 'ALUNO') return null;
  return `${obterIdentidadeSessao()}:${estado.perfil.id_matriz_ativa}:${revisaoMatriz}`;
}


export function confirmarPerfilAluno(contexto: string, perfil: PerfilAluno): void {
  if (
    contexto !== obterContextoAcademico() ||
    estado.situacao !== 'autenticado' ||
    estado.perfil.papel !== 'ALUNO'
  ) {
    throw new DOMException('O vínculo acadêmico foi alterado.', 'AbortError');
  }
  if (
    perfil.papel !== 'ALUNO' ||
    perfil.id_usuario !== estado.perfil.id_usuario ||
    perfil.id_curso !== estado.perfil.id_curso ||
    !Number.isSafeInteger(perfil.id_matriz_ativa) || perfil.id_matriz_ativa < 1
  ) {
    throw new Error('O servidor retornou um perfil incompatível com a sessão.');
  }
  if (perfil.id_matriz_ativa !== estado.perfil.id_matriz_ativa) revisaoMatriz++;
  atualizarEstado({ situacao: 'autenticado', perfil });
}


export function observarSessao(
  ouvinte: () => void
): () => void {

  ouvintes.add(ouvinte);

  return () => {
    ouvintes.delete(ouvinte);
  };
}


function atualizarEstado(
  novoEstado: EstadoSessao
): void {

  estado = novoEstado;

  ouvintes.forEach(ouvinte => ouvinte());
}


// Proteção contra respostas de sessões anteriores

function confirmarGeracao(
  geracaoEsperada: number
): void {

  if (geracaoEsperada !== geracao) {
    throw new DOMException(
      'A sessão foi alterada.',
      'AbortError'
    );
  }
}


// Encerramento da sessão

export function sair(): void {

  geracao++;

  tokenAcesso = null;
  renovacao = null;
  restauracao = null;

  try {
    sessionStorage.removeItem(CHAVE_REFRESH);

    atualizarEstado({
      situacao: 'anonimo',
    });

  } catch {
    atualizarEstado({
      situacao: 'anonimo',

      mensagem:
        'Não foi possível encerrar a sessão por completo. Feche esta aba.',
    });
  }
}


// Login

export async function entrar(
  dados: DadosLogin
): Promise<void> {

  if (estado.situacao !== 'anonimo') {
    throw new Error(
      'Não é possível iniciar outra sessão neste momento.'
    );
  }

  const geracaoAtual = ++geracao;

  const resposta = await realizarLogin(dados);

  confirmarGeracao(geracaoAtual);

  sessionStorage.setItem(
    CHAVE_REFRESH,
    resposta.refresh
  );

  tokenAcesso = resposta.access;

  atualizarEstado({
    situacao: 'autenticado',
    perfil: resposta.perfil,
  });
}


// Renovação de access token

async function executarRenovacao(
  geracaoAtual: number
): Promise<string> {

  try {
    const refresh = sessionStorage.getItem(
      CHAVE_REFRESH
    );

    if (!refresh) {
      sair();

      throw new Error(
        'A sessão foi encerrada.'
      );
    }

    const resposta = await renovarToken(
      refresh
    );

    confirmarGeracao(geracaoAtual);

    tokenAcesso = resposta.access;

    return resposta.access;

  } catch (erro) {

    if (
      geracaoAtual === geracao &&
      erro instanceof ErroApi &&
      [401, 403].includes(erro.status)
    ) {
      sair();
    }

    throw erro;
  }
}


async function renovarAcesso(): Promise<string> {

  const geracaoAtual = geracao;

  if (
    renovacao &&
    renovacao.geracao === geracaoAtual
  ) {
    return renovacao.promessa;
  }

  const promessa = executarRenovacao(
    geracaoAtual
  );

  renovacao = {
    geracao: geracaoAtual,
    promessa,
  };

  try {
    return await promessa;

  } finally {
    if (renovacao?.promessa === promessa) {
      renovacao = null;
    }
  }
}


// Renovação explícita

export async function renovarSessao(): Promise<void> {

  if (estado.situacao !== 'autenticado') {
    throw new Error(
      'Não existe uma sessão autenticada.'
    );
  }

  await renovarAcesso();
}


// Recuperação da sessão ao abrir a aplicação

export function restaurarSessao(): Promise<void> {

  if (restauracao) {
    return restauracao;
  }

  if (
    estado.situacao === 'autenticado' ||
    estado.situacao === 'anonimo'
  ) {
    return Promise.resolve();
  }

  const geracaoAtual = geracao;

  atualizarEstado({
    situacao: 'verificando',
  });

  const tarefa = (async () => {

    try {
      const refresh = sessionStorage.getItem(
        CHAVE_REFRESH
      );

      if (!refresh) {
        confirmarGeracao(geracaoAtual);

        atualizarEstado({
          situacao: 'anonimo',
        });

        return;
      }

      const access = await renovarAcesso();

      confirmarGeracao(geracaoAtual);

      const perfil = await consultarPerfil(
        access
      );

      confirmarGeracao(geracaoAtual);

      atualizarEstado({
        situacao: 'autenticado',
        perfil,
      });

    } catch (erro) {

      if (geracaoAtual !== geracao) {
        return;
      }

      if (
        erro instanceof ErroApi &&
        [401, 403].includes(erro.status)
      ) {
        sair();

        return;
      }

      tokenAcesso = null;

      atualizarEstado({
        situacao: 'erro',

        mensagem:
          'Não foi possível verificar sua sessão. Tente novamente ou encerre a sessão.',
      });
    }
  })();

  restauracao = tarefa;

  void tarefa.then(() => {
    if (restauracao === tarefa) {
      restauracao = null;
    }
  });

  return tarefa;
}


// Requisições autenticadas

export async function requisitarAutenticado<T>(
  caminho: string,
  opcoes: Omit<OpcoesApi, 'token'> = {}
): Promise<T> {

  const tokenInicial = tokenAcesso;

  if (
    estado.situacao !== 'autenticado' ||
    !tokenInicial
  ) {
    throw new Error(
      'É necessário estar autenticado.'
    );
  }

  const geracaoAtual = geracao;

  try {
    const resposta = await requisitarApi<T>(
      caminho,
      {
        ...opcoes,
        token: tokenInicial,
      }
    );

    confirmarGeracao(geracaoAtual);

    return resposta;

  } catch (erro) {

    confirmarGeracao(geracaoAtual);

    if (
      !(erro instanceof ErroApi) ||
      erro.status !== 401
    ) {
      throw erro;
    }
  }

  opcoes.signal?.throwIfAborted();

  const novoToken =
    tokenAcesso && tokenAcesso !== tokenInicial
      ? tokenAcesso
      : await renovarAcesso();

  confirmarGeracao(geracaoAtual);

  opcoes.signal?.throwIfAborted();

  try {
    const resposta = await requisitarApi<T>(
      caminho,
      {
        ...opcoes,
        token: novoToken,
      }
    );

    confirmarGeracao(geracaoAtual);

    return resposta;

  } catch (erro) {

    if (
      geracaoAtual === geracao &&
      tokenAcesso === novoToken &&
      erro instanceof ErroApi &&
      erro.status === 401
    ) {
      sair();
    }

    throw erro;
  }
}

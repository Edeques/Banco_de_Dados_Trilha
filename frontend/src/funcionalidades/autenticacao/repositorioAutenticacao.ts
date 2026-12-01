import {
  requisitarApi,
} from '../../infraestrutura/api';

import type {
  DadosLogin,
  DadosCadastroAluno,
  PerfilAluno,
  PerfilUsuario,
  RespostaLogin,
  RespostaRenovacao,
} from './tipos';


export function realizarLogin(
  dados: DadosLogin
): Promise<RespostaLogin> {

  return requisitarApi<RespostaLogin>(
    '/auth/login/',
    {
      metodo: 'POST',
      dados,
    }
  );
}


export function renovarToken(
  refresh: string
): Promise<RespostaRenovacao> {

  return requisitarApi<RespostaRenovacao>(
    '/auth/refresh/',
    {
      metodo: 'POST',

      dados: {
        refresh,
      },
    }
  );
}


export function consultarPerfil(
  access: string
): Promise<PerfilUsuario> {

  return requisitarApi<PerfilUsuario>(
    '/me/',
    {
      token: access,
    }
  );
}



export function cadastrarAluno(
  dados: DadosCadastroAluno
): Promise<PerfilAluno> {

  return requisitarApi<PerfilAluno>(
    '/auth/cadastro/',
    {
      metodo: 'POST',
      dados,
    }
  );
}
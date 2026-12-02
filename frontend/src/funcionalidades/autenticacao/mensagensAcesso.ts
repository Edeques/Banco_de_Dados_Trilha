import { ErroApi } from '../../infraestrutura/api';

const mensagemConexaoLogin = 'Não foi possível entrar. Verifique a conexão e tente novamente.';
const mensagemIndisponivelLogin = 'Não foi possível entrar. O servidor está indisponível. Tente mais tarde.';
const mensagemCadastroIncerto = 'Não foi possível confirmar o cadastro. Quando a conexão voltar, tente entrar antes de cadastrar novamente.';

export function obterMensagemErroAcesso(
  erro: unknown
): string {

  if (erro instanceof ErroApi) {

    if (erro.status >= 500) return mensagemIndisponivelLogin;

    switch (erro.status) {

      case 400:
        return 'Confira o e-mail e a senha e tente novamente.';

      case 401:
        return 'E-mail ou senha incorretos. Confira os dados.';

      case 403:
        return 'Acesso não permitido. Procure a coordenação.';

      case 429:
        return 'Muitas tentativas. Tente novamente mais tarde.';

      default:
        return 'Não foi possível entrar. Tente de novo.';
    }
  }

  if (erro instanceof TypeError) {
    return mensagemConexaoLogin;
  }

  return 'Não foi possível entrar. Tente de novo.';
}


export function obterMensagemErroCadastro(
  erro: unknown
): string {

  if (erro instanceof ErroApi) {

    if (erro.status === 408 || erro.status >= 500) return mensagemCadastroIncerto;

    if (erro.status === 409) {
      return 'E-mail já cadastrado. Entre ou use outro e-mail.';
    }

    if (erro.status === 400) {

      const corpo = erro.corpo;

      if (
        typeof corpo === 'object' &&
        corpo !== null
      ) {

        const campos = corpo as Record<string, unknown>;

        const camposValidacao = [
          'nome',
          'email',
          'id_curso',
          'id_matriz_ativa',
          'senha',
          'detail',
        ];

        for (const campo of camposValidacao) {

          const mensagem = campos[campo];

          if (typeof mensagem === 'string') {
            return mensagem;
          }

          if (Array.isArray(mensagem)) {

            const primeira = mensagem.find(
              item => typeof item === 'string'
            );

            if (typeof primeira === 'string') {
              return primeira;
            }
          }
        }
      }

      return 'Verifique os dados informados.';
    }

    if (erro.status === 429) {
      return 'Muitas tentativas. Tente novamente mais tarde.';
    }

    if (erro.status === 403) {
      return 'Não foi possível criar a conta. Procure a coordenação.';
    }

    return 'Cadastro não aceito. Tente novamente mais tarde.';
  }

  // Uma falha de rede ou resposta ilegível pode ocorrer depois da gravação.
  return mensagemCadastroIncerto;
}

import { ErroApi } from '../../infraestrutura/api';


export function obterMensagemErroAcesso(
  erro: unknown
): string {

  if (erro instanceof ErroApi) {

    switch (erro.status) {

      case 400:
        return 'Verifique os dados informados.';

      case 401:
        return 'E-mail ou senha incorretos.';

      case 403:
        return 'Não foi possível acessar esta conta.';

      case 429:
        return 'Muitas tentativas. Tente novamente mais tarde.';

      default:
        return 'Não foi possível acessar o sistema. Tente novamente.';
    }
  }

  if (erro instanceof TypeError) {
    return 'Não foi possível conectar ao sistema.';
  }

  return 'Não foi possível realizar a operação. Tente novamente.';
}


export function obterMensagemErroCadastro(
  erro: unknown
): string {

  if (erro instanceof ErroApi) {

    if (erro.status === 409) {
      return 'Este e-mail já está cadastrado.';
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
  }

  if (erro instanceof TypeError) {
    return 'Não foi possível conectar ao sistema.';
  }

  return 'Não foi possível criar a conta. Tente novamente.';
}
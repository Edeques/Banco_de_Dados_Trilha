import {
  ErroApi,
} from '../../infraestrutura/api';


export function obterMensagemErroPlanejamento(
  erro: unknown
): string {

  if (erro instanceof ErroApi) {

    if (
      erro.status === 400 ||
      erro.status === 409
    ) {

      if (
        typeof erro.corpo === 'object' &&
        erro.corpo !== null
      ) {

        const corpo =
          erro.corpo as Record<string, unknown>;

        for (const campo of [
        'nome',
        'id_matriz',
        'ordem',
        'id_semestre_planejamento',
        'id_item_matriz',
        'itens',
        'detail',
        'non_field_errors',
      ]) {

          const valor = corpo[campo];

          if (typeof valor === 'string') {
            return valor;
          }

          if (
            Array.isArray(valor) &&
            typeof valor[0] === 'string'
          ) {
            return valor[0];
          }
        }
      }

      return erro.status === 409
        ? 'Já existe um conflito com os dados informados.'
        : 'Verifique os dados informados.';
    }

    if (erro.status === 404) {

      return (
        'O planejamento ou a matriz não está mais disponível. ' +
        'Atualize a listagem.'
      );
    }

    if (erro.status === 403) {

      return (
        'Você não possui permissão para realizar esta operação.'
      );
    }

    if (erro.status === 429) {
      return 'Muitas solicitações. Tente novamente em instantes.';
    }
  }

  return (
    'Não foi possível confirmar a operação. ' +
    'Atualize a listagem antes de tentar novamente.'
  );
}


export function exigeAtualizacaoAposFalha(erro: unknown): boolean {
  return !(erro instanceof ErroApi) ||
    [404, 408, 409].includes(erro.status) || erro.status >= 500;
}


export function obterMensagemErroPosicaoDisciplina(erro: unknown): string {
  const orientacao = 'Atualize o quadro antes de tentar novamente.';

  if (erro instanceof ErroApi) {
    if (erro.status === 404) {
      return `O planejamento, o semestre ou a disciplina não está mais disponível. ${orientacao}`;
    }

    if (erro.status === 409) {
      return `${obterMensagemErroPlanejamento(erro)} ${orientacao}`;
    }
  }

  return exigeAtualizacaoAposFalha(erro)
    ? `Não foi possível confirmar se a alteração foi salva. ${orientacao}`
    : obterMensagemErroPlanejamento(erro);
}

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
    'Feche o diálogo e reabra a página Planejar antes de tentar novamente.'
  );
}


export function classificarFalhaEscritaEditor(erro: unknown, acao: string, superficie: 'o quadro' | 'a lista' = 'o quadro') {
  const orientacao = `Atualize ${superficie} antes de tentar novamente.`;
  const falha = `Não foi possível ${acao}.`;

  if (!(erro instanceof ErroApi) || erro.status === 408 || erro.status >= 500) {
    return {
      exigeAtualizacao: true,
      mensagem: `Não foi possível confirmar o resultado de ${acao}. ${orientacao}`,
    };
  }

  if (erro.status === 404) {
    const indisponivel = superficie === 'a lista'
      ? 'O planejamento ou a matriz não está mais disponível.'
      : 'O planejamento, o semestre ou a disciplina não está mais disponível.';
    return {
      exigeAtualizacao: true,
      mensagem: `${falha} ${indisponivel} ${orientacao}`,
    };
  }

  const detalhe = [400, 403, 409, 429].includes(erro.status)
    ? obterMensagemErroPlanejamento(erro)
    : 'O servidor rejeitou a solicitação.';

  if (erro.status === 409) {
    return {
      exigeAtualizacao: true,
      mensagem: `${falha} ${detalhe} ${orientacao}`,
    };
  }

  return { exigeAtualizacao: false, mensagem: `${falha} ${detalhe}` };
}

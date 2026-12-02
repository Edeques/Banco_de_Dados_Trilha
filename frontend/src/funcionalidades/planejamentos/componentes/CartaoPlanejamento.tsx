import type {
  MatrizApi,
} from '../../../dados/repositorioCatalogo';

import type {
  PlanejamentoApi,
} from '../tipos';

import {
  Botao,
} from '../../../componentes/Botao';


interface PropriedadesCartaoPlanejamento {
  planejamento: PlanejamentoApi;
  matriz?: MatrizApi;
  bloqueado: boolean;
  aoAbrir: () => void;
  aoExcluir: () => void;
}


function formatarData(valor: string): string {

  const data = new Date(valor);

  if (Number.isNaN(data.getTime())) {
    return 'Data indisponível';
  }

  return data.toLocaleString('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
  });
}


const ROTULOS_MATRIZ: Record<
  MatrizApi['status'],
  string
> = {
  VIGENTE: 'Vigente',
  RASCUNHO: 'Rascunho',
  ARQUIVADA: 'Arquivada',
};


export function CartaoPlanejamento({
  planejamento,
  matriz,
  bloqueado,
  aoAbrir,
  aoExcluir,
}: PropriedadesCartaoPlanejamento) {

  return (
    <article
      className="cartao-planejamento"
      aria-label={`Planejamento ${planejamento.nome}`}
    >

      <div
        className="cartao-planejamento__arte"
        aria-hidden="true"
      >
        <span />
        <span />
        <span />
      </div>

      <div className="cartao-planejamento__identidade">

        <svg
          className="cartao-planejamento__icone"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <rect
            x="5"
            y="3"
            width="14"
            height="18"
            rx="2"
          />

          <path d="M9 8h6M9 12h6M9 16h4" />
        </svg>

        <h2>
          {planejamento.nome}
        </h2>

        <p className="cartao-planejamento__data">
          Atualizado em{' '}

          <time dateTime={planejamento.atualizado_em}>
            {formatarData(planejamento.atualizado_em)}
          </time>
        </p>

      </div>

      <div className="cartao-planejamento__matriz">

        <span className="cartao-planejamento__rotulo">
          Matriz curricular
        </span>

        <strong>
          {matriz?.titulo ?? 'Matriz não disponível'}
        </strong>

        {matriz && (
          <div className="cartao-planejamento__detalhes">

            <span>
              {matriz.ano} · Versão {matriz.versao}
            </span>

            <span
              className={
                'cartao-planejamento__situacao ' +
                `cartao-planejamento__situacao--${matriz.status.toLowerCase()}`
              }
            >
              {ROTULOS_MATRIZ[matriz.status]}
            </span>

          </div>
        )}

      </div>
      
      <div
        className="cartao-planejamento__acoes"
        role="group"
        aria-label={`Ações de ${planejamento.nome}`}
        >

        <Botao
          variante="secundario"
          className="cartao-planejamento__abrir"
          aria-label={`Abrir ${planejamento.nome}`}
          disabled={bloqueado}
          onClick={aoAbrir}
        >
          Abrir planejamento

          <svg
            viewBox="0 0 24 24"
            width="16"
            height="16"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M5 12h14m-7-7 7 7-7 7" />
          </svg>

        </Botao>

        <Botao
            variante="secundario"
            className={
            'planejamento-botao-icone ' +
            'planejamento-botao-icone--excluir'
            }
            aria-label={`Excluir ${planejamento.nome}`}
            title="Excluir"
            disabled={bloqueado}
            onClick={aoExcluir}
        >

            <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            >
            <path d="M3 6h18M8 6V4h8v2m3 0-1 15H6L5 6m5 4v7m4-7v7" />
            </svg>

        </Botao>

      </div>

    </article>
  );
}
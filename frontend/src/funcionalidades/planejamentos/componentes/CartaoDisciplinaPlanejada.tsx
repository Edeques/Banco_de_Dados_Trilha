import {
  Botao,
} from '../../../componentes/Botao';

import type {
  MatrizDisciplinaApi,
} from '../../../dados/repositorioCatalogo';

import type {
  ItemPlanejamentoApi,
} from '../tipos';


interface PropriedadesCartaoDisciplina {
  item: ItemPlanejamentoApi;
  disciplina?: MatrizDisciplinaApi;
  ocupado: boolean;
  aoRemover: () => void;
}


export function CartaoDisciplinaPlanejada({
  item,
  disciplina,
  ocupado,
  aoRemover,
}: PropriedadesCartaoDisciplina) {

  const tipo = disciplina?.tipo.toUpperCase();

  const optativa = tipo === 'OPTATIVA';

  const rotuloTipo =
    tipo === 'OBRIGATORIA'
      ? 'Obrigatória'
      : optativa
        ? 'Optativa'
        : disciplina?.tipo;


  return (
    <article
      className={
        'disciplina-planejada' +

        (optativa
          ? ' disciplina-planejada--optativa'
          : '') +

        (!disciplina
          ? ' disciplina-planejada--indisponivel'
          : '')
      }
    >

      <div className="disciplina-planejada__cabecalho">

        <span className="disciplina-planejada__codigo">

          {disciplina?.codigo ??
            `Item ${item.id_item_matriz}`}

        </span>

        <div className="disciplina-planejada__acoes">

          {disciplina && (

            <span className="disciplina-planejada__creditos">
              {disciplina.creditos} cr
            </span>

          )}

          <Botao
            variante="texto"
            className="disciplina-planejada__remover"
            title="Remover do planejamento"
            aria-label={
              `Remover ${
                disciplina?.nome ??
                `item ${item.id_item_matriz}`
              } do planejamento`
            }
            disabled={ocupado}
            onClick={aoRemover}
          >

            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>

          </Botao>

        </div>

      </div>


      <h4 className="disciplina-planejada__nome">

        {disciplina?.nome ??
          'Disciplina indisponível'}

      </h4>


      {disciplina ? (

        <div className="disciplina-planejada__detalhes">

          <span className="disciplina-planejada__tipo">
            {rotuloTipo}
          </span>

          <span>
            {disciplina.horas} h
          </span>

        </div>

      ) : (

        <p>
          Não foi possível localizar os dados curriculares.
        </p>

      )}

    </article>
  );
}
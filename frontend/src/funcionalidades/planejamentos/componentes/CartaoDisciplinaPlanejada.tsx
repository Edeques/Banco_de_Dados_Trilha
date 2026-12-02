import type { DragEvent } from 'react';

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
  arrastando: boolean;
  insercao?: 'antes' | 'depois';
  podeMover: boolean;
  podeSubir: boolean;
  podeDescer: boolean;
  aoIniciarArraste: (evento: DragEvent<HTMLSpanElement>) => void;
  aoEncerrarArraste: () => void;
  aoMover: () => void;
  aoSubir: () => void;
  aoDescer: () => void;
  aoRemover: () => void;
}


export function CartaoDisciplinaPlanejada({
  item,
  disciplina,
  ocupado,
  arrastando,
  insercao,
  podeMover,
  podeSubir,
  podeDescer,
  aoIniciarArraste,
  aoEncerrarArraste,
  aoMover,
  aoSubir,
  aoDescer,
  aoRemover,
}: PropriedadesCartaoDisciplina) {

  const tipo = disciplina?.tipo.toUpperCase();

  const optativa = tipo === 'OPTATIVA';
  const nomeDisciplina = disciplina?.nome ?? `item ${item.id_item_matriz}`;
  const podeReposicionar = podeMover || podeSubir || podeDescer;

  const rotuloTipo =
    tipo === 'OBRIGATORIA'
      ? 'Obrigatória'
      : optativa
        ? 'Optativa'
        : disciplina?.tipo;


  return (
    <article
      data-item-planejamento={item.id_item_planejamento}
      data-insercao={insercao}
      data-arrastando={arrastando || undefined}
      tabIndex={-1}
      aria-label={nomeDisciplina}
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

          {podeReposicionar && (
            <span
              className="disciplina-planejada__alca"
              draggable={!ocupado}
              onDragStart={aoIniciarArraste}
              onDragEnd={aoEncerrarArraste}
              aria-hidden="true"
              title="Arrastar disciplina"
            >
              <svg viewBox="0 0 16 20" width="14" height="17" fill="currentColor">
                <circle cx="5" cy="4" r="1.5" />
                <circle cx="11" cy="4" r="1.5" />
                <circle cx="5" cy="10" r="1.5" />
                <circle cx="11" cy="10" r="1.5" />
                <circle cx="5" cy="16" r="1.5" />
                <circle cx="11" cy="16" r="1.5" />
              </svg>
            </span>
          )}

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
            aria-label={`Remover ${nomeDisciplina} do planejamento`}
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

      {podeReposicionar && (
        <div className="disciplina-planejada__posicao">
          {podeMover && (
            <Botao
              variante="texto"
              aria-label={`Mover ${nomeDisciplina} para outro semestre`}
              data-acao-disciplina="mover"
              disabled={ocupado}
              onClick={aoMover}
            >
              Mover para…
            </Botao>
          )}
          <Botao
            variante="texto"
            aria-label={`Subir ${nomeDisciplina}`}
            data-acao-disciplina="subir"
            disabled={ocupado || !podeSubir}
            onClick={aoSubir}
          >
            Subir
          </Botao>
          <Botao
            variante="texto"
            aria-label={`Descer ${nomeDisciplina}`}
            data-acao-disciplina="descer"
            disabled={ocupado || !podeDescer}
            onClick={aoDescer}
          >
            Descer
          </Botao>
        </div>
      )}

    </article>
  );
}

import { useRef, useEffect, type DragEvent } from 'react';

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
  const menu = useRef<HTMLDetailsElement>(null);
  const acionador = useRef<HTMLElement>(null);

  useEffect(() => {
    if ((ocupado || arrastando) && menu.current) menu.current.open = false;
  }, [ocupado, arrastando]);

  function executarAcao(acao: () => void) {
    if (menu.current) menu.current.open = false;
    acionador.current?.focus({ preventScroll: true });
    acao();
  }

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
        'disciplina-planejada disciplina-planejada--linha' +

        (optativa
          ? ' disciplina-planejada--optativa'
          : '') +

        (!disciplina
          ? ' disciplina-planejada--indisponivel'
          : '')
      }
    >

      <div className="disciplina-planejada__linha">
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

        <div className="disciplina-planejada__conteudo-linha">
          <h4 className="disciplina-planejada__nome">
            {disciplina?.nome ?? 'Disciplina indisponível'}
          </h4>
          {disciplina ? (
            <div className="disciplina-planejada__detalhes">
              <span>{disciplina.codigo}</span>
              <span>{rotuloTipo}</span>
              <span>{disciplina.creditos} cr · {disciplina.horas} h</span>
            </div>
          ) : (
            <p>Dados curriculares indisponíveis.</p>
          )}
        </div>

        <details
          className="disciplina-planejada__menu"
          ref={menu}
          onBlur={evento => {
            if (evento.relatedTarget && !evento.currentTarget.contains(evento.relatedTarget)) {
              evento.currentTarget.open = false;
            }
          }}
          onKeyDown={evento => {
            if (evento.key === 'Escape' && evento.currentTarget.open) {
              evento.preventDefault();
              evento.currentTarget.open = false;
              acionador.current?.focus();
            }
          }}
        >
          <summary
            ref={acionador}
            data-acao-disciplina="menu"
            aria-label={`Ações de ${nomeDisciplina}`}
            aria-disabled={ocupado || undefined}
            onClick={evento => { if (ocupado) evento.preventDefault(); }}
          >
            <span aria-hidden="true">⋯</span>
          </summary>
          <div className="disciplina-planejada__menu-acoes">
            <Botao variante="texto" disabled={ocupado || !podeMover} onClick={() => executarAcao(aoMover)}>
              Mover para…
            </Botao>
            <Botao variante="texto" disabled={ocupado || !podeSubir} onClick={() => executarAcao(aoSubir)}>
              Subir
            </Botao>
            <Botao variante="texto" disabled={ocupado || !podeDescer} onClick={() => executarAcao(aoDescer)}>
              Descer
            </Botao>
            <Botao variante="destrutivo" onClick={() => executarAcao(aoRemover)} disabled={ocupado}>
              Remover
            </Botao>
          </div>
        </details>
      </div>
    </article>
  );
}

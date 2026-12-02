import { useEffect, useRef, useState, type DragEvent } from 'react';

import type {
  MatrizDisciplinaApi,
} from '../../../dados/repositorioCatalogo';

import type {
  DetalhePlanejamentoApi,
  SemestrePlanejamentoApi,
  ItemPlanejamentoApi
} from '../tipos';

import {
  Botao,
} from '../../../componentes/Botao';

import { DialogoTrilha } from '../../../componentes/DialogoTrilha';
import { obterPosicaoSoltura, ordenarDisciplinas } from '../ordenacaoItens';

import {
  CartaoDisciplinaPlanejada,
} from './CartaoDisciplinaPlanejada';


interface PropriedadesQuadroPlanejamento {
  planejamento: DetalhePlanejamentoApi;
  catalogo: MatrizDisciplinaApi[];
  ocupado: boolean;
  aoAdicionarSemestre: () => void;
  aoExcluirSemestre: (
    semestre: SemestrePlanejamentoApi
  ) => void;
  aoAbrirCatalogo: (
    semestre: SemestrePlanejamentoApi
  ) => void;
  aoRemoverDisciplina: (
    item: ItemPlanejamentoApi
  ) => void;
  aoMoverDisciplina: (idItem: number, idOrigem: number, idDestino: number) => void;
  aoReordenarDisciplina: (idItem: number, idSemestre: number, posicaoFinal: number) => void;
}

interface AlvoArraste {
  idSemestre: number;
  antesDe: number | null;
}

type ControleDisciplina = 'mover' | 'subir' | 'descer';


export function QuadroPlanejamento({
  planejamento,
  catalogo,
  ocupado,
  aoAdicionarSemestre,
  aoExcluirSemestre,
  aoAbrirCatalogo,
  aoRemoverDisciplina,
  aoMoverDisciplina,
  aoReordenarDisciplina,
}: PropriedadesQuadroPlanejamento) {

  const viewport = useRef<HTMLDivElement>(null);
  const itemArrastado = useRef<ItemPlanejamentoApi | null>(null);
  const [idArrastado, definirIdArrastado] = useState<number | null>(null);
  const [alvoArraste, definirAlvoArraste] = useState<AlvoArraste | null>(null);
  const [itemParaMover, definirItemParaMover] = useState<ItemPlanejamentoApi | null>(null);
  const focoPendente = useRef<{ idItem: number; controle?: ControleDisciplina } | null>(null);

  const disciplinasPorId = new Map(
    catalogo.map(disciplina => [
      disciplina.id_item_matriz,
      disciplina,
    ])
  );


  const semestres = [
    ...planejamento.semestres,
  ].sort((a, b) => a.ordem - b.ordem);

  const destinos = itemParaMover
    ? semestres.filter(semestre =>
        semestre.id_semestre_planejamento !== itemParaMover.id_semestre_planejamento
      )
    : [];

  useEffect(() => {
    if (ocupado || itemParaMover || !focoPendente.current || !viewport.current) {
      return;
    }

    const { idItem, controle } = focoPendente.current;
    focoPendente.current = null;

    const quadro = viewport.current;
    const cartao = quadro.querySelector<HTMLElement>(`[data-item-planejamento="${idItem}"]`);
    const botao = controle && cartao?.querySelector<HTMLButtonElement>(
      `[data-acao-disciplina="${controle}"]:not(:disabled)`
    );
    const destinoFoco = botao || cartao;
    const limitesQuadro = quadro.getBoundingClientRect();
    const limitesFoco = destinoFoco?.getBoundingClientRect();

    if (
      !destinoFoco || !limitesFoco ||
      limitesFoco.right <= limitesQuadro.left ||
      limitesFoco.left >= limitesQuadro.right
    ) {
      quadro.focus({ preventScroll: true });
      return;
    }

    destinoFoco.focus({ preventScroll: true });
  }, [ocupado, itemParaMover, planejamento]);

  function encerrarArraste() {
    itemArrastado.current = null;
    definirIdArrastado(null);
    definirAlvoArraste(null);
  }

  function iniciarArraste(evento: DragEvent<HTMLSpanElement>, item: ItemPlanejamentoApi) {
    if (ocupado || itemParaMover) {
      evento.preventDefault();
      return;
    }

    evento.dataTransfer.effectAllowed = 'move';
    evento.dataTransfer.setData('application/x-trilha-item', String(item.id_item_planejamento));
    const cartao = evento.currentTarget.closest('article');
    if (cartao) {
      evento.dataTransfer.setDragImage(cartao, cartao.offsetWidth / 2, 20);
    }

    itemArrastado.current = item;
    definirIdArrastado(item.id_item_planejamento);
    definirAlvoArraste(null);
  }

  function obterAlvoArraste(evento: DragEvent<HTMLElement>, idSemestre: number): AlvoArraste {
    const proximo = itemArrastado.current?.id_semestre_planejamento === idSemestre
      ? Array.from(evento.currentTarget.querySelectorAll<HTMLElement>('[data-item-planejamento]')).find(cartao => {
          const limites = cartao.getBoundingClientRect();
          return evento.clientY < limites.top + limites.height / 2;
        })
      : undefined;

    return {
      idSemestre,
      antesDe: proximo ? Number(proximo.dataset.itemPlanejamento) : null,
    };
  }

  function indicarAlvo(evento: DragEvent<HTMLElement>, idSemestre: number) {
    if (ocupado || !itemArrastado.current) {
      return;
    }

    evento.preventDefault();
    evento.dataTransfer.dropEffect = 'move';
    const alvo = obterAlvoArraste(evento, idSemestre);
    definirAlvoArraste(atual =>
      atual?.idSemestre === alvo.idSemestre && atual.antesDe === alvo.antesDe ? atual : alvo
    );
  }

  function soltarDisciplina(evento: DragEvent<HTMLElement>, semestre: SemestrePlanejamentoApi) {
    const item = itemArrastado.current;
    if (ocupado || !item) {
      return;
    }

    evento.preventDefault();
    const idDestino = semestre.id_semestre_planejamento;
    const { antesDe } = obterAlvoArraste(evento, idDestino);
    encerrarArraste();

    if (item.id_semestre_planejamento !== idDestino) {
      focoPendente.current = { idItem: item.id_item_planejamento };
      aoMoverDisciplina(item.id_item_planejamento, item.id_semestre_planejamento, idDestino);
      return;
    }

    const ids = ordenarDisciplinas(semestre.disciplinas).map(disciplina => disciplina.id_item_planejamento);
    const posicaoFinal = obterPosicaoSoltura(ids, item.id_item_planejamento, antesDe);
    if (posicaoFinal !== null) {
      focoPendente.current = { idItem: item.id_item_planejamento };
      aoReordenarDisciplina(item.id_item_planejamento, idDestino, posicaoFinal);
    }
  }

  function rolarDuranteArraste(evento: DragEvent<HTMLDivElement>) {
    if (ocupado || !itemArrastado.current) {
      return;
    }

    const quadro = evento.currentTarget;
    const limites = quadro.getBoundingClientRect();
    const margem = 40;
    if (evento.clientX < limites.left + margem) {
      quadro.scrollLeft -= 32;
    } else if (evento.clientX > limites.right - margem) {
      quadro.scrollLeft += 32;
    }
  }


  return (
    <section
      className="quadro-planejamento"
      aria-labelledby="titulo-quadro-planejamento"
    >

      <header className="quadro-planejamento__cabecalho">

        <div className="quadro-planejamento__titulo">

            <h2 id="titulo-quadro-planejamento">
            Semestres planejados
            </h2>

            <span className="quadro-planejamento__contador">

            {semestres.length}{' '}

            {semestres.length === 1
                ? 'semestre'
                : 'semestres'}

            </span>

        </div>

        <Botao
            disabled={ocupado}
            onClick={aoAdicionarSemestre}
        >

            <svg
            viewBox="0 0 24 24"
            width="18"
            height="18"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            aria-hidden="true"
            >
            <path d="M12 5v14M5 12h14" />
            </svg>

            Adicionar semestre

        </Botao>

      </header>


      {semestres.length === 0 ? (

        <div className="quadro-planejamento__vazio">

          <span
            className="planejamentos-vazio__simbolo"
            aria-hidden="true"
          >
            +
          </span>

          <h3>Comece pelo primeiro semestre</h3>

          <p>
            Nenhum semestre foi adicionado
            a este planejamento.
          </p>

        </div>

      ) : (

        <div
          ref={viewport}
          className="quadro-planejamento__viewport"
          tabIndex={0}
          role="region"
          aria-label="Quadro horizontal de semestres"
          onDragOver={rolarDuranteArraste}
        >

          <div className="quadro-planejamento__semestres">

            {semestres.map(semestre => {

              const itens = ordenarDisciplinas(semestre.disciplinas);
              const idSemestre = semestre.id_semestre_planejamento;
              const alvo = !ocupado && alvoArraste?.idSemestre === idSemestre ? alvoArraste : null;


              const totais = itens.reduce(

                (acumulado, item) => {

                  const disciplina =
                    disciplinasPorId.get(
                      item.id_item_matriz
                    );

                  if (!disciplina) {

                    acumulado.incompleto = true;

                    return acumulado;
                  }

                  acumulado.creditos +=
                    disciplina.creditos;

                  acumulado.horas +=
                    disciplina.horas;

                  return acumulado;

                },

                {
                  creditos: 0,
                  horas: 0,
                  incompleto: false,
                }
              );


              return (
                <section
                  key={
                    semestre.id_semestre_planejamento
                  }
                  className="semestre-planejado"
                  aria-label={semestre.nome}
                  onDragOver={evento => indicarAlvo(evento, idSemestre)}
                  onDragLeave={evento => {
                    if (!(evento.relatedTarget instanceof Node) || !evento.currentTarget.contains(evento.relatedTarget)) {
                      definirAlvoArraste(atual => atual?.idSemestre === idSemestre ? null : atual);
                    }
                  }}
                  onDrop={evento => soltarDisciplina(evento, semestre)}
                >

                  <header className="semestre-planejado__cabecalho">

                    <div className="semestre-planejado__identidade">

                        <h3>
                        {semestre.nome}
                        </h3>

                        <span>

                        {itens.length}{' '}

                        {itens.length === 1
                            ? 'disciplina'
                            : 'disciplinas'}

                        </span>

                    </div>

                    <Botao
                        variante="secundario"
                        className={
                        'planejamento-botao-icone ' +
                        'planejamento-botao-icone--excluir ' +
                        'semestre-planejado__excluir'
                        }
                        aria-label={`Excluir ${semestre.nome}`}
                        title={
                        itens.length > 0
                            ? 'Remova as disciplinas antes de excluir o semestre'
                            : 'Excluir semestre'
                        }
                        disabled={
                        ocupado ||
                        itens.length > 0
                        }
                        onClick={() => {
                        aoExcluirSemestre(semestre);
                        }}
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

                    {itens.length > 0 && (

                        <span className="semestre-planejado__restricao">
                        Esvazie o semestre para excluí-lo.
                        </span>

                    )}

                  </header>


                  <div
                    className="semestre-planejado__disciplinas"
                    data-alvo-arraste={alvo !== null || undefined}
                  >

                    {itens.length === 0 ? (

                      <p className="semestre-planejado__vazio">
                        Nenhuma disciplina adicionada.
                      </p>

                    ) : (

                      itens.map((item, indice) => (

                        <CartaoDisciplinaPlanejada
                          key={item.id_item_planejamento}

                          item={item}

                          disciplina={disciplinasPorId.get(item.id_item_matriz)}

                          ocupado={ocupado}
                          arrastando={!ocupado && idArrastado === item.id_item_planejamento}
                          insercao={
                            alvo?.antesDe === item.id_item_planejamento ? 'antes' :
                            alvo?.antesDe === null && indice === itens.length - 1 ? 'depois' : undefined
                          }
                          podeMover={semestres.length > 1}
                          podeSubir={indice > 0}
                          podeDescer={indice < itens.length - 1}
                          aoIniciarArraste={evento => iniciarArraste(evento, item)}
                          aoEncerrarArraste={encerrarArraste}
                          aoMover={() => {
                            focoPendente.current = { idItem: item.id_item_planejamento, controle: 'mover' };
                            definirItemParaMover(item);
                          }}
                          aoSubir={() => {
                            focoPendente.current = { idItem: item.id_item_planejamento, controle: 'subir' };
                            aoReordenarDisciplina(item.id_item_planejamento, idSemestre, indice - 1);
                          }}
                          aoDescer={() => {
                            focoPendente.current = { idItem: item.id_item_planejamento, controle: 'descer' };
                            aoReordenarDisciplina(item.id_item_planejamento, idSemestre, indice + 1);
                          }}

                          aoRemover={() => aoRemoverDisciplina(item)}

                        />

                      ))

                    )}

                  </div>

                  <Botao
                    variante="secundario"
                    className="semestre-planejado__adicionar"
                    aria-label={
                        `Adicionar disciplina ao ${semestre.nome}`
                    }
                    disabled={ocupado}
                    onClick={() => {
                        aoAbrirCatalogo(semestre);
                    }}
                    >

                    <svg
                        viewBox="0 0 24 24"
                        width="16"
                        height="16"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        aria-hidden="true"
                    >
                        <path d="M12 5v14M5 12h14" />
                    </svg>

                    Adicionar disciplina

                  </Botao>


                  <footer className="semestre-planejado__resumo">

                    {totais.incompleto ? (

                      <span>Totais indisponíveis</span>

                    ) : (

                      <>

                        <span>
                          {totais.creditos} créditos
                        </span>

                        <span>
                          {totais.horas} h
                        </span>

                      </>

                    )}

                  </footer>

                </section>
              );

            })}

          </div>

        </div>

      )}

      {itemParaMover && (
        <DialogoTrilha
          titulo="Mover disciplina"
          ocupado={ocupado}
          aoFechar={() => definirItemParaMover(null)}
        >
          <form
            className="planejamento-movimentacao"
            onSubmit={evento => {
              evento.preventDefault();
              const idDestino = Number(new FormData(evento.currentTarget).get('semestreDestino'));
              if (ocupado || !destinos.some(semestre => semestre.id_semestre_planejamento === idDestino)) {
                return;
              }

              definirItemParaMover(null);
              aoMoverDisciplina(
                itemParaMover.id_item_planejamento,
                itemParaMover.id_semestre_planejamento,
                idDestino
              );
            }}
          >
            <p>
              {disciplinasPorId.get(itemParaMover.id_item_matriz)?.nome ??
                `Disciplina ${itemParaMover.id_item_matriz}`}
            </p>
            <label>
              Semestre de destino
              <select name="semestreDestino" defaultValue="" required disabled={ocupado}>
                <option value="" disabled>Selecione um semestre</option>
                {destinos.map(semestre => (
                  <option key={semestre.id_semestre_planejamento} value={semestre.id_semestre_planejamento}>
                    {semestre.nome}
                  </option>
                ))}
              </select>
            </label>
            <div className="dialogo-trilha__acoes">
              <Botao variante="secundario" onClick={() => definirItemParaMover(null)}>
                Cancelar
              </Botao>
              <Botao type="submit" disabled={ocupado}>Mover disciplina</Botao>
            </div>
          </form>
        </DialogoTrilha>
      )}

    </section>
  );
}

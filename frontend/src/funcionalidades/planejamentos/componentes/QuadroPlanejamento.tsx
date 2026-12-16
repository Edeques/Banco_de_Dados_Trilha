import { useEffect, useRef, useState, type CSSProperties, type DragEvent } from 'react';

import type {
  MatrizDisciplinaApi,
} from '../../../dados/repositorioCatalogo';

import type {
  DetalhePlanejamentoApi,
  SemestrePlanejamentoApi,
  ItemPlanejamentoApi,
  DisciplinaSimuladaPlanejamentoApi,
} from '../tipos';

import {
  Botao,
} from '../../../componentes/Botao';

import { obterPosicaoSoltura, ordenarDisciplinas } from '../ordenacaoItens';

import {
  CartaoDisciplinaPlanejada,
} from './CartaoDisciplinaPlanejada';


interface PropriedadesQuadroPlanejamento {
  planejamento: DetalhePlanejamentoApi;
  catalogo: MatrizDisciplinaApi[];
  ocupado: boolean;
  aoExcluirSemestre: (
    semestre: SemestrePlanejamentoApi,
    acionador: HTMLButtonElement
  ) => void;
  aoAbrirCatalogo: (
    semestre: SemestrePlanejamentoApi,
    acionador: HTMLButtonElement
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
  previsao: { origem: number; destino: number; topo: number; altura: number } | null;
}

const totaisZerados = { creditos: 0, horas: 0, incompleto: false };

function descreverTotais({ creditos, horas, incompleto }: typeof totaisZerados) {
  return incompleto ? 'Totais indisponíveis' : creditos + ' cr · ' + horas + ' h';
}


function possuiDependencia(simulacao?: DisciplinaSimuladaPlanejamentoApi): boolean {
  return Boolean(
    simulacao &&
    (
      simulacao.pre_requisitos_pendentes.length > 0 ||
      simulacao.deficit_creditos > 0
    )
  );
}


export function QuadroPlanejamento({
  planejamento,
  catalogo,
  ocupado,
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
  const focoPendente = useRef<number | null>(null);

  const disciplinasPorId = new Map(
    catalogo.map(disciplina => [
      disciplina.id_item_matriz,
      disciplina,
    ])
  );


  const semestres = [
    ...planejamento.semestres,
  ].sort((a, b) => a.ordem - b.ordem);

  const simulacoesPorItem = new Map<number, DisciplinaSimuladaPlanejamentoApi>(
    planejamento.simulacao.semestres.flatMap(semestre =>
      semestre.disciplinas.map(disciplina => [
        disciplina.id_item_planejamento,
        disciplina,
      ] as const),
    ),
  );

  const semestresComTotais = semestres.map(semestre => ({
    semestre,
    totais: semestre.disciplinas.reduce((total, item) => {
      const disciplina = disciplinasPorId.get(item.id_item_matriz);
      if (disciplina) {
        total.creditos += disciplina.creditos;
        total.horas += disciplina.horas;
      } else {
        total.incompleto = true;
      }
      return total;
    }, { ...totaisZerados }),
  }));
  useEffect(() => {
    if (ocupado || focoPendente.current === null || !viewport.current) {
      return;
    }

    const idItem = focoPendente.current;
    focoPendente.current = null;

    const quadro = viewport.current;
    const cartao = quadro.querySelector<HTMLElement>(`[data-item-planejamento="${idItem}"]`);
    const destinoFoco = cartao?.querySelector<HTMLElement>('[data-acao-disciplina="menu"]') ?? cartao;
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
  }, [ocupado, planejamento]);

  function encerrarArraste() {
    itemArrastado.current = null;
    definirIdArrastado(null);
    definirAlvoArraste(null);
  }

  function iniciarArraste(evento: DragEvent<HTMLElement>, item: ItemPlanejamentoApi) {
    if (ocupado) {
      evento.preventDefault();
      return;
    }

    evento.dataTransfer.effectAllowed = 'move';
    evento.dataTransfer.setData('application/x-trilha-item', String(item.id_item_planejamento));
    const cartao = evento.currentTarget;
    evento.dataTransfer.setDragImage(cartao, cartao.offsetWidth / 2, cartao.offsetHeight / 2);

    itemArrastado.current = item;
    definirIdArrastado(item.id_item_planejamento);
    definirAlvoArraste(null);
  }

  function obterAlvoArraste(evento: DragEvent<HTMLElement>, idSemestre: number): AlvoArraste {
    const item = itemArrastado.current;
    if (!item || item.id_semestre_planejamento !== idSemestre) {
      return { idSemestre, antesDe: null, previsao: null };
    }

    // As posições ficam paradas enquanto os cartões internos deslizam.
    const posicoes = Array.from(evento.currentTarget.querySelectorAll<HTMLElement>('[data-posicao-disciplina]'));
    const ids = posicoes.map(posicao => Number(posicao.dataset.posicaoDisciplina));
    const limite = posicoes.findIndex(posicao => {
      const limites = posicao.getBoundingClientRect();
      return evento.clientY < limites.top + limites.height / 2;
    });
    const antesDe = ids[limite] ?? null;
    const origem = ids.indexOf(item.id_item_planejamento);
    const destino = obterPosicaoSoltura(ids, item.id_item_planejamento, antesDe) ?? origem;
    const posicaoOrigem = posicoes[origem];
    const posicaoDestino = posicoes[destino];
    if (origem < 0 || !posicaoOrigem || !posicaoDestino) {
      return { idSemestre, antesDe, previsao: null };
    }

    const altura = posicaoOrigem.offsetHeight;
    const topo = posicaoDestino.offsetTop + (destino > origem ? posicaoDestino.offsetHeight - altura : 0);
    return { idSemestre, antesDe, previsao: { origem, destino, topo, altura } };
  }

  function indicarAlvo(evento: DragEvent<HTMLElement>, idSemestre: number) {
    if (ocupado || !itemArrastado.current) {
      return;
    }

    evento.preventDefault();
    evento.dataTransfer.dropEffect = 'move';
    const alvo = obterAlvoArraste(evento, idSemestre);
    definirAlvoArraste(atual =>
      atual?.idSemestre === alvo.idSemestre && atual.antesDe === alvo.antesDe &&
      atual.previsao?.topo === alvo.previsao?.topo && atual.previsao?.altura === alvo.previsao?.altura ? atual : alvo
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
      focoPendente.current = item.id_item_planejamento;
      aoMoverDisciplina(item.id_item_planejamento, item.id_semestre_planejamento, idDestino);
      return;
    }

    const ids = ordenarDisciplinas(semestre.disciplinas).map(disciplina => disciplina.id_item_planejamento);
    const posicaoFinal = obterPosicaoSoltura(ids, item.id_item_planejamento, antesDe);
    if (posicaoFinal !== null) {
      focoPendente.current = item.id_item_planejamento;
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
    if (quadro.scrollWidth > quadro.clientWidth) {
      if (evento.clientX < limites.left + margem) quadro.scrollLeft -= 32;
      else if (evento.clientX > limites.right - margem) quadro.scrollLeft += 32;
    }
    if (quadro.scrollHeight > quadro.clientHeight) {
      if (evento.clientY < limites.top + margem) quadro.scrollTop -= 24;
      else if (evento.clientY > limites.bottom - margem) quadro.scrollTop += 24;
    }
  }


  return (
    <section
      className="quadro-planejamento"
      aria-label="Quadro de semestres do planejamento"
    >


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

            {semestresComTotais.map(({ semestre, totais }) => {

              const itens = ordenarDisciplinas(semestre.disciplinas);
              const idSemestre = semestre.id_semestre_planejamento;
              const semestresDestino = itens.length > 0
                ? semestres.filter(destino => destino.id_semestre_planejamento !== idSemestre)
                : [];
              const alvo = !ocupado && alvoArraste?.idSemestre === idSemestre ? alvoArraste : null;
              const previsao = alvo?.previsao;
              const arrasteEntreSemestres = alvo !== null && itemArrastado.current?.id_semestre_planejamento !== idSemestre;


              return (
                <section
                  key={
                    semestre.id_semestre_planejamento
                  }
                  className="semestre-planejado"
                  aria-label={semestre.nome}
                  onDragEnter={evento => indicarAlvo(evento, idSemestre)}
                  onDragOver={evento => indicarAlvo(evento, idSemestre)}
                  onDragLeave={evento => {
                    if (evento.relatedTarget instanceof Node && evento.currentTarget.contains(evento.relatedTarget)) return;
                    const limites = evento.currentTarget.getBoundingClientRect();
                    if (evento.clientX >= limites.left && evento.clientX < limites.right &&
                        evento.clientY >= limites.top && evento.clientY < limites.bottom) return;
                    definirAlvoArraste(atual => atual?.idSemestre === idSemestre ? null : atual);
                  }}
                  onDrop={evento => soltarDisciplina(evento, semestre)}
                >

                  <header className="semestre-planejado__cabecalho">

                    <div className="semestre-planejado__identidade">

                        <h3>
                        {semestre.nome}
                        </h3>

                        <span>{descreverTotais(totais)}</span>

                    </div>

                    <div className="semestre-planejado__acoes">
                      <Botao
                          variante="destrutivo"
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
                          onClick={evento => {
                          aoExcluirSemestre(semestre, evento.currentTarget);
                          }}
                      >

                          <svg
                          viewBox="0 0 24 24"
                          width="16"
                          height="16"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                          focusable="false"
                          >
                          <path d="M3 6h18M8 6V4h8v2m3 0-1 15H6L5 6m5 4v7m4-7v7" />
                          </svg>

                      </Botao>
                    </div>

                  </header>


                  <div
                    className="semestre-planejado__disciplinas"
                    data-alvo-arraste={arrasteEntreSemestres || undefined}
                    data-arraste-ativo={idArrastado !== null || undefined}
                  >
                    {previsao && (
                      <div
                        className="semestre-planejado__espaco-insercao"
                        style={{ top: previsao.topo, height: previsao.altura }}
                        aria-hidden="true"
                      />
                    )}

                    {itens.length === 0 ? (

                      <p className="semestre-planejado__vazio">
                        Nenhuma disciplina adicionada.
                      </p>

                    ) : (

                      itens.map((item, indice) => {
                        let deslocamento = 0;
                        if (previsao && indice > previsao.origem && indice <= previsao.destino) {
                          deslocamento = -previsao.altura;
                        } else if (previsao && indice >= previsao.destino && indice < previsao.origem) {
                          deslocamento = previsao.altura;
                        }

                        return <div
                          className="semestre-planejado__posicao-disciplina"
                          data-posicao-disciplina={item.id_item_planejamento}
                          data-origem-reordenacao={indice === previsao?.origem || undefined}
                          style={{ '--deslocamento-vertical': `${deslocamento}px` } as CSSProperties}
                          key={item.id_item_planejamento}
                        >
                        <CartaoDisciplinaPlanejada
                          item={item}

                          disciplina={disciplinasPorId.get(item.id_item_matriz)}
                          possuiDependencia={possuiDependencia(
                            simulacoesPorItem.get(item.id_item_planejamento)
                          )}

                          ocupado={ocupado}
                          arrastando={!ocupado && idArrastado === item.id_item_planejamento}
                          insercao={
                            arrasteEntreSemestres && indice === itens.length - 1 ? 'depois' : undefined
                          }
                          podeArrastar={semestres.length > 1 || itens.length > 1}
                          podeSubir={indice > 0}
                          podeDescer={indice < itens.length - 1}
                          aoIniciarArraste={evento => iniciarArraste(evento, item)}
                          aoEncerrarArraste={encerrarArraste}
                          semestresDestino={semestresDestino}
                          aoMoverParaSemestre={idDestino => {
                            focoPendente.current = item.id_item_planejamento;
                            aoMoverDisciplina(item.id_item_planejamento, idSemestre, idDestino);
                          }}
                          aoSubir={() => {
                            focoPendente.current = item.id_item_planejamento;
                            aoReordenarDisciplina(item.id_item_planejamento, idSemestre, indice - 1);
                          }}
                          aoDescer={() => {
                            focoPendente.current = item.id_item_planejamento;
                            aoReordenarDisciplina(item.id_item_planejamento, idSemestre, indice + 1);
                          }}
                          aoRemover={() => {
                            focoPendente.current = item.id_item_planejamento;
                            aoRemoverDisciplina(item);
                          }}

                        />
                        </div>;
                      })

                    )}

                  </div>

                  <footer className="semestre-planejado__rodape">
                    <Botao
                      variante="texto"
                      className="semestre-planejado__adicionar"
                      aria-label={`Adicionar disciplina ao ${semestre.nome}`}
                      disabled={ocupado}
                      onClick={evento => aoAbrirCatalogo(semestre, evento.currentTarget)}
                    >
                      <svg
                        viewBox="0 0 24 24"
                        width="17"
                        height="17"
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
                  </footer>

                </section>
              );

            })}

          </div>

        </div>

      )}

    </section>
  );
}

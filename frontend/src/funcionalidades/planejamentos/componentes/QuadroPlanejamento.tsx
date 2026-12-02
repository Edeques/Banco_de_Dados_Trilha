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
}


export function QuadroPlanejamento({
  planejamento,
  catalogo,
  ocupado,
  aoAdicionarSemestre,
  aoExcluirSemestre,
  aoAbrirCatalogo,
  aoRemoverDisciplina,
}: PropriedadesQuadroPlanejamento) {

  const disciplinasPorId = new Map(
    catalogo.map(disciplina => [
      disciplina.id_item_matriz,
      disciplina,
    ])
  );


  const semestres = [
    ...planejamento.semestres,
  ].sort((a, b) => a.ordem - b.ordem);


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
          className="quadro-planejamento__viewport"
          tabIndex={0}
          role="region"
          aria-label="Quadro horizontal de semestres"
        >

          <div className="quadro-planejamento__semestres">

            {semestres.map(semestre => {

              const itens = [
                ...semestre.disciplinas,
              ].sort(
                (a, b) => a.ordem - b.ordem
              );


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


                  <div className="semestre-planejado__disciplinas">

                    {itens.length === 0 ? (

                      <p className="semestre-planejado__vazio">
                        Nenhuma disciplina adicionada.
                      </p>

                    ) : (

                      itens.map(item => (

                        <CartaoDisciplinaPlanejada
                          key={item.id_item_planejamento}

                          item={item}

                          disciplina={
                                disciplinasPorId.get(
                                item.id_item_matriz
                                )
                            }

                            ocupado={ocupado}

                            aoRemover={() => {
                                aoRemoverDisciplina(item);
                            }}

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

    </section>
  );
}
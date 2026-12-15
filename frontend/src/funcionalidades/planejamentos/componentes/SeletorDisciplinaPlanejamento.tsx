import {
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';

import {
  Botao,
} from '../../../componentes/Botao';

import {
  DialogoTrilha,
} from '../../../componentes/DialogoTrilha';

import {
  AvisoAcesso,
} from '../../autenticacao/componentes/AvisoAcesso';

import type {
  MatrizDisciplinaApi,
} from '../../../dados/repositorioCatalogo';

import type {
  DetalhePlanejamentoApi,
  SemestrePlanejamentoApi,
} from '../tipos';
import { IndicadorOperacaoPlanejamento } from './IndicadorOperacaoPlanejamento';


type FiltroDisciplina =
  | 'TODAS'
  | 'OBRIGATORIA'
  | 'OPTATIVA';


const FILTROS: {
  valor: FiltroDisciplina;
  rotulo: string;
}[] = [
  { valor: 'TODAS', rotulo: 'Todas' },
  { valor: 'OBRIGATORIA', rotulo: 'Obrigatórias' },
  { valor: 'OPTATIVA', rotulo: 'Optativas' },
];


interface PropriedadesSeletorDisciplina {
  planejamento: DetalhePlanejamentoApi;
  catalogo: MatrizDisciplinaApi[];
  semestre: SemestrePlanejamentoApi;
  ocupado: boolean;
  mensagemOperacao: string;
  erro: string;
  aoAdicionar: (disciplina: MatrizDisciplinaApi) => void;
  aoFechar: () => void;
}


function normalizarBusca(texto: string): string {

  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('pt-BR')
    .trim();
}


export function SeletorDisciplinaPlanejamento({
  planejamento,
  catalogo,
  semestre,
  ocupado,
  mensagemOperacao,
  erro,
  aoAdicionar,
  aoFechar,
}: PropriedadesSeletorDisciplina) {

  const idBusca = useId();
  const campoBusca = useRef<HTMLInputElement>(null);
  const botaoInclusao = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (ocupado || !botaoInclusao.current) return;

    const botao = botaoInclusao.current;
    botaoInclusao.current = null;
    const foco = document.activeElement;
    if (foco === document.body || foco === campoBusca.current?.closest('dialog')) {
      (botao.isConnected ? botao : campoBusca.current)?.focus({ preventScroll: true });
    }
  }, [ocupado, planejamento]);

  const [busca, definirBusca] = useState('');

  const [filtro, definirFiltro] =
    useState<FiltroDisciplina>('TODAS');


  // Disciplinas que já estão no planejamento

  const disciplinasPlanejadas = new Set(
    planejamento.semestres.flatMap(
      semestre => semestre.disciplinas.map(
        item => item.id_item_matriz
      )
    )
  );


  // Disciplinas que ainda podem ser adicionadas

  const disponiveis = catalogo.filter(

    disciplina =>
      !disciplinasPlanejadas.has(
        disciplina.id_item_matriz
      )

  );


  // Aplicar a busca e o filtro

  const resultados = disponiveis.filter(
    disciplina => {

      const correspondeAoTipo =
        filtro === 'TODAS' ||
        disciplina.tipo.toUpperCase() === filtro;

      const correspondeABusca =
        normalizarBusca(
          `${disciplina.codigo} ${disciplina.nome}`
        ).includes(
          normalizarBusca(busca)
        );

      return (
        correspondeAoTipo &&
        correspondeABusca
      );
    }
  );


  return (
    <DialogoTrilha
      titulo="Adicionar disciplinas"
      ocupado={ocupado}
      aoFechar={aoFechar}
    >

      <div className="catalogo-planejamento">

        <div className="catalogo-planejamento__controles">
          <div className="catalogo-planejamento__destino">
            <span className="catalogo-planejamento__destino-icone" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="19" height="19" fill="none"
                stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="5" width="18" height="16" rx="3" />
                <path d="M7 3v4m10-4v4M3 10h18m-9 3v5m-2.5-2.5h5" />
              </svg>
            </span>
            <div>
              <span>Adicionar ao planejamento</span>
              <strong>{semestre.nome}</strong>
            </div>
          </div>
          <div className="catalogo-planejamento__ferramentas">
            <div className="catalogo-planejamento__busca">

              <label htmlFor={idBusca}>
                Buscar disciplina
              </label>

              <div className="catalogo-planejamento__campo">

                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  aria-hidden="true"
                >
                  <circle cx="10.5" cy="10.5" r="6.5" />
                  <path d="m16 16 5 5" />
                </svg>

                <input
                  ref={campoBusca}
                  id={idBusca}
                  type="search"
                  value={busca}
                  autoComplete="off"
                  autoFocus
                  disabled={ocupado}
                  placeholder="Nome ou código da disciplina"
                  onChange={evento => {
                    definirBusca(evento.target.value);
                  }}
                />

              </div>

            </div>
            <p
              className="catalogo-planejamento__contador"
              role="status"
            >

              {resultados.length}{' '}

              {resultados.length === 1
                ? 'disciplina disponível'
                : 'disciplinas disponíveis'}

            </p>
          </div>

          <div
            className="catalogo-planejamento__filtros"
            role="group"
            aria-label="Tipo de disciplina"
          >

            {FILTROS.map(opcao => (

              <Botao
                key={opcao.valor}
                variante="secundario"
                aria-pressed={
                  filtro === opcao.valor
                }
                disabled={ocupado}
                onClick={() => {
                  definirFiltro(opcao.valor);
                }}
              >
                {opcao.rotulo}
              </Botao>

            ))}

          </div>

        </div>

        {erro && (
          <div className="catalogo-planejamento__retorno">
            <AvisoAcesso mensagem={erro} />
          </div>
        )}

        <div
          className="catalogo-planejamento__resultados"
          role="region"
          aria-label="Disciplinas disponíveis"
          tabIndex={0}
        >

          {resultados.map(disciplina => {

            const optativa =
              disciplina.tipo.toUpperCase() ===
              'OPTATIVA';

            return (
              <article
                key={disciplina.id_item_matriz}
                className={
                  'disciplina-planejada catalogo-planejamento__disciplina' +
                  (optativa
                    ? ' disciplina-planejada--optativa'
                    : '')
                }
              >

                <div className="disciplina-planejada__cabecalho">

                  <span className="disciplina-planejada__codigo">
                    {disciplina.codigo}
                  </span>

                  <span className="disciplina-planejada__creditos">
                    {disciplina.creditos} cr
                  </span>

                </div>

                <h3 className="disciplina-planejada__nome">
                  {disciplina.nome}
                </h3>

                <div className="disciplina-planejada__detalhes">

                  <span className="disciplina-planejada__tipo">

                    {optativa
                      ? 'Optativa'
                      : disciplina.tipo.toUpperCase() === 'OBRIGATORIA'
                        ? 'Obrigatória'
                        : disciplina.tipo}

                  </span>

                  <span>
                    {disciplina.horas} h
                  </span>

                </div>

                {disciplina.semestre > 0 && (
                  <span className="catalogo-planejamento__semestre">
                    {disciplina.semestre}º semestre na matriz
                  </span>
                )}

                <Botao
                  variante="secundario"
                  className="catalogo-planejamento__adicionar"
                  aria-label={
                    `Adicionar ${disciplina.nome} ao ${semestre.nome}`
                  }
                  disabled={ocupado}
                  onClick={evento => {
                    botaoInclusao.current = evento.currentTarget;
                    aoAdicionar(disciplina);
                  }}
                >
                  + Adicionar
                </Botao>

              </article>
            );

          })}


          {resultados.length === 0 && (

            <div className="catalogo-planejamento__vazio">

              <p>

                {catalogo.length === 0

                  ? 'Não há disciplinas cadastradas nesta matriz curricular.'

                  : disponiveis.length === 0

                    ? 'Todas as disciplinas já estão no planejamento.'

                    : 'Nenhuma disciplina encontrada. Experimente outra busca ou filtro.'}

              </p>

            </div>

          )}

        </div>

        <div className="dialogo-trilha__acoes">
          <IndicadorOperacaoPlanejamento mensagem={mensagemOperacao} />
          <Botao variante="secundario" onClick={aoFechar} disabled={ocupado}>
            Fechar
          </Botao>
        </div>

      </div>

    </DialogoTrilha>
  );
}

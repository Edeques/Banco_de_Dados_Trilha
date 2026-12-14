import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type DragEvent,
} from 'react';
import { createPortal } from 'react-dom';

import { Botao } from '../../../componentes/Botao';
import type { MatrizDisciplinaApi } from '../../../dados/repositorioCatalogo';
import type { ItemPlanejamentoApi, SemestrePlanejamentoApi } from '../tipos';


interface PropriedadesCartaoDisciplina {
  item: ItemPlanejamentoApi;
  disciplina?: MatrizDisciplinaApi;
  possuiDependencia: boolean;
  semestresDestino: SemestrePlanejamentoApi[];
  ocupado: boolean;
  arrastando: boolean;
  insercao?: 'antes' | 'depois';
  podeArrastar: boolean;
  podeSubir: boolean;
  podeDescer: boolean;
  aoIniciarArraste: (evento: DragEvent<HTMLElement>) => void;
  aoEncerrarArraste: () => void;
  aoMoverParaSemestre: (idDestino: number) => void;
  aoSubir: () => void;
  aoDescer: () => void;
  aoRemover: () => void;
}

interface PosicaoMenu {
  top: number;
  left: number;
}


type EtapaMenu = 'acoes' | 'destinos';


export function CartaoDisciplinaPlanejada({
  item,
  disciplina,
  possuiDependencia,
  semestresDestino,
  ocupado,
  arrastando,
  insercao,
  podeArrastar,
  podeSubir,
  podeDescer,
  aoIniciarArraste,
  aoEncerrarArraste,
  aoMoverParaSemestre,
  aoSubir,
  aoDescer,
  aoRemover,
}: PropriedadesCartaoDisciplina) {
  const optativa = disciplina?.tipo.toUpperCase() === 'OPTATIVA';
  const nomeDisciplina = disciplina?.nome ?? `item ${item.id_item_matriz}`;
  const arrastavel = !ocupado && podeArrastar;

  const acionadorMenu = useRef<HTMLButtonElement>(null);
  const menuFlutuante = useRef<HTMLDivElement>(null);
  const [menuAberto, definirMenuAberto] = useState(false);
  const [etapaMenu, definirEtapaMenu] = useState<EtapaMenu>('acoes');
  const [posicaoMenu, definirPosicaoMenu] = useState<PosicaoMenu | null>(null);

  function fecharMenu(restaurarFoco = true) {
    definirMenuAberto(false);
    definirEtapaMenu('acoes');
    definirPosicaoMenu(null);
    if (restaurarFoco) {
      acionadorMenu.current?.focus({ preventScroll: true });
    }
  }

  useEffect(() => {
    if (ocupado || arrastando) fecharMenu(false);
  }, [ocupado, arrastando]);

  useLayoutEffect(() => {
    if (!menuAberto) return;

    const atualizarPosicao = () => {
      const acionador = acionadorMenu.current;
      const painel = menuFlutuante.current;
      if (!acionador || !painel) return;

      const limitesAcionador = acionador.getBoundingClientRect();
      const limitesPainel = painel.getBoundingClientRect();
      const margem = 10;
      const intervalo = 7;
      const larguraViewport = document.documentElement.clientWidth || window.innerWidth;
      const alturaViewport = window.innerHeight;
      const larguraPainel = Math.min(limitesPainel.width, larguraViewport - margem * 2);
      const alturaPainel = Math.min(limitesPainel.height, alturaViewport - margem * 2);

      const espacoAbaixo = alturaViewport - limitesAcionador.bottom - intervalo - margem;
      const espacoAcima = limitesAcionador.top - intervalo - margem;
      const abrirAcima = espacoAbaixo < alturaPainel && espacoAcima > espacoAbaixo;

      const top = abrirAcima
        ? Math.max(margem, limitesAcionador.top - alturaPainel - intervalo)
        : Math.min(
            alturaViewport - alturaPainel - margem,
            limitesAcionador.bottom + intervalo,
          );

      const left = Math.min(
        Math.max(margem, limitesAcionador.right - larguraPainel),
        larguraViewport - larguraPainel - margem,
      );

      definirPosicaoMenu(atual => (
        atual && Math.abs(atual.top - top) < 1 && Math.abs(atual.left - left) < 1
          ? atual
          : { top, left }
      ));
    };

    atualizarPosicao();
    window.addEventListener('resize', atualizarPosicao);
    window.addEventListener('scroll', atualizarPosicao, true);

    return () => {
      window.removeEventListener('resize', atualizarPosicao);
      window.removeEventListener('scroll', atualizarPosicao, true);
    };
  }, [menuAberto, etapaMenu, semestresDestino.length]);

  useEffect(() => {
    if (!menuAberto) return;

    function tratarCliqueFora(evento: PointerEvent) {
      const alvo = evento.target;
      if (!(alvo instanceof Node)) return;
      if (acionadorMenu.current?.contains(alvo) || menuFlutuante.current?.contains(alvo)) return;
      fecharMenu(false);
    }

    function tratarTecla(evento: KeyboardEvent) {
      if (evento.key !== 'Escape') return;
      evento.preventDefault();
      evento.stopPropagation();
      fecharMenu();
    }

    document.addEventListener('pointerdown', tratarCliqueFora, true);
    document.addEventListener('keydown', tratarTecla, true);

    return () => {
      document.removeEventListener('pointerdown', tratarCliqueFora, true);
      document.removeEventListener('keydown', tratarTecla, true);
    };
  }, [menuAberto]);

  useEffect(() => {
    if (!menuAberto) return;
    const primeiroBotao = menuFlutuante.current?.querySelector<HTMLButtonElement>(
      'button:not(:disabled)',
    );
    primeiroBotao?.focus({ preventScroll: true });
  }, [menuAberto, etapaMenu]);

  function iniciarArraste(evento: DragEvent<HTMLElement>) {
    const alvo = evento.target instanceof Element ? evento.target : null;
    if (alvo?.closest('button, summary, a, input, select, textarea')) {
      evento.preventDefault();
      return;
    }
    aoIniciarArraste(evento);
  }

  function alternarMenu() {
    if (ocupado) return;
    if (menuAberto) {
      fecharMenu(false);
      return;
    }
    definirEtapaMenu('acoes');
    definirPosicaoMenu(null);
    definirMenuAberto(true);
  }

  function escolherDestino(idDestino: number) {
    if (ocupado || !semestresDestino.some(semestre => semestre.id_semestre_planejamento === idDestino)) {
      return;
    }
    fecharMenu();
    aoMoverParaSemestre(idDestino);
  }

  function excluirDisciplina() {
    fecharMenu();
    aoRemover();
  }

  const menuPortal = menuAberto && typeof document !== 'undefined'
    ? createPortal(
        <div
          ref={menuFlutuante}
          className="disciplina-planejada__menu-flutuante"
          role="menu"
          aria-label={etapaMenu === 'acoes' ? `Ações de ${nomeDisciplina}` : `Mover ${nomeDisciplina} para outro semestre`}
          data-etapa-menu={etapaMenu}
          style={{
            top: posicaoMenu?.top ?? -10000,
            left: posicaoMenu?.left ?? -10000,
            visibility: posicaoMenu ? 'visible' : 'hidden',
          }}
        >
          {etapaMenu === 'acoes' ? (
            <>
              <Botao
                variante="texto"
                className="disciplina-planejada__menu-opcao disciplina-planejada__menu-mover"
                disabled={ocupado || semestresDestino.length === 0}
                role="menuitem"
                onClick={() => definirEtapaMenu('destinos')}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M4 12h15m-6-6 6 6-6 6" />
                </svg>
                <span>Mover</span>
                <svg className="disciplina-planejada__menu-chevron" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="m9 5 7 7-7 7" />
                </svg>
              </Botao>
              <Botao
                variante="destrutivo"
                className="disciplina-planejada__menu-opcao disciplina-planejada__menu-excluir"
                disabled={ocupado}
                role="menuitem"
                onClick={excluirDisciplina}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v5m4-5v5" />
                </svg>
                <span>Excluir</span>
              </Botao>
            </>
          ) : (
            <>
              <Botao
                variante="texto"
                className="disciplina-planejada__menu-opcao disciplina-planejada__menu-voltar"
                role="menuitem"
                onClick={() => definirEtapaMenu('acoes')}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M19 12H5m7-7-7 7 7 7" />
                </svg>
                <span>Escolher semestre</span>
              </Botao>
              <div className="disciplina-planejada__menu-destinos" role="group" aria-label="Semestres disponíveis">
                {semestresDestino.length > 0 ? semestresDestino.map(semestre => (
                  <Botao
                    key={semestre.id_semestre_planejamento}
                    variante="texto"
                    className="disciplina-planejada__menu-opcao disciplina-planejada__menu-destino"
                    role="menuitem"
                    disabled={ocupado}
                    onClick={() => escolherDestino(semestre.id_semestre_planejamento)}
                  >
                    <span>{semestre.nome}</span>
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="m9 5 7 7-7 7" />
                    </svg>
                  </Botao>
                )) : (
                  <p className="disciplina-planejada__menu-sem-destinos">
                    Não há outros semestres disponíveis.
                  </p>
                )}
              </div>
            </>
          )}
        </div>,
        document.body,
      )
    : null;

  return (
    <>
      <article
        data-item-planejamento={item.id_item_planejamento}
        data-insercao={insercao}
        data-arrastando={arrastando || undefined}
        tabIndex={arrastavel ? 0 : -1}
        aria-label={nomeDisciplina}
        aria-roledescription="disciplina arrastável"
        aria-keyshortcuts={podeSubir || podeDescer ? 'Alt+ArrowUp Alt+ArrowDown' : undefined}
        aria-description={podeSubir || podeDescer ? 'Use Alt mais seta para cima ou para baixo para reordenar.' : undefined}
        draggable={arrastavel}
        onKeyDown={evento => {
          if (evento.target !== evento.currentTarget || !evento.altKey || ocupado) return;
          if (evento.key === 'ArrowUp' && podeSubir) {
            evento.preventDefault();
            aoSubir();
          } else if (evento.key === 'ArrowDown' && podeDescer) {
            evento.preventDefault();
            aoDescer();
          }
        }}
        onDragStart={iniciarArraste}
        onDragEnd={aoEncerrarArraste}
        className={
          'disciplina-planejada disciplina-planejada--linha' +
          (arrastavel ? ' disciplina-planejada--arrastavel' : '') +
          (optativa ? ' disciplina-planejada--optativa' : '') +
          (!disciplina ? ' disciplina-planejada--indisponivel' : '') +
          (possuiDependencia ? ' disciplina-planejada--com-dependencia' : '')
        }
      >
        <div className="disciplina-planejada__linha">
          <div className="disciplina-planejada__conteudo-linha">
            <div className="disciplina-planejada__identificacao">
              <h4 className="disciplina-planejada__nome">
                {disciplina?.nome ?? 'Disciplina indisponível'}
              </h4>
              {optativa && (
                <span className="disciplina-planejada__tipo">Optativa</span>
              )}
            </div>
            {!disciplina && (
              <p className="disciplina-planejada__indisponibilidade">
                Dados curriculares indisponíveis.
              </p>
            )}
          </div>

          <button
            ref={acionadorMenu}
            type="button"
            className="disciplina-planejada__menu-acionador"
            data-acao-disciplina="menu"
            aria-label={`Ações de ${nomeDisciplina}`}
            aria-haspopup="menu"
            aria-expanded={menuAberto}
            disabled={ocupado}
            onClick={alternarMenu}
          >
            <span aria-hidden="true">⋮</span>
          </button>
        </div>
      </article>
      {menuPortal}
    </>
  );
}

import '../../../styles/fluxograma.css';
import { CarregamentoSobreposto } from '../../../componentes/CarregamentoSobreposto';
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Botao } from '../../../componentes/Botao';
import { useCarregamentoDemorado } from '../../../infraestrutura/useCarregamentoDemorado';
import type { DisciplinaFluxo } from '../../progresso/modelo/tipos';
import { limparErroEscrita, selecionarOptativa } from '../../progresso/servicos/repositorioProgresso';
import { useProgresso } from '../../progresso/servicos/useProgresso';
import { FeedbackProgresso } from '../../progresso/componentes/FeedbackProgresso';
import { desenharLigacoes, indexarDependencias, obterCaminho, type ModoDependencias } from '../servicos/dependencias';
import { CartaoDisciplina, estadoVisual } from './CartaoDisciplina';
import { EscolhaOptativas } from './EscolhaOptativas';
import { PainelDetalhesDisciplina } from './PainelDetalhesDisciplina';

const MODOS: [ModoDependencias, string][] = [
  ['completo', 'Caminho completo'], ['anteriores', 'Pré-requisitos'], ['posteriores', 'Disciplinas posteriores'],
];
type Linha = ReturnType<typeof desenharLigacoes>[number];

export function TelaFluxograma() {
  const estado = useProgresso();
  const { visao, pendente } = estado;
  const atualizacaoDemorada = useCarregamentoDemorado(estado.atualizando);
  const carregando = estado.escrevendo || (estado.consultando && (!estado.atualizando || atualizacaoDemorada));
  const [foco, definirFoco] = useState<number | null>(null);
  const [detalhes, definirDetalhes] = useState(false);
  const [modo, definirModo] = useState<ModoDependencias>('completo');
  const [zoom, definirZoom] = useState(100);
  const [telaCheia, definirTelaCheia] = useState(false);
  const [linhas, definirLinhas] = useState<Linha[]>([]);
  const [acaoOptativa, definirAcaoOptativa] = useState(false);
  const painel = useRef<HTMLElement>(null);
  const panorama = useRef<HTMLDivElement>(null);
  const idSeta = useId();

  const disciplinas = visao?.disciplinas;
  const temVisao = !!visao;
  const { porId, semestres, optativas } = useMemo(() => {
    const porId = new Map<number, DisciplinaFluxo>();
    const porSemestre = new Map<number, DisciplinaFluxo[]>();
    const optativas: DisciplinaFluxo[] = [];
    for (const disciplina of disciplinas ?? []) {
      porId.set(disciplina.id_item_matriz, disciplina);
      if (disciplina.tipo === 'OPTATIVA') {
        optativas.push(disciplina);
      } else {
        const grupo = porSemestre.get(disciplina.semestre) ?? [];
        grupo.push(disciplina);
        porSemestre.set(disciplina.semestre, grupo);
      }
    }
    const semestres = [...porSemestre].sort(([a], [b]) => a - b)
      .map(([numero, itens]) => ({ id: numero, titulo: `Semestre ${numero}`, itens }));
    if (optativas.length) {
      semestres.push({ id: 0, titulo: 'Minhas optativas', itens: optativas.filter(item => item.optativa_selecionada) });
    }
    return { porId, semestres, optativas };
  }, [disciplinas]);

  const disciplinaFoco = foco === null ? undefined : porId.get(foco);
  const focoValido = disciplinaFoco?.id_item_matriz;
  const indiceDependencias = useMemo(() => disciplinas && indexarDependencias(disciplinas), [disciplinas]);
  const caminho = useMemo(() => indiceDependencias && focoValido !== undefined
    ? obterCaminho(indiceDependencias, focoValido, modo) : null, [indiceDependencias, focoValido, modo]);

  useLayoutEffect(() => {
    const elemento = panorama.current;
    const relacoes = caminho?.relacoes;
    if (!elemento || !caminho || !relacoes?.length) {
      definirLinhas(atuais => atuais.length ? [] : atuais);
      return;
    }

    // Uma rota pode atravessar cartões atenuados. Medir só os que estão em foco ou ligados.
    const cartoes = elemento.querySelectorAll<HTMLElement>('[data-disciplina-id]');
    const alvos = new Set([...cartoes].filter(cartao =>
      caminho.ids.has(Number(cartao.dataset.disciplinaId)),
    ));
    function medir() {
      if (!elemento) return;
      const area = elemento.getBoundingClientRect();
      const escala = zoom / 100;
      const limites = new Map<number, { esquerda: number; direita: number; topo: number; altura: number }>();
      for (const cartao of alvos) {
        const retangulo = cartao.getBoundingClientRect();
        const caixa = {
          esquerda: (retangulo.left - area.left) / escala,
          direita: (retangulo.right - area.left) / escala,
          topo: (retangulo.top - area.top) / escala,
          altura: retangulo.height / escala,
        };
        limites.set(Number(cartao.dataset.disciplinaId), caixa);
      }
      const corredor = Number.parseFloat(getComputedStyle(elemento).getPropertyValue('--fluxo-corredor'));
      const novas = desenharLigacoes(relacoes ?? [], limites, corredor);
      definirLinhas(atuais => {
        const iguais = atuais.length === novas.length && atuais.every((linha, indice) =>
          linha.chave === novas[indice]?.chave && linha.caminho === novas[indice]?.caminho,
        );
        return iguais ? atuais : novas;
      });
    }

    let quadro: number | undefined;
    function agendarMedicao() {
      if (quadro !== undefined) return;
      quadro = requestAnimationFrame(() => {
        quadro = undefined;
        medir();
      });
    }
    agendarMedicao();
    const observador = new ResizeObserver(agendarMedicao);
    observador.observe(elemento);
    cartoes.forEach(cartao => observador.observe(cartao));
    // O hover do protótipo desloca o cartão em 2 px. Recalcular ao fim
    // da transição evita manter uma seta na posição transitória do cartão.
    function aoTerminarTransicao(evento: TransitionEvent) {
      if (evento.propertyName === 'transform' && evento.target instanceof HTMLElement
        && alvos.has(evento.target)) agendarMedicao();
    }
    elemento.addEventListener('transitionend', aoTerminarTransicao);
    window.addEventListener('resize', agendarMedicao);
    return () => {
      if (quadro !== undefined) cancelAnimationFrame(quadro);
      observador.disconnect();
      elemento.removeEventListener('transitionend', aoTerminarTransicao);
      window.removeEventListener('resize', agendarMedicao);
    };
  }, [caminho, zoom, telaCheia]);

  useEffect(() => {
    if (!temVisao) return;
    const elemento = painel.current;
    function atualizarTelaCheia() {
      definirTelaCheia(document.fullscreenElement === elemento);
    }
    document.addEventListener('fullscreenchange', atualizarTelaCheia);
    return () => {
      document.removeEventListener('fullscreenchange', atualizarTelaCheia);
      if (elemento && document.fullscreenElement === elemento) void document.exitFullscreen().catch(() => {});
    };
  }, [temVisao]);

  useEffect(() => {
    function usarEscape(evento: KeyboardEvent) {
      if (evento.key !== 'Escape' || detalhes || carregando) return;
      if (telaCheia && !document.fullscreenElement) definirTelaCheia(false);
      definirFoco(null);
      definirModo('completo');
    }
    document.addEventListener('keydown', usarEscape);
    return () => {
      document.removeEventListener('keydown', usarEscape);
    };
  }, [carregando, detalhes, telaCheia]);

  async function alternarTelaCheia() {
    const elemento = painel.current;
    if (!elemento) return;
    if (document.fullscreenElement === elemento) {
      try {
        await document.exitFullscreen();
        return;
      } catch {
        // O estado acompanha a API fullscreen quando ela está ativa.
        return;
      }
    }
    if (telaCheia) {
      definirTelaCheia(false);
      return;
    }
    try {
      await elemento.requestFullscreen();
      if (painel.current !== elemento) {
        if (document.fullscreenElement === elemento) await document.exitFullscreen();
        return;
      }
    } catch {
      // O mesmo painel continua utilizável com ampliação por CSS.
      if (painel.current === elemento) definirTelaCheia(true);
    }
  }

  const selecionarCartao = useCallback((id: number, ativo: boolean) => {
    limparErroEscrita();
    definirAcaoOptativa(false);
    if (ativo) {
      definirDetalhes(true);
    } else {
      definirFoco(id);
    }
  }, []);

  function fecharDetalhes() {
    definirDetalhes(false);
    definirFoco(null);
    definirModo('completo');
  }

  const recuperar = !!estado.erroConsulta || estado.requerConsulta;
  return (
    <section className="fluxograma-aluno" data-escrevendo={estado.escrevendo || undefined} aria-labelledby="titulo-fluxograma">
      <header className="fluxograma-aluno__titulo">
        <h1 className="titulo-pagina" id="titulo-fluxograma">Fluxograma curricular</h1>
      </header>
      {!visao ? (
        estado.erroConsulta ? <FeedbackProgresso mensagem={estado.erroConsulta} recuperar consultando={estado.consultando} />
          : <p role="status">Carregando fluxograma…</p>
      ) : (
        <>
          <section ref={painel} className="fluxo-painel" data-tela-cheia={telaCheia} aria-label="Fluxograma por semestre">
            {visao.bloqueado_por_oferta && (
              <div className="fluxo-aviso fluxo-aviso--oferta" role="note">
                <span className="fluxo-aviso__icone" aria-hidden="true">i</span>
                <div><strong>Oferta de matrícula publicada</strong><p>A alteração de situação fica indisponível durante a oferta.</p></div>
              </div>
            )}
            {!detalhes && !acaoOptativa && <FeedbackProgresso mensagem={estado.erroConsulta || estado.erroEscrita}
              recuperar={recuperar} consultando={estado.consultando} />}
            <div className="fluxo-ferramentas">
              <ul className="fluxo-legenda" aria-label="Legenda">
                <li data-estado="cursada"><i aria-hidden="true" />Cursada</li>
                <li data-estado="cursando"><i aria-hidden="true" />Cursando</li>
                <li data-estado="liberada"><i aria-hidden="true" />Liberada para cursar</li>
                <li data-estado="bloqueada"><i aria-hidden="true" />Bloqueada por requisitos</li>
                {visao.bloqueado_por_oferta && <li data-estado="ofertada"><i aria-hidden="true" />Ofertada e liberada</li>}
              </ul>
              <div className="fluxo-acoes">
                <label className="fluxo-zoom">
                  <span>Zoom</span><input aria-label="Zoom do fluxograma" type="range" min={50} max={150} step={5}
                    value={zoom} onChange={evento => definirZoom(Number(evento.target.value))} />
                  <output>{zoom}%</output>
                </label>
                <Botao className="fluxo-tela-cheia" aria-pressed={telaCheia} onClick={() => void alternarTelaCheia()}>
                  <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2"
                    strokeLinecap="round" strokeLinejoin="round">
                    <path d="m15 15 6 6M15 9l6-6M21 16v5h-5M21 8V3h-5M3 16v5h5m-5 0 6-6M3 8V3h5m1 6L3 3" />
                  </svg>
                  {telaCheia ? 'Sair da tela cheia' : 'Tela cheia'}
                </Botao>
              </div>
            </div>

            <div className="fluxo-foco" data-estado={disciplinaFoco && estadoVisual(disciplinaFoco)}>
              <div className="fluxo-foco__titulo">
                {disciplinaFoco && <span className="fluxo-foco__codigo">{disciplinaFoco.codigo}</span>}
                <div>
                  <strong>{disciplinaFoco?.nome ?? 'Explore as dependências'}</strong>
                  {disciplinaFoco ? (
                    <span className="fluxo-foco__instrucao">{visao.bloqueado_por_oferta
                      ? 'Clique novamente na disciplina para ver os detalhes'
                      : 'Clique novamente na disciplina para indicar situação'}</span>
                  ) : <span>Selecione uma disciplina para destacar o caminho.</span>}
                </div>
              </div>
              {disciplinaFoco && (
                <div className="fluxo-modos" role="group" aria-label="Caminho de dependências">
                  {MODOS.map(([valor, rotulo]) => (
                    <button type="button" key={valor} aria-pressed={modo === valor} onClick={() => definirModo(valor)}>{rotulo}</button>
                  ))}
                </div>
              )}
            </div>

            <div className="fluxo-rolagem" role="region" tabIndex={0} aria-label="Disciplinas por semestre. Role para ver todas as colunas.">
              {semestres.length === 0 ? <p className="fluxo-vazio">Nenhuma disciplina disponível nesta matriz.</p> : (
                <div className="fluxo-panorama" ref={panorama} style={{ zoom: `${zoom}%` }}
                  onClick={evento => {
                    if (detalhes || !(evento.target instanceof Element) || evento.target.closest('[data-disciplina-id]')) return;
                    definirFoco(null);
                    definirModo('completo');
                  }}>
                  <svg className="fluxo-ligacoes" aria-hidden="true" width="100%" height="100%">
                    <defs><marker id={idSeta} viewBox="0 0 10 10" refX="8.3" refY="5" markerUnits="userSpaceOnUse"
                      markerWidth="9" markerHeight="9" orient="auto">
                      <path d="M1 1.2 L8.2 5 L1 8.8 Z" fill="#168c46" stroke="#168c46" strokeWidth="0.8" strokeLinejoin="round" />
                    </marker></defs>
                    {caminho && linhas.map(linha => (
                      <g key={linha.chave}>
                        <path className="fluxo-ligacoes__halo" d={linha.caminho} />
                        <path className="fluxo-ligacoes__caminho" d={linha.caminho} markerEnd={`url(#${idSeta})`} />
                        <circle className="fluxo-ligacoes__origem" cx={linha.x1} cy={linha.y1} r="4" />
                      </g>
                    ))}
                  </svg>
                  {semestres.map(({ id, titulo, itens }) => (
                    <section key={id} className="fluxo-semestre" data-optativas={id === 0}>
                      <div className="fluxo-semestre__titulo">
                        <h2>{titulo}</h2><span>{itens.length} {itens.length === 1 ? 'disciplina' : 'disciplinas'}</span>
                      </div>
                      <div className="fluxo-semestre__cartoes">
                        {itens.length === 0 && <p>Nenhuma optativa selecionada.</p>}
                        {itens.map(disciplina => {
                          const ativa = focoValido === disciplina.id_item_matriz;
                          const relacionada = !!caminho?.ids.has(disciplina.id_item_matriz);
                          return <CartaoDisciplina key={disciplina.id_item_matriz}
                            id_item_matriz={disciplina.id_item_matriz} nome={disciplina.nome} codigo={disciplina.codigo}
                            situacao={disciplina.situacao} requisitos_atendidos={disciplina.requisitos_atendidos}
                            creditos={disciplina.creditos} min_creditos={disciplina.min_creditos} ofertada={disciplina.ofertada}
                            foco={ativa} relacionado={relacionada} atenuado={!!caminho && !relacionada} aoSelecionar={selecionarCartao} />;
                        })}
                      </div>
                    </section>
                  ))}
                </div>
              )}
            </div>
            <footer className="fluxo-painel__rodape">{visao.resumo.obrigatorias_total} obrigatórias · {optativas.length} optativas</footer>

            {detalhes && disciplinaFoco && <PainelDetalhesDisciplina disciplina={disciplinaFoco} disciplinasPorId={porId}
              estado={estado} aoFechar={fecharDetalhes} />}
          </section>
          <EscolhaOptativas optativas={optativas} disciplinasPorId={porId} resumo={visao.resumo}
            pendente={pendente && 'optativa_selecionada' in pendente ? pendente : null}
            indisponivel={estado.indisponivel} erro={acaoOptativa ? estado.erroConsulta || estado.erroEscrita : ''}
            recuperar={acaoOptativa && recuperar} consultando={estado.consultando}
            aoSelecionar={(id, selecionada) => {
              definirAcaoOptativa(true);
              void selecionarOptativa(id, selecionada);
            }} />
        </>
      )}
      {carregando && (
        <CarregamentoSobreposto mensagem={estado.escrevendo
          ? (pendente && 'optativa_selecionada' in pendente ? 'Salvando seleção de optativa…' : 'Salvando situação da disciplina…')
          : (estado.atualizando ? 'Atualizando progresso…' : 'Carregando progresso…')} />
      )}
    </section>
  );
}

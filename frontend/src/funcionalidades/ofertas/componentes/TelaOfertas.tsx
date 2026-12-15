import { useEffect, useRef, useState } from 'react';
import { Botao } from '../../../componentes/Botao';
import { BotaoVoltar } from '../../../componentes/BotaoVoltar';
import { CarregamentoSobreposto } from '../../../componentes/CarregamentoSobreposto';
import { DialogoTrilha } from '../../../componentes/DialogoTrilha';
import { NotificacaoTemporaria } from '../../../componentes/NotificacaoTemporaria';
import { ErroApi, mensagemApi, resultadoIncerto } from '../../../infraestrutura/api';
import { useAtualizacaoAutomatica } from '../../../infraestrutura/useAtualizacaoAutomatica';
import { consultarCatalogoOferta, excluirOferta, listarOfertasGestao, mudarSituacaoOferta, obterOfertasGestaoEmCache, prazoTransicaoOferta, salvarOferta } from '../repositorioOfertas';
import { dataCivil, formatarEncontro, SITUACOES, validarDadosOferta } from '../regrasOfertas';
import type { CatalogoOferta, OfertaCoordenacao } from '../tipos';
import { FormularioOferta } from './FormularioOferta';

type Acao = 'publicacao' | 'cancelamento' | 'exclusao';
type Edicao = { oferta?: OfertaCoordenacao };
const VALIDADE_CATALOGO_MS = 15_000;
const CONFIRMACOES: Record<Acao, { titulo: string; verbo: string; mensagem: string }> = {
  publicacao: { titulo: 'Agendar publicação?', verbo: 'Agendar publicação', mensagem: 'A oferta será aberta automaticamente na data de início e ficará disponível até o fim do dia de encerramento. Os bloqueios acadêmicos valem durante esse período.' },
  cancelamento: { titulo: 'Cancelar oferta?', verbo: 'Cancelar oferta', mensagem: 'A oferta ficará indisponível para os alunos e seu registro permanecerá no histórico.' },
  exclusao: { titulo: 'Excluir rascunho?', verbo: 'Excluir', mensagem: 'O rascunho, suas disciplinas e seus encontros serão excluídos definitivamente.' },
};

function CartaoOferta({ oferta, outraConfirmada, desabilitado, aoEditar, aoAcao, aoAviso }: {
  oferta: OfertaCoordenacao; outraConfirmada: boolean; desabilitado: boolean;
  aoEditar: () => void; aoAcao: (acao: Acao) => void; aoAviso: (mensagem: string) => void;
}) {
  const [detalhesAbertos, definirDetalhesAbertos] = useState(false);
  const rascunho = oferta.status === 'RASCUNHO';
  const editavel = rascunho || oferta.status === 'AGENDADA' || oferta.status === 'PUBLICADA';
  const impedimento = rascunho && (outraConfirmada ? 'Já existe uma oferta agendada ou publicada neste curso.' : validarDadosOferta({
    semestre_letivo: oferta.semestre_letivo,
    data_publicacao: oferta.dia_publicacao,
    data_encerramento: oferta.dia_encerramento,
    disciplinas: oferta.disciplinas,
  }, 'AGENDADA'));
  return <article className="oferta-cartao" data-status={oferta.status} data-historico={!editavel || undefined}>
    <header>
      <h3>Semestre {oferta.semestre_letivo}</h3>
      <span className="oferta-situacao" data-status={oferta.status}>{SITUACOES[oferta.status]}</span>
    </header>
    <dl className="oferta-metricas">
      <div><dt>Início</dt><dd>{dataCivil(oferta.dia_publicacao)}</dd></div>
      <div><dt>Encerramento</dt><dd>{dataCivil(oferta.dia_encerramento)}</dd></div>
    </dl>
    {editavel && <div className="oferta-acoes">
      {rascunho && <Botao disabled={desabilitado} onClick={() => { if (impedimento) aoAviso(impedimento); else aoAcao('publicacao'); }}>Agendar publicação</Botao>}
      <Botao variante="secundario" disabled={desabilitado} onClick={aoEditar}>Editar</Botao>
      <Botao variante="destrutivo" disabled={desabilitado} onClick={() => aoAcao(rascunho ? 'exclusao' : 'cancelamento')}>{rascunho ? 'Excluir' : 'Cancelar oferta'}</Botao>
    </div>}
    {rascunho && impedimento && <small className="oferta-ajuda">{impedimento}</small>}
    <details className="oferta-detalhes" onToggle={evento => definirDetalhesAbertos(evento.currentTarget.open)}>
      <summary>Ver disciplinas ({oferta.disciplinas.length})</summary>
      {detalhesAbertos && (oferta.disciplinas.length === 0
        ? <p>Nenhuma disciplina selecionada.</p>
        : <ul>{oferta.disciplinas.map(d => <li key={d.id_item_oferta}><strong>{d.codigo} · {d.nome}</strong>
          {d.encontros.length ? d.encontros.map(e => <small key={e.id_encontro}>{formatarEncontro(e)}</small>) : <small>Sem encontros cadastrados.</small>}</li>)}</ul>)}
    </details>
  </article>;
}

export function TelaOfertas({ aoVoltar }: { aoVoltar: () => void }) {
  const [ofertas, definirOfertas] = useState(obterOfertasGestaoEmCache);
  const [catalogo, definirCatalogo] = useState<CatalogoOferta | null>(null);
  const [edicao, definirEdicao] = useState<Edicao | null>(null);
  const [confirmacao, definirConfirmacao] = useState<{ acao: Acao; oferta: OfertaCoordenacao } | null>(null);
  const [erro, definirErro] = useState('');
  const [erroConsulta, definirErroConsulta] = useState('');
  const [recuperar, definirRecuperar] = useState(false);
  const [ocupado, definirOcupado] = useState(false);
  const [consultando, definirConsultando] = useState(true);
  const [tentativa, definirTentativa] = useState(0);
  const [limiteHistorico, definirLimiteHistorico] = useState(10);
  const [notificacao, definirNotificacao] = useState<{ id: number; texto: string; tipo: 'sucesso' | 'advertencia' }>();
  const escrita = useRef(false);
  const leitura = useRef<AbortController | null>(null);
  const consultaPendente = useRef(false);
  const catalogoEmCache = useRef<{ dados: CatalogoOferta; validoAte: number } | null>(null);
  const prazoConsultado = useRef<string | null>(null);
  const ativo = useRef(false);
  const acionador = useRef<HTMLElement | null>(null);
  const titulo = useRef<HTMLHeadingElement>(null);
  const confirmada = ofertas?.find(o => o.status === 'AGENDADA' || o.status === 'PUBLICADA');
  const prazo = prazoTransicaoOferta(confirmada);
  useEffect(() => { ativo.current = true; titulo.current?.focus(); return () => { ativo.current = false; leitura.current?.abort(); }; }, []);

  useEffect(() => {
    if (edicao) return;
    const controlador = new AbortController();
    leitura.current = controlador;
    consultaPendente.current = true;
    const { signal } = controlador;
    definirConsultando(true);
    definirErroConsulta('');
    listarOfertasGestao(signal, true).then(lista => {
      if (!signal.aborted) { definirOfertas(lista); definirRecuperar(false); }
    }).catch(falha => {
      if (!signal.aborted) definirErroConsulta(mensagemApi(falha, 'Não foi possível consultar as ofertas.'));
    }).finally(() => { if (!signal.aborted) { consultaPendente.current = false; definirConsultando(false); } });
    return () => controlador.abort();
  }, [edicao, tentativa]);

  useEffect(() => {
    if (!edicao) return;
    const cache = catalogoEmCache.current;
    if (cache && Date.now() < cache.validoAte) {
      definirCatalogo(cache.dados);
      definirErroConsulta('');
      definirConsultando(false);
      return;
    }
    const controlador = new AbortController();
    leitura.current = controlador;
    consultaPendente.current = true;
    definirCatalogo(null);
    definirErroConsulta('');
    definirConsultando(true);
    consultarCatalogoOferta(controlador.signal).then(dados => {
      if (!controlador.signal.aborted) {
        catalogoEmCache.current = { dados, validoAte: Date.now() + VALIDADE_CATALOGO_MS };
        definirCatalogo(dados);
      }
    }).catch(falha => {
      if (!controlador.signal.aborted) definirErroConsulta(mensagemApi(falha, 'Não foi possível consultar as disciplinas do curso.'));
    }).finally(() => { if (!controlador.signal.aborted) { consultaPendente.current = false; definirConsultando(false); } });
    return () => controlador.abort();
  }, [edicao, tentativa]);

  useAtualizacaoAutomatica({
    ativa: !edicao && !confirmacao && !ocupado && !recuperar && !consultando,
    prazo: prazo === prazoConsultado.current ? null : prazo,
    atualizar: origem => {
      if (consultaPendente.current) return;
      if (origem === 'prazo' && prazo && Date.parse(prazo) <= Date.now()) prazoConsultado.current = prazo;
      consultaPendente.current = true;
      definirConsultando(true);
      definirTentativa(n => n + 1);
    },
  });

  function fecharConfirmacao() {
    if (escrita.current) return;
    definirConfirmacao(null);
    requestAnimationFrame(() => { if (acionador.current?.isConnected) acionador.current.focus(); });
  }
  function voltarLista() {
    if (escrita.current) return;
    leitura.current?.abort();
    definirEdicao(null);
    definirConfirmacao(null);
    definirConsultando(true);
    definirErro('');
    definirTentativa(n => n + 1);
    requestAnimationFrame(() => titulo.current?.focus());
  }
  function notificar(texto: string, tipo: 'sucesso' | 'advertencia' = 'advertencia') {
    definirNotificacao(anterior => ({ id: (anterior?.id ?? 0) + 1, texto, tipo }));
  }

  async function executar(
    operacao: () => Promise<OfertaCoordenacao | undefined>,
    mensagem: string | ((oferta: OfertaCoordenacao | undefined) => string),
    idExcluido?: number,
  ) {
    if (escrita.current || consultaPendente.current || recuperar || consultando || erroConsulta) return;
    escrita.current = true;
    definirOcupado(true);
    definirErro('');
    try {
      const resultado = await operacao();
      if (!ativo.current) return;
      definirOfertas(lista => resultado ? [resultado, ...(lista ?? []).filter(o => o.id_oferta !== resultado.id_oferta)] : (lista ?? []).filter(o => o.id_oferta !== idExcluido));
      notificar(typeof mensagem === 'string' ? mensagem : mensagem(resultado), 'sucesso');
      definirEdicao(null);
      definirConfirmacao(null);
      definirConsultando(true);
      definirTentativa(n => n + 1);
      requestAnimationFrame(() => titulo.current?.focus());
    } catch (falha) {
      if (!ativo.current) return;
      const incerto = resultadoIncerto(falha);
      const requerConsulta = incerto || (falha instanceof ErroApi && [404, 409].includes(falha.status));
      if (requerConsulta) catalogoEmCache.current = null;
      definirRecuperar(requerConsulta);
      const texto = incerto ? 'Não foi possível confirmar a gravação. Consulte os dados antes de repetir qualquer operação.' : mensagemApi(falha, 'Não foi possível salvar a oferta.');
      definirErro(requerConsulta ? texto : '');
      if (!requerConsulta) notificar(texto, 'advertencia');
      definirConfirmacao(null);
    } finally {
      escrita.current = false;
      if (ativo.current) definirOcupado(false);
    }
  }
  const bloqueado = ocupado || consultando || recuperar || !!erroConsulta;
  const temDados = edicao ? catalogo !== null : ofertas !== null;
  const atuais = (ofertas ?? []).filter(o => o.status === 'PUBLICADA' || o.status === 'AGENDADA' || o.status === 'RASCUNHO')
    .sort((a, b) => Number(b.status !== 'RASCUNHO') - Number(a.status !== 'RASCUNHO') || b.id_oferta - a.id_oferta);
  const historico = (ofertas ?? []).filter(o => o.status === 'ENCERRADA' || o.status === 'CANCELADA').sort((a, b) => b.id_oferta - a.id_oferta);
  function abrirEdicao(oferta?: OfertaCoordenacao) {
    definirErro('');
    const cache = catalogoEmCache.current;
    const catalogoAtual = cache && Date.now() < cache.validoAte ? cache.dados : null;
    definirCatalogo(catalogoAtual);
    definirConsultando(catalogoAtual === null);
    definirEdicao({ oferta });
  }
  function cartao(o: OfertaCoordenacao) {
    return <CartaoOferta key={o.id_oferta} oferta={o} outraConfirmada={!!confirmada && confirmada.id_oferta !== o.id_oferta} desabilitado={bloqueado}
      aoEditar={() => abrirEdicao(o)} aoAviso={notificar} aoAcao={acao => {
        acionador.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        definirErro(''); definirConfirmacao({ acao, oferta: o });
      }} />;
  }
  return <section className="ofertas-tela" aria-labelledby={edicao && catalogo ? 'titulo-formulario-oferta' : !edicao ? 'titulo-ofertas' : undefined}>
    {!edicao && <div><BotaoVoltar rotulo="Voltar às matrizes" desabilitado={ocupado} aoVoltar={aoVoltar}>Voltar</BotaoVoltar></div>}
    {!edicao && <header className="oferta-cabecalho"><h1 id="titulo-ofertas" className="titulo-pagina" ref={titulo} tabIndex={-1}>Ofertas de matrícula</h1>
      <Botao disabled={bloqueado || !ofertas} onClick={() => abrirEdicao()}>+ Criar oferta</Botao></header>}
    {!ocupado && consultando && temDados && <small className="oferta-ajuda" role="status">Atualizando ofertas…</small>}
    {notificacao && <NotificacaoTemporaria key={notificacao.id} mensagem={notificacao.texto} tipo={notificacao.tipo} />}
    {recuperar && <div className="oferta-erro" role="alert"><p>{erro}</p><Botao variante="secundario" disabled={ocupado || consultando} onClick={voltarLista}>Consultar ofertas novamente{edicao ? ' e voltar à lista' : ''}</Botao></div>}
    {erroConsulta && <div className="oferta-erro" role="alert"><p>{erroConsulta}</p><Botao variante="secundario" disabled={consultando} onClick={() => definirTentativa(n => n + 1)}>Tentar novamente</Botao>{edicao && <Botao variante="texto" onClick={voltarLista}>Voltar às ofertas</Botao>}</div>}
    {!edicao && !recuperar && erro && <p className="oferta-erro" role="alert">{erro}</p>}
    {edicao ? catalogo && <FormularioOferta catalogo={catalogo} oferta={edicao.oferta} ocupado={ocupado} bloqueado={bloqueado} erro={recuperar ? '' : erro}
      aoSalvar={dados => void executar(() => salvarOferta(dados, edicao.oferta?.id_oferta), resultado => {
        if (!edicao.oferta) return 'Rascunho criado.';
        if (edicao.oferta.status === 'AGENDADA' && resultado?.status === 'PUBLICADA') return 'Oferta atualizada e publicada.';
        return 'Oferta atualizada.';
      })}
      aoVoltar={voltarLista} /> : ofertas && <>
      <section className="oferta-grupo" aria-labelledby="titulo-ofertas-atuais"><h2 id="titulo-ofertas-atuais">Ofertas atuais</h2>
        {!!atuais.length && <div className="oferta-grade">{atuais.map(cartao)}</div>}
        {!atuais.length && <p className="oferta-vazio">Nenhuma oferta agendada, publicada ou em rascunho.</p>}</section>
      <details className="oferta-historico"><summary><strong>Histórico de ofertas</strong><span className="oferta-historico__total">{historico.length}</span></summary>
        {!historico.length && <p className="oferta-vazio">Nenhuma oferta encerrada ou cancelada.</p>}
        <div className="oferta-grade">{historico.slice(0, limiteHistorico).map(cartao)}</div>
        {limiteHistorico < historico.length && <Botao variante="secundario" onClick={() => definirLimiteHistorico(n => n + 10)}>Mostrar mais ofertas</Botao>}
      </details>
    </>}
    {confirmacao && <DialogoTrilha titulo={CONFIRMACOES[confirmacao.acao].titulo} ocupado={ocupado} aoFechar={fecharConfirmacao}>
      <p>Oferta {confirmacao.oferta.semestre_letivo}{confirmacao.acao === 'publicacao' &&
        ` · ${dataCivil(confirmacao.oferta.dia_publicacao)} a ${dataCivil(confirmacao.oferta.dia_encerramento)}`}</p>
      <p>{CONFIRMACOES[confirmacao.acao].mensagem}</p>
      <div className="oferta-acoes"><Botao variante="secundario" disabled={ocupado} onClick={fecharConfirmacao}>Voltar</Botao>
        <Botao variante={confirmacao.acao === 'publicacao' ? 'primario' : 'destrutivo'} disabled={ocupado} onClick={() => {
          const { oferta: o, acao } = confirmacao;
          void executar(() => acao === 'exclusao' ? excluirOferta(o) : mudarSituacaoOferta(o, acao), resultado => {
            if (acao === 'exclusao') return 'Rascunho excluído.';
            if (acao === 'cancelamento') return 'Oferta cancelada.';
            return resultado?.status === 'PUBLICADA' ? 'Oferta publicada.' : 'Publicação agendada.';
          }, acao === 'exclusao' ? o.id_oferta : undefined);
        }}>{CONFIRMACOES[confirmacao.acao].verbo}</Botao></div>
    </DialogoTrilha>}
    {(ocupado || (consultando && !temDados)) && <CarregamentoSobreposto mensagem={ocupado ? 'Salvando oferta…' : 'Carregando ofertas…'} />}
  </section>;
}

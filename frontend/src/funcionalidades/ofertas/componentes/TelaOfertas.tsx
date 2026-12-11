import { useEffect, useRef, useState } from 'react';
import { Botao } from '../../../componentes/Botao';
import { BotaoVoltar } from '../../../componentes/BotaoVoltar';
import { CarregamentoSobreposto } from '../../../componentes/CarregamentoSobreposto';
import { DialogoTrilha } from '../../../componentes/DialogoTrilha';
import { NotificacaoTemporaria } from '../../../componentes/NotificacaoTemporaria';
import { ErroApi, mensagemApi, resultadoIncerto } from '../../../infraestrutura/api';
import { useAtualizacaoAutomatica } from '../../../infraestrutura/useAtualizacaoAutomatica';
import { consultarCatalogoOferta, excluirOferta, listarOfertasGestao, mudarSituacaoOferta, salvarOferta } from '../repositorioOfertas';
import { dataCivil, dataCivilAnteriorAHoje, formatarEncontro, SITUACOES, validarDadosOferta } from '../regrasOfertas';
import type { CatalogoOferta, OfertaCoordenacao } from '../tipos';
import { FormularioOferta } from './FormularioOferta';

type Acao = 'publicacao' | 'cancelamento' | 'exclusao';
type Edicao = { oferta?: OfertaCoordenacao };
const CONFIRMACOES: Record<Acao, { titulo: string; verbo: string; mensagem: string }> = {
  publicacao: { titulo: 'Publicar oferta?', verbo: 'Publicar', mensagem: 'A oferta ficará disponível para os alunos do curso. A alteração de situações acadêmicas e a troca de matriz ativa ficarão bloqueadas durante o período.' },
  cancelamento: { titulo: 'Cancelar oferta?', verbo: 'Cancelar oferta', mensagem: 'A oferta deixará de estar disponível para os alunos. O registro permanecerá no histórico.' },
  exclusao: { titulo: 'Excluir rascunho?', verbo: 'Excluir', mensagem: 'O rascunho, suas disciplinas e seus encontros serão excluídos definitivamente.' },
};

function CartaoOferta({ oferta, outraPublicada, desabilitado, aoEditar, aoAcao, aoAviso }: {
  oferta: OfertaCoordenacao; outraPublicada: boolean; desabilitado: boolean;
  aoEditar: () => void; aoAcao: (acao: Acao) => void; aoAviso: (mensagem: string) => void;
}) {
  const rascunho = oferta.status === 'RASCUNHO', publicada = oferta.status === 'PUBLICADA';
  const falhaPublicacao = rascunho ? validarDadosOferta({ semestre_letivo: oferta.semestre_letivo, data_encerramento: oferta.dia_encerramento,
    disciplinas: oferta.disciplinas }, true) : '';
  const prazoVencido = dataCivilAnteriorAHoje(oferta.dia_encerramento);
  const impedimento = outraPublicada ? 'Já existe uma oferta publicada neste curso.' : falhaPublicacao || (prazoVencido ? 'Informe um prazo de encerramento futuro.' : '');
  return <article className="oferta-cartao">
    <header><div><small>Oferta · {oferta.semestre_letivo}</small><h3>{oferta.semestre_letivo}</h3></div><span className="oferta-situacao" data-status={oferta.status}>{SITUACOES[oferta.status]}</span></header>
    <div className="oferta-metricas"><div><small>Encerramento</small><strong>{dataCivil(oferta.dia_encerramento)}</strong></div><div><small>Disciplinas</small><strong>{oferta.disciplinas.length}</strong></div></div>
    {oferta.data_publicacao && <small className="oferta-ajuda">Publicação: {new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Fortaleza' }).format(new Date(oferta.data_publicacao))}</small>}
    {(rascunho || publicada) && <div className="oferta-acoes">
      {rascunho && <Botao disabled={desabilitado} onClick={() => { if (impedimento) aoAviso(impedimento); else aoAcao('publicacao'); }}>Publicar</Botao>}
      <Botao variante="secundario" disabled={desabilitado} onClick={aoEditar}>Editar</Botao>
      <Botao variante="destrutivo" disabled={desabilitado} onClick={() => aoAcao(rascunho ? 'exclusao' : 'cancelamento')}>{rascunho ? 'Excluir' : 'Cancelar oferta'}</Botao>
    </div>}
    {rascunho && impedimento && <small className="oferta-ajuda">{impedimento}</small>}
    <details className="oferta-detalhes"><summary>Ver disciplinas ({oferta.disciplinas.length})</summary>
      {!oferta.disciplinas.length && <p>Nenhuma disciplina selecionada.</p>}
      <ul>{oferta.disciplinas.map(d => <li key={d.id_item_oferta}><strong>{d.codigo} · {d.nome}</strong>
        {d.encontros.length ? d.encontros.map(e => <small key={e.id_encontro}>{formatarEncontro(e)}</small>) : <small>Sem encontros cadastrados.</small>}</li>)}</ul>
    </details>
  </article>;
}

export function TelaOfertas({ aoVoltar }: { aoVoltar: () => void }) {
  const [ofertas, definirOfertas] = useState<OfertaCoordenacao[] | null>(null);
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
  const ativo = useRef(false);
  const acionador = useRef<HTMLElement | null>(null);
  const titulo = useRef<HTMLHeadingElement>(null);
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
    const controlador = new AbortController();
    leitura.current = controlador;
    consultaPendente.current = true;
    definirCatalogo(null);
    definirErroConsulta('');
    definirConsultando(true);
    consultarCatalogoOferta(controlador.signal).then(dados => {
      if (!controlador.signal.aborted) definirCatalogo(dados);
    }).catch(falha => {
      if (!controlador.signal.aborted) definirErroConsulta(mensagemApi(falha, 'Não foi possível consultar as disciplinas do curso.'));
    }).finally(() => { if (!controlador.signal.aborted) { consultaPendente.current = false; definirConsultando(false); } });
    return () => controlador.abort();
  }, [edicao, tentativa]);

  useAtualizacaoAutomatica({
    ativa: !edicao && !confirmacao && !ocupado && !recuperar && !consultando && !erroConsulta,
    prazo: ofertas?.find(o => o.status === 'PUBLICADA')?.data_encerramento,
    atualizar: () => {
      if (!consultaPendente.current) definirTentativa(n => n + 1);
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

  async function executar(operacao: () => Promise<OfertaCoordenacao | undefined>, mensagem: string, idExcluido?: number) {
    if (escrita.current || recuperar || consultando || erroConsulta) return;
    escrita.current = true;
    definirOcupado(true);
    definirErro('');
    try {
      const resultado = await operacao();
      if (!ativo.current) return;
      definirOfertas(lista => resultado ? [resultado, ...(lista ?? []).filter(o => o.id_oferta !== resultado.id_oferta)] : (lista ?? []).filter(o => o.id_oferta !== idExcluido));
      notificar(mensagem, 'sucesso');
      definirEdicao(null);
      definirConfirmacao(null);
      definirConsultando(true);
      definirTentativa(n => n + 1);
      requestAnimationFrame(() => titulo.current?.focus());
    } catch (falha) {
      if (!ativo.current) return;
      const incerto = resultadoIncerto(falha);
      const requerConsulta = incerto || (falha instanceof ErroApi && [404, 409].includes(falha.status));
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
  const publicada = ofertas?.find(o => o.status === 'PUBLICADA');
  const atuais = (ofertas ?? []).filter(o => o.status === 'PUBLICADA' || o.status === 'RASCUNHO').sort((a, b) => Number(b.status === 'PUBLICADA') - Number(a.status === 'PUBLICADA') || b.id_oferta - a.id_oferta);
  const historico = (ofertas ?? []).filter(o => o.status === 'ENCERRADA' || o.status === 'CANCELADA').sort((a, b) => b.id_oferta - a.id_oferta);
  function abrirEdicao(oferta?: OfertaCoordenacao) {
    definirErro('');
    definirCatalogo(null);
    definirConsultando(true);
    definirEdicao({ oferta });
  }
  function cartao(o: OfertaCoordenacao) {
    return <CartaoOferta key={o.id_oferta} oferta={o} outraPublicada={!!publicada && publicada.id_oferta !== o.id_oferta} desabilitado={bloqueado}
      aoEditar={() => abrirEdicao(o)} aoAviso={notificar} aoAcao={acao => {
        acionador.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        definirErro(''); definirConfirmacao({ acao, oferta: o });
      }} />;
  }
  return <section className="ofertas-tela" aria-labelledby="titulo-ofertas">
    {!edicao && <div><BotaoVoltar rotulo="Voltar às matrizes" desabilitado={ocupado} aoVoltar={aoVoltar}>Voltar</BotaoVoltar></div>}
    {!edicao && <header className="oferta-cabecalho"><h1 id="titulo-ofertas" className="titulo-pagina" ref={titulo} tabIndex={-1}>Ofertas</h1>
      <Botao disabled={bloqueado || !ofertas} onClick={() => abrirEdicao()}>+ Criar oferta</Botao></header>}
    {notificacao && <NotificacaoTemporaria key={notificacao.id} mensagem={notificacao.texto} tipo={notificacao.tipo} />}
    {recuperar && <div className="oferta-erro" role="alert"><p>{erro}</p><Botao variante="secundario" disabled={ocupado || consultando} onClick={voltarLista}>Consultar ofertas novamente{edicao ? ' e voltar à lista' : ''}</Botao></div>}
    {erroConsulta && <div className="oferta-erro" role="alert"><p>{erroConsulta}</p><Botao variante="secundario" disabled={consultando} onClick={() => definirTentativa(n => n + 1)}>Tentar novamente</Botao>{edicao && <Botao variante="texto" onClick={voltarLista}>Voltar às ofertas</Botao>}</div>}
    {!edicao && !recuperar && erro && <p className="oferta-erro" role="alert">{erro}</p>}
    {edicao ? catalogo && <FormularioOferta catalogo={catalogo} oferta={edicao.oferta} ocupado={ocupado} bloqueado={bloqueado} erro={recuperar ? '' : erro}
      aoSalvar={dados => void executar(() => salvarOferta(dados, edicao.oferta?.id_oferta), edicao.oferta ? 'Oferta atualizada.' : 'Rascunho criado.')}
      aoVoltar={voltarLista} /> : ofertas && <>
      <section className="oferta-grupo"><div className="oferta-grade">{atuais.map(cartao)}</div>
        {!atuais.length && <p className="oferta-vazio">Nenhuma oferta publicada nem rascunho no momento.</p>}</section>
      <details className="oferta-historico"><summary><strong>Histórico de ofertas</strong><span>{historico.length}</span></summary>
        {!historico.length && <p className="oferta-vazio">Nenhuma oferta encerrada ou cancelada.</p>}
        <div className="oferta-grade">{historico.slice(0, limiteHistorico).map(cartao)}</div>
        {limiteHistorico < historico.length && <Botao variante="secundario" onClick={() => definirLimiteHistorico(n => n + 10)}>Mostrar mais ofertas</Botao>}
      </details>
    </>}
    {confirmacao && <DialogoTrilha titulo={CONFIRMACOES[confirmacao.acao].titulo} ocupado={ocupado} aoFechar={fecharConfirmacao}>
      <p>Oferta {confirmacao.oferta.semestre_letivo}</p><p>{CONFIRMACOES[confirmacao.acao].mensagem}</p>
      <div className="oferta-acoes"><Botao variante="secundario" disabled={ocupado} onClick={fecharConfirmacao}>Voltar</Botao>
        <Botao variante={confirmacao.acao === 'publicacao' ? 'primario' : 'destrutivo'} disabled={ocupado} onClick={() => {
          const { oferta: o, acao } = confirmacao;
          void executar(() => acao === 'exclusao' ? excluirOferta(o) : mudarSituacaoOferta(o, acao), acao === 'publicacao' ? 'Oferta publicada.' : acao === 'cancelamento' ? 'Oferta cancelada.' : 'Rascunho excluído.', acao === 'exclusao' ? o.id_oferta : undefined);
        }}>{CONFIRMACOES[confirmacao.acao].verbo}</Botao></div>
    </DialogoTrilha>}
    {(ocupado || consultando) && <CarregamentoSobreposto mensagem={ocupado ? 'Salvando oferta…' : 'Carregando ofertas…'} />}
  </section>;
}

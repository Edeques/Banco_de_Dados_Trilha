import { useEffect, useRef, useState } from 'react';
import { Botao } from '../../../componentes/Botao';
import { CarregamentoSobreposto } from '../../../componentes/CarregamentoSobreposto';
import { SeletorOpcoes } from '../../../componentes/SeletorOpcoes';
import { mensagemApi } from '../../../infraestrutura/api';
import { listarOfertasAluno } from '../../ofertas/repositorioOfertas';
import { correspondeTurno, dataCivil, formatarEncontro, type Turno } from '../../ofertas/regrasOfertas';
import type { ItemOfertaAluno, OfertaAluno } from '../../ofertas/tipos';
import { rotulosSituacao } from '../../fluxograma/componentes/CartaoDisciplina';

const TURNOS: Turno[] = ['todos', 'manha', 'tarde'];
function CartaoMatricula({ item }: { item: ItemOfertaAluno }) {
  const elegivel = item.situacao === 'A_CURSAR' && item.requisitos_atendidos;
  const rotulo = elegivel ? 'Liberada para cursar' : item.situacao === 'A_CURSAR' ? 'Bloqueada por requisitos' : rotulosSituacao[item.situacao];
  return <article className="matricula-cartao" data-elegivel={elegivel}>
    <div className="matricula-cartao__meta"><strong>{item.codigo}</strong><span>{item.tipo === 'OPTATIVA' ? 'Optativa' : 'Obrigatória'} · {item.creditos} cr</span></div>
    <h3>{item.nome}</h3>
    <span className="matricula-elegibilidade" data-elegivel={elegivel}>{rotulo}</span>
    <div className="matricula-horarios"><strong>Horários</strong>{item.encontros.length ? <ul>{item.encontros.map(e => <li key={e.id_encontro}>{formatarEncontro(e)}</li>)}</ul> : <p>Horários não informados.</p>}</div>
  </article>;
}

export function TelaMatricula() {
  const [ofertas, definirOfertas] = useState<OfertaAluno[] | null>(null);
  const [erro, definirErro] = useState('');
  const [consultando, definirConsultando] = useState(true);
  const [tentativa, definirTentativa] = useState(0);
  const [turno, definirTurno] = useState<Turno>('todos');
  const ultimoFoco = useRef(-Infinity);
  useEffect(() => {
    const controlador = new AbortController();
    definirConsultando(true);
    definirErro('');
    listarOfertasAluno(controlador.signal, true).then(lista => {
      if (!controlador.signal.aborted) definirOfertas(lista);
    }).catch(falha => {
      if (!controlador.signal.aborted) { definirOfertas(null); definirErro(mensagemApi(falha, 'Não foi possível consultar a oferta de matrícula.')); }
    }).finally(() => { if (!controlador.signal.aborted) definirConsultando(false); });
    return () => controlador.abort();
  }, [tentativa]);

  const oferta = ofertas?.find(o => o.status === 'PUBLICADA' && (!o.data_encerramento || Date.parse(o.data_encerramento) > Date.now()));
  useEffect(() => {
    function atualizar() {
      if (document.hidden || performance.now() - ultimoFoco.current < 250) return;
      ultimoFoco.current = performance.now();
      definirTentativa(n => n + 1);
    }
    window.addEventListener('focus', atualizar);
    document.addEventListener('visibilitychange', atualizar);
    const prazo = oferta?.data_encerramento;
    const temporizador = prazo ? window.setTimeout(() => definirTentativa(n => n + 1), Math.min(2_147_000_000, Math.max(100, Date.parse(prazo) - Date.now() + 100))) : undefined;
    return () => { window.removeEventListener('focus', atualizar); document.removeEventListener('visibilitychange', atualizar); if (temporizador !== undefined) window.clearTimeout(temporizador); };
  }, [oferta?.data_encerramento]);

  const visiveis = oferta?.disciplinas.filter(d => correspondeTurno(d, turno)) ?? [];
  return <section className="matricula-tela" aria-labelledby="titulo-matricula">
    <header className="oferta-cabecalho"><h1 className="titulo-pagina" id="titulo-matricula">Matrícula</h1>
      <Botao variante="secundario" disabled={consultando} onClick={() => definirTentativa(n => n + 1)}>Atualizar dados</Botao></header>
    {erro ? <p className="oferta-erro" role="alert">{erro}</p> : ofertas && !consultando && !oferta ? <div className="oferta-vazio matricula-vazio">
      <h2>Nenhum período de matrícula aberto</h2><p>As disciplinas e os horários serão exibidos quando a coordenação publicar uma oferta para seu curso.</p>
    </div> : oferta && <>
      <section className="matricula-resumo"><div><span className="oferta-situacao" data-status="PUBLICADA">Matrícula aberta</span><h2>{oferta.semestre_letivo}</h2><p>Até {dataCivil(oferta.dia_encerramento)}</p></div>
        <div><strong>{oferta.disciplinas.length}</strong><small>disciplinas ofertadas na sua matriz</small></div></section>
      <section className="oferta-grupo">
        <div className="matricula-filtros"><div><h2>Disciplinas ofertadas</h2><p>{visiveis.length} de {oferta.disciplinas.length} disciplinas</p></div>
          <SeletorOpcoes id="matricula-turno" rotulo="Turno" valor={TURNOS.indexOf(turno)} placeholder="Todos os turnos"
            opcoes={[{ id: 0, nome: 'Todos os turnos' }, { id: 1, nome: 'Manhã' }, { id: 2, nome: 'Tarde' }]} aoSelecionar={id => definirTurno(TURNOS[id] ?? 'todos')} /></div>
        {!visiveis.length && <p className="oferta-vazio">{oferta.disciplinas.length ? 'Nenhuma disciplina corresponde ao turno selecionado.' : 'Nenhuma disciplina da sua matriz ativa foi ofertada.'}</p>}
        <div className="matricula-grade">{visiveis.map(d => <CartaoMatricula key={d.id_item_oferta} item={d} />)}</div>
      </section>
    </>}
    {consultando && <CarregamentoSobreposto mensagem="Consultando oferta de matrícula…" />}
  </section>;
}

import '../../../styles/fluxograma.css';
import '../../../styles/ofertas.css';
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Botao } from '../../../componentes/Botao';
import { CarregamentoSobreposto } from '../../../componentes/CarregamentoSobreposto';
import { SeletorOpcoes } from '../../../componentes/SeletorOpcoes';
import { mensagemApi } from '../../../infraestrutura/api';
import { useAtualizacaoAutomatica } from '../../../infraestrutura/useAtualizacaoAutomatica';
import { listarOfertasAluno, obterOfertasAlunoEmCache } from '../../ofertas/repositorioOfertas';
import { correspondeTurno, dataCivil, formatarEncontro, type Turno } from '../../ofertas/regrasOfertas';
import type { ItemOfertaAluno, OfertaAluno } from '../../ofertas/tipos';
import { obterProgresso, observarProgresso } from '../../progresso/servicos/repositorioProgresso';

const TURNOS: Turno[] = ['todos', 'manha', 'tarde', 'noite'];

function CartaoMatricula({ item }: { item: ItemOfertaAluno }) {
  const encontros = [...item.encontros].sort((a, b) => a.dia_semana - b.dia_semana || a.horario_inicio.localeCompare(b.horario_inicio));
  return <article className="fluxo-cartao matricula-disciplina-cartao" data-estado="liberada" data-ofertada="true">
    <div className="fluxo-cartao__interior">
      <div className="fluxo-cartao__meta"><strong>{item.codigo}</strong><span>{item.creditos} créditos</span></div>
      <h3 className="fluxo-cartao__nome">{item.nome}</h3>
      <div className="matricula-horarios matricula-horarios--destaque">
        <strong>Horários das aulas</strong>
        {encontros.length
          ? <ul>{encontros.map(e => <li key={e.id_encontro}>{formatarEncontro(e)}</li>)}</ul>
          : <p>Horários não informados.</p>}
      </div>
    </div>
  </article>;
}

function TelaSemOferta({ aoFluxograma, feedback }: { aoFluxograma: () => void; feedback: ReactNode }) {
  return <main className="matricula-sem-oferta-pagina" aria-labelledby="titulo-sem-oferta">
    <section className="matricula-sem-oferta" role="status">
      <div className="matricula-sem-oferta__icone" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="5" width="18" height="16" rx="2" />
          <path d="M7 3v4m10-4v4M3 10h18M9 15h6" />
        </svg>
      </div>
      <h1 id="titulo-sem-oferta">Nenhuma oferta publicada</h1>
      <p>A coordenação ainda não publicou uma oferta de matrícula para seu curso. Quando um período estiver disponível, as disciplinas liberadas e seus horários aparecerão aqui.</p>
      {feedback}
      <Botao onClick={aoFluxograma}>Voltar ao fluxograma</Botao>
    </section>
  </main>;
}

export function TelaMatricula({ aoFluxograma }: { aoFluxograma: () => void }) {
  const { visao: progresso, requerConsulta: progressoIncerto } = useSyncExternalStore(observarProgresso, obterProgresso);
  const [dados, definirDados] = useState<{ ofertas: OfertaAluno[] | null; progresso: typeof progresso }>(
    () => ({ ofertas: obterOfertasAlunoEmCache(), progresso }),
  );
  const [erro, definirErro] = useState('');
  const [consultando, definirConsultando] = useState(true);
  const [tentativa, definirTentativa] = useState(0);
  const [turno, definirTurno] = useState<Turno>('todos');
  const prazoConsultado = useRef<string | null>(null);

  useEffect(() => {
    const controlador = new AbortController();
    definirConsultando(true);
    definirErro('');
    listarOfertasAluno(controlador.signal, true).then(lista => {
      if (!controlador.signal.aborted) definirDados({ ofertas: lista, progresso });
    }).catch(falha => {
      if (!controlador.signal.aborted) definirErro(mensagemApi(falha, 'Não foi possível consultar a oferta de matrícula.'));
    }).finally(() => {
      if (!controlador.signal.aborted) definirConsultando(false);
    });
    return () => controlador.abort();
  }, [tentativa, progresso, progressoIncerto]);

  const ofertas = dados.progresso === progresso ? dados.ofertas : null;
  const publicada = ofertas?.find(o => o.status === 'PUBLICADA');
  const prazo = publicada?.data_encerramento ?? null;
  const oferta = !prazo || Date.parse(prazo) > Date.now() ? publicada : undefined;
  useAtualizacaoAutomatica({
    ativa: !consultando,
    prazo: prazo === prazoConsultado.current ? null : prazo,
    atualizar: origem => {
      if (origem === 'prazo' && prazo && Date.parse(prazo) <= Date.now()) prazoConsultado.current = prazo;
      definirTentativa(n => n + 1);
    },
  });

  const elegiveis = oferta?.disciplinas.filter(item => item.situacao === 'A_CURSAR' && item.requisitos_atendidos) ?? [];
  const visiveis = elegiveis.filter(item => correspondeTurno(item, turno));

  const feedback = erro ? (
    <div className="oferta-erro" role="alert"><p>{erro}</p>
      <Botao variante="secundario" disabled={consultando} onClick={() => definirTentativa(n => n + 1)}>Tentar novamente</Botao>
    </div>
  ) : consultando && dados.ofertas !== null && <small className="oferta-ajuda" role="status">Atualizando oferta de matrícula…</small>;

  if (ofertas && !oferta) return <TelaSemOferta aoFluxograma={aoFluxograma} feedback={feedback} />;

  return <section className="matricula-tela" aria-labelledby="titulo-matricula">
    <header className="oferta-cabecalho"><h1 className="titulo-pagina" id="titulo-matricula">Matrícula</h1></header>
    {feedback}
    {oferta && <>
      <section className="matricula-resumo">
        <div className="matricula-resumo__periodo">
          <span className="oferta-situacao" data-status="PUBLICADA">Matrícula aberta</span>
          <h2>{oferta.semestre_letivo}</h2>
        </div>
        <div className="matricula-resumo__encerramento">
          <small>Data de encerramento</small>
          <strong>{dataCivil(oferta.dia_encerramento)}</strong>
        </div>
      </section>
      <section className="oferta-grupo">
        <div className="matricula-filtros">
          <h2>Disciplinas disponíveis</h2>
          <SeletorOpcoes id="matricula-turno" rotulo="Turno" valor={TURNOS.indexOf(turno)} placeholder="Todos os turnos"
            opcoes={[{ id: 0, nome: 'Todos os turnos' }, { id: 1, nome: 'Manhã' }, { id: 2, nome: 'Tarde' }, { id: 3, nome: 'Noite' }]}
            aoSelecionar={id => definirTurno(TURNOS[id] ?? 'todos')} />
        </div>
        {!visiveis.length && <div className="matricula-vazio" role="status">
          <h2>{elegiveis.length ? 'Nenhuma disciplina corresponde ao turno selecionado.' : 'Nenhuma disciplina liberada para sua situação acadêmica.'}</h2>
          <p>{elegiveis.length ? 'Escolha outro turno para consultar as disciplinas disponíveis.' : 'As disciplinas serão exibidas quando fizerem parte da sua matriz ativa, estiverem ofertadas e seus requisitos acadêmicos forem atendidos. Consulte o Fluxograma para acompanhar suas pendências.'}</p>
          {!elegiveis.length && <Botao variante="secundario" onClick={aoFluxograma}>Consultar Fluxograma</Botao>}
        </div>}
        <div className="matricula-grade">{visiveis.map(item => <CartaoMatricula key={item.id_item_oferta} item={item} />)}</div>
      </section>
    </>}
    {consultando && dados.ofertas === null && <CarregamentoSobreposto mensagem="Consultando oferta de matrícula…" />}
  </section>;
}

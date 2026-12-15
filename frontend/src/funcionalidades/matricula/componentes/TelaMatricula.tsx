import '../../../styles/fluxograma.css';
import '../../../styles/ofertas.css';
import '../../../styles/matricula.css';
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Botao } from '../../../componentes/Botao';
import { CarregamentoSobreposto } from '../../../componentes/CarregamentoSobreposto';
import { mensagemApi } from '../../../infraestrutura/api';
import { useCarregamentoDemorado } from '../../../infraestrutura/useCarregamentoDemorado';
import { useAtualizacaoAutomatica } from '../../../infraestrutura/useAtualizacaoAutomatica';
import { listarOfertasAluno, obterOfertasAlunoEmCache } from '../../ofertas/repositorioOfertas';
import { correspondeTurno, dataCivil, formatarEncontro, type Turno } from '../../ofertas/regrasOfertas';
import type { ItemOfertaAluno, OfertaAluno } from '../../ofertas/tipos';
import { obterProgresso, observarProgresso } from '../../progresso/servicos/repositorioProgresso';

const TURNOS: { valor: Turno; nome: string }[] = [
  { valor: 'todos', nome: 'Todos os turnos' },
  { valor: 'manha', nome: 'Manhã' },
  { valor: 'tarde', nome: 'Tarde' },
  { valor: 'noite', nome: 'Noite' },
];

function IconeCalendario() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="3" y="5" width="18" height="16" rx="2" />
    <path d="M7 3v4m10-4v4M3 10h18M9 15h6" />
  </svg>;
}

function CartaoMatricula({ item }: { item: ItemOfertaAluno }) {
  const encontros = [...item.encontros].sort((a, b) =>
    a.dia_semana - b.dia_semana || a.horario_inicio.localeCompare(b.horario_inicio));

  return <article className="matricula-disciplina">
    <header className="matricula-disciplina__meta">
      <span className="matricula-disciplina__codigo">{item.codigo}</span>
      <span>{item.creditos} {item.creditos === 1 ? 'crédito' : 'créditos'}</span>
    </header>
    <h3>{item.nome}</h3>
    <div className="matricula-disciplina__horarios">
      <strong><IconeCalendario /> Horários das aulas</strong>
      {encontros.length
        ? <ul>{encontros.map(encontro => <li key={encontro.id_encontro}>{formatarEncontro(encontro)}</li>)}</ul>
        : <p>Horários não informados.</p>}
    </div>
  </article>;
}

function TelaSemOferta({ aoFluxograma, feedback }: { aoFluxograma: () => void; feedback: ReactNode }) {
  return <main className="matricula-sem-oferta-pagina" aria-labelledby="titulo-sem-oferta">
    <section className="matricula-sem-oferta" role="status">
      <div className="matricula-sem-oferta__icone"><IconeCalendario /></div>
      <h1 id="titulo-sem-oferta">Nenhuma oferta publicada</h1>
      <p>A coordenação ainda não publicou uma oferta de matrícula para seu curso. Quando um período estiver disponível, as disciplinas liberadas e seus horários aparecerão aqui.</p>
      {feedback}
      <Botao onClick={aoFluxograma}>Voltar ao fluxograma</Botao>
    </section>
  </main>;
}

function DataMatricula({ dia }: { dia: string | null }) {
  return dia ? <time dateTime={dia}>{dataCivil(dia)}</time> : <span>Não informada</span>;
}

function PeriodoMatricula({ oferta }: { oferta: OfertaAluno }) {
  return <section className="matricula-periodo" aria-label="Período de matrícula">
    <div className="matricula-periodo__titulo">
      <span className="matricula-periodo__icone"><IconeCalendario /></span>
      <div>
        <span className="matricula-periodo__situacao">Matrícula aberta</span>
        <h2>{oferta.semestre_letivo}</h2>
      </div>
    </div>
    <dl className="matricula-periodo__datas">
      <div><dt>Início</dt><dd><DataMatricula dia={oferta.dia_publicacao} /></dd></div>
      <div><dt>Encerramento</dt><dd><DataMatricula dia={oferta.dia_encerramento} /></dd></div>
    </dl>
  </section>;
}

export function TelaMatricula({ aoFluxograma }: { aoFluxograma: () => void }) {
  const { visao: progresso, requerConsulta: progressoIncerto } = useSyncExternalStore(observarProgresso, obterProgresso);
  const [dados, definirDados] = useState<{ ofertas: OfertaAluno[] | null; progresso: typeof progresso; progressoIncerto: boolean }>(
    () => ({ ofertas: obterOfertasAlunoEmCache(), progresso, progressoIncerto }),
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
      if (!controlador.signal.aborted) definirDados({ ofertas: lista, progresso, progressoIncerto });
    }).catch(falha => {
      if (!controlador.signal.aborted) definirErro(mensagemApi(falha, 'Não foi possível consultar a oferta de matrícula.'));
    }).finally(() => {
      if (!controlador.signal.aborted) definirConsultando(false);
    });
    return () => controlador.abort();
  }, [tentativa, progresso, progressoIncerto]);

  const ofertas = dados.progresso === progresso && dados.progressoIncerto === progressoIncerto ? dados.ofertas : null;
  const atualizacaoDemorada = useCarregamentoDemorado(consultando && ofertas !== null);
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

  const feedback = erro && <div className="oferta-erro" role="alert">
    <p>{erro}</p>
    <Botao variante="secundario" disabled={consultando} onClick={() => definirTentativa(n => n + 1)}>Tentar novamente</Botao>
  </div>;

  const carregamento = consultando && (ofertas === null || atualizacaoDemorada) &&
    <CarregamentoSobreposto mensagem={ofertas ? 'Atualizando oferta de matrícula…' : 'Consultando oferta de matrícula…'} />;

  if (ofertas && !oferta) return <>
    <TelaSemOferta aoFluxograma={aoFluxograma} feedback={feedback} />
    {carregamento}
  </>;

  return <section className="matricula-tela" aria-labelledby="titulo-matricula">
    <header><h1 className="titulo-pagina" id="titulo-matricula">Matrícula</h1></header>
    {feedback}
    {oferta && <>
      <PeriodoMatricula oferta={oferta} />
      <section className="matricula-oferta" aria-labelledby="titulo-disciplinas-matricula">
        <div className="matricula-oferta__cabecalho">
          <h2 id="titulo-disciplinas-matricula">Disciplinas disponíveis</h2>
          {!!elegiveis.length && <div className="matricula-oferta__turno">
            <label htmlFor="matricula-turno">Turno</label>
            <select id="matricula-turno" value={turno} onChange={evento => {
              definirTurno(TURNOS.find(opcao => opcao.valor === evento.target.value)?.valor ?? 'todos');
            }}>
              {TURNOS.map(opcao => <option key={opcao.valor} value={opcao.valor}>{opcao.nome}</option>)}
            </select>
          </div>}
        </div>
        {visiveis.length > 0
          ? <div className="matricula-oferta__grade">{visiveis.map(item => <CartaoMatricula key={item.id_item_oferta} item={item} />)}</div>
          : <div className="matricula-oferta__vazio">
              <div className="matricula-periodo__icone"><IconeCalendario /></div>
              <div role="status">
                <h3>{elegiveis.length ? 'Sem disciplinas neste turno' : 'Nenhuma disciplina liberada'}</h3>
                <p>{elegiveis.length ? 'Selecione outro turno para ver mais opções.' : 'Consulte os requisitos pendentes no Fluxograma.'}</p>
              </div>
              {!elegiveis.length && <Botao variante="secundario" onClick={aoFluxograma}>Consultar Fluxograma</Botao>}
            </div>}
      </section>
    </>}
    {carregamento}
  </section>;
}

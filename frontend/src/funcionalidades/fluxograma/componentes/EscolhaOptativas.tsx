import type { DisciplinaFluxo, ResumoProgresso } from '../../progresso/modelo/tipos';
import { FeedbackProgresso } from '../../progresso/componentes/FeedbackProgresso';
import { rotulosSituacao } from './CartaoDisciplina';

interface Propriedades {
  optativas: DisciplinaFluxo[];
  disciplinasPorId: Map<number, DisciplinaFluxo>;
  resumo: ResumoProgresso;
  indisponivel: boolean;
  pendente: { id: number; optativa_selecionada: boolean } | null;
  erro: string;
  recuperar: boolean;
  consultando: boolean;
  aoSelecionar: (id: number, selecionada: boolean) => void;
}

export function EscolhaOptativas({
  optativas, disciplinasPorId, resumo, indisponivel, pendente, erro, recuperar, consultando, aoSelecionar,
}: Propriedades) {
  const meta = resumo.optativas_necessarias;
  // A barra desta seção acompanha a escolha das optativas, como no protótipo.
  // A conclusão acadêmica continua sendo calculada pela API e exibida no Perfil.
  const percentual = meta > 0 ? Math.min(100, resumo.optativas_selecionadas * 100 / meta) : 0;

  return (
    <section className="fluxo-optativas" aria-labelledby="titulo-escolha-optativas">
      <header className="fluxo-optativas__cabecalho">
        <div>
          <h2 id="titulo-escolha-optativas">Escolha suas optativas</h2>
          <p>Selecione as optativas que pretende cursar. Elas aparecerão no fluxograma.</p>
        </div>
        <div className="fluxo-optativas__resumo" role="status"
          aria-label={`${resumo.optativas_selecionadas} optativas escolhidas de ${meta} necessárias`}>
          <span className="fluxo-optativas__contagem"><strong>{resumo.optativas_selecionadas}</strong> escolhidas <i aria-hidden="true">·</i> <strong>{meta}</strong> necessárias</span>
          <span className="fluxo-optativas__barra" aria-hidden="true"><i style={{ width: `${percentual}%` }} /></span>
        </div>
      </header>
      <FeedbackProgresso mensagem={erro} recuperar={recuperar} consultando={consultando} />
      {optativas.length === 0 ? (
        <p className="fluxo-vazio">Nenhuma optativa disponível nesta matriz.</p>
      ) : (
        <div className="fluxo-optativas__grade">
          {optativas.map(disciplina => {
            const salvando = pendente?.id === disciplina.id_item_matriz;
            const selecionada = salvando ? pendente.optativa_selecionada : disciplina.optativa_selecionada;
            const emProgresso = disciplina.situacao !== 'A_CURSAR';
            return (
              <article className="fluxo-optativa" data-selecionada={selecionada} data-ofertada={disciplina.ofertada || undefined} key={disciplina.id_item_matriz}>
                <label className="fluxo-optativa__interior" data-indisponivel={indisponivel || emProgresso}>
                  <span className="fluxo-cartao__meta"><strong>{disciplina.codigo}</strong>{disciplina.creditos} cr</span>
                  <strong className="fluxo-cartao__nome">{disciplina.nome}</strong>
                  {disciplina.ofertada && <span className="fluxo-ofertada"><i aria-hidden="true">●</i> Ofertada</span>}
                  <span className="fluxo-optativa__requisitos">
                    <strong>Pré-requisitos</strong>
                    {disciplina.pre_requisitos.length > 0 ? (
                      <span className="fluxo-optativa__lista" role="list">
                        {disciplina.pre_requisitos.map(id => (
                          <span key={id} role="listitem">{disciplinasPorId.get(id)?.nome ?? `Item curricular #${id} indisponível`}</span>
                        ))}
                      </span>
                    ) : <span>Nenhum</span>}
                  </span>
                  <span className="fluxo-optativa__rodape">
                    <span className="fluxo-optativa__tipo">{emProgresso ? rotulosSituacao[disciplina.situacao] : 'Optativa'}</span>
                    <span className="fluxo-optativa__escolha">
                      <input type="checkbox" checked={selecionada} disabled={indisponivel || emProgresso}
                        aria-label={`Selecionar optativa ${disciplina.nome}`}
                        onChange={evento => aoSelecionar(disciplina.id_item_matriz, evento.target.checked)} />
                      {salvando ? <span role="status">Salvando…</span> : selecionada ? 'Selecionada' : 'Selecionar'}
                    </span>
                  </span>
                  {emProgresso && <small>Marque A cursar para remover a seleção.</small>}
                </label>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

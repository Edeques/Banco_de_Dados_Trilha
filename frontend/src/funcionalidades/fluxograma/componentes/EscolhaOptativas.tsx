import type { DisciplinaFluxo, ResumoProgresso } from '../../progresso/modelo/tipos';
import { FeedbackProgresso } from '../../progresso/componentes/FeedbackProgresso';
import { rotulosSituacao } from './CartaoDisciplina';

interface Propriedades {
  optativas: DisciplinaFluxo[];
  disciplinasPorId: Map<number, DisciplinaFluxo>;
  resumo: ResumoProgresso;
  indisponivel: boolean;
  erro: string;
  recuperar: boolean;
  consultando: boolean;
  aoSelecionar: (id: number, selecionada: boolean) => void;
}

export function EscolhaOptativas({
  optativas, disciplinasPorId, resumo, indisponivel, erro, recuperar, consultando, aoSelecionar,
}: Propriedades) {
  const meta = resumo.optativas_necessarias;
  const percentual = meta ? Math.min(100, resumo.optativas_concluidas * 100 / meta) : 100;

  return (
    <section className="fluxo-optativas" aria-labelledby="titulo-escolha-optativas">
      <header className="fluxo-optativas__cabecalho">
        <div>
          <h2 id="titulo-escolha-optativas">Escolha suas optativas</h2>
          <p>Selecione as optativas que pretende cursar. Elas aparecerão no fluxograma.</p>
        </div>
        <div className="fluxo-optativas__resumo" role="status">
          <span><b>{resumo.optativas_selecionadas}</b> escolhidas · <b>{resumo.optativas_concluidas}</b> concluídas · meta de <b>{meta}</b></span>
          <progress value={percentual} max={100} aria-label="Cumprimento da meta de optativas" />
        </div>
      </header>
      <FeedbackProgresso mensagem={erro} recuperar={recuperar} consultando={consultando} />
      {optativas.length === 0 ? (
        <p className="fluxo-vazio">Nenhuma optativa disponível nesta matriz.</p>
      ) : (
        <div className="fluxo-optativas__grade">
          {optativas.map(disciplina => {
            const selecionada = disciplina.optativa_selecionada;
            const emProgresso = disciplina.situacao !== 'A_CURSAR';
            return (
              <article className="fluxo-optativa" data-selecionada={selecionada} key={disciplina.id_item_matriz}>
                <div className="fluxo-optativa__interior">
                  <span className="fluxo-cartao__meta"><strong>{disciplina.codigo}</strong>{disciplina.creditos} cr</span>
                  <strong className="fluxo-cartao__nome">{disciplina.nome}</strong>
                  <div className="fluxo-optativa__requisitos">
                    <strong>Pré-requisitos</strong>
                    {disciplina.pre_requisitos.length > 0 ? (
                      <ul>
                        {disciplina.pre_requisitos.map(id => (
                          <li key={id}>{disciplinasPorId.get(id)?.nome ?? `Item curricular #${id} indisponível`}</li>
                        ))}
                      </ul>
                    ) : <span>Nenhum</span>}
                  </div>
                  <div className="fluxo-optativa__rodape">
                    <span className="fluxo-optativa__tipo">{emProgresso ? rotulosSituacao[disciplina.situacao] : 'Optativa'}</span>
                    <label>
                      <input type="checkbox" checked={selecionada} disabled={indisponivel || emProgresso}
                        aria-label={`Selecionar optativa ${disciplina.nome}`}
                        onChange={evento => aoSelecionar(disciplina.id_item_matriz, evento.target.checked)} />
                      {selecionada ? 'Selecionada' : 'Selecionar'}
                    </label>
                  </div>
                  {emProgresso && <small>Marque A cursar para remover a seleção.</small>}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

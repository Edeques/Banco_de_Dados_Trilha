import { useState } from 'react';
import { NotificacaoTemporaria } from '../../../componentes/NotificacaoTemporaria';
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
  const escolhidas = resumo.optativas_selecionadas;
  const percentual = meta > 0 ? Math.min(100, escolhidas * 100 / meta) : 0;
  const [aviso, definirAviso] = useState(0);

  return (
    <section className="fluxo-optativas" aria-labelledby="titulo-escolha-optativas">
      <header className="fluxo-optativas__cabecalho">
        <div>
          <h2 id="titulo-escolha-optativas">Escolha suas optativas</h2>
          <p>Selecione as optativas que pretende cursar. Elas aparecerão no fluxograma.</p>
        </div>
        <div className="fluxo-optativas__resumo" role="status">
          <div className="fluxo-optativas__contagem">
            <span>Optativas escolhidas</span>
            <span><strong>{escolhidas}</strong> de {meta} necessárias</span>
          </div>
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
            const corpo = <>
              <span className="fluxo-optativa__meta">
                <strong>{disciplina.codigo}</strong>
                <span>{disciplina.creditos} créditos</span>
                {disciplina.ofertada && <span className="fluxo-ofertada"><i aria-hidden="true">●</i> Ofertada</span>}
              </span>
              <strong className="fluxo-optativa__nome">{disciplina.nome}</strong>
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
            </>;
            return (
              <article className="fluxo-optativa" data-selecionada={selecionada} data-situacao={disciplina.situacao} key={disciplina.id_item_matriz}>
                {emProgresso ? (
                  <button type="button" className="fluxo-optativa__interior" onClick={() => definirAviso(anterior => anterior + 1)}
                    aria-label={`${disciplina.nome}, ${rotulosSituacao[disciplina.situacao]}, selecionada. Consultar restrição de seleção`}>
                    {corpo}
                    <span className="fluxo-optativa__rodape">
                      <span className="fluxo-optativa__tipo">{rotulosSituacao[disciplina.situacao]}</span>
                      <span className="fluxo-optativa__escolha"><span className="fluxo-optativa__marca" aria-hidden="true">✓</span>Selecionada</span>
                    </span>
                  </button>
                ) : (
                  <label className="fluxo-optativa__interior" data-indisponivel={indisponivel || undefined}>
                    {corpo}
                    <span className="fluxo-optativa__rodape">
                      <span className="fluxo-optativa__tipo">Optativa</span>
                      <span className="fluxo-optativa__escolha">
                        <input type="checkbox" checked={selecionada} disabled={indisponivel}
                          aria-label={`Selecionar optativa ${disciplina.nome}`}
                          onChange={evento => aoSelecionar(disciplina.id_item_matriz, evento.target.checked)} />
                        {selecionada ? 'Selecionada' : 'Selecionar'}
                      </span>
                    </span>
                  </label>
                )}
              </article>
            );
          })}
        </div>
      )}
      {aviso > 0 && <NotificacaoTemporaria key={aviso} tipo="advertencia" mensagem="Marque a disciplina como A cursar para desmarcá-la." />}
    </section>
  );
}

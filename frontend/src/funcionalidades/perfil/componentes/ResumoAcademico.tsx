import { useId, useState } from 'react';
import type { ResumoProgresso } from '../../progresso/modelo/tipos';

export function ResumoAcademico({ resumo }: { resumo: ResumoProgresso }) {
  const idDetalhes = useId();
  const [aberto, definirAberto] = useState(false);
  const [cursor, definirCursor] = useState(false);
  const visivel = aberto || cursor;
  return (
    <div className="perfil-cracha__progresso" data-aberto={visivel}
      onPointerEnter={evento => { if (evento.pointerType === 'mouse') definirCursor(true); }}
      onPointerLeave={() => definirCursor(false)}>
      <button type="button" className="perfil-progresso-controle" aria-expanded={visivel} aria-controls={idDetalhes}
        aria-label={`Meu progresso: ${resumo.percentual}% concluído. Obrigatórias: ${resumo.obrigatorias_concluidas} de ${resumo.obrigatorias_total}. Optativas: ${resumo.optativas_concluidas} de ${resumo.optativas_necessarias}.`}
        onClick={evento => { if (evento.detail === 0 || !cursor) definirAberto(atual => !atual); }} onBlur={() => definirAberto(false)}
        onKeyDown={evento => { if (evento.key === 'Escape') { definirAberto(false); definirCursor(false); } }}>
        <span className="perfil-progresso-titulo"><strong>Meu progresso</strong></span>
        <span className="perfil-progresso-visao">
          <span className="perfil-progresso-anel" aria-hidden="true">
            <svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="42" className="perfil-progresso-trilha" />
              <circle cx="50" cy="50" r="42" pathLength="100" strokeDasharray={`${resumo.percentual} 100`} className="perfil-progresso-preenchimento" /></svg>
            <strong>{resumo.percentual}%</strong>
          </span>
          <span className="perfil-progresso-texto"><strong>{resumo.percentual}% concluído</strong>
            <small>{resumo.creditos_concluidos} créditos concluídos · {resumo.horas_cumpridas} h cumpridas</small>
          </span>
        </span>
      </button>
      <progress className="somente-leitor" aria-label="Cumprimento curricular" max={100} value={resumo.percentual} />
      <div id={idDetalhes} className="perfil-cracha__progresso-detalhes" aria-hidden={!visivel}>
        <div><strong>{resumo.obrigatorias_concluidas}/{resumo.obrigatorias_total}</strong><span>Obrigatórias</span></div>
        <div><strong>{resumo.optativas_concluidas}/{resumo.optativas_necessarias}</strong><span>Optativas</span></div>
      </div>
    </div>
  );
}

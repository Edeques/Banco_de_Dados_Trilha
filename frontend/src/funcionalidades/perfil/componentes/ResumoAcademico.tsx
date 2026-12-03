import type { ResumoProgresso } from '../../fluxograma/modelo/tipos';

export function ResumoAcademico({ resumo }: { resumo: ResumoProgresso }) {
  return (
    <details className="perfil-cracha__progresso">
      <summary>
        <span><strong>Meu progresso</strong><span>{resumo.percentual}% concluído</span></span>
        <progress aria-label="Cumprimento curricular" max={100} value={resumo.percentual} />
        <small>{resumo.creditos_concluidos} créditos concluídos · {resumo.horas_cumpridas} h cumpridas</small>
      </summary>
      <dl className="perfil-cracha__progresso-detalhes">
        <div>
          <dt>Obrigatórias</dt>
          <dd>{resumo.obrigatorias_concluidas} de {resumo.obrigatorias_total} concluídas</dd>
        </div>
        <div>
          <dt>Optativas</dt>
          <dd>{resumo.optativas_concluidas} concluídas · meta de {resumo.optativas_necessarias}</dd>
          <dd>{resumo.optativas_selecionadas} escolhidas</dd>
        </div>
      </dl>
    </details>
  );
}

import { memo } from 'react';
import type { DisciplinaFluxo, SituacaoDisciplina } from '../../progresso/modelo/tipos';

export const rotulosSituacao: Record<SituacaoDisciplina, string> = {
  CURSADA: 'Cursada', CURSANDO: 'Cursando', A_CURSAR: 'A cursar',
};

const iconesSituacao: Record<SituacaoDisciplina, string> = {
  CURSADA: '✓', CURSANDO: '◷', A_CURSAR: '○',
};

export function estadoVisual(disciplina: Pick<DisciplinaFluxo, 'situacao' | 'requisitos_atendidos' | 'ofertada'>) {
  if (disciplina.situacao === 'CURSADA') return 'cursada';
  if (disciplina.situacao === 'CURSANDO') return 'cursando';
  if (!disciplina.requisitos_atendidos) return 'bloqueada';
  return disciplina.ofertada ? 'ofertada' : 'liberada';
}

interface Propriedades extends Pick<DisciplinaFluxo,
  'id_item_matriz' | 'nome' | 'codigo' | 'creditos' | 'min_creditos' | 'situacao' | 'requisitos_atendidos' | 'ofertada'> {
  foco: boolean;
  relacionado: boolean;
  atenuado: boolean;
  aoSelecionar: (id: number, ativo: boolean) => void;
}

export const CartaoDisciplina = memo(function CartaoDisciplina({
  foco, relacionado, atenuado, aoSelecionar, ...disciplina
}: Propriedades) {
  const estado = estadoVisual(disciplina);
  const disponibilidade = disciplina.requisitos_atendidos ? 'Liberada' : 'Bloqueada';
  return (
    <button
      type="button"
      className="fluxo-cartao"
      data-disciplina-id={disciplina.id_item_matriz}
      data-estado={estado}
      data-ofertada={disciplina.ofertada || undefined}
      data-relacionada={relacionado}
      data-atenuada={atenuado}
      aria-pressed={foco}
      title="Selecione para destacar o caminho; clique novamente para abrir os detalhes. Clique no fundo do fluxograma para desfazer a seleção."
      aria-label={`${disciplina.codigo} · ${disciplina.nome}${disciplina.ofertada ? ' · Ofertada' : ''}. ${rotulosSituacao[disciplina.situacao]}${disciplina.situacao === 'A_CURSAR' ? ` · ${disponibilidade}` : ''}${disciplina.min_creditos ? ` · Mínimo de ${disciplina.min_creditos} créditos concluídos` : ''}`}
      onClick={() => aoSelecionar(disciplina.id_item_matriz, foco)}
    >
      <span className="fluxo-cartao__interior">
        <span className="fluxo-cartao__meta"><strong>{disciplina.codigo}</strong>{disciplina.creditos} cr</span>
        <span className="fluxo-cartao__nome">{disciplina.nome}</span>
        {disciplina.ofertada && <span className="fluxo-ofertada"><i aria-hidden="true">●</i> Ofertada</span>}
        <span className="fluxo-cartao__situacao">
          <span><i aria-hidden="true">{iconesSituacao[disciplina.situacao]}</i> {rotulosSituacao[disciplina.situacao]}</span>
          {disciplina.situacao === 'A_CURSAR' && (
            <strong>{disponibilidade}</strong>
          )}
        </span>
        {disciplina.min_creditos > 0 && (
          <span className="fluxo-cartao__minimo"><i aria-hidden="true">●</i> Mínimo: {disciplina.min_creditos} créditos</span>
        )}
      </span>
    </button>
  );
});

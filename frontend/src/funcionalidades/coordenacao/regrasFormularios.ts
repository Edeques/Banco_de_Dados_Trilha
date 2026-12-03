import type { DisciplinaCatalogo, DisciplinaMatriz, ResumoMatriz } from './repositorioMatrizes';

export const situacoesMatriz = {
  RASCUNHO: { nome: 'Rascunho', classe: 'rascunho' },
  VIGENTE: { nome: 'Vigente', classe: 'vigente' },
  ARQUIVADA: { nome: 'Arquivada', classe: 'arquivada' },
} as const;

export function completarPreRequisitos(disciplinas: readonly DisciplinaMatriz[], ids: ReadonlySet<number>) {
  const porId = new Map(disciplinas.map(item => [item.id_item_matriz, item]));
  const invalido = porId.size !== disciplinas.length || disciplinas.some(item =>
    !Array.isArray(item.pre_requisitos) || item.pre_requisitos.some(id => {
      const requisito = porId.get(id);
      return !requisito || requisito.semestre >= item.semestre;
    })
  );
  if (invalido || [...ids].some(id => !porId.has(id))) return null;

  const incluidos = new Set(ids);
  const pendentes = [...incluidos];
  while (pendentes.length > 0) {
    const id = pendentes.pop()!;
    for (const requisito of porId.get(id)!.pre_requisitos) {
      if (!incluidos.has(requisito)) {
        incluidos.add(requisito);
        pendentes.push(requisito);
      }
    }
  }
  return incluidos;
}

export type ConsultaDisciplina = { revisao: number } & (
  { disciplina: DisciplinaCatalogo | null; erro?: never } |
  { erro: string; disciplina?: never }
);

export function avaliarCodigo(
  consulta: ConsultaDisciplina | undefined,
  revisao: number,
  confirmacao: { revisao: number; id: number | null } | undefined,
  disciplinas: readonly { id_disciplina: number }[],
) {
  if (consulta?.revisao !== revisao) return { tipo: 'consultando' } as const;
  if (consulta.erro !== undefined) return { tipo: 'erro', mensagem: consulta.erro } as const;
  const encontrada = consulta.disciplina;
  if (!encontrada) return { tipo: 'nova' } as const;
  if (disciplinas.some(item => item.id_disciplina === encontrada.id_disciplina)) {
    return { tipo: 'duplicada' } as const;
  }
  if (confirmacao?.revisao === revisao) {
    if (confirmacao.id === null) return { tipo: 'cancelada' } as const;
    if (confirmacao.id === encontrada.id_disciplina) return { tipo: 'confirmada', disciplina: encontrada } as const;
  }
  return { tipo: 'confirmar', disciplina: encontrada } as const;
}

export function obterAcaoVigencia(matriz: Pick<ResumoMatriz, 'status' | 'acoes' | 'titulo'>) {
  if (matriz.status !== 'RASCUNHO') return null;
  return {
    titulo: 'Tornar matriz vigente',
    mensagem: `Confirmar a vigência da matriz “${matriz.titulo}”?`,
    impedimento: matriz.acoes.tornar_vigente,
    botao: matriz.acoes.tornar_vigente ? null : 'Tornar vigente',
    destrutiva: false,
  };
}

import type { DisciplinaCatalogo, DisciplinaMatriz, ResumoMatriz } from './repositorioMatrizes';

const gruposMatrizes = [
  { situacao: 'VIGENTE', titulo: 'Vigentes' },
  { situacao: 'RASCUNHO', titulo: 'Rascunhos' },
  { situacao: 'ARQUIVADA', titulo: 'Arquivadas' },
] as const;
const ordemTitulos = new Intl.Collator('pt-BR');

export function agruparMatrizes(matrizes: readonly ResumoMatriz[]) {
  return gruposMatrizes.map(grupo => ({
    ...grupo,
    itens: matrizes.filter(matriz => matriz.status === grupo.situacao)
      .sort((a, b) => b.ano - a.ano || ordemTitulos.compare(a.titulo, b.titulo) || a.id_matriz - b.id_matriz),
  })).filter(grupo => grupo.itens.length > 0);
}

export interface EstadoEdicao {
  temAlteracoes: () => boolean;
}

export function numerosDeFormularioIguais(atual: string, inicial: string): boolean {
  return atual === inicial || (atual !== '' && inicial !== '' && Number(atual) === Number(inicial));
}

export function mesmosRequisitos(a: readonly number[], b: readonly number[]): boolean {
  const atuais = new Set(a);
  const iniciais = new Set(b);
  return atuais.size === iniciais.size && [...atuais].every(id => iniciais.has(id));
}

export function rotuloTipoDisciplina(tipo: string) {
  if (tipo === 'OBRIGATORIA') return 'Obrigatória';
  if (tipo === 'OPTATIVA') return 'Optativa';
  return tipo;
}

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
    mensagem: `Disponibilizar a matriz “${matriz.titulo}” para novos cadastros?`,
    impedimento: matriz.acoes.tornar_vigente,
    botao: matriz.acoes.tornar_vigente ? null : 'Tornar vigente',
    destrutiva: false,
  };
}

export function obterAcaoExclusaoMatriz(matriz: ResumoMatriz) {
  const motivo = matriz.acoes.excluir;
  if (!motivo) {
    return {
      titulo: 'Excluir matriz',
      mensagem: `Excluir a matriz “${matriz.titulo}”. Tem certeza?`,
      botao: 'Excluir matriz',
      destrutiva: true,
    };
  }
  if (matriz.acoes.arquivar) {
    return { titulo: 'Excluir matriz', mensagem: motivo, botao: null, destrutiva: false };
  }
  const { alunos, planejamentos, progresso, ofertas } = matriz.vinculos;
  const apenasAcademicos = (alunos || planejamentos || progresso) && !ofertas
    && motivo === 'A matriz possui vínculos acadêmicos ou de oferta e precisa ser preservada.';
  const explicacao = apenasAcademicos ? 'A matriz não pode ser excluída, pois possui vínculos acadêmicos.' : motivo;
  return {
    titulo: 'Arquivar matriz',
    mensagem: `${explicacao} Deseja arquivar a matriz e manter os vínculos existentes?`,
    botao: 'Arquivar matriz',
    destrutiva: false,
  };
}

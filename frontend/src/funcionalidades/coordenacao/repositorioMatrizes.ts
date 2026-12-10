import {
  invalidarGestaoDeMatrizes,
  type MatrizApi,
  type MatrizDisciplinaApi,
} from '../../dados/repositorioCatalogo';
import { ErroApi, resultadoIncerto, type OpcoesApi } from '../../infraestrutura/api';
import { CacheConsultas } from '../../infraestrutura/cacheConsultas';
import { observarSessao, obterEstadoSessao, obterIdentidadeSessao, requisitarAutenticado } from '../autenticacao/sessao';

export type DadosMatriz = Pick<MatrizApi, 'titulo' | 'ano' | 'qtd_optativas_necessarias'>;
export interface ModeloCriacaoMatriz {
  id_matriz_origem: number;
  ids_itens_origem: number[];
  revisao_curriculo: string;
}
export type DadosCriacaoMatriz = DadosMatriz | (DadosMatriz & ModeloCriacaoMatriz);
export type TipoDisciplina = 'OBRIGATORIA' | 'OPTATIVA';

export interface DadosDisciplina {
  codigo?: string;
  id_disciplina_reaproveitada?: number;
  nome?: string;
  ementa?: string;
  semestre: number;
  tipo: TipoDisciplina;
  creditos: number;
  horas: number;
  min_creditos: number;
  pre_requisitos: number[];
}

export interface DisciplinaCatalogo {
  id_disciplina: number;
  codigo: string;
  nome: string;
  ementa: string | null;
}

export interface DisciplinaMatriz extends MatrizDisciplinaApi {
  ementa: string | null;
  min_creditos: number;
  pre_requisitos: number[];
  campos_gerais_bloqueados: boolean;
  motivo_exclusao: string | null;
}

export interface ResumoMatriz extends MatrizApi {
  qtd_disciplinas: number;
  qtd_alunos: number;
  vinculos: Record<'alunos' | 'planejamentos' | 'progresso' | 'ofertas', boolean>;
  acoes: Record<'editar' | 'tornar_vigente' | 'excluir' | 'arquivar', string | null>;
}

export interface DetalheMatriz extends ResumoMatriz {
  disciplinas: DisciplinaMatriz[];
}

export interface MatrizModelo extends DetalheMatriz {
  revisao_curriculo: string;
  motivo_copia: string | null;
}

const BASE = '/matrizes/gestao/';

// As ações exibidas podem mudar com publicações e alterações de outra sessão.
const listas = new CacheConsultas<ResumoMatriz[]>({ validadeMs: 15_000, limite: 1 });
const detalhes = new CacheConsultas<DetalheMatriz>({ validadeMs: 15_000, limite: 16 });

function obterContextoGestao() {
  const sessao = obterEstadoSessao();
  if (sessao.situacao !== 'autenticado' || sessao.perfil.papel !== 'COORDENADOR') return;
  const idCurso = sessao.perfil.id_curso;
  return { idCurso, chave: `${obterIdentidadeSessao()}:${idCurso}` };
}

let chaveAtual = obterContextoGestao()?.chave;
observarSessao(() => {
  const chave = obterContextoGestao()?.chave;
  if (chave === chaveAtual) return;
  chaveAtual = chave;
  listas.invalidar();
  detalhes.invalidar();
});

export function obterListaMatrizes(aceitarVencido = false) {
  return chaveAtual === undefined ? undefined : listas.obter(chaveAtual, { aceitarVencido });
}

export function obterDetalheMatriz(id: number, aceitarVencido = false) {
  return chaveAtual === undefined ? undefined : detalhes.obter(`${chaveAtual}:${id}`, { aceitarVencido });
}

export function listarMatrizes(signal: AbortSignal, { forcar = false } = {}) {
  const contexto = obterContextoGestao();
  async function carregar(sinal: AbortSignal) {
    const { resultados } = await requisitarAutenticado<{ resultados: ResumoMatriz[] }>(BASE, { signal: sinal });
    if (!Array.isArray(resultados) || (contexto && resultados.some(item => item?.id_curso !== contexto.idCurso))) {
      throw new Error('O servidor retornou uma lista de matrizes inválida.');
    }
    return resultados;
  }
  return contexto ? listas.consultar(contexto.chave, carregar, signal, { forcar }) : carregar(signal);
}

export function detalharMatriz(id: number, signal: AbortSignal, { forcar = false } = {}) {
  const contexto = obterContextoGestao();
  const chave = contexto && `${contexto.chave}:${id}`;
  async function carregar(sinal: AbortSignal) {
    try {
      const matriz = await requisitarAutenticado<DetalheMatriz>(`${BASE}${id}/`, { signal: sinal });
      if (matriz?.id_matriz !== id || (contexto && matriz.id_curso !== contexto.idCurso)) {
        throw new Error('O servidor retornou outra matriz.');
      }
      return matriz;
    } catch (erro) {
      if (chave && !sinal.aborted && erro instanceof ErroApi && erro.status === 404) detalhes.removerResultado(chave);
      throw erro;
    }
  }
  return chave ? detalhes.consultar(chave, carregar, signal, { forcar }) : carregar(signal);
}

export async function consultarModeloMatriz(idCurso: number, id: number, signal: AbortSignal) {
  const matriz = await requisitarAutenticado<MatrizModelo>(`${BASE}${id}/?modelo=1`, { signal });
  if (matriz?.id_matriz !== id || matriz.id_curso !== idCurso
    || typeof matriz.revisao_curriculo !== 'string' || !/^[0-9a-f]{64}$/.test(matriz.revisao_curriculo)
    || !Array.isArray(matriz.disciplinas) || (matriz.motivo_copia !== null && typeof matriz.motivo_copia !== 'string')) {
    throw new Error('O servidor retornou um modelo de matriz inválido.');
  }
  return matriz;
}

export async function consultarCodigo(codigo: string, signal: AbortSignal) {
  const consulta = new URLSearchParams({ codigo });
  const resposta = await requisitarAutenticado<{ disciplina: DisciplinaCatalogo | null }>(
    `${BASE}catalogo/?${consulta}`, { signal },
  );
  return resposta.disciplina;
}

export { mensagemApi as mensagemMatrizes, resultadoIncerto } from '../../infraestrutura/api';

async function gravar<T>(
  idCurso: number, rota: string, opcoes: OpcoesApi, idMatriz: number | undefined,
  confirmar: (resposta: unknown) => resposta is T,
  aplicar: (chave: string, resposta: T) => void,
  afetaOutrosDetalhes = false,
): Promise<T> {
  const identidade = obterIdentidadeSessao();
  const contexto = obterContextoGestao();
  const chave = contexto?.idCurso === idCurso ? contexto.chave : undefined;
  try {
    const resposta = await requisitarAutenticado<unknown>(rota, opcoes);
    if (identidade !== obterIdentidadeSessao()) throw new DOMException('A sessão foi alterada.', 'AbortError');
    if (!confirmar(resposta)) throw new Error('Resposta inesperada após gravação.');
    invalidarGestaoDeMatrizes(idCurso, idMatriz);
    if (chave) {
      if (afetaOutrosDetalhes) detalhes.expirar();
      aplicar(chave, resposta);
    }
    return resposta;
  } catch (erro) {
    if (identidade === obterIdentidadeSessao() &&
        (resultadoIncerto(erro) || (erro instanceof ErroApi && [404, 409].includes(erro.status)))) {
      invalidarGestaoDeMatrizes(idCurso, idMatriz);
      if (chave) {
        // Uma oferta do curso também pode causar o conflito e alterar outras ações.
        listas.expirar(chave);
        detalhes.expirar();
      }
    }
    throw erro;
  }
}

function atualizarLista(chave: string, idMatriz: number, matriz?: ResumoMatriz) {
  const lista = listas.obter(chave, { aceitarVencido: true });
  if (!lista) {
    listas.expirar(chave);
    return;
  }
  const indice = lista.findIndex(item => item.id_matriz === idMatriz);
  const atualizada = lista.slice();
  if (indice !== -1) {
    if (matriz) atualizada[indice] = matriz;
    else atualizada.splice(indice, 1);
  } else if (matriz) {
    atualizada.unshift(matriz);
  }
  // A resposta confirma apenas uma matriz. O próximo GET confirma o conjunto e sua ordem.
  listas.publicar(chave, atualizada, { revalidar: true });
}

function gravarDetalhe(idCurso: number, rota: string, opcoes: OpcoesApi, idMatriz?: number, afetaOutrosDetalhes = false) {
  return gravar(idCurso, rota, opcoes, idMatriz, (resposta): resposta is DetalheMatriz => {
    if (!resposta || typeof resposta !== 'object') return false;
    const matriz = resposta as Partial<DetalheMatriz>;
    return Number.isInteger(matriz.id_matriz) && matriz.id_curso === idCurso
      && (idMatriz === undefined || matriz.id_matriz === idMatriz)
      && ['RASCUNHO', 'VIGENTE', 'ARQUIVADA'].some(status => status === matriz.status)
      && Array.isArray(matriz.disciplinas) && !!matriz.acoes;
  }, (chave, matriz) => {
    const { disciplinas, ...resumo } = matriz;
    detalhes.publicar(`${chave}:${matriz.id_matriz}`, matriz);
    atualizarLista(chave, matriz.id_matriz, resumo);
  }, afetaOutrosDetalhes);
}

export function salvarMatriz(idCurso: number, dados: DadosCriacaoMatriz, id?: number) {
  return gravarDetalhe(
    idCurso, id === undefined ? BASE : `${BASE}${id}/`,
    { metodo: id === undefined ? 'POST' : 'PATCH', dados }, id, id === undefined && 'id_matriz_origem' in dados,
  );
}

export function alterarSituacao(idCurso: number, id: number, acao: 'vigencia' | 'arquivamento') {
  return gravarDetalhe(idCurso, `${BASE}${id}/${acao}/`, { metodo: 'POST' }, id);
}

export function excluirMatriz(idCurso: number, id: number) {
  return gravar(idCurso, `${BASE}${id}/`, { metodo: 'DELETE' }, id,
    (resposta): resposta is undefined => resposta === undefined,
    chave => {
      detalhes.invalidar(`${chave}:${id}`);
      atualizarLista(chave, id);
    }, true);
}

export function salvarDisciplina(idCurso: number, id: number, dados: DadosDisciplina, idItem?: number) {
  const rota = `${BASE}${id}/disciplinas/`;
  return gravarDetalhe(
    idCurso, idItem === undefined ? rota : `${rota}${idItem}/`,
    { metodo: idItem === undefined ? 'POST' : 'PATCH', dados }, id, idItem === undefined,
  );
}

export function excluirDisciplina(idCurso: number, id: number, idItem: number) {
  return gravarDetalhe(
    idCurso, `${BASE}${id}/disciplinas/${idItem}/`, { metodo: 'DELETE' }, id, true,
  );
}

/** Alterações de ofertas podem modificar todas as permissões de gestão do curso. */
export function invalidarCacheGestaoMatrizes() {
  listas.invalidar();
  detalhes.invalidar();
}

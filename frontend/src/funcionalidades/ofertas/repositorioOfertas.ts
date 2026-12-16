import { CacheConsultas } from '../../infraestrutura/cacheConsultas';
import { ErroApi, resultadoIncerto, type OpcoesApi } from '../../infraestrutura/api';
import { invalidarGestaoDeMatrizes } from '../../dados/repositorioCatalogo';
import { invalidarCacheGestaoMatrizes } from '../coordenacao/repositorioMatrizes';
import { confirmarPerfilAluno, obterContextoAcademico, obterEstadoSessao, obterIdentidadeSessao, observarSessao, requisitarAutenticado } from '../autenticacao/sessao';
import type { PerfilAluno } from '../autenticacao/tipos';
import { obterProgresso, revalidarAposConsultaOferta } from '../progresso/servicos/repositorioProgresso';
import { SITUACOES } from './regrasOfertas';
import type { CatalogoOferta, DadosOferta, OfertaAluno, OfertaCoordenacao } from './tipos';

const BASE = '/ofertas/';
const gestao = new CacheConsultas<OfertaCoordenacao[]>({ validadeMs: 15_000, limite: 1 });
type ListaAluno = { ofertas: OfertaAluno[]; progresso: ReturnType<typeof obterProgresso>['visao'] };
const aluno = new CacheConsultas<ListaAluno>({ validadeMs: 15_000, limite: 1 });
let identidade = obterIdentidadeSessao();
let vinculo = obterContextoAcademico();
observarSessao(() => {
  const nova = obterIdentidadeSessao(), novoVinculo = obterContextoAcademico();
  if (nova !== identidade) gestao.invalidar();
  if (nova !== identidade || novoVinculo !== vinculo) aluno.invalidar();
  identidade = nova;
  vinculo = novoVinculo;
});

function validarOfertas<T extends OfertaCoordenacao | OfertaAluno>(resposta: { resultados: T[] }, curso: number, papel: string): T[] {
  if (!Array.isArray(resposta?.resultados) || resposta.resultados.some(o => !Number.isSafeInteger(o.id_oferta) || o.id_curso !== curso ||
    !Object.hasOwn(SITUACOES, o.status) || !Array.isArray(o.disciplinas) ||
    (papel === 'ALUNO' && (o.status !== 'PUBLICADA' || !('id_matriz_ativa' in o) || !Number.isSafeInteger(o.id_matriz_ativa))) || (papel === 'COORDENADOR' && !('revisao' in o)))) {
    throw new Error('A API retornou ofertas inválidas.');
  }
  return resposta.resultados;
}

export function prazoTransicaoOferta(oferta: OfertaCoordenacao | undefined) {
  if (oferta?.status === 'AGENDADA') return oferta.data_publicacao;
  if (oferta?.status === 'PUBLICADA') return oferta.data_encerramento;
  return null;
}

function contextoGestao() {
  const sessao = obterEstadoSessao();
  if (sessao.situacao !== 'autenticado' || sessao.perfil.papel !== 'COORDENADOR' || identidade === null) return null;
  const curso = sessao.perfil.id_curso;
  return { curso, chave: `${identidade}:${curso}` };
}

export function obterOfertasGestaoEmCache() {
  const contexto = contextoGestao();
  if (!contexto) return null;
  const ofertas = gestao.obter(contexto.chave);
  if (!ofertas || ofertas.some(oferta => {
    const prazo = prazoTransicaoOferta(oferta);
    return prazo !== null && Date.parse(prazo) <= Date.now();
  })) return null;
  return ofertas;
}

export async function listarOfertasGestao(signal: AbortSignal, forcar = false) {
  const contexto = contextoGestao();
  if (!contexto) throw new Error('Sessão de coordenação indisponível.');
  const revalidar = forcar || obterOfertasGestaoEmCache() === null;
  return gestao.consultar(contexto.chave, async sinal => validarOfertas(
    await requisitarAutenticado<{ resultados: OfertaCoordenacao[] }>(BASE, { signal: sinal }), contexto.curso, 'COORDENADOR'), signal,
  { forcar: revalidar });
}

export function obterOfertasAlunoEmCache() {
  const contexto = obterContextoAcademico();
  const resultado = contexto && aluno.obter(contexto);
  const { visao, requerConsulta } = obterProgresso();
  if (!resultado || requerConsulta || resultado.progresso !== visao || resultado.ofertas.some(oferta =>
    oferta.data_encerramento !== null && Date.parse(oferta.data_encerramento) <= Date.now())) return null;
  return resultado.ofertas;
}

export async function listarOfertasAluno(signal: AbortSignal, forcar = false) {
  const sessao = obterEstadoSessao();
  const contexto = obterContextoAcademico();
  if (sessao.situacao !== 'autenticado' || sessao.perfil.papel !== 'ALUNO' || !contexto) throw new Error('Sessão de aluno indisponível.');
  const curso = sessao.perfil.id_curso, matriz = sessao.perfil.id_matriz_ativa;
  const progresso = obterProgresso().visao;
  const resultado = await aluno.consultar(contexto, async sinal => {
    const lista = validarOfertas(await requisitarAutenticado<{ resultados: OfertaAluno[] }>(BASE, { signal: sinal }), curso, 'ALUNO');
    sinal.throwIfAborted();
    const oferta = lista[0];
    if (oferta && oferta.id_matriz_ativa !== matriz) {
      const perfil = await requisitarAutenticado<PerfilAluno>('/me/', { signal: sinal });
      sinal.throwIfAborted();
      if (perfil.id_matriz_ativa === matriz) throw new Error('A matriz ativa mudou durante a consulta. Atualize os dados.');
      confirmarPerfilAluno(contexto, perfil);
      sinal.throwIfAborted();
    }
    if (obterContextoAcademico() === contexto) revalidarAposConsultaOferta(oferta?.disciplinas.map(d => d.id_item_matriz) ?? [], !!oferta, oferta?.data_encerramento ?? null);
    return { ofertas: lista, progresso };
  }, signal, { forcar: forcar || obterOfertasAlunoEmCache() === null });
  return resultado.ofertas;
}

export async function consultarCatalogoOferta(signal: AbortSignal) {
  const catalogo = await requisitarAutenticado<CatalogoOferta>(`${BASE}catalogo/`, { signal });
  if (!Array.isArray(catalogo?.matrizes) || !Array.isArray(catalogo?.disciplinas) ||
      catalogo.disciplinas.some(d => !Number.isSafeInteger(d?.id_disciplina) ||
        typeof d.codigo !== 'string' || typeof d.nome !== 'string' ||
        !Array.isArray(d.ids_matrizes) || !Array.isArray(d.matrizes_vigentes) ||
        d.matrizes_vigentes.some(m => !Number.isSafeInteger(m?.id_matriz) || typeof m.titulo !== 'string' ||
          !['OBRIGATORIA', 'OPTATIVA'].includes(m.tipo)))) {
    throw new Error('Catálogo inválido.');
  }
  return catalogo;
}

async function gravar(caminho: string, opcoes: OpcoesApi, id?: number) {
  const sessao = obterEstadoSessao(), chave = obterIdentidadeSessao();
  if (sessao.situacao !== 'autenticado' || sessao.perfil.papel !== 'COORDENADOR' || chave === null) throw new Error('Sessão de coordenação indisponível.');
  const curso = sessao.perfil.id_curso;
  function invalidar() {
    if (chave !== obterIdentidadeSessao()) return;
    gestao.invalidar();
    invalidarCacheGestaoMatrizes();
    invalidarGestaoDeMatrizes(curso);
  }
  try {
    const resposta = await requisitarAutenticado<OfertaCoordenacao | undefined>(caminho, opcoes);
    if (chave !== obterIdentidadeSessao()) throw new DOMException('A sessão foi alterada.', 'AbortError');
    if (opcoes.metodo !== 'DELETE') {
      if (!resposta || (id !== undefined && resposta.id_oferta !== id)) throw new Error('Resultado inesperado da gravação.');
      validarOfertas({ resultados: [resposta] }, curso, 'COORDENADOR');
    } else if (resposta !== undefined) throw new Error('Resultado inesperado da exclusão.');
    invalidar();
    return resposta;
  } catch (erro) {
    if (resultadoIncerto(erro) || (erro instanceof ErroApi && [404, 409].includes(erro.status))) invalidar();
    throw erro;
  }
}

export function salvarOferta(dados: DadosOferta, id?: number) {
  return gravar(id === undefined ? BASE : `${BASE}${id}/`, { metodo: id === undefined ? 'POST' : 'PATCH', dados }, id);
}
export function mudarSituacaoOferta(o: OfertaCoordenacao, acao: 'publicacao' | 'cancelamento') {
  return gravar(`${BASE}${o.id_oferta}/${acao}/`, { metodo: 'POST', dados: { revisao: o.revisao } }, o.id_oferta);
}
export function excluirOferta(o: OfertaCoordenacao) {
  return gravar(`${BASE}${o.id_oferta}/`, { metodo: 'DELETE', dados: { revisao: o.revisao } }, o.id_oferta);
}

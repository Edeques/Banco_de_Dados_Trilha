import { CacheConsultas } from '../../infraestrutura/cacheConsultas';
import { ErroApi, resultadoIncerto, type OpcoesApi } from '../../infraestrutura/api';
import { invalidarGestaoDeMatrizes } from '../../dados/repositorioCatalogo';
import { invalidarCacheGestaoMatrizes } from '../coordenacao/repositorioMatrizes';
import { confirmarPerfilAluno, obterContextoAcademico, obterEstadoSessao, obterIdentidadeSessao, observarSessao, requisitarAutenticado } from '../autenticacao/sessao';
import type { PerfilAluno } from '../autenticacao/tipos';
import { revalidarAposConsultaOferta } from '../progresso/servicos/repositorioProgresso';
import { SITUACOES } from './regrasOfertas';
import type { CatalogoOferta, DadosOferta, OfertaAluno, OfertaCoordenacao } from './tipos';

const BASE = '/ofertas/';
const gestao = new CacheConsultas<OfertaCoordenacao[]>({ validadeMs: 15_000, limite: 1 });
const aluno = new CacheConsultas<OfertaAluno[]>({ validadeMs: 15_000, limite: 1 });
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

export function listarOfertasGestao(signal: AbortSignal, forcar = false) {
  const sessao = obterEstadoSessao();
  if (sessao.situacao !== 'autenticado' || sessao.perfil.papel !== 'COORDENADOR' || identidade === null) throw new Error('Sessão de coordenação indisponível.');
  const curso = sessao.perfil.id_curso;
  return gestao.consultar(`${identidade}:${curso}`, async sinal => validarOfertas(
    await requisitarAutenticado<{ resultados: OfertaCoordenacao[] }>(BASE, { signal: sinal }), curso, 'COORDENADOR'), signal, { forcar });
}

export function listarOfertasAluno(signal: AbortSignal, forcar = false) {
  const sessao = obterEstadoSessao();
  const contexto = obterContextoAcademico();
  if (sessao.situacao !== 'autenticado' || sessao.perfil.papel !== 'ALUNO' || !contexto) throw new Error('Sessão de aluno indisponível.');
  const curso = sessao.perfil.id_curso, matriz = sessao.perfil.id_matriz_ativa;
  return aluno.consultar(contexto, async sinal => {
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
    return lista;
  }, signal, { forcar });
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

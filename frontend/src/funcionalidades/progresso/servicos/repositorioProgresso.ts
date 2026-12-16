import { ErroApi, mensagemApi, resultadoIncerto } from '../../../infraestrutura/api';
import { CacheConsultas } from '../../../infraestrutura/cacheConsultas';
import {
  confirmarPerfilAluno, observarSessao, obterContextoAcademico, obterEstadoSessao, requisitarAutenticado,
} from '../../autenticacao/sessao';
import type { PerfilAluno } from '../../autenticacao/tipos';
import type { SituacaoDisciplina, VisaoProgresso } from '../modelo/tipos';

type AlteracaoDisciplina =
  | { id: number; situacao: SituacaoDisciplina }
  | { id: number; optativa_selecionada: boolean };

interface EstadoProgresso {
  visao: VisaoProgresso | null;
  consultando: boolean;
  escrevendo: boolean;
  pendente: AlteracaoDisciplina | null;
  requerConsulta: boolean;
  erroConsulta: string;
  erroEscrita: string;
}

const ROTA = '/me/progresso/';
const INTERVALO_EVENTOS_RETORNO_MS = 250;
type EventoRetorno = 'focus' | 'visibilitychange';
const cache = new CacheConsultas<VisaoProgresso>({ validadeMs: 30_000, limite: 1 });
const inicial: EstadoProgresso = {
  visao: null, consultando: false, escrevendo: false, pendente: null, requerConsulta: false,
  erroConsulta: '', erroEscrita: '',
};
let estado = inicial;
let contextoAtual = obterContextoAcademico();
let consulta: Promise<void> | null = null;
let ultimoRetorno: { evento: EventoRetorno; instante: number } | null = null;
const ouvintes = new Set<() => void>();

function atualizar(alteracoes: Partial<EstadoProgresso>) {
  estado = { ...estado, ...alteracoes };
  ouvintes.forEach(ouvinte => ouvinte());
}

observarSessao(() => {
  const contexto = obterContextoAcademico();
  if (contexto === contextoAtual) return;
  contextoAtual = contexto;
  consulta = null;
  ultimoRetorno = null;
  cache.invalidar();
  atualizar(inicial);
});

export function observarProgresso(ouvinte: () => void) {
  ouvintes.add(ouvinte);
  return () => { ouvintes.delete(ouvinte); };
}

export function obterProgresso() {
  return estado;
}

function obterVinculo() {
  const sessao = obterEstadoSessao();
  const contexto = obterContextoAcademico();
  if (!contexto || sessao.situacao !== 'autenticado' || sessao.perfil.papel !== 'ALUNO') return null;
  return { contexto, matriz: sessao.perfil.id_matriz_ativa };
}

function validarVisao(visao: VisaoProgresso) {
  if (
    !Number.isSafeInteger(visao?.matriz?.id_matriz) ||
    typeof visao.matriz.titulo !== 'string' ||
    !Array.isArray(visao.disciplinas) ||
    !Number.isFinite(visao.resumo?.percentual) ||
    !Number.isFinite(visao.resumo?.creditos_concluidos) ||
    !Number.isFinite(visao.resumo?.horas_cumpridas) ||
    typeof visao.bloqueado_por_oferta !== 'boolean'
  ) throw new Error('O servidor retornou dados de progresso incompletos.');
  for (const disciplina of visao.disciplinas) {
    if (!Number.isSafeInteger(disciplina?.id_item_matriz) ||
        !['CURSADA', 'CURSANDO', 'A_CURSAR'].includes(disciplina.situacao) ||
        !Array.isArray(disciplina.pre_requisitos) ||
        !Array.isArray(disciplina.pre_requisitos_pendentes) ||
        typeof disciplina.optativa_selecionada !== 'boolean') {
      throw new Error('O servidor retornou dados de uma disciplina incompletos.');
    }
  }
}

export function consultarProgresso(forcar = false): Promise<void> {
  const vinculo = obterVinculo();
  if (!vinculo || estado.escrevendo) return Promise.resolve();
  if (consulta) return consulta;

  const { contexto, matriz } = vinculo;
  if (forcar || estado.requerConsulta) cache.invalidar(contexto);
  else if (cache.obter(contexto)) return Promise.resolve();
  atualizar({ consultando: true, erroConsulta: '' });

  const tarefa = cache.consultar(contexto, async signal => {
    const visao = await requisitarAutenticado<VisaoProgresso>(ROTA, { signal });
    validarVisao(visao);
    signal.throwIfAborted();
    if (visao.matriz.id_matriz !== matriz) {
      const perfil = await requisitarAutenticado<PerfilAluno>('/me/', { signal });
      signal.throwIfAborted();
      if (perfil.id_matriz_ativa === matriz) {
        throw new Error('A matriz ativa mudou durante a consulta. Atualize os dados.');
      }
      confirmarPerfilAluno(contexto, perfil);
      signal.throwIfAborted();
    }
    return visao;
  }).then(visao => {
    if (contextoAtual === contexto) {
      atualizar({ visao, requerConsulta: false, erroEscrita: estado.requerConsulta ? '' : estado.erroEscrita });
    }
  }).catch(erro => {
    if (contextoAtual === contexto) {
      atualizar({ erroConsulta: mensagemApi(erro, 'Não foi possível consultar o progresso. Tente novamente.') });
    }
  }).finally(() => {
    if (consulta === tarefa) {
      consulta = null;
      atualizar({ consultando: false });
    }
  });

  consulta = tarefa;
  return tarefa;
}

export function registrarVisibilidadeOculta() {
  ultimoRetorno = null;
}

export function revalidarProgressoAoVoltar(evento: EventoRetorno): Promise<void> {
  if (!contextoAtual || estado.escrevendo) return Promise.resolve();
  const instante = performance.now();
  // O navegador pode entregar os dois eventos para a mesma volta à aba.
  if (ultimoRetorno && ultimoRetorno.evento !== evento &&
      instante - ultimoRetorno.instante < INTERVALO_EVENTOS_RETORNO_MS &&
      !estado.erroConsulta && !estado.requerConsulta) {
    ultimoRetorno = null;
    return consulta ?? Promise.resolve();
  }
  ultimoRetorno = { evento, instante };
  return consultarProgresso(true);
}

async function gravar<T>(
  rota: string, dados: object, confirmar: (resposta: T) => void, pendente: AlteracaoDisciplina | null = null,
) {
  const vinculo = obterVinculo();
  if (!vinculo || !estado.visao || estado.consultando || estado.erroConsulta ||
      estado.escrevendo || estado.requerConsulta) return false;

  const { contexto } = vinculo;
  atualizar({ escrevendo: true, pendente, erroEscrita: '' });
  try {
    const resposta = await requisitarAutenticado<T>(rota, {
      metodo: 'PATCH', dados, signal: AbortSignal.timeout(20_000),
    });
    if (contextoAtual !== contexto) return false;
    confirmar(resposta);
    return true;
  } catch (erro) {
    if (contextoAtual !== contexto) return false;
    const incerto = resultadoIncerto(erro);
    const requerConsulta = incerto || (erro instanceof ErroApi && [404, 409].includes(erro.status));
    if (requerConsulta) cache.invalidar(contexto);
    const disciplina = pendente && estado.visao.disciplinas.find(item => item.id_item_matriz === pendente.id);
    const mensagem = incerto
      ? 'Não foi possível confirmar a alteração. Atualize os dados antes de tentar novamente.'
      : mensagemApi(erro, 'O servidor rejeitou a alteração.');
    atualizar({
      requerConsulta,
      erroEscrita: disciplina?.codigo ? `${disciplina.codigo} · ${mensagem}` : mensagem,
    });
    return false;
  } finally {
    if (contextoAtual === contexto) atualizar({ escrevendo: false, pendente: null });
  }
}

function gravarProgresso(rota: string, pendente: AlteracaoDisciplina) {
  const vinculo = obterVinculo();
  if (!vinculo) return Promise.resolve(false);
  const { id, ...dados } = pendente;
  return gravar<VisaoProgresso>(rota, dados, visao => {
    validarVisao(visao);
    const disciplina = visao.disciplinas.find(item => item.id_item_matriz === id);
    const confirmado = 'situacao' in pendente
      ? disciplina?.situacao === pendente.situacao
      : disciplina?.optativa_selecionada === pendente.optativa_selecionada;
    if (visao.matriz.id_matriz !== vinculo.matriz || !confirmado) {
      throw new Error('O servidor retornou uma alteração incompatível com a matriz ativa.');
    }
    cache.publicar(vinculo.contexto, visao);
    atualizar({ visao });
  }, pendente);
}

export function alterarSituacao(id: number, situacao: SituacaoDisciplina) {
  return gravarProgresso(`${ROTA}disciplinas/${id}/`, { id, situacao });
}

export function selecionarOptativa(id: number, optativa_selecionada: boolean) {
  return gravarProgresso(`${ROTA}optativas/${id}/`, { id, optativa_selecionada });
}

export function trocarMatrizAtiva(idAnterior: number, idNova: number) {
  const vinculo = obterVinculo();
  if (!vinculo || vinculo.matriz !== idAnterior || idAnterior === idNova) return Promise.resolve(false);
  return gravar<PerfilAluno>('/me/matriz-ativa/', {
    id_matriz_anterior: idAnterior, id_matriz_ativa: idNova,
  }, perfil => {
    if (perfil?.id_matriz_ativa !== idNova) throw new Error('O servidor retornou outra matriz.');
    confirmarPerfilAluno(vinculo.contexto, perfil);
  });
}

export function limparErroEscrita() {
  if (!estado.requerConsulta && !estado.escrevendo) atualizar({ erroEscrita: '' });
}

/** A consulta da matrícula pode revelar uma publicação/cancelamento feito em outra sessão. */
export function revalidarAposConsultaOferta(ids: number[], publicada: boolean, prazo: string | null) {
  const contexto = obterContextoAcademico();
  const visao = estado.visao;
  if (!contexto || !visao) return;
  const ofertadas = new Set(ids);
  // A API de Matrícula retorna somente itens A_CURSAR e com requisitos atendidos.
  // Compare apenas esse conjunto; o Fluxograma continua recebendo a indicação de
  // oferta também para disciplinas bloqueadas, cursando ou já cursadas.
  const divergenciaOfertadas = visao.disciplinas.some(d =>
    d.situacao === 'A_CURSAR' && d.requisitos_atendidos &&
    !!d.ofertada !== ofertadas.has(d.id_item_matriz),
  );
  if (visao.bloqueado_por_oferta !== publicada || (visao.oferta_encerramento ?? null) !== prazo ||
      divergenciaOfertadas) {
    // Não interromper uma requisição já em andamento nem modificar um snapshot confirmado.
    cache.removerResultado(contexto);
  }
}

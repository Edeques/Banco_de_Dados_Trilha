import { useEffect, useSyncExternalStore } from 'react';
import { obterContextoAcademico, observarSessao } from '../../autenticacao/sessao';
import {
  consultarProgresso, observarProgresso, obterProgresso, registrarVisibilidadeOculta, revalidarProgressoAoVoltar,
} from './repositorioProgresso';

export function useProgresso() {
  const contexto = useSyncExternalStore(observarSessao, obterContextoAcademico);
  const estado = useSyncExternalStore(observarProgresso, obterProgresso);

  useEffect(() => {
    if (!contexto) return;
    void consultarProgresso();
    function atualizarAoFocar() {
      if (!document.hidden) void revalidarProgressoAoVoltar('focus');
    }
    function atualizarVisibilidade() {
      if (document.hidden) registrarVisibilidadeOculta();
      else void revalidarProgressoAoVoltar('visibilitychange');
    }
    window.addEventListener('focus', atualizarAoFocar);
    document.addEventListener('visibilitychange', atualizarVisibilidade);
    return () => {
      window.removeEventListener('focus', atualizarAoFocar);
      document.removeEventListener('visibilitychange', atualizarVisibilidade);
    };
  }, [contexto]);

  const prazo = estado.visao?.oferta_encerramento;
  useEffect(() => {
    if (!prazo || !contexto || estado.escrevendo) return;
    const atraso = Date.parse(prazo) - Date.now();
    if (!Number.isFinite(atraso)) return;
    const timer = window.setTimeout(() => { void consultarProgresso(true); }, Math.min(2_147_000_000, Math.max(100, atraso + 100)));
    return () => window.clearTimeout(timer);
  }, [prazo, contexto, estado.escrevendo]);

  return {
    ...estado,
    atualizando: !!estado.visao && estado.consultando && !estado.requerConsulta,
    indisponivel: estado.escrevendo || estado.consultando || estado.requerConsulta || !!estado.erroConsulta,
  };
}

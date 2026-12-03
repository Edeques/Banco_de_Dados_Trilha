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

  return {
    ...estado,
    atualizando: !!estado.visao && estado.consultando && !estado.requerConsulta,
    indisponivel: estado.escrevendo || estado.consultando || estado.requerConsulta || !!estado.erroConsulta,
  };
}

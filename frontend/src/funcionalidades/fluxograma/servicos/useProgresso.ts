import { useEffect, useSyncExternalStore } from 'react';
import { obterContextoAcademico, observarSessao } from '../../autenticacao/sessao';
import { consultarProgresso, observarProgresso, obterProgresso } from './repositorioProgresso';

export function useProgresso() {
  const contexto = useSyncExternalStore(observarSessao, obterContextoAcademico);
  const estado = useSyncExternalStore(observarProgresso, obterProgresso);

  useEffect(() => {
    if (!contexto) return;
    void consultarProgresso();
    function atualizarAoVoltar() {
      if (!document.hidden) void consultarProgresso(true);
    }
    window.addEventListener('focus', atualizarAoVoltar);
    document.addEventListener('visibilitychange', atualizarAoVoltar);
    return () => {
      window.removeEventListener('focus', atualizarAoVoltar);
      document.removeEventListener('visibilitychange', atualizarAoVoltar);
    };
  }, [contexto]);

  return {
    ...estado,
    indisponivel: estado.escrevendo || estado.consultando || estado.requerConsulta || !!estado.erroConsulta,
  };
}

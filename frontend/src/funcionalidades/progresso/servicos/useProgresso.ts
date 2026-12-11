import { useEffect, useSyncExternalStore } from 'react';
import { useAtualizacaoAutomatica, type OrigemAtualizacao } from '../../../infraestrutura/useAtualizacaoAutomatica';
import { obterContextoAcademico, observarSessao } from '../../autenticacao/sessao';
import {
  consultarProgresso, observarProgresso, obterProgresso, registrarVisibilidadeOculta, revalidarProgressoAoVoltar,
} from './repositorioProgresso';

export function useProgresso() {
  const contexto = useSyncExternalStore(observarSessao, obterContextoAcademico);
  const estado = useSyncExternalStore(observarProgresso, obterProgresso);

  useEffect(() => {
    if (contexto) void consultarProgresso();
  }, [contexto]);

  useEffect(() => {
    if (!contexto) return;
    function registrarOcultacao() {
      if (document.hidden) registrarVisibilidadeOculta();
    }
    document.addEventListener('visibilitychange', registrarOcultacao);
    return () => document.removeEventListener('visibilitychange', registrarOcultacao);
  }, [contexto]);

  const prazo = estado.visao?.oferta_encerramento;
  useAtualizacaoAutomatica({
    ativa: !!contexto && !estado.escrevendo,
    prazo,
    atualizar: (origem: OrigemAtualizacao) => {
      if (origem === 'focus' || origem === 'visibilitychange') {
        void revalidarProgressoAoVoltar(origem);
      } else {
        void consultarProgresso(true);
      }
    },
  });

  return {
    ...estado,
    atualizando: !!estado.visao && estado.consultando && !estado.requerConsulta,
    indisponivel: estado.escrevendo || estado.consultando || estado.requerConsulta || !!estado.erroConsulta,
  };
}

import { useEffect, useRef } from 'react';

export type OrigemAtualizacao = 'focus' | 'visibilitychange' | 'prazo';

interface OpcoesAtualizacao {
  ativa: boolean;
  atualizar: (origem: OrigemAtualizacao) => void;
  prazo?: string | null;
}

const DEBOUNCE_EVENTOS_MS = 250;

/** Revalida dados sem exigir uma ação manual do usuário. */
export function useAtualizacaoAutomatica({
  ativa,
  atualizar,
  prazo = null,
}: OpcoesAtualizacao) {
  const atualizarRef = useRef(atualizar);

  useEffect(() => {
    atualizarRef.current = atualizar;
  }, [atualizar]);

  useEffect(() => {
    if (!ativa) return;

    let ultimoEvento: { origem: 'focus' | 'visibilitychange'; instante: number } | null = null;

    function executar(origem: OrigemAtualizacao) {
      if (document.hidden) return;
      if (origem === 'focus' || origem === 'visibilitychange') {
        const instante = performance.now();
        if (ultimoEvento && ultimoEvento.origem !== origem &&
          instante - ultimoEvento.instante < DEBOUNCE_EVENTOS_MS) {
          ultimoEvento = null;
          return;
        }
        ultimoEvento = { origem, instante };
      }
      atualizarRef.current(origem);
    }

    function aoFocar() {
      executar('focus');
    }

    function aoMudarVisibilidade() {
      if (!document.hidden) executar('visibilitychange');
    }

    window.addEventListener('focus', aoFocar);
    document.addEventListener('visibilitychange', aoMudarVisibilidade);
    const instantePrazo = prazo ? Date.parse(prazo) : NaN;
    const temporizador = Number.isFinite(instantePrazo)
      ? window.setTimeout(() => executar('prazo'), Math.min(2_147_000_000, Math.max(100, instantePrazo - Date.now() + 100)))
      : undefined;

    return () => {
      window.removeEventListener('focus', aoFocar);
      document.removeEventListener('visibilitychange', aoMudarVisibilidade);
      if (temporizador !== undefined) window.clearTimeout(temporizador);
    };
  }, [ativa, prazo]);
}

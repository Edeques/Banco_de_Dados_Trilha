import { useEffect, useState } from 'react';

// Espera brevemente antes de bloquear a tela em revalidações com dados disponíveis.
export function useCarregamentoDemorado(ativo: boolean) {
  const [visivel, definirVisivel] = useState(false);

  useEffect(() => {
    if (!ativo) {
      definirVisivel(false);
      return;
    }

    const temporizador = window.setTimeout(() => definirVisivel(true), 200);
    return () => window.clearTimeout(temporizador);
  }, [ativo]);

  return ativo && visivel;
}

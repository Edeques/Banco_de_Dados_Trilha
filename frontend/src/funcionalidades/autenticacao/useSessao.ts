import {
  useEffect,
  useSyncExternalStore,
} from 'react';

import {
  obterEstadoSessao,
  observarSessao,
  restaurarSessao,
} from './sessao';


export function useSessao() {

  const estado = useSyncExternalStore(
    observarSessao,
    obterEstadoSessao
  );

  useEffect(() => {
    void restaurarSessao();
  }, []);

  return estado;
}
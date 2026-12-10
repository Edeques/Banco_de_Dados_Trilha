import type { ReactNode } from 'react';
import { Botao } from './Botao';

export function BotaoVoltar({ children, desabilitado, aoVoltar, rotulo }: {
  children: ReactNode;
  desabilitado?: boolean;
  rotulo?: string;
  aoVoltar: () => void;
}) {
  return (
    <Botao variante="secundario" className="botao-voltar" disabled={desabilitado} aria-label={rotulo} onClick={aoVoltar}>
      <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor"
        strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M19 12H5m7 7-7-7 7-7" />
      </svg>
      {children}
    </Botao>
  );
}

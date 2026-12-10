import { useEffect, useRef, useState } from 'react';

const DURACAO_TOTAL_MS = 4000;
const DURACAO_SAIDA_MS = 180;

interface Propriedades {
  mensagem: string;
  tipo?: 'sucesso' | 'advertencia';
  duracaoMs?: number;
}

export function NotificacaoTemporaria({ mensagem, tipo = 'sucesso', duracaoMs = DURACAO_TOTAL_MS }: Propriedades) {
  const [fase, definirFase] = useState<'visivel' | 'saindo' | 'fechada'>('visivel');
  const botao = useRef<HTMLButtonElement>(null);
  const focoAnterior = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (fase === 'fechada') return;

    const tempo = fase === 'visivel' ? Math.max(0, duracaoMs - DURACAO_SAIDA_MS) : DURACAO_SAIDA_MS;
    const temporizador = window.setTimeout(() => {
      if (fase === 'visivel') {
        definirFase('saindo');
      } else {
        if (document.activeElement === botao.current && focoAnterior.current?.isConnected) focoAnterior.current.focus();
        definirFase('fechada');
      }
    }, tempo);
    return () => window.clearTimeout(temporizador);
  }, [fase, duracaoMs]);

  if (fase === 'fechada') return null;

  return (
    <div className="notificacao-temporaria" data-saindo={fase === 'saindo' || undefined}>
      <p className={`aviso-acesso aviso-acesso--${tipo}`} role="status">
        <span className="aviso-acesso__icone" aria-hidden="true">{tipo === 'sucesso' ? '✓' : '!'}</span>
        <span>{mensagem}</span>
      </p>
      <button ref={botao} type="button" className="notificacao-temporaria__fechar" aria-label="Fechar notificação"
        onMouseDown={evento => evento.preventDefault()}
        onFocus={evento => {
          focoAnterior.current = evento.relatedTarget instanceof HTMLElement ? evento.relatedTarget : null;
        }}
        onClick={() => definirFase('saindo')}>
        <span aria-hidden="true">×</span>
      </button>
    </div>
  );
}

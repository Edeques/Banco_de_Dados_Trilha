import { useEffect, useState } from 'react';
import { AvisoAcesso } from './AvisoAcesso';

const DURACAO_TOTAL_MS = 4000;
const DURACAO_SAIDA_MS = 180;

export function NotificacaoSucessoAcesso({ mensagem }: { mensagem: string }) {
  const [fase, definirFase] = useState<'visivel' | 'saindo' | 'fechada'>('visivel');

  useEffect(() => {
    if (fase === 'fechada') return;

    const tempo = fase === 'visivel' ? DURACAO_TOTAL_MS - DURACAO_SAIDA_MS : DURACAO_SAIDA_MS;
    const temporizador = window.setTimeout(() => definirFase(fase === 'visivel' ? 'saindo' : 'fechada'), tempo);
    return () => window.clearTimeout(temporizador);
  }, [fase]);

  if (fase === 'fechada') return null;

  return (
    <div className="notificacao-acesso" data-saindo={fase === 'saindo' || undefined}>
      <AvisoAcesso mensagem={mensagem} sucesso />
      <button type="button" className="notificacao-acesso__fechar" aria-label="Fechar notificação"
        onClick={() => definirFase('saindo')}>
        <span aria-hidden="true">×</span>
      </button>
    </div>
  );
}

import { useLayoutEffect, useRef } from 'react';

export function CarregamentoSobreposto({ mensagem }: { mensagem: string }) {
  const referencia = useRef<HTMLDialogElement>(null);

  useLayoutEffect(() => {
    const dialogo = referencia.current;
    dialogo?.showModal();
    return () => dialogo?.close();
  }, []);

  return (
    <dialog ref={referencia} className="carregamento-sobreposto" aria-label={mensagem}
      onCancel={evento => evento.preventDefault()}>
      <span className="somente-leitor" role="status">{mensagem}</span>
      <div className="carregamento-sobreposto__circulos" aria-hidden="true">
        <span /><span /><span /><span /><span />
      </div>
    </dialog>
  );
}

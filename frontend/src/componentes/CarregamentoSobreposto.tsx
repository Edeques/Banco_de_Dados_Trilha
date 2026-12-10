import { useLayoutEffect, useRef } from 'react';
import { CirculosCarregamento } from './CirculosCarregamento';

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
      <CirculosCarregamento />
    </dialog>
  );
}

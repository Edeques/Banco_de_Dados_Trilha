import {
  useEffect,
  useId,
  useRef,
  type ReactNode,
} from 'react';


interface PropriedadesDialogo {
  titulo: string;
  children: ReactNode;
  aoFechar: () => void;
  ocupado?: boolean;
}


export function DialogoTrilha({
  titulo,
  children,
  aoFechar,
  ocupado = false,
}: PropriedadesDialogo) {

  const referencia = useRef<HTMLDialogElement>(null);

  const idTitulo = useId();


  useEffect(() => {

    const dialogo = referencia.current;

    if (!dialogo) {
      return;
    }

    dialogo.showModal();

    return () => {
      dialogo.close();
    };

  }, []);


  return (
    <dialog
      ref={referencia}
      className="dialogo-trilha"
      aria-labelledby={idTitulo}
      aria-busy={ocupado}
      onCancel={evento => {

        evento.preventDefault();

        if (!ocupado) {
          aoFechar();
        }

      }}
    >

      <header className="dialogo-trilha__cabecalho">

        <h2 id={idTitulo}>
          {titulo}
        </h2>

        <button
          type="button"
          className="dialogo-trilha__fechar"
          aria-label="Fechar janela"
          disabled={ocupado}
          onClick={aoFechar}
        >

          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>

        </button>

      </header>

      <div className="dialogo-trilha__conteudo">
        {children}
      </div>

    </dialog>
  );
}
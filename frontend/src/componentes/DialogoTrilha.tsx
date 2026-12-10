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


      </header>

      <div className="dialogo-trilha__conteudo">
        {children}
      </div>

    </dialog>
  );
}

import { useEffect, useRef } from 'react';


export interface OpcaoSelecao {
  id: number;
  nome: string;
  detalhe?: string;
}


interface PropriedadesSeletor {
  id: string;
  rotulo: string;
  opcoes: OpcaoSelecao[];
  valor: number | null;
  aoSelecionar: (id: number) => void;
  placeholder: string;
  desabilitado?: boolean;
}


export function SeletorOpcoes({
  id,
  rotulo,
  opcoes,
  valor,
  aoSelecionar,
  placeholder,
  desabilitado = false,
}: PropriedadesSeletor) {

  const detalhes = useRef<HTMLDetailsElement>(null);

  const opcaoSelecionada = opcoes.find(
    opcao => opcao.id === valor
  );


  useEffect(() => {

    function clicarFora(evento: PointerEvent) {

      const elemento = detalhes.current;

      if (
        elemento?.open &&
        evento.target instanceof Node &&
        !elemento.contains(evento.target)
      ) {
        elemento.open = false;
      }
    }

    document.addEventListener(
      'pointerdown',
      clicarFora
    );

    return () => {
      document.removeEventListener(
        'pointerdown',
        clicarFora
      );
    };

  }, []);


  function fecharMenu() {

    if (detalhes.current) {
      detalhes.current.open = false;

      detalhes.current
        .querySelector('summary')
        ?.focus();
    }
  }


  function selecionar(idOpcao: number) {

    aoSelecionar(idOpcao);

    fecharMenu();
  }


  return (
    <div className="seletor-opcoes">

      <span
        id={`${id}-rotulo`}
        className="seletor-opcoes__rotulo"
      >
        {rotulo}
      </span>

      {desabilitado ? (

        <button
          id={id}
          type="button"
          className="seletor-opcoes__controle"
          disabled
        >
          <span>{opcaoSelecionada?.nome ?? placeholder}</span>

          <span aria-hidden="true">⌄</span>
        </button>

      ) : (

        <details
          ref={detalhes}
          className="seletor-opcoes__detalhes"
          onKeyDown={evento => {

            if (evento.key === 'Escape') {
              evento.preventDefault();

              fecharMenu();
            }
          }}
        >

          <summary
            id={id}
            className="seletor-opcoes__controle"
            aria-label={
              `${rotulo}: ${
                opcaoSelecionada?.nome ?? placeholder
              }`
            }
          >
            <span>
              {opcaoSelecionada?.nome ?? placeholder}
            </span>

            <span
              className="seletor-opcoes__seta"
              aria-hidden="true"
            >
              ⌄
            </span>
          </summary>

          <div
            className="seletor-opcoes__menu"
            role="group"
            aria-labelledby={`${id}-rotulo`}
          >

            {opcoes.map(opcao => (

              <button
                key={opcao.id}
                type="button"
                aria-pressed={opcao.id === valor}
                className={
                  'seletor-opcoes__opcao' +
                  (
                    opcao.id === valor
                      ? ' seletor-opcoes__opcao--selecionada'
                      : ''
                  )
                }
                onClick={() => {
                  selecionar(opcao.id);
                }}
              >

                <span className="seletor-opcoes__descricao">

                  <span>{opcao.nome}</span>

                  {opcao.detalhe && (
                    <small>{opcao.detalhe}</small>
                  )}

                </span>

                {opcao.id === valor && (
                  <span aria-hidden="true">✓</span>
                )}

              </button>

            ))}

          </div>

        </details>

      )}

    </div>
  );
}
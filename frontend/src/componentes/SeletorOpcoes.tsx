import { CirculosCarregamento } from './CirculosCarregamento';
import { useEffect, useRef, type ReactNode } from 'react';


export interface OpcaoSelecao {
  id: number;
  nome: string;
  detalhe?: string;
  situacao?: { codigo: string; nome: string };
}


interface PropriedadesSeletor {
  id: string;
  rotulo: string;
  opcoes: OpcaoSelecao[];
  valor: number | null;
  aoSelecionar: (id: number) => void;
  placeholder: string;
  desabilitado?: boolean;
  carregando?: boolean;
  acao?: ReactNode;
  variante?: 'modelo';
}


export function SeletorOpcoes({
  id,
  rotulo,
  opcoes,
  valor,
  aoSelecionar,
  placeholder,
  desabilitado = false,
  carregando = false,
  acao,
  variante,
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
    <div className="seletor-opcoes" data-variante={variante}>

      <div className="seletor-opcoes__cabecalho">
        <span id={`${id}-rotulo`} className="seletor-opcoes__rotulo">
          {rotulo}
        </span>
        {acao}
      </div>

      <span className="somente-leitor" role="status">
        {carregando || acao ? placeholder : ''}
      </span>

      {desabilitado || carregando ? (

        <button
          id={id}
          type="button"
          className="seletor-opcoes__controle"
          aria-label={`${rotulo}: ${opcaoSelecionada?.nome ?? placeholder}`}
          data-carregando={carregando || undefined}
          disabled
        >
          <span>{opcaoSelecionada?.nome ?? placeholder}</span>

          {carregando ? (
            <CirculosCarregamento localizado />
          ) : (
            <span aria-hidden="true">⌄</span>
          )}
        </button>

      ) : (

        <details
          ref={detalhes}
          className="seletor-opcoes__detalhes"
          onKeyDown={evento => {

            if (evento.key === 'Escape' && evento.currentTarget.open) {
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
            <span className="seletor-opcoes__selecionado">
              <span>{opcaoSelecionada?.nome ?? placeholder}</span>
              {variante === 'modelo' && opcaoSelecionada?.situacao && <span className={`seletor-opcoes__situacao seletor-opcoes__situacao--${opcaoSelecionada.situacao.codigo}`}>{opcaoSelecionada.situacao.nome}</span>}
              {variante === 'modelo' && opcaoSelecionada?.detalhe && <small>{opcaoSelecionada.detalhe}</small>}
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
                  {variante === 'modelo' && opcao.situacao && <span className={`seletor-opcoes__situacao seletor-opcoes__situacao--${opcao.situacao.codigo}`}>{opcao.situacao.nome}</span>}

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

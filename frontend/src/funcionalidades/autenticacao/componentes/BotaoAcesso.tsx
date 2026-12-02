import type { ComponentProps } from 'react';

import { Botao } from '../../../componentes/Botao';


type PropriedadesBotaoAcesso = Omit<
  ComponentProps<typeof Botao>,
  'variante'
> & { mensagemCarregamento?: string };


export function BotaoAcesso({
  children,
  className = '',
  disabled,
  mensagemCarregamento,
  ...propriedades
}: PropriedadesBotaoAcesso) {

  return (
    <>
      <Botao
        {...propriedades}
        className={`botao-acesso ${className}`.trim()}
        disabled={disabled || Boolean(mensagemCarregamento)}
        data-carregando={mensagemCarregamento ? true : undefined}
      >
        <span className="botao-acesso__interior">
          {mensagemCarregamento && (
            <span className="indicador-carregamento" aria-hidden="true" />
          )}
          {mensagemCarregamento || children}
        </span>
      </Botao>
      <span className="somente-leitor" role="status">
        {mensagemCarregamento}
      </span>
    </>
  );
}

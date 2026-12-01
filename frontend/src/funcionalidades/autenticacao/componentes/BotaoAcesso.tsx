import type { ComponentProps } from 'react';

import { Botao } from '../../../componentes/Botao';


type PropriedadesBotaoAcesso = Omit<
  ComponentProps<typeof Botao>,
  'variante'
>;


export function BotaoAcesso({
  children,
  className = '',
  ...propriedades
}: PropriedadesBotaoAcesso) {

  return (
    <Botao
      {...propriedades}
      className={`botao-acesso ${className}`.trim()}
    >
      <span className="botao-acesso__interior">
        {children}
      </span>
    </Botao>
  );
}
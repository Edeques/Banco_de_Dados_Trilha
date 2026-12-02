import type {
  ButtonHTMLAttributes,
  ReactNode,
} from 'react';


type VarianteBotao =
  | 'primario'
  | 'secundario'
  | 'destrutivo'
  | 'texto';


interface PropriedadesBotao
  extends ButtonHTMLAttributes<HTMLButtonElement> {

  children: ReactNode;
  variante?: VarianteBotao;
}


export function Botao({
  children,
  variante = 'primario',
  className = '',
  type = 'button',
  ...propriedades
}: PropriedadesBotao) {

  const classes = [
    'botao',
    `botao--${variante}`,
    className,
  ].filter(Boolean).join(' ');

  return (
    <button
      {...propriedades}
      type={type}
      className={classes}
    >
      {children}
    </button>
  );
}

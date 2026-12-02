import {
  useState,
  type InputHTMLAttributes,
} from 'react';


interface PropriedadesCampo
  extends Omit<
    InputHTMLAttributes<HTMLInputElement>,
    'placeholder'
  > {

  id: string;
  rotulo: string;
}


export function CampoFlutuante({
  id,
  rotulo,
  type = 'text',
  className = '',
  disabled,
  ...propriedades
}: PropriedadesCampo) {

  const [mostrarSenha, definirMostrarSenha] =
    useState(false);

  const ehSenha = type === 'password';
  const senhaVisivel = ehSenha && mostrarSenha && !disabled;

  const classes = [
    'campo-flutuante',
    ehSenha ? 'campo-flutuante--senha' : '',
    className,
  ].filter(Boolean).join(' ');


  return (
    <div className={classes}>

      <input
        {...propriedades}
        id={id}
        type={
          senhaVisivel
            ? 'text'
            : type
        }
        className="campo-flutuante__entrada"
        placeholder=" "
        disabled={disabled}
      />

      <label
        htmlFor={id}
        className="campo-flutuante__rotulo"
      >
        {rotulo}
      </label>

      {ehSenha && (
        <button
          type="button"
          className="campo-flutuante__alternar-senha acao-texto-acesso"
          disabled={disabled}
          aria-label={
            senhaVisivel
              ? 'Ocultar senha'
              : 'Mostrar senha'
          }
          aria-pressed={senhaVisivel}
          aria-controls={id}
          onClick={() => {
            definirMostrarSenha(atual => !atual);
          }}
        >
          {senhaVisivel ? 'Ocultar' : 'Mostrar'}
        </button>
      )}

    </div>
  );
}

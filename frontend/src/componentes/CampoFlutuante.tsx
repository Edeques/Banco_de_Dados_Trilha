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
          ehSenha && mostrarSenha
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
          className="campo-flutuante__alternar-senha"
          disabled={disabled}
          aria-label={
            mostrarSenha
              ? 'Ocultar senha'
              : 'Mostrar senha'
          }
          aria-pressed={mostrarSenha}
          aria-controls={id}
          onClick={() => {
            definirMostrarSenha(atual => !atual);
          }}
        >
          {mostrarSenha ? 'Ocultar' : 'Mostrar'}
        </button>
      )}

    </div>
  );
}
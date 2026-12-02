import {
  useState,
  type FormEvent,
} from 'react';

import {
  Botao,
} from '../../../componentes/Botao';

import {
  CampoFlutuante,
} from '../../../componentes/CampoFlutuante';

import {
  DialogoTrilha,
} from '../../../componentes/DialogoTrilha';

import {
  AvisoAcesso,
} from '../../autenticacao/componentes/AvisoAcesso';


interface PropriedadesDialogoCriacao {
  ocupado: boolean;
  erro: string;
  aoLimparErro: () => void;
  aoCriar: (nome: string) => void;
  aoFechar: () => void;
}


export function DialogoCriarPlanejamento({
  ocupado,
  erro,
  aoLimparErro,
  aoCriar,
  aoFechar,
}: PropriedadesDialogoCriacao) {

  const [nome, definirNome] = useState('');

  const [erroLocal, definirErroLocal] =
    useState('');


  function limparErros() {

    definirErroLocal('');

    aoLimparErro();
  }


  function enviar(
    evento: FormEvent<HTMLFormElement>
  ) {

    evento.preventDefault();

    if (ocupado) {
      return;
    }

    limparErros();

    const nomeLimpo = nome.trim();

    if (!nomeLimpo) {

      definirErroLocal(
        'Informe o nome do planejamento.'
      );

      return;
    }

    if (nomeLimpo.length > 255) {

      definirErroLocal(
        'O nome deve possuir até 255 caracteres.'
      );

      return;
    }

    aoCriar(nomeLimpo);
  }


  return (
    <DialogoTrilha
      titulo="Novo planejamento"
      aoFechar={aoFechar}
      ocupado={ocupado}
    >

      <form
        className="planejamentos-formulario"
        onSubmit={enviar}
        noValidate
      >

        <CampoFlutuante
          id="novo-planejamento-nome"
          rotulo="Nome do planejamento"
          value={nome}
          maxLength={255}
          autoComplete="off"
          autoFocus
          required
          disabled={ocupado}
          aria-invalid={Boolean(erroLocal)}
          onChange={evento => {

            definirNome(evento.target.value);

            limparErros();

          }}
        />

        <AvisoAcesso
          mensagem={erroLocal || erro}
        />

        <div className="dialogo-trilha__acoes">

          <Botao
            variante="secundario"
            disabled={ocupado}
            onClick={aoFechar}
          >
            Cancelar
          </Botao>

          <Botao
            type="submit"
            disabled={ocupado}
          >
            {ocupado
              ? 'Criando...'
              : 'Criar planejamento'}
          </Botao>

        </div>

      </form>

    </DialogoTrilha>
  );
}

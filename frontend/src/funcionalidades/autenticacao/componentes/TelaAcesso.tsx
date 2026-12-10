import {
  useRef,
  useState,
  type FormEvent,
} from 'react';


import {
  CampoFlutuante,
} from '../../../componentes/CampoFlutuante';

import { BotaoAcesso } from './BotaoAcesso';
import { AvisoAcesso } from './AvisoAcesso';
import { NotificacaoTemporaria } from '../../../componentes/NotificacaoTemporaria';
import { CarregamentoSobreposto } from '../../../componentes/CarregamentoSobreposto';

import { TelaCadastro } from './TelaCadastro';


import { entrar } from '../sessao';

import {
  obterMensagemErroAcesso,
} from '../mensagensAcesso';


import {
  SimboloTrilha,
} from '../../../componentes/SimboloTrilha';




interface PropriedadesTelaAcesso {
  mensagemInicial?: string;
}


type CampoInvalido = 'email' | 'senha' | null;
type AbaAcesso = 'entrar' | 'cadastro';


export function TelaAcesso({
  mensagemInicial = '',
}: PropriedadesTelaAcesso) {

  const [aba, definirAba] =
    useState<AbaAcesso>('entrar');

  const [sucesso, definirSucesso] =
    useState(false);

  const [emailInicial, definirEmailInicial] =
    useState('');

  const [ocupado, definirOcupado] =
    useState(false);

  const envioEmAndamento = useRef(false);

  const [feedback, definirFeedback] =
    useState(mensagemInicial);

  const [versaoAviso, definirVersaoAviso] =
    useState(0);

  const [campoInvalido, definirCampoInvalido] =
    useState<CampoInvalido>(null);


  function mostrarAviso(mensagem: string) {

    definirFeedback(mensagem);

    definirVersaoAviso(atual => atual + 1);
  }


  function abrirCadastro() {

    if (envioEmAndamento.current) return;

    definirFeedback('');
    definirSucesso(false);
    definirCampoInvalido(null);
    definirEmailInicial('');

    definirAba('cadastro');
  }


  function voltarLogin() {

    definirFeedback('');
    definirSucesso(false);
    definirCampoInvalido(null);
    definirEmailInicial('');

    definirAba('entrar');
  }


  function finalizarCadastro(email: string) {

    definirEmailInicial(email);

    definirCampoInvalido(null);

    definirAba('entrar');

    definirSucesso(true);
  }


  async function enviar(
    evento: FormEvent<HTMLFormElement>
  ) {

    evento.preventDefault();

    if (envioEmAndamento.current) {
      return;
    }

    const formulario = evento.currentTarget;

    const campoEmail =
      formulario.elements.namedItem('email');

    const campoSenha =
      formulario.elements.namedItem('senha');

    if (
      !(campoEmail instanceof HTMLInputElement) ||
      !(campoSenha instanceof HTMLInputElement)
    ) {
      return;
    }

    const email = campoEmail.value.trim();

    const senha = campoSenha.value;

    definirFeedback('');
    definirCampoInvalido(null);


    // Validação do e-mail

    if (!email) {
      definirCampoInvalido('email');

      mostrarAviso('Informe seu e-mail.');

      campoEmail.focus();

      return;
    }

    if (campoEmail.validity.typeMismatch) {
      definirCampoInvalido('email');

      mostrarAviso('Informe um e-mail válido.');

      campoEmail.focus();

      return;
    }


    // Validação da senha

    if (!senha) {
      definirCampoInvalido('senha');

      mostrarAviso('Informe sua senha.');

      campoSenha.focus();

      return;
    }


    // Autenticação pelo backend

    envioEmAndamento.current = true;
    definirOcupado(true);

    try {
      await entrar({
        email,
        senha,
      });

    } catch (erro) {

      mostrarAviso(
        obterMensagemErroAcesso(erro)
      );

    } finally {
      campoSenha.value = '';
      envioEmAndamento.current = false;
      definirOcupado(false);
    }
  }


  return (
    <main
      className="tela-acesso"
      aria-labelledby="titulo-acesso"
    >

      <section className="acesso-painel">

        <header className="acesso-marca">

          <span
            className="acesso-marca__simbolo"
            aria-hidden="true"
          >
            <SimboloTrilha />
          </span>

          <div className="acesso-marca__identidade">

            <h1 id="titulo-acesso">
              TRILHA
            </h1>

            <p>
              Sistema de Planejamento Acadêmico
            </p>

          </div>

        </header>


        {aba === 'cadastro' ? (

          <TelaCadastro
            aoVoltar={voltarLogin}
            aoCadastrar={finalizarCadastro}
          />

        ) : (

          <form
            key={emailInicial ? 'apos-cadastro' : 'login'}
            className="acesso-formulario acesso-formulario--login"
            aria-label="Entrar no Trilha"
            onSubmit={enviar}
            noValidate
            data-enviando={ocupado || undefined}
            aria-busy={ocupado}
            inert={ocupado}
          >

            <CampoFlutuante
              id="login-email"
              rotulo="E-mail"
              type="email"
              name="email"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              maxLength={254}
              defaultValue={emailInicial}
              aria-invalid={campoInvalido === 'email'}
              onInput={() => {
                if (campoInvalido === 'email') {
                  definirCampoInvalido(null);
                }
              }}
              required
            />

            <CampoFlutuante
              id="login-senha"
              rotulo="Senha"
              type="password"
              name="senha"
              autoComplete="current-password"
              defaultValue=""
              autoFocus={Boolean(emailInicial)}
              aria-invalid={campoInvalido === 'senha'}
              onInput={() => {
                if (campoInvalido === 'senha') {
                  definirCampoInvalido(null);
                }
              }}
              required
            />

            <AvisoAcesso
              mensagem={feedback}
              versao={versaoAviso}
            />

            <BotaoAcesso
              type="submit"
              disabled={ocupado}
            >
              Entrar
            </BotaoAcesso>

            <div className="acesso-convite-cadastro">

              <span>Ainda não tem uma conta?</span>

              <BotaoAcesso
                onClick={abrirCadastro}
                disabled={ocupado}
              >
                Criar conta
              </BotaoAcesso>

            </div>

          </form>

        )}

      </section>

      {sucesso && aba === 'entrar' && (
        <NotificacaoTemporaria mensagem="Conta criada com sucesso. Entre para continuar." />
      )}
      {ocupado && <CarregamentoSobreposto mensagem="Entrando no Trilha…" />}

    </main>
  );
}

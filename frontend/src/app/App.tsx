import {
  Botao,
} from '../componentes/Botao';

import {
  TelaAcesso,
} from '../funcionalidades/autenticacao/componentes/TelaAcesso';

import { AvisoAcesso } from '../funcionalidades/autenticacao/componentes/AvisoAcesso';

import {
  restaurarSessao,
  obterIdentidadeSessao,
  sair,
} from '../funcionalidades/autenticacao/sessao';

import {
  useSessao,
} from '../funcionalidades/autenticacao/useSessao';

import {
  AreaAutenticada,
} from './AreaAutenticada';


export function App() {

  const sessao = useSessao();


  // Usuário sem autenticação

  if (sessao.situacao === 'anonimo') {

    return (
      <TelaAcesso
        mensagemInicial={sessao.mensagem}
      />
    );
  }


  // Usuário autenticado

  if (sessao.situacao === 'autenticado') {

    return (
      <AreaAutenticada
        key={obterIdentidadeSessao()}
        perfil={sessao.perfil}
        aoSair={sair}
      />
    );
  }


  // Verificação ou recuperação da sessão

  return (
    <main className="tela-estado-sessao">

      <section
        className="painel-trilha estado-sessao"
        aria-labelledby="titulo-estado-sessao"
      >

        <h1 id="titulo-estado-sessao">
          Trilha
        </h1>

        {sessao.situacao === 'verificando' ? (

          <p className="estado-sessao__progresso" role="status">
            <span className="indicador-carregamento" aria-hidden="true" />
            Verificando sessão…
          </p>

        ) : (

          <>

            <AvisoAcesso mensagem={sessao.mensagem} />

            <Botao
              onClick={() => {
                void restaurarSessao();
              }}
            >
              Tentar novamente
            </Botao>

            <Botao
              variante="secundario"
              onClick={sair}
            >
              Encerrar sessão
            </Botao>

          </>

        )}

      </section>

    </main>
  );
}

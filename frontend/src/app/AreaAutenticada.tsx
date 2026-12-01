import {
  useEffect,
  useState,
} from 'react';

import {
  CabecalhoTrilha,
} from './componentes/CabecalhoTrilha';

import {
  obterPaginas,
  podeNavegar,
  type Pagina,
} from './navegacao';

import {
  consultarCursos,
} from '../dados/repositorioCatalogo';

import {
  TelaPerfil,
} from '../funcionalidades/perfil/componentes/TelaPerfil';

import {
  TelaPlanejamentos,
} from '../funcionalidades/planejamentos/componentes/TelaPlanejamentos';

import type {
  PerfilUsuario,
} from '../funcionalidades/autenticacao/tipos';


interface PropriedadesAreaAutenticada {
  perfil: PerfilUsuario;
  aoSair: () => void;
}


export function AreaAutenticada({
  perfil,
  aoSair,
}: PropriedadesAreaAutenticada) {

  const [pagina, definirPagina] =
    useState<Pagina>('perfil');

  const [nomeCurso, definirNomeCurso] =
    useState('');

  const [erroCurso, definirErroCurso] =
    useState(false);

  const [tentativaCurso, definirTentativaCurso] =
    useState(0);


  // Recuperar o nome real do curso

  useEffect(() => {

    const controlador = new AbortController();

    consultarCursos(controlador.signal)
      .then(cursos => {

        if (controlador.signal.aborted) {
          return;
        }

        const curso = cursos.find(
          item => item.id_curso === perfil.id_curso
        );

        if (!curso) {
          definirNomeCurso('');
          definirErroCurso(true);

          return;
        }

        definirNomeCurso(curso.nome);
        definirErroCurso(false);

      })
      .catch(() => {

        if (!controlador.signal.aborted) {
          definirNomeCurso('');
          definirErroCurso(true);
        }

      });

    return () => controlador.abort();

  }, [perfil.id_curso, tentativaCurso]);


  function tentarCursoNovamente() {

    definirNomeCurso('');
    definirErroCurso(false);

    definirTentativaCurso(atual => atual + 1);
  }


  // Controlar a navegação

  function navegar(destino: Pagina) {

    if (!podeNavegar(perfil.papel, destino)) {
      return;
    }

    definirPagina(destino);
  }


  const tituloPagina = obterPaginas(
    perfil.papel
  ).find(
    opcao => opcao.id === pagina
  )?.titulo ?? 'Trilha';


  return (
    <div className="area-autenticada">

      <a
        href="#conteudo-principal"
        className="atalho-conteudo"
      >
        Ir para o conteúdo
      </a>

      <CabecalhoTrilha
        perfil={perfil}
        pagina={pagina}
        nomeCurso={nomeCurso}
        aoNavegar={navegar}
        aoSair={aoSair}
      />

      <main
        id="conteudo-principal"
        className="area-autenticada__conteudo"
        tabIndex={-1}
      >

        {pagina === 'perfil' ? (

            <TelaPerfil
            perfil={perfil}
            nomeCurso={nomeCurso}
            erroCurso={erroCurso}
            aoTentarCursoNovamente={
                tentarCursoNovamente
            }
            />

        ) : pagina === 'planejamentos' &&
            perfil.papel === 'ALUNO' ? (

            <TelaPlanejamentos
            perfil={perfil}
            />

        ) : (

            <section
            aria-labelledby="titulo-funcionalidade"
            >

            <h1
                id="titulo-funcionalidade"
                className="titulo-pagina"
            >
                {tituloPagina}
            </h1>

            <div className="painel-trilha">

                <div className="painel-trilha__conteudo">

                <p className="funcionalidade-pendente">
                    Esta funcionalidade está em desenvolvimento.
                </p>

                </div>

            </div>

            </section>

        )}

      </main>

      <footer className="rodape-trilha">
        Trilha · Planejamento acadêmico
      </footer>

    </div>
  );
}
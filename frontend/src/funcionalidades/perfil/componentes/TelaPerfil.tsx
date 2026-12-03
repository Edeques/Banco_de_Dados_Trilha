import {
  useEffect,
  useState,
} from 'react';

import {
  Botao,
} from '../../../componentes/Botao';

import {
  consultarMatrizesDoUsuario,
  type MatrizApi,
} from '../../../dados/repositorioCatalogo';

import type {
  PerfilUsuario,
} from '../../autenticacao/tipos';

import {
  IndicadoresMatrizes,
} from './IndicadoresMatrizes';
import { useProgresso } from '../../fluxograma/servicos/useProgresso';
import { MatrizAtivaPerfil } from './MatrizAtivaPerfil';
import { ResumoAcademico } from './ResumoAcademico';


interface PropriedadesTelaPerfil {
  perfil: PerfilUsuario;
  nomeCurso: string;
  erroCurso: boolean;
  aoTentarCursoNovamente: () => void;
}


type EstadoMatrizes =
  | { situacao: 'carregando' }
  | { situacao: 'sucesso'; dados: MatrizApi[] }
  | { situacao: 'erro' };


export function TelaPerfil({
  perfil,
  nomeCurso,
  erroCurso,
  aoTentarCursoNovamente,
}: PropriedadesTelaPerfil) {

  const [matrizes, definirMatrizes] =
    useState<EstadoMatrizes>({
      situacao: 'carregando',
    });

  const [tentativa, definirTentativa] =
    useState(0);

  const ehAluno = perfil.papel === 'ALUNO';
  const progresso = useProgresso();


  // Consultar matrizes do usuário autenticado

  useEffect(() => {

    if (ehAluno) return;

    const controlador = new AbortController();

    definirMatrizes({
      situacao: 'carregando',
    });

    consultarMatrizesDoUsuario(
      perfil.id_curso,
      controlador.signal
    )
      .then(dados => {

        if (!controlador.signal.aborted) {
          definirMatrizes({
            situacao: 'sucesso',
            dados,
          });
        }
      })
      .catch(() => {

        if (!controlador.signal.aborted) {
          definirMatrizes({
            situacao: 'erro',
          });
        }
      });

    return () => controlador.abort();

  }, [ehAluno, perfil.id_curso, tentativa]);


  function tentarMatrizesNovamente() {

    definirMatrizes({
      situacao: 'carregando',
    });

    definirTentativa(atual => atual + 1);
  }


  const nomeCursoExibido = nomeCurso.replace(
    /\s*[—–-]\s*UECE\s*$/i,
    ''
  );


  return (
    <section
      className="tela-perfil"
      aria-labelledby="titulo-perfil"
    >

      <h1
        id="titulo-perfil"
        className="titulo-pagina"
      >
        Perfil
      </h1>


      <article
        className="perfil-cracha"
        aria-labelledby="titulo-cracha"
      >

        {/* Capa decorativa */}

        <div
          className="perfil-cracha__capa"
          aria-hidden="true"
        />


        {/* Identidade da conta */}

        <header className="perfil-cracha__identidade">

          <div
            className="perfil-cracha__avatar"
            aria-hidden="true"
          >

            <svg
              viewBox="0 0 24 24"
              width="34"
              height="34"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >

              <circle
                cx="12"
                cy="8"
                r="4"
              />

              <path d="M4 21v-2a8 8 0 0 1 16 0v2" />

            </svg>

          </div>

          <h2 id="titulo-cracha">

            {perfil.nome}

          </h2>

          <p className="perfil-cracha__curso">

            {nomeCursoExibido || (
              erroCurso
                ? <span role="alert">Não foi possível carregar o curso.</span>
                : <span className="perfil-carregamento" role="status">
                    <span className="indicador-carregamento" aria-hidden="true" />
                    Carregando curso…
                  </span>
            )}

          </p>

          {erroCurso && (

            <Botao
              variante="secundario"
              onClick={aoTentarCursoNovamente}
            >
              Tentar novamente
            </Botao>

          )}

        </header>


        {/* Dados pessoais */}

        <div className="perfil-cracha__conteudo">

          <dl className="perfil-cracha__dados">

            <div className="perfil-cracha__linha">

              <dt>Papel</dt>

              <dd>{ehAluno ? 'Aluno' : 'Coordenador'}</dd>

            </div>

            <div className="perfil-cracha__linha">

              <dt>E-mail</dt>

              <dd>{perfil.email}</dd>

            </div>


            {ehAluno && <MatrizAtivaPerfil key={perfil.id_matriz_ativa} estado={progresso} />}

          </dl>


          {/* Resumo da coordenação */}

          {!ehAluno && (

            <section
              className="perfil-cracha__resumo"
              aria-labelledby="titulo-resumo-matrizes"
            >

              <h3 id="titulo-resumo-matrizes">
                Matrizes
              </h3>

              {matrizes.situacao === 'carregando' && (

                <p
                  className="perfil-cracha__estado"
                  role="status"
                >
                  <span className="perfil-carregamento">
                    <span className="indicador-carregamento" aria-hidden="true" />
                    Carregando matrizes…
                  </span>
                </p>

              )}

              {matrizes.situacao === 'erro' && (

                <p
                  className="perfil-cracha__estado"
                  role="alert"
                >
                  Não foi possível carregar as matrizes.
                </p>

              )}

              {matrizes.situacao === 'sucesso' && (

                <IndicadoresMatrizes
                  matrizes={matrizes.dados}
                />

              )}

            </section>

          )}


          {/* Recuperação de falhas de consulta */}

          {matrizes.situacao === 'erro' && (

            <Botao
              variante="secundario"
              className="perfil-cracha__tentar-novamente"
              onClick={tentarMatrizesNovamente}
            >
              Tentar novamente
            </Botao>

          )}

        </div>

        {ehAluno && progresso.visao && <ResumoAcademico resumo={progresso.visao.resumo} />}

      </article>

    </section>
  );
}

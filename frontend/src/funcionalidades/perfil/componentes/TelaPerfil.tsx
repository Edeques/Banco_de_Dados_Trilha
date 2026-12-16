import '../../../styles/perfil.css';
import '../../../styles/fluxograma.css';
import { CarregamentoSobreposto } from '../../../componentes/CarregamentoSobreposto';
import { CirculosCarregamento } from '../../../componentes/CirculosCarregamento';
import { useCarregamentoDemorado } from '../../../infraestrutura/useCarregamentoDemorado';
import {
  Botao,
} from '../../../componentes/Botao';

import type {
  PerfilAluno,
} from '../../autenticacao/tipos';

import { useProgresso } from '../../progresso/servicos/useProgresso';
import { MatrizAtivaPerfil } from './MatrizAtivaPerfil';
import { ResumoAcademico } from './ResumoAcademico';


interface PropriedadesTelaPerfil {
  perfil: PerfilAluno;
  nomeCurso: string;
  erroCurso: boolean;
  aoTentarCursoNovamente: () => void;
}


export function TelaPerfil({
  perfil,
  nomeCurso,
  erroCurso,
  aoTentarCursoNovamente,
}: PropriedadesTelaPerfil) {

  const progresso = useProgresso();
  const salvamentoBloqueante = progresso.escrevendo && !progresso.pendente;
  const consultaBloqueante = progresso.consultando && (!progresso.visao || progresso.requerConsulta);
  const atualizacaoDemorada = useCarregamentoDemorado(progresso.consultando && !consultaBloqueante);
  const mensagemCarregamento = salvamentoBloqueante
    ? 'Salvando progresso…'
    : progresso.visao ? 'Atualizando progresso…' : 'Carregando progresso…';

  const nomeCursoExibido = nomeCurso.replace(
    /\s*[—–-]\s*UECE\s*$/i,
    ''
  );


  return (
    <section
      className="tela-perfil"
      data-escrevendo={progresso.escrevendo || undefined}
      aria-labelledby="titulo-perfil"
    >

      <h1
        id="titulo-perfil"
        className="titulo-pagina"
      >
        Perfil
      </h1>
      {progresso.pendente && <small className="perfil-carregamento" role="status">
        <CirculosCarregamento localizado /> Salvando progresso…
      </small>}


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

            Aluno

          </h2>

          <p className="perfil-cracha__curso">

            {nomeCursoExibido || (
              erroCurso
                ? <span role="alert">Não foi possível carregar o curso.</span>
                : <span className="perfil-carregamento" role="status">
                    <CirculosCarregamento localizado />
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

              <dt>Nome</dt>

              <dd>{perfil.nome}</dd>

            </div>

            <div className="perfil-cracha__linha">

              <dt>E-mail</dt>

              <dd>{perfil.email}</dd>

            </div>


            <MatrizAtivaPerfil key={perfil.id_matriz_ativa} estado={progresso} />

          </dl>
        </div>

        {progresso.visao && <ResumoAcademico resumo={progresso.visao.resumo} />}

      </article>

      {(salvamentoBloqueante || consultaBloqueante || atualizacaoDemorada) && (
        <CarregamentoSobreposto mensagem={mensagemCarregamento} />
      )}
    </section>
  );
}

import {
  Botao,
} from '../../componentes/Botao';

import {
  SimboloTrilha,
} from '../../componentes/SimboloTrilha';

import type {
  PerfilUsuario,
} from '../../funcionalidades/autenticacao/tipos';

import {
  obterPaginas,
  type Pagina,
} from '../navegacao';


interface PropriedadesCabecalho {
  perfil: PerfilUsuario;
  pagina: Pagina;
  nomeCurso: string;
  aoNavegar: (pagina: Pagina) => void;
  aoSair: () => void;
}


export function CabecalhoTrilha({
  perfil,
  pagina,
  nomeCurso,
  aoNavegar,
  aoSair,
}: PropriedadesCabecalho) {

  const ehAluno = perfil.papel === 'ALUNO';

  const paginas = obterPaginas(perfil.papel);

  const saudacao = ehAluno
    ? `Bem-vindo(a), ${perfil.nome}`
    : `Bem-vindo(a), coordenador(a), ${perfil.nome}`;


  return (
    <header className="cabecalho-trilha">

      <div className="cabecalho-trilha__superior">

        {/* Identidade visual */}

        <button
          type="button"
          className="cabecalho-trilha__marca"
          aria-label="Trilha — Ir para a página inicial"
          onClick={() => aoNavegar('perfil')}
        >

          <span className="cabecalho-trilha__simbolo">
            <SimboloTrilha />
          </span>

          <span className="cabecalho-trilha__identidade">

            <strong>TRILHA</strong>

            <small>
              Sistema de Planejamento Acadêmico
            </small>

          </span>

        </button>


        {/* Identificação e saída */}

        <div className="cabecalho-trilha__acoes">

          <div className="cabecalho-trilha__usuario">

            <strong>
              {saudacao}
            </strong>

            {!ehAluno && nomeCurso && (
              <small>
                {nomeCurso}
              </small>
            )}

          </div>

          <Botao
            variante="secundario"
            className="cabecalho-trilha__sair"
            onClick={aoSair}
          >

            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M10 17l5-5-5-5" />
              <path d="M15 12H3" />
              <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
            </svg>

            Sair da conta

          </Botao>

        </div>

      </div>


      {/* Navegação principal */}

      <nav
        className="cabecalho-trilha__navegacao"
        aria-label={
          ehAluno
            ? 'Navegação do aluno'
            : 'Navegação da coordenação'
        }
      >

        <div className="navegacao-trilha">

          {paginas.map(opcao => (

            <button
              key={opcao.id}
              type="button"
              className={
                'navegacao-trilha__item' +
                (
                  pagina === opcao.id
                    ? ' navegacao-trilha__item--ativo'
                    : ''
                )
              }
              aria-current={
                pagina === opcao.id
                  ? 'page'
                  : undefined
              }
              onClick={() => {
                aoNavegar(opcao.id);
              }}
            >
              {opcao.titulo}
            </button>

          ))}

        </div>

      </nav>

    </header>
  );
}

import {
  useEffect,
  useState,
  type ComponentType,
} from 'react';

import {
  CabecalhoTrilha,
} from './componentes/CabecalhoTrilha';

import {
  obterPaginas,
  obterPaginaInicial,
  podeNavegar,
  resolverPagina,
  type Pagina,
} from './navegacao';

import {
  consultarCursos,
} from '../dados/repositorioCatalogo';

import { Botao } from '../componentes/Botao';
import { PainelFuncionalidadePendente } from './componentes/PainelFuncionalidadePendente';
import { obterIdentidadeSessao } from '../funcionalidades/autenticacao/sessao';

import type {
  PerfilUsuario,
} from '../funcionalidades/autenticacao/tipos';


// A tela pode iniciar a consulta assim que o módulo chega, sem o tempo mínimo
// de exibição do fallback do Suspense. Apenas o componente fica em memória.
function telaSobDemanda<Props extends object>(importar: () => Promise<ComponentType<Props>>) {
  let carregada: ComponentType<Props> | undefined;

  return function TelaSobDemanda(props: Props) {
    const [Tela, definirTela] = useState(() => carregada);
    const [falha, definirFalha] = useState(false);

    useEffect(() => {
      if (Tela) return;
      let ativa = true;
      importar().then(componente => {
        carregada = componente;
        if (ativa) definirTela(() => componente);
      }).catch(() => {
        if (ativa) definirFalha(true);
      });
      return () => { ativa = false; };
    }, [Tela]);

    if (Tela) return <Tela {...props} />;
    if (falha) {
      return <div role="alert">
        <p>Não foi possível abrir esta página.</p>
        <Botao onClick={() => window.location.reload()}>Recarregar</Botao>
      </div>;
    }
    return <p role="status">Carregando página…</p>;
  };
}

const TelaCoordenacao = telaSobDemanda(async () =>
  (await import('../funcionalidades/coordenacao/componentes/TelaCoordenacao')).TelaCoordenacao);
const TelaFluxograma = telaSobDemanda(async () =>
  (await import('../funcionalidades/fluxograma/componentes/TelaFluxograma')).TelaFluxograma);
const TelaMatricula = telaSobDemanda(async () =>
  (await import('../funcionalidades/matricula/componentes/TelaMatricula')).TelaMatricula);
const TelaPerfil = telaSobDemanda(async () =>
  (await import('../funcionalidades/perfil/componentes/TelaPerfil')).TelaPerfil);
const TelaPlanejamentos = telaSobDemanda(async () =>
  (await import('../funcionalidades/planejamentos/componentes/TelaPlanejamentos')).TelaPlanejamentos);

interface PropriedadesAreaAutenticada {
  perfil: PerfilUsuario;
  aoSair: () => void;
}


export function AreaAutenticada({
  perfil,
  aoSair,
}: PropriedadesAreaAutenticada) {

  const [destino, definirPagina] = useState<Pagina>(() => obterPaginaInicial(perfil.papel));
  const pagina = resolverPagina(perfil.papel, destino);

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

      <CabecalhoTrilha
        perfil={perfil}
        pagina={pagina}
        nomeCurso={nomeCurso}
        aoNavegar={navegar}
        aoSair={aoSair}
      />

      <main
        className="area-autenticada__conteudo"
      >

        {perfil.papel === 'COORDENADOR' ? (

          <TelaCoordenacao
            key={obterIdentidadeSessao()}
            idCurso={perfil.id_curso}
          />

        ) : pagina === 'perfil' ? (

          <TelaPerfil
            perfil={perfil}
            nomeCurso={nomeCurso}
            erroCurso={erroCurso}
            aoTentarCursoNovamente={
              tentarCursoNovamente
            }
          />

        ) : pagina === 'fluxograma' ? (

          <TelaFluxograma key={perfil.id_matriz_ativa} />

        ) : pagina === 'planejamentos' ? (

          <TelaPlanejamentos
            key={perfil.id_matriz_ativa}
            perfil={perfil}
          />

        ) : pagina === 'matricula' ? (

          <TelaMatricula key={perfil.id_matriz_ativa} aoFluxograma={() => navegar('fluxograma')} />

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

            <PainelFuncionalidadePendente />

          </section>

        )}

      </main>

      <footer className="rodape-trilha">
        Trilha · Planejamento acadêmico
      </footer>

    </div>
  );
}

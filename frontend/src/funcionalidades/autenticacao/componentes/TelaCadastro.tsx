import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from 'react';

import {
  CampoFlutuante,
} from '../../../componentes/CampoFlutuante';

import {
  SeletorOpcoes,
} from '../../../componentes/SeletorOpcoes';

import {
  consultarCursos,
  consultarMatrizesVigentes,
  type CursoApi,
  type MatrizApi,
} from '../../../dados/repositorioCatalogo';

import { BotaoAcesso } from './BotaoAcesso';
import { CarregamentoSobreposto } from '../../../componentes/CarregamentoSobreposto';
import { AvisoAcesso } from './AvisoAcesso';

import { cadastrarAluno } from '../repositorioAutenticacao';

import {
  obterMensagemErroCadastro,
} from '../mensagensAcesso';


interface PropriedadesTelaCadastro {
  aoVoltar: () => void;
  aoCadastrar: (email: string) => void;
}


type EstadoConsulta<T> = {
  situacao: 'carregando' | 'sucesso' | 'erro';
  dados: T[];
};


export function TelaCadastro({
  aoVoltar,
  aoCadastrar,
}: PropriedadesTelaCadastro) {

  const [cursos, definirCursos] =
    useState<EstadoConsulta<CursoApi>>({
      situacao: 'carregando',
      dados: [],
    });

  const [matrizes, definirMatrizes] =
    useState<EstadoConsulta<MatrizApi>>({
      situacao: 'carregando',
      dados: [],
    });

  const [cursoId, definirCursoId] =
    useState<number | null>(null);

  const [matrizId, definirMatrizId] =
    useState<number | null>(null);

  const [tentativaCursos, definirTentativaCursos] =
    useState(0);

  const [tentativaMatrizes, definirTentativaMatrizes] =
    useState(0);

  const [ocupado, definirOcupado] =
    useState(false);

  const envioEmAndamento = useRef(false);

  const [feedback, definirFeedback] =
    useState('');

  const [versaoAviso, definirVersaoAviso] =
    useState(0);


  // Consultar os cursos disponíveis

  useEffect(() => {

    const controlador = new AbortController();

    consultarCursos(controlador.signal)
      .then(dados => {

        if (!controlador.signal.aborted) {
          definirCursos({
            situacao: 'sucesso',
            dados,
          });
        }
      })
      .catch(() => {

        if (!controlador.signal.aborted) {
          definirCursos({
            situacao: 'erro',
            dados: [],
          });
        }
      });

    return () => controlador.abort();

  }, [tentativaCursos]);


  // Consultar as matrizes do curso selecionado

  useEffect(() => {

    if (cursoId === null) {
      return;
    }

    const controlador = new AbortController();

    consultarMatrizesVigentes(
      cursoId,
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
            dados: [],
          });
        }
      });

    return () => controlador.abort();

  }, [cursoId, tentativaMatrizes]);


  function mostrarAviso(mensagem: string) {

    definirFeedback(mensagem);

    definirVersaoAviso(atual => atual + 1);
  }


  function selecionarCurso(id: number) {

    if (id === cursoId) {
      return;
    }

    definirCursoId(id);

    definirMatrizId(null);

    definirMatrizes({
      situacao: 'carregando',
      dados: [],
    });

    definirFeedback('');
  }


  function tentarCursosNovamente() {

    definirCursoId(null);

    definirMatrizId(null);

    definirCursos({
      situacao: 'carregando',
      dados: [],
    });

    definirMatrizes({
      situacao: 'carregando',
      dados: [],
    });

    definirTentativaCursos(atual => atual + 1);
  }


  function tentarMatrizesNovamente() {

    definirMatrizId(null);

    definirMatrizes({
      situacao: 'carregando',
      dados: [],
    });

    definirTentativaMatrizes(atual => atual + 1);
  }


  // Validar e enviar o cadastro

  async function enviar(
    evento: FormEvent<HTMLFormElement>
  ) {

    evento.preventDefault();

    if (envioEmAndamento.current || consultandoCursos || consultandoMatrizes) {
      return;
    }

    const formulario = evento.currentTarget;

    const dados = new FormData(formulario);

    const nome = String(
      dados.get('nome') ?? ''
    ).trim().replace(/\s+/g, ' ');

    const email = String(
      dados.get('email') ?? ''
    ).trim();

    const senha = String(
      dados.get('senha') ?? ''
    );

    definirFeedback('');


    // Nome

    if (nome.length < 3 || nome.length > 255) {
      mostrarAviso(
        'Nome: informe entre 3 e 255 caracteres.'
      );

      return;
    }


    // E-mail

    if (!email) {
      mostrarAviso('Informe seu e-mail.');

      return;
    }

    if (
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      email.length > 254
    ) {
      mostrarAviso('Informe um e-mail válido.');

      return;
    }


    // Curso

    if (
      cursoId === null ||
      cursos.situacao !== 'sucesso' ||
      !cursos.dados.some(
        curso => curso.id_curso === cursoId
      )
    ) {
      mostrarAviso('Selecione um curso.');

      return;
    }


    // Matriz curricular

    if (
      matrizId === null ||
      matrizes.situacao !== 'sucesso' ||
      !matrizes.dados.some(
        matriz =>
          matriz.id_matriz === matrizId &&
          matriz.id_curso === cursoId &&
          matriz.status === 'VIGENTE'
      )
    ) {
      mostrarAviso(
        'Selecione uma matriz curricular vigente.'
      );

      return;
    }


    // Senha

    if (senha.length < 8) {
      mostrarAviso(
        'Senha: mínimo de 8 caracteres.'
      );

      return;
    }


    // Cadastro pelo backend

    envioEmAndamento.current = true;
    definirOcupado(true);

    const campoSenha =
      formulario.elements.namedItem('senha');

    try {

      const perfil = await cadastrarAluno({
        nome,
        email,
        senha,
        id_curso: cursoId,
        id_matriz_ativa: matrizId,
      });

      aoCadastrar(perfil.email);

    } catch (erro) {

      mostrarAviso(
        obterMensagemErroCadastro(erro)
      );

    } finally {
      if (campoSenha instanceof HTMLInputElement) {
        campoSenha.value = '';
      }
      envioEmAndamento.current = false;
      definirOcupado(false);
    }
  }


  // Mensagens dos seletores

  const consultandoCursos = cursos.situacao === 'carregando';
  const consultandoMatrizes = cursoId !== null && matrizes.situacao === 'carregando';

  const textoCursos =
    consultandoCursos
      ? 'Carregando cursos…'
      : cursos.situacao === 'erro'
        ? 'Não foi possível carregar os cursos'
        : cursos.dados.length === 0
          ? 'Nenhum curso disponível'
          : 'Selecione um curso';


  const textoMatrizes =
    cursoId === null
      ? 'Selecione um curso primeiro'
      : consultandoMatrizes
        ? 'Carregando matrizes…'
        : matrizes.situacao === 'erro'
          ? 'Não foi possível carregar as matrizes'
          : matrizes.dados.length === 0
            ? 'Nenhuma matriz vigente disponível'
            : 'Selecione uma matriz';


  return (
    <>
    <form
      className="acesso-formulario acesso-formulario--cadastro"
      aria-label="Criar conta de aluno"
      onSubmit={enviar}
      noValidate
      data-enviando={ocupado || undefined}
      aria-busy={ocupado}
      inert={ocupado}
    >

      <h2 className="acesso-titulo-formulario">
        Crie sua conta
      </h2>

      <CampoFlutuante
        id="cadastro-nome"
        rotulo="Nome completo"
        name="nome"
        autoComplete="name"
        maxLength={255}
        required
      />

      <CampoFlutuante
        id="cadastro-email"
        rotulo="E-mail"
        type="email"
        name="email"
        autoComplete="email"
        autoCapitalize="none"
        spellCheck={false}
        maxLength={254}
        required
      />

      <SeletorOpcoes
        id="cadastro-curso"
        rotulo="Curso"
        opcoes={cursos.dados.map(curso => ({
          id: curso.id_curso,
          nome: curso.nome,
        }))}
        valor={cursoId}
        aoSelecionar={selecionarCurso}
        placeholder={textoCursos}
        carregando={consultandoCursos}
        acao={cursos.situacao === 'erro' && (
          <button type="button" className="acao-texto-acesso" onClick={tentarCursosNovamente}>
            Recarregar cursos
          </button>
        )}
        desabilitado={
          cursos.situacao !== 'sucesso' ||
          cursos.dados.length === 0
        }
      />

      <SeletorOpcoes
        id="cadastro-matriz"
        rotulo="Matriz curricular"
        opcoes={matrizes.dados.map(matriz => ({
          id: matriz.id_matriz,
          nome: matriz.titulo,
          detalhe: String(matriz.ano),
        }))}
        valor={matrizId}
        aoSelecionar={definirMatrizId}
        placeholder={textoMatrizes}
        carregando={consultandoMatrizes}
        acao={cursoId !== null && matrizes.situacao === 'erro' && (
          <button type="button" className="acao-texto-acesso" onClick={tentarMatrizesNovamente}>
            Recarregar matrizes
          </button>
        )}
        desabilitado={
          cursoId === null ||
          matrizes.situacao !== 'sucesso' ||
          matrizes.dados.length === 0
        }
      />

      <CampoFlutuante
        id="cadastro-senha"
        rotulo="Senha (mínimo de 8 caracteres)"
        type="password"
        name="senha"
        autoComplete="new-password"
        minLength={8}
        required
      />

      <AvisoAcesso
        mensagem={feedback}
        versao={versaoAviso}
      />

      <BotaoAcesso
        type="submit"
        disabled={ocupado || consultandoCursos || consultandoMatrizes}
        data-aguardando-dados={consultandoCursos || consultandoMatrizes || undefined}
      >
        Criar conta
      </BotaoAcesso>

      <div className="acesso-alternar-formulario">

        <span>Já possui uma conta?</span>

        <button
          type="button"
          className="acao-texto-acesso"
          onClick={aoVoltar}
          disabled={ocupado}
        >
          Entrar
        </button>

      </div>

    </form>
    {ocupado && <CarregamentoSobreposto mensagem="Criando sua conta…" />}
    </>
  );
}

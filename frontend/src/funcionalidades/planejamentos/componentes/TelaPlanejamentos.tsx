import {
  useEffect,
  useRef,
  useState,
} from 'react';

import {
  Botao,
} from '../../../componentes/Botao';

import {
  DialogoTrilha,
} from '../../../componentes/DialogoTrilha';

import {
  consultarMatrizesDoUsuario,
  type MatrizApi,
} from '../../../dados/repositorioCatalogo';

import type {
  PerfilAluno,
} from '../../autenticacao/tipos';

import {
  AvisoAcesso,
} from '../../autenticacao/componentes/AvisoAcesso';

import {
  consultarPlanejamentos,
  criarPlanejamento,
  excluirPlanejamento,
} from '../repositorioPlanejamentos';

import {
  classificarFalhaEscritaEditor,
  obterMensagemErroPlanejamento,
} from '../mensagensPlanejamentos';
import { ErroApi } from '../../../infraestrutura/api';

import type {
  PlanejamentoApi,
} from '../tipos';

import {
  CartaoPlanejamento,
} from './CartaoPlanejamento';

import {
  DialogoCriarPlanejamento,
} from './DialogoCriarPlanejamento';

import {
  EditorPlanejamento,
} from './EditorPlanejamento';


interface PropriedadesTelaPlanejamentos {
  perfil: PerfilAluno;
}


type EstadoPlanejamentos =
  | {
      situacao: 'carregando';
    }
  | {
      situacao: 'sucesso';
      planejamentos: PlanejamentoApi[];
      matrizes: MatrizApi[];
    }
  | {
      situacao: 'erro';
    };


type AcaoPlanejamento =
  | {
      tipo: 'criar';
    }
  | {
      tipo: 'excluir';
      planejamento: PlanejamentoApi;
    };


export function TelaPlanejamentos({
  perfil,
}: PropriedadesTelaPlanejamentos) {

  const [estado, definirEstado] =
    useState<EstadoPlanejamentos>({
      situacao: 'carregando',
    });

  const [tentativa, definirTentativa] =
    useState(0);

  const [planejamentoAberto, definirPlanejamentoAberto,] = 
    useState<PlanejamentoApi | null>(null);

  const [acao, definirAcao] =
    useState<AcaoPlanejamento | null>(null);

  const [erroAcao, definirErroAcao] =
    useState('');

  const [ocupado, definirOcupado] =
    useState(false);
  const [erroRecuperacao, definirErroRecuperacao] = useState('');

  const operacaoEmAndamento = useRef(false);
  const tituloLista = useRef<HTMLHeadingElement>(null);
  const estadoLista = useRef<HTMLDivElement>(null);
  const focoPendente = useRef<HTMLButtonElement | true | null>(null);

  useEffect(() => {
    if (!focoPendente.current || acao || ocupado || planejamentoAberto || estado.situacao === 'carregando') return;

    const acionador = focoPendente.current;
    focoPendente.current = null;
    if (estado.situacao === 'erro') {
      estadoLista.current?.querySelector('button')?.focus();
    } else if (acionador !== true && acionador.isConnected && !acionador.disabled) {
      acionador.focus({ preventScroll: true });
    } else {
      tituloLista.current?.focus({ preventScroll: true });
    }
  }, [acao, estado.situacao, ocupado, planejamentoAberto]);


  // Recuperar os planejamentos e as matrizes

  useEffect(() => {

    const controlador = new AbortController();

    Promise.all([
      consultarPlanejamentos(
        controlador.signal
      ),

      consultarMatrizesDoUsuario(
        perfil.id_curso,
        controlador.signal
      ),
    ])

      .then(([planejamentos, matrizes]) => {

        if (controlador.signal.aborted) {
          return;
        }

        definirEstado({
          situacao: 'sucesso',
          planejamentos,
          matrizes,
        });
        definirErroRecuperacao('');

      })

      .catch(() => {

        if (controlador.signal.aborted) {
          return;
        }

        controlador.abort();

        definirEstado({
          situacao: 'erro',
        });

      });

    return () => controlador.abort();

  }, [
    perfil.id_usuario,
    perfil.id_curso,
    tentativa,
  ]);


  // Associar os planejamentos às matrizes

  const matrizesPorId = new Map(
    estado.situacao === 'sucesso'
      ? estado.matrizes.map(
          matriz => [
            matriz.id_matriz,
            matriz,
          ] as const
        )
      : []
  );


  const quantidade =
    estado.situacao === 'sucesso'
      ? estado.planejamentos.length
      : 0;


  // Identificar a matriz ativa do aluno

  const matrizAtiva = matrizesPorId.get(
    perfil.id_matriz_ativa
  );

  const podeCriar =
    estado.situacao === 'sucesso' &&
    matrizAtiva?.status === 'VIGENTE';


  // Controle da listagem

  function tentarNovamente() {

    definirEstado({
      situacao: 'carregando',
    });

    definirTentativa(atual => atual + 1);
  }


  // Controle das ações

  function abrirAcao(novaAcao: AcaoPlanejamento, acionador: HTMLButtonElement) {

    if (operacaoEmAndamento.current) {
      return;
    }

    if (
      novaAcao.tipo === 'criar' &&
      !podeCriar
    ) {
      return;
    }

    definirErroAcao('');

    focoPendente.current = acionador;
    definirAcao(novaAcao);
  }


  function fecharAcao() {

    if (operacaoEmAndamento.current) {
      return;
    }

    definirAcao(null);

    definirErroAcao('');
  }


  async function executarOperacao(
    descricao: string,
    operacao: () => Promise<unknown>
  ): Promise<void> {

    if (operacaoEmAndamento.current) {
      return;
    }

    operacaoEmAndamento.current = true;

    definirOcupado(true);

    definirErroAcao('');

    try {

      await operacao();

      definirAcao(null);

      tentarNovamente();

    } catch (erro) {

      const falha = classificarFalhaEscritaEditor(erro, descricao, 'a lista');
      const conflitoDeNome = acao?.tipo === 'criar' && erro instanceof ErroApi && erro.status === 409;
      if (falha.exigeAtualizacao && !conflitoDeNome) {
        definirAcao(null);
        definirErroRecuperacao(falha.mensagem);
        definirEstado({ situacao: 'erro' });
      } else {
        definirErroAcao(obterMensagemErroPlanejamento(erro));
      }

    } finally {

      operacaoEmAndamento.current = false;

      definirOcupado(false);

    }
  }


  // Criar planejamento usando a matriz ativa

  function confirmarCriacao(nome: string) {

    if (
      acao?.tipo !== 'criar' ||
      !podeCriar
    ) {
      return;
    }

    void executarOperacao(
      'criar o planejamento',
      () => criarPlanejamento({
        nome,
        id_matriz: perfil.id_matriz_ativa,
      })
    );
  }


  // Excluir planejamento

  function confirmarExclusao() {

    if (acao?.tipo !== 'excluir') {
      return;
    }

    const idPlanejamento =
      acao.planejamento.id_planejamento;

    void executarOperacao(
      'excluir o planejamento',
      () => excluirPlanejamento(
        idPlanejamento
      )
    );
  }


  function abrirPlanejamento(
    planejamento: PlanejamentoApi
  ) {

    if (
      operacaoEmAndamento.current ||
      acao !== null
    ) {
      return;
    }

    definirPlanejamentoAberto(
      planejamento
    );
  }


  function voltarAosPlanejamentos() {

    focoPendente.current = true;
    definirPlanejamentoAberto(null);

    tentarNovamente();
  }



  if (planejamentoAberto !== null) {

    return (
      <EditorPlanejamento

        key={
          planejamentoAberto.id_planejamento
        }

        planejamento={
          planejamentoAberto
        }

        matriz={matrizesPorId.get(
          planejamentoAberto.id_matriz
        )}

        aoVoltar={voltarAosPlanejamentos}

      />
    );
  }

  return (
    <section
      className="tela-planejamentos"
      aria-labelledby="titulo-planejamentos"
      aria-busy={estado.situacao === 'carregando'}
    >

      <header className="planejamentos-cabecalho">

        <div className="planejamentos-cabecalho__titulo">

          <h1
            ref={tituloLista}
            tabIndex={-1}
            id="titulo-planejamentos"
            className="titulo-pagina"
          >
            Meus planejamentos
          </h1>

          {estado.situacao === 'sucesso' && (

            <p className="planejamentos-contador">

              {quantidade}{' '}

              {quantidade === 1
                ? 'planejamento'
                : 'planejamentos'}

            </p>

          )}

        </div>


        {estado.situacao === 'sucesso' && (

          <Botao
            disabled={
              ocupado ||
              acao !== null ||
              !podeCriar
            }
            onClick={evento => {

              abrirAcao({
                tipo: 'criar',
              }, evento.currentTarget);

            }}
          >
            + Criar planejamento
          </Botao>

        )}

      </header>


      {estado.situacao === 'sucesso' &&
        !podeCriar && (

          <p
            className="planejamentos-sem-matrizes"
            role="status"
          >
            Sua matriz curricular ativa não está
            disponível para criar novos planejamentos.
          </p>

      )}


      {estado.situacao === 'carregando' && (

        <div
          className="planejamentos-estado"
          role="status"
        >

          <span
            className="planejamentos-carregamento"
            aria-hidden="true"
          />

          <p>Carregando planejamentos...</p>

        </div>

      )}


      {estado.situacao === 'erro' && (

        <div className="planejamentos-estado" ref={estadoLista}>

          <h2>Não foi possível carregar</h2>

          <p role="alert">
            {erroRecuperacao || 'Não foi possível consultar seus planejamentos. Tente novamente.'}
          </p>

          <Botao
            variante="secundario"
            onClick={() => {
              focoPendente.current = true;
              tentarNovamente();
            }}
          >
            {erroRecuperacao ? 'Atualizar lista' : 'Tentar novamente'}
          </Botao>

        </div>

      )}


      {estado.situacao === 'sucesso' && (

        estado.planejamentos.length === 0 ? (

          <div className="planejamentos-estado">

            <span
              className="planejamentos-vazio__simbolo"
              aria-hidden="true"
            >
              +
            </span>

            <h2>Nenhum planejamento criado</h2>

            <p>
              Seus planejamentos acadêmicos aparecerão aqui.
            </p>

          </div>

        ) : (

          <div className="planejamentos-lista">

            {estado.planejamentos.map(
              planejamento => (

                <CartaoPlanejamento

                  key={planejamento.id_planejamento}

                  planejamento={planejamento}

                  bloqueado={
                    ocupado ||
                    acao !== null
                  }

                  aoAbrir={() => {
                    abrirPlanejamento(planejamento);
                  }}

                  aoExcluir={acionador => {

                    abrirAcao({
                      tipo: 'excluir',
                      planejamento,
                    }, acionador);

                  }}

                />

              )
            )}

          </div>

        )

      )}


      {/* Criação de planejamento */}

      {acao?.tipo === 'criar' && (

        <DialogoCriarPlanejamento

          ocupado={ocupado}

          erro={erroAcao}

          aoLimparErro={() => {
            definirErroAcao('');
          }}

          aoCriar={confirmarCriacao}

          aoFechar={fecharAcao}

        />

      )}


      {/* Confirmação de exclusão */}

      {acao?.tipo === 'excluir' && (

        <DialogoTrilha
          titulo="Excluir planejamento"
          ocupado={ocupado}
          aoFechar={fecharAcao}
        >

          <div className="planejamento-confirmacao">

            <p>
              Deseja excluir o planejamento{' '}

              <strong>
                “{acao.planejamento.nome}”
              </strong>
              ?
            </p>

            <p className="planejamento-confirmacao__aviso">
              Os semestres e os itens deste planejamento serão removidos.
              Os dados da matriz curricular são preservados.
              Esta ação não pode ser desfeita.
            </p>

            <AvisoAcesso mensagem={erroAcao} />

            <div className="dialogo-trilha__acoes">

              <Botao
                variante="secundario"
                disabled={ocupado}
                onClick={fecharAcao}
              >
                Cancelar
              </Botao>

              <Botao
                variante="destrutivo"
                disabled={ocupado}
                onClick={confirmarExclusao}
              >
                {ocupado
                  ? 'Excluindo...'
                  : 'Excluir'}
              </Botao>

            </div>

          </div>

        </DialogoTrilha>

      )}

    </section>
  );
}

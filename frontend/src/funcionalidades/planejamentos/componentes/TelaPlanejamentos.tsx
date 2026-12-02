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
  obterMensagemErroPlanejamento,
} from '../mensagensPlanejamentos';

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

  const operacaoEmAndamento = useRef(false);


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

  function abrirAcao(novaAcao: AcaoPlanejamento) {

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

      definirErroAcao(
        obterMensagemErroPlanejamento(erro)
      );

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
            onClick={() => {

              abrirAcao({
                tipo: 'criar',
              });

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

        <div className="planejamentos-estado">

          <h2>Não foi possível carregar</h2>

          <p role="alert">
            Não foi possível consultar seus planejamentos.
            Tente novamente.
          </p>

          <Botao
            variante="secundario"
            onClick={tentarNovamente}
          >
            Tentar novamente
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

                  matriz={matrizesPorId.get(
                    planejamento.id_matriz
                  )}

                  bloqueado={
                    ocupado ||
                    acao !== null
                  }

                  aoAbrir={() => {
                    abrirPlanejamento(planejamento);
                  }}

                  aoExcluir={() => {

                    abrirAcao({
                      tipo: 'excluir',
                      planejamento,
                    });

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
              Todos os semestres e disciplinas deste
              planejamento serão removidos.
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
                className="planejamento-botao-excluir"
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
import { BotaoVoltar } from '../../../componentes/BotaoVoltar';
import {
  useEffect,
  useRef,
  useState,
} from 'react';

import {
  Botao,
} from '../../../componentes/Botao';

import {
  type MatrizApi,
  type MatrizDisciplinaApi,
} from '../../../dados/repositorioCatalogo';

import {
  ErroApi,
} from '../../../infraestrutura/api';

import {
  consultarDadosEditor,
  consultarPlanejamento,
  obterPlanejamentoAposEscrita,
  criarSemestre,
  excluirSemestre,
  adicionarItemPlanejamento,
  excluirItemPlanejamento,
  movimentarItemPlanejamento,
  reordenarItensSemestre,
} from '../repositorioPlanejamentos';

import { ordenarDisciplinas, reordenarIdentificadores } from '../ordenacaoItens';

import type {
  PlanejamentoApi,
  DetalhePlanejamentoApi,
  SemestrePlanejamentoApi,
  ItemPlanejamentoApi,
  ResultadoEscritaEditor,
} from '../tipos';

import {
  QuadroPlanejamento,
} from './QuadroPlanejamento';

import {
  DialogoTrilha,
} from '../../../componentes/DialogoTrilha';

import {
  AvisoAcesso,
} from '../../autenticacao/componentes/AvisoAcesso';

import { classificarFalhaEscritaEditor } from '../mensagensPlanejamentos';

import {
  SeletorDisciplinaPlanejamento,
} from './SeletorDisciplinaPlanejamento';

import { AvisosDependenciasPlanejamento } from './AvisosDependenciasPlanejamento';



interface PropriedadesEditorPlanejamento {
  planejamento: PlanejamentoApi;
  matriz?: MatrizApi;
  aoVoltar: () => void;
}


type EstadoEditor =
  | {
      situacao: 'carregando';
    }
  | {
      situacao: 'sucesso';
      planejamento: DetalhePlanejamentoApi;
      catalogo: MatrizDisciplinaApi[];
    }
  | {
      situacao: 'erro';
      mensagem: string;
    };

interface OpcoesOperacao {
  manterCatalogoAberto?: boolean;
}

interface ResumoPlanejamento {
  quantidadeDisciplinas: number;
  creditos: number;
  horas: number;
  incompleto: boolean;
}

function resumirPlanejamento(
  planejamento: DetalhePlanejamentoApi,
  catalogo: MatrizDisciplinaApi[]
): ResumoPlanejamento {
  const disciplinasPorId = new Map(
    catalogo.map(disciplina => [disciplina.id_item_matriz, disciplina])
  );

  return planejamento.semestres.reduce<ResumoPlanejamento>((resumo, semestre) => {
    semestre.disciplinas.forEach(item => {
      resumo.quantidadeDisciplinas += 1;
      const disciplina = disciplinasPorId.get(item.id_item_matriz);

      if (!disciplina) {
        resumo.incompleto = true;
        return;
      }

      resumo.creditos += disciplina.creditos;
      resumo.horas += disciplina.horas;
    });

    return resumo;
  }, {
    quantidadeDisciplinas: 0,
    creditos: 0,
    horas: 0,
    incompleto: false,
  });
}


export function EditorPlanejamento({
  planejamento,
  matriz,
  aoVoltar,
}: PropriedadesEditorPlanejamento) {

  const [estado, definirEstado] =
    useState<EstadoEditor>({
      situacao: 'carregando',
    });

  const [tentativa, definirTentativa] =
    useState(0);

  const [ocupado, definirOcupado] =
    useState(false);

  const [erroOperacao, definirErroOperacao] =
    useState('');

  const [recuperacaoNecessaria, definirRecuperacaoNecessaria] = useState(false);
  const [falhaRecuperacao, definirFalhaRecuperacao] = useState(false);

  const [
    semestreParaExcluir,
    definirSemestreParaExcluir,
  ] = useState<SemestrePlanejamentoApi | null>(
    null
  );

  const [
    idSemestreCatalogo,
    definirIdSemestreCatalogo,
  ] = useState<number | null>(null);

  const operacaoEmAndamento = useRef(false);
  const avisoOperacao = useRef<HTMLDivElement>(null);
  const tituloEditor = useRef<HTMLHeadingElement>(null);
  const restaurarFocoAposConsulta = useRef(false);
  const focoDialogo = useRef<HTMLElement | null>(null);


  const idPlanejamento =
    planejamento.id_planejamento;
  const idMatrizDaListagem = planejamento.id_matriz;

  useEffect(() => {
    tituloEditor.current?.focus({ preventScroll: true });
  }, []);


  useEffect(() => {

    const controlador = new AbortController();


    async function carregarEditor() {

      try {

        const dados = await consultarDadosEditor(
          idPlanejamento,
          idMatrizDaListagem,
          controlador.signal,
          { ignorarCache: tentativa > 0 }
        );


        if (controlador.signal.aborted) {
          return;
        }


        definirEstado({
          situacao: 'sucesso',
          ...dados,
        });

      } catch (erro) {

        if (controlador.signal.aborted) {
          return;
        }

        const mensagem =
          erro instanceof ErroApi &&
          erro.status === 404

            ? 'O planejamento ou sua matriz curricular não está mais disponível.'

            : 'Não foi possível carregar o planejamento. Tente novamente.';


        definirEstado({
          situacao: 'erro',
          mensagem,
        });

      }
    }


    void carregarEditor();


    return () => controlador.abort();

  }, [
    idPlanejamento,
    idMatrizDaListagem,
    tentativa,
  ]);

  useEffect(() => {
    if (ocupado) {
      return;
    }

    if (recuperacaoNecessaria) {
      avisoOperacao.current?.querySelector('button')?.focus();
    } else if (restaurarFocoAposConsulta.current) {
      restaurarFocoAposConsulta.current = false;
      if (document.activeElement === document.body) {
        tituloEditor.current?.focus({ preventScroll: true });
      }
    }
  }, [ocupado, recuperacaoNecessaria]);

  useEffect(() => {
    if (ocupado || semestreParaExcluir || idSemestreCatalogo !== null || !focoDialogo.current) return;

    const anterior = focoDialogo.current;
    focoDialogo.current = null;
    if (recuperacaoNecessaria) return;
    if (anterior.isConnected && !anterior.matches(':disabled')) {
      anterior.focus({ preventScroll: true });
    } else if (document.activeElement === document.body) {
      tituloEditor.current?.focus({ preventScroll: true });
    }
  }, [ocupado, semestreParaExcluir, idSemestreCatalogo, recuperacaoNecessaria]);


  function tentarNovamente() {

    definirErroOperacao('');

    definirSemestreParaExcluir(null);

    definirIdSemestreCatalogo(null);

    definirEstado({
        situacao: 'carregando',
    });

    definirTentativa(atual => atual + 1);
  }


  function escritaBloqueada() {
    return operacaoEmAndamento.current || recuperacaoNecessaria;
  }

  function exigirRecuperacao(mensagem: string) {
    definirSemestreParaExcluir(null);
    definirIdSemestreCatalogo(null);
    definirRecuperacaoNecessaria(true);
    definirErroOperacao(mensagem);
  }

  async function executarOperacao(
    acao: string,
    operacao: () => Promise<ResultadoEscritaEditor>,
    { manterCatalogoAberto = false }: OpcoesOperacao = {}
    ): Promise<void> {

    if (
        escritaBloqueada() ||
        estado.situacao !== 'sucesso'
    ) {
        return;
    }

    operacaoEmAndamento.current = true;

    definirOcupado(true);

    definirErroOperacao('');
    definirFalhaRecuperacao(false);

    try {

        // Realizar a alteração no backend

        const resposta = await operacao();


        // Recuperar o planejamento atualizado

        try {

        const detalhe =
            await obterPlanejamentoAposEscrita(
            estado.planejamento,
            resposta
            );

        definirEstado({
            situacao: 'sucesso',
            planejamento: detalhe,
            catalogo: estado.catalogo,
        });

        definirSemestreParaExcluir(null);


        // Manter o catálogo aberto somente
        // quando o semestre ainda existir

        const semestreExiste =
            detalhe.semestres.some(
            semestre =>
                semestre.id_semestre_planejamento ===
                idSemestreCatalogo
            );

        if (
            !manterCatalogoAberto ||
            !semestreExiste
        ) {

            definirIdSemestreCatalogo(null);

        }

        } catch {

        exigirRecuperacao(
            'Alteração salva, mas não foi possível atualizar o quadro. Atualize o quadro para continuar.'
        );

        }

    } catch (erro) {

        const falha = classificarFalhaEscritaEditor(erro, acao);
        if (falha.exigeAtualizacao) {
          exigirRecuperacao(falha.mensagem);
        } else {
          definirErroOperacao(falha.mensagem);
        }

    } finally {

        operacaoEmAndamento.current = false;

        definirOcupado(false);

    }
  }

  async function atualizarQuadro() {
    if (operacaoEmAndamento.current || estado.situacao !== 'sucesso') {
      return;
    }

    operacaoEmAndamento.current = true;
    restaurarFocoAposConsulta.current = recuperacaoNecessaria;
    definirOcupado(true);
    definirFalhaRecuperacao(false);

    try {
      const detalhe = await consultarPlanejamento(idPlanejamento);
      definirEstado({ ...estado, planejamento: detalhe });
      definirErroOperacao('');
      definirRecuperacaoNecessaria(false);
    } catch {
      definirFalhaRecuperacao(true);
    } finally {
      operacaoEmAndamento.current = false;
      definirOcupado(false);
    }
  }


  function obterOrigemDisciplina(idItem: number, idOrigem: number) {
    if (
      estado.situacao !== 'sucesso' ||
      escritaBloqueada() ||
      semestreParaExcluir !== null ||
      idSemestreCatalogo !== null
    ) {
      return;
    }

    return estado.planejamento.semestres.find(semestre =>
      semestre.id_semestre_planejamento === idOrigem &&
      semestre.disciplinas.some(item =>
        item.id_item_planejamento === idItem && item.id_semestre_planejamento === idOrigem
      )
    );
  }


  function moverDisciplina(idItem: number, idOrigem: number, idDestino: number) {
    if (
      estado.situacao !== 'sucesso' || idOrigem === idDestino ||
      !obterOrigemDisciplina(idItem, idOrigem)
    ) {
      return;
    }

    const destino = estado.planejamento.semestres.find(semestre =>
      semestre.id_semestre_planejamento === idDestino
    );
    if (!destino) {
      return;
    }

    void executarOperacao(
      'mover a disciplina',
      () => movimentarItemPlanejamento(idPlanejamento, idItem, { id_semestre_planejamento: idDestino })
    );
  }


  function reordenarDisciplina(idItem: number, idSemestre: number, posicaoFinal: number) {
    const origem = obterOrigemDisciplina(idItem, idSemestre);
    if (!origem) {
      return;
    }

    const ids = ordenarDisciplinas(origem.disciplinas).map(item => item.id_item_planejamento);
    const itens = reordenarIdentificadores(ids, idItem, posicaoFinal);
    if (itens === null) {
      return;
    }

    void executarOperacao(
      'reordenar as disciplinas',
      () => reordenarItensSemestre(idPlanejamento, idSemestre, { itens })
    );
  }


  function adicionarSemestre() {

    if (
        estado.situacao !== 'sucesso' ||
        escritaBloqueada() ||
        semestreParaExcluir !== null ||
        idSemestreCatalogo !== null
    ) {
        return;
    }

    const maiorOrdem =
        estado.planejamento.semestres.reduce(

        (maior, semestre) =>
            Math.max(maior, semestre.ordem),

        0

        );

    if (maiorOrdem >= 2147483647) {

        definirErroOperacao(
        'Não foi possível gerar a próxima posição do semestre.'
        );

        return;
    }

    const novaOrdem = maiorOrdem + 1;

    void executarOperacao(
        'criar o semestre',
        () => criarSemestre(
        idPlanejamento,
        {
            nome: `Semestre ${novaOrdem}`,
            ordem: novaOrdem,
        }
        )
    );
  }


  function solicitarExclusaoSemestre(
    semestre: SemestrePlanejamentoApi,
    acionador: HTMLButtonElement
  ) {

    if (
        escritaBloqueada() ||
        semestre.disciplinas.length > 0 ||
        idSemestreCatalogo !== null
    ) {
        return;
    }

    definirErroOperacao('');

    focoDialogo.current = acionador;
    definirSemestreParaExcluir(semestre);
  }


  function cancelarExclusaoSemestre() {
    
    if (operacaoEmAndamento.current) {
        return;
    }

    definirSemestreParaExcluir(null);
  }


  function confirmarExclusaoSemestre() {

    if (
        semestreParaExcluir === null ||
        escritaBloqueada() ||
        semestreParaExcluir.disciplinas.length > 0
    ) {
        return;
    }

    const idSemestre =
        semestreParaExcluir.id_semestre_planejamento;

    void executarOperacao(
        'excluir o semestre',
        () => excluirSemestre(
        idPlanejamento,
        idSemestre
        )
    );
  }


  function abrirCatalogo(
    semestre: SemestrePlanejamentoApi,
    acionador: HTMLButtonElement
  ) {

    if (
        estado.situacao !== 'sucesso' ||
        escritaBloqueada() ||
        semestreParaExcluir !== null ||
        idSemestreCatalogo !== null
    ) {
        return;
    }

    definirErroOperacao('');

    focoDialogo.current = acionador;
    definirIdSemestreCatalogo(
        semestre.id_semestre_planejamento
    );
  }


  function fecharCatalogo() {

    if (operacaoEmAndamento.current) {
        return;
    }

    definirIdSemestreCatalogo(null);
  }

  function adicionarDisciplina(
    disciplina: MatrizDisciplinaApi
  ) {

    if (
        estado.situacao !== 'sucesso' ||
        idSemestreCatalogo === null ||
        escritaBloqueada()
    ) {
        return;
    }

    const semestreExiste =
        estado.planejamento.semestres.some(
        semestre =>
            semestre.id_semestre_planejamento ===
            idSemestreCatalogo
        );

    if (!semestreExiste) {

        definirErroOperacao(
        'O semestre selecionado não está mais disponível.'
        );

        return;
    }

    const pertenceAoCatalogo =
        estado.catalogo.some(
        item =>
            item.id_item_matriz ===
            disciplina.id_item_matriz
        );

    if (!pertenceAoCatalogo) {

        definirErroOperacao(
        'Esta disciplina não pertence à matriz do planejamento.'
        );

        return;
    }

    const jaPlanejada =
        estado.planejamento.semestres.some(
        semestre => semestre.disciplinas.some(
            item =>
            item.id_item_matriz ===
            disciplina.id_item_matriz
        )
        );

    if (jaPlanejada) {

        definirErroOperacao(
        'Esta disciplina já está no planejamento.'
        );

        return;
    }


    const idSemestre = idSemestreCatalogo;

    void executarOperacao(
        'adicionar a disciplina',
        () => adicionarItemPlanejamento(
        idPlanejamento,
        {
            id_semestre_planejamento: idSemestre,
            id_item_matriz: disciplina.id_item_matriz,
        }
        ),

        { manterCatalogoAberto: true }

    );
  }


  function removerDisciplina(
    item: ItemPlanejamentoApi
  ) {

    if (
        estado.situacao !== 'sucesso' ||
        escritaBloqueada() ||
        semestreParaExcluir !== null ||
        idSemestreCatalogo !== null
    ) {
        return;
    }

    const itemExiste =
        estado.planejamento.semestres.some(
        semestre => semestre.disciplinas.some(
            disciplina =>
            disciplina.id_item_planejamento ===
            item.id_item_planejamento
        )
        );

    if (!itemExiste) {
        return;
    }

    void executarOperacao(
        'remover a disciplina',
        () => excluirItemPlanejamento(
        idPlanejamento,
        item.id_item_planejamento
        )
    );
  }


  const planejamentoExibido =
    estado.situacao === 'sucesso'
      ? estado.planejamento
      : planejamento;


  const matrizCorrespondente =
    matriz?.id_matriz ===
    planejamentoExibido.id_matriz

      ? matriz
      : undefined;

  
  const semestreCatalogo =
    estado.situacao === 'sucesso' &&
    idSemestreCatalogo !== null

        ? estado.planejamento.semestres.find(
            semestre =>
            semestre.id_semestre_planejamento ===
            idSemestreCatalogo
        )

        : undefined;

  const resumoPlanejamento = estado.situacao === 'sucesso'
    ? resumirPlanejamento(estado.planejamento, estado.catalogo)
    : null;


  return (
    <section
      className="editor-planejamento"
      aria-labelledby="titulo-editor-planejamento"
      aria-busy={estado.situacao === 'carregando'}
    >

      <div className="editor-planejamento__navegacao">

        <BotaoVoltar desabilitado={ocupado} aoVoltar={aoVoltar}>
          Voltar aos planejamentos
        </BotaoVoltar>

      </div>


      <header className="editor-planejamento__cabecalho">

        <h1
          id="titulo-editor-planejamento"
          className="titulo-pagina"
          ref={tituloEditor}
          tabIndex={-1}
        >
          {planejamentoExibido.nome}
        </h1>


        {matrizCorrespondente?.status ===
          'ARQUIVADA' && (

            <span className="editor-planejamento__historico">
              Matriz arquivada
            </span>

        )}

      </header>

      {resumoPlanejamento && (
        <div className="editor-planejamento__resumo-acoes">
          <p className="editor-planejamento__resumo">
            {resumoPlanejamento.quantidadeDisciplinas}{' '}
            {resumoPlanejamento.quantidadeDisciplinas === 1 ? 'disciplina' : 'disciplinas'}
            {' · '}
            {resumoPlanejamento.incompleto
              ? 'Totais indisponíveis'
              : `${resumoPlanejamento.creditos} créditos · ${resumoPlanejamento.horas} h`}
          </p>

          <Botao
            variante="secundario"
            className="editor-planejamento__adicionar-semestre"
            aria-label="Adicionar semestre"
            disabled={ocupado || recuperacaoNecessaria || semestreParaExcluir !== null || idSemestreCatalogo !== null}
            onClick={adicionarSemestre}
          >
            <svg
              viewBox="0 0 24 24"
              width="17"
              height="17"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M12 5v14M5 12h14" />
            </svg>
            Semestre
          </Botao>
        </div>
      )}

      <p className="editor-planejamento__operacao" role="status">
        {ocupado && semestreParaExcluir === null && idSemestreCatalogo === null
          ? 'Atualizando planejamento...'
          : ''}
      </p>

      {estado.situacao === 'sucesso' && (
        <AvisosDependenciasPlanejamento
          planejamento={estado.planejamento}
          catalogo={estado.catalogo}
        />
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

          <p>Carregando planejamento...</p>

        </div>

      )}


      {estado.situacao === 'erro' && (

        <div className="planejamentos-estado">

          <h2>Não foi possível carregar</h2>

          <p role="alert">
            {estado.mensagem}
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

        <>

            {erroOperacao &&
                semestreParaExcluir === null &&
                idSemestreCatalogo === null && (

                <div ref={avisoOperacao} className="editor-planejamento__erro">

                <AvisoAcesso
                    mensagem={falhaRecuperacao
                      ? `${erroOperacao} A atualização falhou. Tente novamente.`
                      : erroOperacao}
                />

                <Botao
                    variante="secundario"
                    disabled={ocupado}
                    onClick={() => void atualizarQuadro()}
                >
                    Atualizar quadro
                </Botao>

                </div>

            )}


            <QuadroPlanejamento

              planejamento={estado.planejamento}

              catalogo={estado.catalogo}

              ocupado={
                    ocupado ||
                    recuperacaoNecessaria ||
                    semestreParaExcluir !== null ||
                    idSemestreCatalogo !== null
                }

              aoExcluirSemestre={
                    solicitarExclusaoSemestre
                }

              aoAbrirCatalogo={
                    abrirCatalogo
                }

              aoRemoverDisciplina={
                    removerDisciplina
                }

              aoMoverDisciplina={moverDisciplina}

              aoReordenarDisciplina={reordenarDisciplina}

            />

        </>

      )}

      {semestreParaExcluir !== null && (

        <DialogoTrilha
            titulo="Excluir semestre"
            ocupado={ocupado}
            aoFechar={cancelarExclusaoSemestre}
        >

            <div className="planejamento-confirmacao">

            <p>
                Deseja excluir o{' '}

                <strong>
                {semestreParaExcluir.nome}
                </strong>
                ?
            </p>

            <p className="planejamento-confirmacao__aviso">
                Esta ação não pode ser desfeita.
            </p>

            <AvisoAcesso
                mensagem={erroOperacao}
            />

            <div className="dialogo-trilha__acoes">

                <Botao
                variante="secundario"
                disabled={ocupado}
                onClick={cancelarExclusaoSemestre}
                >
                Cancelar
                </Botao>

                <Botao
                variante="destrutivo"
                disabled={ocupado}
                onClick={confirmarExclusaoSemestre}
                >

                {ocupado
                    ? 'Excluindo...'
                    : 'Excluir'}

                </Botao>

            </div>

            </div>

        </DialogoTrilha>

      )}

      
      {estado.situacao === 'sucesso' &&
        semestreCatalogo && (

            <SeletorDisciplinaPlanejamento

            key={
                semestreCatalogo.id_semestre_planejamento
            }

            planejamento={estado.planejamento}

            catalogo={estado.catalogo}

            semestre={semestreCatalogo}

            ocupado={ocupado}

            erro={erroOperacao}

            aoAdicionar={adicionarDisciplina}

            aoFechar={fecharCatalogo}

            />

        )}
    </section>
  );
}

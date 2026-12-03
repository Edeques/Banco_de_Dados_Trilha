import { useEffect, useRef, useState } from 'react';
import { Botao } from '../../../componentes/Botao';
import { BotaoVoltar } from '../../../componentes/BotaoVoltar';
import { PainelFuncionalidadePendente } from '../../../app/componentes/PainelFuncionalidadePendente';
import { DialogoTrilha } from '../../../componentes/DialogoTrilha';
import { ErroApi } from '../../../infraestrutura/api';
import { AvisoAcesso } from '../../autenticacao/componentes/AvisoAcesso';
import {
  alterarSituacao, detalharMatriz, excluirDisciplina, excluirMatriz, listarMatrizes,
  mensagemMatrizes, resultadoIncerto, salvarDisciplina, salvarMatriz,
  type DetalheMatriz, type DisciplinaMatriz, type ResumoMatriz,
} from '../repositorioMatrizes';
import { obterAcaoVigencia } from '../regrasFormularios';
import { DialogoConfirmacaoMatriz } from './DialogoConfirmacaoMatriz';
import { EstadoConsultaMatrizes } from './EstadoConsultaMatrizes';
import { FormularioDisciplina } from './FormularioDisciplina';
import { FormularioMatriz } from './FormularioMatriz';
import { IndicadorSituacaoMatriz } from './IndicadorSituacaoMatriz';
import { ListaDisciplinas } from './ListaDisciplinas';
import { ListaMatrizes } from './ListaMatrizes';

type Tela =
  | { tipo: 'lista'; matrizes?: ResumoMatriz[] }
  | { tipo: 'criacao'; matrizes: ResumoMatriz[] }
  | { tipo: 'ofertas' }
  | { tipo: 'detalhe'; id: number; matriz?: DetalheMatriz };
type Dialogo =
  | { tipo: 'vigencia' | 'exclusao'; matriz: ResumoMatriz }
  | { tipo: 'disciplina'; matriz: DetalheMatriz; disciplina?: DisciplinaMatriz }
  | { tipo: 'remover-item'; matriz: DetalheMatriz; disciplina: DisciplinaMatriz };

export function TelaCoordenacao({ idCurso }: { idCurso: number }) {
  const [tela, definirTela] = useState<Tela>({ tipo: 'lista' });
  const [consulta, definirConsulta] = useState<{ id?: number } | null>({});
  const [erroLeitura, definirErroLeitura] = useState('');
  const [erroEscrita, definirErroEscrita] = useState('');
  const [sucesso, definirSucesso] = useState('');
  const [recuperar, definirRecuperar] = useState(false);
  const [ocupado, definirOcupado] = useState(false);
  const [dialogo, definirDialogo] = useState<Dialogo>();
  const emEscrita = useRef(false);
  const titulo = useRef<HTMLHeadingElement>(null);
  const acionador = useRef<HTMLElement | null>(null);
  const idDetalhe = tela.tipo === 'detalhe' ? tela.id : undefined;

  useEffect(() => {
    if (!consulta) return;
    const controlador = new AbortController();
    const { signal } = controlador;
    const leitura = consulta.id === undefined
      ? listarMatrizes(signal).then(matrizes => {
        if (!signal.aborted) definirTela({ tipo: 'lista', matrizes });
      })
      : detalharMatriz(consulta.id, signal).then(matriz => {
        if (!signal.aborted) definirTela({ tipo: 'detalhe', id: matriz.id_matriz, matriz });
      });
    leitura.catch(erro => {
      if (!signal.aborted) definirErroLeitura(mensagemMatrizes(erro, 'Não foi possível carregar as matrizes.'));
    });
    return () => controlador.abort();
  }, [consulta]);

  useEffect(() => {
    titulo.current?.focus();
  }, [tela.tipo, idDetalhe]);

  function consultar(id?: number) {
    definirErroLeitura('');
    definirErroEscrita('');
    definirSucesso('');
    definirRecuperar(false);
    definirTela(id === undefined ? { tipo: 'lista' } : { tipo: 'detalhe', id });
    definirConsulta({ id });
  }

  function abrirDialogo(novo: Dialogo) {
    if (emEscrita.current || recuperar) return;
    acionador.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    definirErroEscrita('');
    definirSucesso('');
    definirDialogo(novo);
  }

  function fecharDialogo() {
    definirDialogo(undefined);
    const foco = acionador.current;
    requestAnimationFrame(() => {
      if (foco?.isConnected && !foco.matches(':disabled')) foco.focus();
      else titulo.current?.focus();
    });
  }

  function mostrarMatriz(matriz: DetalheMatriz) {
    definirTela({ tipo: 'detalhe', id: matriz.id_matriz, matriz });
  }

  function atualizarMatriz(matriz: DetalheMatriz) {
    if (tela.tipo !== 'lista') {
      mostrarMatriz(matriz);
      return;
    }
    definirTela({
      tipo: 'lista',
      matrizes: tela.matrizes?.map(item => item.id_matriz === matriz.id_matriz ? matriz : item),
    });
  }

  async function executar<T>(gravar: () => Promise<T>, aplicar: (resposta: T) => void) {
    if (emEscrita.current || recuperar) return;
    emEscrita.current = true;
    definirOcupado(true);
    definirErroEscrita('');
    definirSucesso('');
    try {
      aplicar(await gravar());
      if (dialogo) fecharDialogo();
      definirSucesso('Alteração salva.');
    } catch (erro) {
      const incerto = resultadoIncerto(erro);
      const atualizar = incerto || (erro instanceof ErroApi && [404, 409].includes(erro.status));
      if (atualizar) {
        if (dialogo) fecharDialogo();
        definirRecuperar(true);
      }
      definirErroEscrita(incerto
        ? 'Não foi possível confirmar a alteração. Atualize os dados antes de tentar novamente.'
        : mensagemMatrizes(erro, 'O servidor rejeitou a alteração.'));
    } finally {
      emEscrita.current = false;
      definirOcupado(false);
    }
  }

  const desabilitado = ocupado || recuperar;
  const matriz = tela.tipo === 'detalhe' ? tela.matriz : undefined;
  const carregando = !erroLeitura && (
    (tela.tipo === 'lista' && !tela.matrizes) || (tela.tipo === 'detalhe' && !matriz)
  );
  const aviso = <AvisoAcesso mensagem={erroEscrita} />;

  function confirmar() {
    if (!dialogo || dialogo.tipo === 'disciplina') return;
    const { matriz } = dialogo;
    const id = matriz.id_matriz;
    if (dialogo.tipo === 'vigencia') {
      if (!obterAcaoVigencia(matriz)?.botao) return;
      void executar(() => alterarSituacao(idCurso, id, 'vigencia'), atualizarMatriz);
    } else if (dialogo.tipo === 'remover-item') {
      void executar(() => excluirDisciplina(idCurso, id, dialogo.disciplina.id_item_matriz), mostrarMatriz);
    } else if (matriz.acoes.excluir) {
      void executar(() => alterarSituacao(idCurso, id, 'arquivamento'), atualizarMatriz);
    } else {
      void executar(() => excluirMatriz(idCurso, id), () => {
        if (tela.tipo === 'lista') {
          definirTela({ tipo: 'lista', matrizes: tela.matrizes?.filter(item => item.id_matriz !== id) });
        } else {
          consultar();
        }
      });
    }
  }

  const acao = dialogo?.tipo === 'vigencia' ? obterAcaoVigencia(dialogo.matriz) : dialogo?.tipo === 'exclusao' ? {
    titulo: 'Excluir matriz',
    mensagem: dialogo.matriz.acoes.excluir ?? `Excluir a matriz “${dialogo.matriz.titulo}” e suas associações curriculares?`,
    botao: !dialogo.matriz.acoes.excluir ? 'Excluir matriz' : !dialogo.matriz.acoes.arquivar ? 'Arquivar matriz' : null,
    destrutiva: !dialogo.matriz.acoes.excluir,
  } : dialogo?.tipo === 'remover-item' ? {
    titulo: 'Excluir disciplina da matriz',
    mensagem: dialogo.disciplina.motivo_exclusao ?? `Remover “${dialogo.disciplina.nome}” desta matriz?`,
    botao: dialogo.disciplina.motivo_exclusao ? null : 'Excluir disciplina',
    destrutiva: true,
  } : null;

  return (
    <section className="coordenacao" aria-labelledby="coord-titulo">
      {tela.tipo !== 'lista' && <div>
        <BotaoVoltar desabilitado={ocupado} aoVoltar={() => consultar()}>Voltar às matrizes</BotaoVoltar>
      </div>}
      <header className="coord-cabecalho">
        <h1 className="titulo-pagina" id="coord-titulo" ref={titulo} tabIndex={-1}>
          {tela.tipo === 'lista' ? 'Gestão de matrizes curriculares'
            : tela.tipo === 'criacao' ? 'Nova matriz curricular'
            : tela.tipo === 'ofertas' ? 'Gestão de ofertas e período de matrícula' : matriz?.titulo ?? 'Matriz curricular'}
        </h1>
        {tela.tipo === 'lista' && <div className="coord-cabecalho-acoes">
          <Botao variante="secundario" className="coord-ofertas" disabled={desabilitado} onClick={() => {
            definirConsulta(null);
            definirErroLeitura('');
            definirErroEscrita('');
            definirSucesso('');
            definirTela({ tipo: 'ofertas' });
          }}>Gestão de ofertas</Botao>
          <Botao className="coord-criar" disabled={desabilitado || !tela.matrizes || !!erroLeitura} onClick={() => {
            if (!tela.matrizes) return;
            definirConsulta(null);
            definirErroEscrita('');
            definirSucesso('');
            definirTela({ tipo: 'criacao', matrizes: tela.matrizes });
          }}>Criar matriz</Botao>
        </div>}
        {matriz && <IndicadorSituacaoMatriz status={matriz.status} />}
      </header>

      {!dialogo && aviso}
      <AvisoAcesso mensagem={sucesso} sucesso />
      <EstadoConsultaMatrizes carregando={carregando} erro={erroLeitura} recuperar={recuperar}
        aoConsultar={() => consultar(idDetalhe)} />

      {tela.tipo === 'lista' && tela.matrizes && <ListaMatrizes
        matrizes={tela.matrizes} desabilitado={desabilitado} aoAbrir={consultar}
        aoPedirVigencia={matriz => abrirDialogo({ tipo: 'vigencia', matriz })}
        aoPedirExclusao={matriz => abrirDialogo({ tipo: 'exclusao', matriz })} />}

      {tela.tipo === 'ofertas' && <PainelFuncionalidadePendente />}

      {tela.tipo === 'criacao' && <section className="painel-trilha coord-criacao" aria-label="Dados da nova matriz">
        <div className="painel-trilha__conteudo">
          <p>A matriz será criada em rascunho.</p>
          <FormularioMatriz ocupado={ocupado} bloqueado={recuperar}
            modelos={{ idCurso, matrizes: tela.matrizes }}
            aoSalvar={dados => void executar(() => salvarMatriz(idCurso, dados), mostrarMatriz)} />
        </div>
      </section>}

      {matriz && <>
        <section className="painel-trilha">
          <header className="painel-trilha__cabecalho"><h2>Dados da matriz</h2></header>
          <div className="painel-trilha__conteudo coord-corpo">
            {matriz.acoes.editar && <p>{matriz.acoes.editar}</p>}
            <FormularioMatriz key={matriz.id_matriz}
              matriz={matriz} ocupado={ocupado} bloqueado={recuperar || !!matriz.acoes.editar}
              aoSalvar={dados => void executar(() => salvarMatriz(idCurso, dados, matriz.id_matriz), mostrarMatriz)} />
          </div>
        </section>
        <ListaDisciplinas key={matriz.id_matriz} matriz={matriz} desabilitado={desabilitado}
          aoAdicionar={() => abrirDialogo({ tipo: 'disciplina', matriz })}
          aoEditar={disciplina => abrirDialogo({ tipo: 'disciplina', matriz, disciplina })}
          aoExcluir={disciplina => abrirDialogo({ tipo: 'remover-item', matriz, disciplina })} />
      </>}

      {dialogo?.tipo === 'disciplina' && <DialogoTrilha
        titulo={dialogo.disciplina ? 'Editar disciplina' : 'Adicionar disciplina'}
        aoFechar={fecharDialogo} ocupado={ocupado}>
        {aviso}
        <FormularioDisciplina disciplina={dialogo.disciplina} disciplinas={dialogo.matriz.disciplinas}
          ocupado={ocupado} aoCancelar={fecharDialogo}
          aoSalvar={dados => void executar(
            () => salvarDisciplina(idCurso, dialogo.matriz.id_matriz, dados, dialogo.disciplina?.id_item_matriz),
            mostrarMatriz,
          )} />
      </DialogoTrilha>}

      {acao && <DialogoConfirmacaoMatriz acao={acao} erro={erroEscrita} ocupado={ocupado}
        aoFechar={fecharDialogo} aoConfirmar={confirmar} />}
    </section>
  );
}

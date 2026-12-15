import '../../../styles/coordenacao.css';
import '../../../styles/ofertas.css';
import { useEffect, useRef, useState } from 'react';
import { Botao } from '../../../componentes/Botao';
import { BotaoVoltar } from '../../../componentes/BotaoVoltar';
import { CarregamentoSobreposto } from '../../../componentes/CarregamentoSobreposto';
import { NotificacaoTemporaria } from '../../../componentes/NotificacaoTemporaria';
import { TelaOfertas } from '../../ofertas/componentes/TelaOfertas';
import { DialogoTrilha } from '../../../componentes/DialogoTrilha';
import { ErroApi } from '../../../infraestrutura/api';
import { AvisoAcesso } from '../../autenticacao/componentes/AvisoAcesso';
import {
  alterarSituacao, detalharMatriz, excluirDisciplina, excluirMatriz, listarMatrizes,
  obterDetalheMatriz, obterListaMatrizes,
  mensagemMatrizes, resultadoIncerto, salvarDisciplina, salvarMatriz,
  type DetalheMatriz, type DisciplinaMatriz, type ResumoMatriz,
} from '../repositorioMatrizes';
import { obterAcaoExclusaoMatriz, obterAcaoVigencia, type EstadoEdicao } from '../regrasFormularios';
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
type FormularioEmEdicao = 'matriz' | 'disciplina';

function destinoConsulta(id?: number, aceitarVencido = false): Tela {
  return id === undefined
    ? { tipo: 'lista', matrizes: obterListaMatrizes(aceitarVencido) }
    : { tipo: 'detalhe', id, matriz: obterDetalheMatriz(id, aceitarVencido) };
}

function temDados(tela: Tela): boolean {
  return tela.tipo === 'lista' ? !!tela.matrizes : tela.tipo === 'detalhe' && !!tela.matriz;
}

export function TelaCoordenacao({ idCurso }: { idCurso: number }) {
  const [tela, definirTela] = useState<Tela>(() => destinoConsulta(undefined, true));
  const [consulta, definirConsulta] = useState<{ id?: number; forcar?: boolean } | null>(() =>
    obterListaMatrizes() ? null : {});
  const [erroLeitura, definirErroLeitura] = useState('');
  const [erroEscrita, definirErroEscrita] = useState('');
  const [notificacao, definirNotificacao] = useState<{
    id: number; mensagem: string; tipo: 'sucesso' | 'advertencia';
  }>();
  const [confirmarSaida, definirConfirmarSaida] = useState<FormularioEmEdicao>();
  const [versaoFormularioMatriz, definirVersaoFormularioMatriz] = useState(0);
  const [recuperar, definirRecuperar] = useState(false);
  const [ocupado, definirOcupado] = useState(false);
  const [dialogo, definirDialogo] = useState<Dialogo>();
  const emEscrita = useRef(false);
  const leituraAtiva = useRef<AbortController | null>(null);
  const titulo = useRef<HTMLHeadingElement>(null);
  const acionador = useRef<HTMLElement | null>(null);
  const focoEdicao = useRef<HTMLElement | null>(null);
  const formularioMatriz = useRef<EstadoEdicao>(null);
  const formularioDisciplina = useRef<EstadoEdicao>(null);
  const idDetalhe = tela.tipo === 'detalhe' ? tela.id : undefined;

  useEffect(() => {
    if (!consulta) return;
    const controlador = new AbortController();
    leituraAtiva.current = controlador;
    const { signal } = controlador;
    const leitura = consulta.id === undefined
      ? listarMatrizes(signal, consulta).then(matrizes => {
        if (!signal.aborted) definirTela({ tipo: 'lista', matrizes });
      })
      : detalharMatriz(consulta.id, signal, consulta).then(matriz => {
        if (!signal.aborted) definirTela({ tipo: 'detalhe', id: matriz.id_matriz, matriz });
      });
    leitura.then(() => {
      if (signal.aborted) return;
      definirRecuperar(false);
      if (consulta.forcar) definirErroEscrita('');
    }).catch(erro => {
      if (signal.aborted) return;
      if (consulta.id !== undefined && erro instanceof ErroApi && erro.status === 404) {
        definirTela({ tipo: 'detalhe', id: consulta.id });
      }
      definirErroLeitura(mensagemMatrizes(erro, 'Não foi possível carregar as matrizes.'));
    }).finally(() => {
      if (!signal.aborted) definirConsulta(atual => atual === consulta ? null : atual);
    });
    return () => {
      controlador.abort();
      if (leituraAtiva.current === controlador) leituraAtiva.current = null;
    };
  }, [consulta]);

  useEffect(() => {
    titulo.current?.focus();
  }, [tela.tipo, idDetalhe]);

  function consultar(id?: number, forcar = recuperar) {
    leituraAtiva.current?.abort();
    definirErroLeitura('');
    if (!recuperar) definirErroEscrita('');
    const atual = destinoConsulta(id);
    definirTela(anterior => anterior.tipo === 'detalhe' && anterior.id === id && anterior.matriz
      ? anterior
      : temDados(atual) ? atual : destinoConsulta(id, true));
    definirConsulta(!forcar && temDados(atual) ? null : { id, forcar });
  }

  function abrirDialogo(novo: Dialogo) {
    if (emEscrita.current || bloquearEscrita) return;
    acionador.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    definirErroEscrita('');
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

  function notificar(mensagem: string, tipo: 'sucesso' | 'advertencia' = 'sucesso') {
    definirNotificacao(anterior => ({ id: (anterior?.id ?? 0) + 1, mensagem, tipo }));
  }

  function pedirVigencia(matriz: ResumoMatriz) {
    if (emEscrita.current || bloquearEscrita) return;
    const acao = obterAcaoVigencia(matriz);
    if (acao?.impedimento) notificar(acao.impedimento, 'advertencia');
    else if (acao?.botao) abrirDialogo({ tipo: 'vigencia', matriz });
  }

  function pedirExclusaoMatriz(matriz: ResumoMatriz) {
    if (emEscrita.current || bloquearEscrita) return;
    const acao = obterAcaoExclusaoMatriz(matriz);
    if (!acao.botao) notificar(acao.mensagem, 'advertencia');
    else abrirDialogo({ tipo: 'exclusao', matriz });
  }

  function pedirExclusaoDisciplina(matriz: DetalheMatriz, disciplina: DisciplinaMatriz) {
    if (emEscrita.current || bloquearEscrita) return;
    if (disciplina.motivo_exclusao) notificar(disciplina.motivo_exclusao, 'advertencia');
    else abrirDialogo({ tipo: 'remover-item', matriz, disciplina });
  }

  function sairDoFormulario(formulario: FormularioEmEdicao) {
    if (formulario === 'disciplina') fecharDialogo();
    else consultar();
  }

  function solicitarSaida(formulario: FormularioEmEdicao) {
    if (emEscrita.current || recuperar) return;
    const edicao = formulario === 'matriz' ? formularioMatriz.current : formularioDisciplina.current;
    if (!edicao?.temAlteracoes()) {
      sairDoFormulario(formulario);
      return;
    }
    focoEdicao.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    definirConfirmarSaida(formulario);
  }

  function continuarEditando() {
    definirConfirmarSaida(undefined);
    const foco = focoEdicao.current;
    requestAnimationFrame(() => {
      if (foco?.isConnected && !foco.matches(':disabled')) foco.focus();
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

  async function executar<T>(gravar: () => Promise<T>, aplicar: (resposta: T) => void, mensagem = 'Alteração salva.') {
    if (emEscrita.current || bloquearEscrita) return;
    emEscrita.current = true;
    definirOcupado(true);
    definirErroEscrita('');
    try {
      aplicar(await gravar());
      if (dialogo) fecharDialogo();
      notificar(mensagem);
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

  const bloqueado = recuperar || !!erroLeitura;
  const bloquearEscrita = bloqueado || consulta !== null;
  const desabilitado = ocupado || bloquearEscrita;
  const matriz = tela.tipo === 'detalhe' ? tela.matriz : undefined;
  const carregando = consulta !== null && !temDados(tela);
  const atualizando = consulta !== null && temDados(tela);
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

  const acao = dialogo?.tipo === 'vigencia' ? obterAcaoVigencia(dialogo.matriz)
    : dialogo?.tipo === 'exclusao' ? obterAcaoExclusaoMatriz(dialogo.matriz)
    : dialogo?.tipo === 'remover-item' ? {
    titulo: 'Excluir disciplina da matriz',
    mensagem: dialogo.disciplina.motivo_exclusao ?? `Remover “${dialogo.disciplina.nome}” desta matriz?`,
    botao: dialogo.disciplina.motivo_exclusao ? null : 'Excluir disciplina',
    destrutiva: true,
  } : null;

  if (tela.tipo === 'ofertas') return <TelaOfertas aoVoltar={() => consultar(undefined, true)} />;

  return (
    <section className="coordenacao" data-escrevendo={ocupado || undefined} aria-labelledby="coord-titulo">
      {tela.tipo !== 'lista' && <div>
        <BotaoVoltar rotulo="Voltar às matrizes" desabilitado={ocupado || recuperar}
          aoVoltar={() => solicitarSaida('matriz')}>Voltar</BotaoVoltar>
      </div>}
      <header className="coord-cabecalho">
        <h1 className="titulo-pagina" id="coord-titulo" ref={titulo} tabIndex={-1}>
          {tela.tipo === 'lista' ? 'Matrizes'
            : tela.tipo === 'criacao' ? 'Nova matriz curricular'
            : matriz?.titulo ?? 'Matriz curricular'}
        </h1>
        {tela.tipo === 'lista' && <div className="coord-cabecalho-acoes">
          <Botao variante="secundario" className="coord-ofertas" disabled={ocupado || recuperar} onClick={() => {
            leituraAtiva.current?.abort();
            definirConsulta(null);
            definirErroLeitura('');
            definirErroEscrita('');
            definirNotificacao(undefined);
            definirTela({ tipo: 'ofertas' });
          }}>
            <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor"
              strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M8 2v3M16 2v3" /><rect x="3" y="4" width="18" height="18" rx="2" />
              <path d="M3 10h18M8 15h3M14 15h3" />
            </svg>
            Ofertas de matrícula
          </Botao>
          <Botao className="coord-acao-primaria" disabled={desabilitado || !tela.matrizes || !!erroLeitura} onClick={() => {
            if (!tela.matrizes) return;
            definirConsulta(null);
            definirErroEscrita('');
            definirTela({ tipo: 'criacao', matrizes: tela.matrizes });
          }}>+ Nova matriz</Botao>
        </div>}
        {matriz && <IndicadorSituacaoMatriz status={matriz.status} />}
      </header>

      {!dialogo && aviso}
      {notificacao && <NotificacaoTemporaria key={notificacao.id} mensagem={notificacao.mensagem}
        tipo={notificacao.tipo} duracaoMs={notificacao.tipo === 'advertencia' ? 6000 : undefined} />}
      <EstadoConsultaMatrizes carregando={carregando} atualizando={atualizando}
        erro={erroLeitura} recuperar={recuperar} aoConsultar={() => consultar(idDetalhe, true)} />

      {tela.tipo === 'lista' && tela.matrizes && <ListaMatrizes
        matrizes={tela.matrizes} desabilitado={desabilitado} aoAbrir={consultar}
        bloquearAbertura={ocupado || bloqueado}
        aoPedirVigencia={pedirVigencia}
        aoPedirExclusao={pedirExclusaoMatriz} />}

      {tela.tipo === 'criacao' && <section className="painel-trilha coord-dados-matriz" aria-label="Dados da nova matriz">
        <div className="painel-trilha__conteudo">
          <FormularioMatriz ref={formularioMatriz} ocupado={ocupado} bloqueado={recuperar}
            modelos={{ idCurso, matrizes: tela.matrizes }}
            aoSalvar={dados => void executar(() => salvarMatriz(idCurso, dados), () => consultar(), 'Matriz criada.')} />
        </div>
      </section>}

      {matriz && <>
        <section className="painel-trilha coord-dados-matriz">
          <header className="painel-trilha__cabecalho"><h2>Dados da matriz</h2></header>
          <div className="painel-trilha__conteudo coord-corpo">
            {matriz.acoes.editar && (matriz.status === 'VIGENTE'
              ? <p className="aviso-acesso aviso-acesso--advertencia" role="status">
                <span className="aviso-acesso__icone" aria-hidden="true">!</span>
                <span><strong>Edição bloqueada.</strong> {matriz.acoes.editar}</span>
              </p>
              : <p>{matriz.acoes.editar}</p>)}
            <FormularioMatriz key={`${matriz.id_matriz}:${versaoFormularioMatriz}`} ref={formularioMatriz}
              matriz={matriz} ocupado={ocupado} bloqueado={bloquearEscrita} somenteConsulta={!!matriz.acoes.editar}
              motivoConsulta={matriz.status === 'ARQUIVADA' ? 'A matriz está arquivada.' : matriz.acoes.editar ?? undefined}
              aoSalvar={dados => void executar(() => salvarMatriz(idCurso, dados, matriz.id_matriz), confirmada => {
                mostrarMatriz(confirmada);
                definirVersaoFormularioMatriz(atual => atual + 1);
              })} />
          </div>
        </section>
        <ListaDisciplinas key={matriz.id_matriz} matriz={matriz} desabilitado={desabilitado}
          aoAdicionar={() => abrirDialogo({ tipo: 'disciplina', matriz })}
          aoEditar={disciplina => abrirDialogo({ tipo: 'disciplina', matriz, disciplina })}
          aoExcluir={disciplina => pedirExclusaoDisciplina(matriz, disciplina)} />
      </>}

      {dialogo?.tipo === 'disciplina' && <DialogoTrilha
        titulo={dialogo.disciplina ? 'Editar disciplina' : 'Adicionar disciplina'}
        aoFechar={() => solicitarSaida('disciplina')} ocupado={ocupado}>
        {aviso}
        <FormularioDisciplina ref={formularioDisciplina} disciplina={dialogo.disciplina} disciplinas={dialogo.matriz.disciplinas}
          ocupado={ocupado} aoCancelar={() => solicitarSaida('disciplina')}
          aoSalvar={dados => void executar(
            () => salvarDisciplina(idCurso, dialogo.matriz.id_matriz, dados, dialogo.disciplina?.id_item_matriz),
            mostrarMatriz,
          )} />
      </DialogoTrilha>}

      {acao && <DialogoConfirmacaoMatriz acao={acao} erro={erroEscrita} ocupado={ocupado}
        aoFechar={fecharDialogo} aoConfirmar={confirmar} />}

      {confirmarSaida && <DialogoTrilha titulo="Alterações não salvas" aoFechar={continuarEditando}>
        <div className="coord-confirmacao">
          <p>Existem alterações que ainda não foram salvas. Deseja voltar sem salvar?</p>
          <div className="dialogo-trilha__acoes">
            <Botao variante="secundario" autoFocus onClick={continuarEditando}>Continuar editando</Botao>
            <Botao variante="destrutivo" onClick={() => {
              definirConfirmarSaida(undefined);
              sairDoFormulario(confirmarSaida);
            }}>Voltar sem salvar</Botao>
          </div>
        </div>
      </DialogoTrilha>}
      {(ocupado || carregando || (recuperar && atualizando)) && <CarregamentoSobreposto mensagem={ocupado ? 'Salvando alterações…' : 'Carregando matrizes…'} />}
    </section>
  );
}

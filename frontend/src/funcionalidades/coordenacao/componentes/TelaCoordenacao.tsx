import { useEffect, useRef, useState } from 'react';
import { Botao } from '../../../componentes/Botao';
import { BotaoVoltar } from '../../../componentes/BotaoVoltar';
import { PainelFuncionalidadePendente } from '../../../app/componentes/PainelFuncionalidadePendente';
import { CampoFlutuante } from '../../../componentes/CampoFlutuante';
import { DialogoTrilha } from '../../../componentes/DialogoTrilha';
import { ErroApi } from '../../../infraestrutura/api';
import { AvisoAcesso } from '../../autenticacao/componentes/AvisoAcesso';
import { IconeSituacao } from '../../perfil/componentes/IndicadoresMatrizes';
import {
  alterarSituacao, detalharMatriz, excluirDisciplina, excluirMatriz, listarMatrizes,
  mensagemMatrizes, resultadoIncerto, salvarDisciplina, salvarMatriz,
  type DetalheMatriz, type DisciplinaMatriz, type ResumoMatriz,
} from '../repositorioMatrizes';
import { obterAcaoVigencia } from '../regrasFormularios';
import { FormularioDisciplina, rotuloTipo } from './FormularioDisciplina';
import { FormularioMatriz } from './FormularioMatriz';

const situacoes = {
  RASCUNHO: { nome: 'Rascunho', classe: 'rascunho' },
  VIGENTE: { nome: 'Vigente', classe: 'vigente' },
  ARQUIVADA: { nome: 'Arquivada', classe: 'arquivada' },
} as const;

type Situacao = keyof typeof situacoes;
type Tela =
  | { tipo: 'lista'; matrizes?: ResumoMatriz[] }
  | { tipo: 'criacao' }
  | { tipo: 'ofertas' }
  | { tipo: 'detalhe'; id: number; matriz?: DetalheMatriz };
type Dialogo =
  | { tipo: 'vigencia' | 'exclusao'; matriz: ResumoMatriz }
  | { tipo: 'disciplina'; matriz: DetalheMatriz; disciplina?: DisciplinaMatriz }
  | { tipo: 'remover-item'; matriz: DetalheMatriz; disciplina: DisciplinaMatriz };

function IndicadorSituacao({ status }: { status: Situacao }) {
  return <span className={`coord-status coord-status--${status}`}>{situacoes[status].nome}</span>;
}

function AcoesMatriz({ matriz, desabilitado, aoPedir }: {
  matriz: ResumoMatriz;
  desabilitado: boolean;
  aoPedir: (tipo: 'vigencia' | 'exclusao') => void;
}) {
  return (
    <div className="coord-matriz-acoes">
      {matriz.status === 'RASCUNHO' && <Botao variante="secundario"
        disabled={desabilitado} onClick={() => aoPedir('vigencia')}>Tornar vigente</Botao>}
      <Botao variante="destrutivo" disabled={desabilitado} onClick={() => aoPedir('exclusao')}>
        Excluir
      </Botao>
    </div>
  );
}

function ListaDisciplinas({ matriz, desabilitado, aoAbrir }: {
  matriz: DetalheMatriz;
  desabilitado: boolean;
  aoAbrir: (dialogo: Dialogo) => void;
}) {
  const [busca, definirBusca] = useState('');
  const filtro = busca.trim().toLocaleLowerCase('pt-BR');
  const disciplinas = matriz.disciplinas.filter(item =>
    item.nome.toLocaleLowerCase('pt-BR').includes(filtro) || item.codigo.toLowerCase().includes(filtro));
  const porId = new Map(matriz.disciplinas.map(item => [item.id_item_matriz, item]));
  const editavel = !matriz.acoes.editar;

  return (
    <section className="painel-trilha">
      <header className="painel-trilha__cabecalho"><h2>Disciplinas da matriz</h2></header>
      <div className="painel-trilha__conteudo coord-corpo">
        <p className="coord-disciplinas-total">
          <strong>{matriz.qtd_disciplinas}</strong> {matriz.qtd_disciplinas === 1 ? 'disciplina cadastrada' : 'disciplinas cadastradas'}
        </p>
        <div className="coord-cabecalho coord-busca">
          <CampoFlutuante id="busca-disciplinas" rotulo="Buscar por nome ou código" type="search"
            value={busca} onChange={evento => definirBusca(evento.target.value)} />
          {editavel && <Botao disabled={desabilitado} onClick={() => aoAbrir({ tipo: 'disciplina', matriz })}>
            Adicionar disciplina
          </Botao>}
        </div>
        {disciplinas.length === 0 && <p className="coord-vazio" role="status">
          {filtro ? 'Nenhuma disciplina encontrada.' : 'Nenhuma disciplina cadastrada nesta matriz.'}
        </p>}
        {disciplinas.length > 0 && <ul className="coord-disciplinas">
          {disciplinas.map(item => (
            <li key={item.id_item_matriz} className="coord-disciplina">
              <div>
                <div className="coord-disciplina-titulo">
                  <strong className="coord-disciplina-codigo">{item.codigo}</strong>
                  <h3>{item.nome}</h3>
                  <span className={`coord-disciplina-tipo coord-disciplina-tipo--${item.tipo}`}>
                    {rotuloTipo(item.tipo)}
                  </span>
                </div>
                <p>{item.semestre}º semestre · {item.creditos} créditos · {item.horas} h</p>
                {item.min_creditos > 0 && <p className="coord-credito-minimo">
                  {item.min_creditos} créditos mínimos concluídos
                </p>}
                <details>
                  <summary>Ver detalhes</summary>
                  <p>Pré-requisitos: {item.pre_requisitos.length > 0
                    ? item.pre_requisitos.map(id => porId.get(id)?.nome ?? 'Disciplina indisponível').join(', ')
                    : 'Nenhum'}</p>
                  {item.ementa && <p className="coord-ementa-texto">{item.ementa}</p>}
                </details>
              </div>
              {editavel && <div className="coord-acoes coord-disciplina-acoes">
                <Botao variante="secundario" disabled={desabilitado} aria-label={`Editar ${item.nome}`}
                  onClick={() => aoAbrir({ tipo: 'disciplina', matriz, disciplina: item })}>Editar</Botao>
                <Botao variante="destrutivo" disabled={desabilitado} aria-label={`Excluir ${item.nome}`}
                  onClick={() => aoAbrir({ tipo: 'remover-item', matriz, disciplina: item })}>Excluir</Botao>
              </div>}
            </li>
          ))}
        </ul>}
      </div>
    </section>
  );
}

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
          <Botao className="coord-criar" disabled={desabilitado || carregando || !!erroLeitura} onClick={() => {
            definirConsulta(null);
            definirErroEscrita('');
            definirSucesso('');
            definirTela({ tipo: 'criacao' });
          }}>Criar matriz</Botao>
        </div>}
        {matriz && <IndicadorSituacao status={matriz.status} />}
      </header>

      {!dialogo && aviso}
      <AvisoAcesso mensagem={sucesso} sucesso />
      {(recuperar || erroLeitura) && <div>
        <AvisoAcesso mensagem={erroLeitura} />
        <Botao variante="secundario" onClick={() => consultar(idDetalhe)}>
          {erroLeitura ? 'Tentar novamente' : 'Atualizar dados'}
        </Botao>
      </div>}
      {carregando && <p className="coord-vazio" role="status">Carregando…</p>}

      {tela.tipo === 'lista' && tela.matrizes && <>
        <ul className="coord-legenda" aria-label="Situações das matrizes">
          {Object.values(situacoes).map(({ nome, classe }) => <li key={classe}>
            <span className={`coord-legenda-ponto perfil-indicador--${classe}`} aria-hidden="true" />
            {nome}
          </li>)}
        </ul>
        {tela.matrizes.length === 0 && <p className="coord-vazio">Nenhuma matriz cadastrada.</p>}
        <div className="coord-matrizes">
          {tela.matrizes.map(item => (
            <article className={`coord-cartao perfil-indicador--${situacoes[item.status].classe}`} key={item.id_matriz}>
              <button type="button" className="coord-abrir-matriz" disabled={desabilitado}
                onClick={() => consultar(item.id_matriz)}>
                <span className="coord-cartao-titulo">
                  <IconeSituacao status={item.status} />
                  <strong>{item.titulo}</strong>
                  <IndicadorSituacao status={item.status} />
                </span>
                <small>{item.ano}</small>
                <span className="coord-cartao-contagens">
                  <small>{item.qtd_disciplinas} {item.qtd_disciplinas === 1 ? 'disciplina' : 'disciplinas'}</small>
                  <small>{item.qtd_alunos} {item.qtd_alunos === 1 ? 'aluno vinculado' : 'alunos vinculados'}</small>
                </span>
              </button>
              <AcoesMatriz matriz={item} desabilitado={desabilitado}
                aoPedir={tipo => abrirDialogo({ tipo, matriz: item })} />
            </article>
          ))}
        </div>
      </>}

      {tela.tipo === 'ofertas' && <PainelFuncionalidadePendente />}

      {tela.tipo === 'criacao' && <section className="painel-trilha coord-criacao" aria-label="Dados da nova matriz">
        <div className="painel-trilha__conteudo">
          <p>A matriz será criada em rascunho.</p>
          <FormularioMatriz ocupado={ocupado} bloqueado={recuperar}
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
        <ListaDisciplinas key={matriz.id_matriz} matriz={matriz} desabilitado={desabilitado} aoAbrir={abrirDialogo} />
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

      {acao && <DialogoTrilha titulo={acao.titulo} aoFechar={fecharDialogo} ocupado={ocupado}>
        <div className="coord-confirmacao">
          {'impedimento' in acao && acao.impedimento
            ? <AvisoAcesso mensagem={acao.impedimento} />
            : <p>{acao.mensagem}</p>}
          {acao.botao === 'Arquivar matriz' && <p>Deseja arquivar a matriz e manter os vínculos existentes?</p>}
          {aviso}
          <div className="dialogo-trilha__acoes">
            <Botao variante="secundario" onClick={fecharDialogo} autoFocus disabled={ocupado}>
              {acao.botao ? 'Cancelar' : 'Fechar'}
            </Botao>
            {acao.botao && <Botao variante={acao.destrutiva ? 'destrutivo' : 'primario'}
              className={acao.botao === 'Arquivar matriz' ? 'coord-arquivar' : ''}
              disabled={ocupado} onClick={confirmar}>{ocupado ? 'Aguarde…' : acao.botao}</Botao>}
          </div>
        </div>
      </DialogoTrilha>}
    </section>
  );
}

import { CirculosCarregamento } from '../../../componentes/CirculosCarregamento';
import { useEffect, useImperativeHandle, useMemo, useRef, useState, type Ref } from 'react';
import { Botao } from '../../../componentes/Botao';
import { CampoFlutuante } from '../../../componentes/CampoFlutuante';
import { SeletorOpcoes } from '../../../componentes/SeletorOpcoes';
import { AvisoAcesso } from '../../autenticacao/componentes/AvisoAcesso';
import { obterIdentidadeSessao } from '../../autenticacao/sessao';
import {
  consultarModeloMatriz, mensagemMatrizes,
  type DadosCriacaoMatriz, type DadosMatriz, type MatrizModelo, type ResumoMatriz,
} from '../repositorioMatrizes';
import { situacoesMatriz } from '../../curriculo/situacoesMatriz';
import { completarPreRequisitos, numerosDeFormularioIguais, rotuloTipoDisciplina, type EstadoEdicao } from '../regrasFormularios';
import { INTEIRO_MAXIMO, useValidacaoFormulario } from './useValidacaoFormulario';

interface Propriedades {
  matriz?: DadosMatriz;
  modelos?: { idCurso: number; matrizes: ResumoMatriz[] };
  ocupado: boolean;
  bloqueado: boolean;
  somenteConsulta?: boolean;
  motivoConsulta?: string;
  ref?: Ref<EstadoEdicao>;
  aoSalvar: (dados: DadosCriacaoMatriz) => void;
}

type Origem = { id: number };
type ConsultaModelo = { origem: Origem } & ({ matriz: MatrizModelo } | { erro: string });

const mensagensNumericas = {
  'matriz-ano': 'Ano deve ser um número inteiro',
  'matriz-meta': 'Meta de optativas deve ser um número inteiro',
};

function camposIniciais(matriz?: DadosMatriz) {
  return { titulo: matriz?.titulo ?? '', ano: String(matriz?.ano ?? ''), meta: String(matriz?.qtd_optativas_necessarias ?? 0) };
}

export function FormularioMatriz({ matriz, modelos, ocupado, bloqueado, somenteConsulta, motivoConsulta, ref, aoSalvar }: Propriedades) {
  const formulario = useRef<HTMLFormElement>(null);
  const validacao = useValidacaoFormulario(mensagensNumericas);
  const [confirmados, definirConfirmados] = useState(() => camposIniciais(matriz));
  const [campos, definirCampos] = useState(confirmados);
  const [origem, definirOrigem] = useState<Origem>();
  const [consulta, definirConsulta] = useState<ConsultaModelo>();
  const [escolhidas, definirEscolhidas] = useState<ReadonlySet<number>>(() => new Set());
  const idCurso = modelos?.idCurso;
  const identidade = obterIdentidadeSessao();
  const resultado = consulta?.origem === origem ? consulta : undefined;
  const modelo = resultado && 'matriz' in resultado ? resultado.matriz : undefined;
  const disciplinasPorId = useMemo(
    () => new Map(modelo?.disciplinas.map(item => [item.id_item_matriz, item]) ?? []), [modelo],
  );
  const incluidas = useMemo(
    () => modelo ? completarPreRequisitos(modelo.disciplinas, escolhidas) : null,
    [modelo, escolhidas],
  );
  const erroModelo = resultado && 'erro' in resultado ? resultado.erro : modelo?.motivo_copia
    || (modelo && !incluidas ? 'A matriz de origem possui pré-requisitos inválidos.' : '');
  const totalAutomaticas = incluidas ? incluidas.size - escolhidas.size : 0;
  const carregandoModelo = !!origem && !resultado;
  const modeloImpedido = !!origem && (!incluidas || !!erroModelo);
  const desabilitado = ocupado || bloqueado;
  const criando = !matriz && ocupado;
  const camposAlterados = campos.titulo.trim() !== confirmados.titulo.trim()
    || !numerosDeFormularioIguais(campos.ano, confirmados.ano)
    || !numerosDeFormularioIguais(campos.meta, confirmados.meta);

  function temNumeroInvalido() {
    return Array.from(formulario.current?.querySelectorAll<HTMLInputElement>('input[type=number]') ?? [])
      .some(campo => campo.validity.badInput);
  }

  useImperativeHandle(ref, () => ({
    temAlteracoes: () => camposAlterados || temNumeroInvalido() || !!origem || escolhidas.size > 0,
  }));

  // Uma nova leitura atualiza a referência sem apagar o rascunho em edição.
  useEffect(() => {
    const novos = camposIniciais(matriz);
    if (novos.titulo === confirmados.titulo && novos.ano === confirmados.ano && novos.meta === confirmados.meta) return;
    definirConfirmados(novos);
    if (!camposAlterados && !temNumeroInvalido()) definirCampos(novos);
  }, [matriz, confirmados, camposAlterados]);

  useEffect(() => {
    if (!origem || idCurso === undefined) return;
    const controlador = new AbortController();
    const { signal } = controlador;
    function aplicar(resultado: ConsultaModelo) {
      if (!signal.aborted && identidade === obterIdentidadeSessao()) definirConsulta(resultado);
    }
    consultarModeloMatriz(idCurso, origem.id, signal)
      .then(matriz => aplicar({ origem, matriz }))
      .catch(erro => aplicar({
        origem, erro: mensagemMatrizes(erro, 'Não foi possível consultar a matriz de origem.'),
      }));
    return () => controlador.abort();
  }, [origem, idCurso, identidade]);

  function selecionarOrigem(id: number) {
    definirOrigem(id === 0 ? undefined : { id });
    definirConsulta(undefined);
    definirEscolhidas(new Set());
  }

  function selecionarDisciplina(id: number, marcar: boolean) {
    definirEscolhidas(anteriores => {
      const proximas = new Set(anteriores);
      if (marcar) proximas.add(id);
      else proximas.delete(id);
      return proximas;
    });
  }

  if (somenteConsulta && matriz) {
    return <div className="coord-campos coord-campos-matriz">
      {([
        { id: 'matriz-titulo', rotulo: 'Nome', value: matriz.titulo },
        { id: 'matriz-ano', rotulo: 'Ano', type: 'number', value: matriz.ano },
        { id: 'matriz-meta', rotulo: 'Meta de optativas', type: 'number', value: matriz.qtd_optativas_necessarias },
      ]).map(campo => <div className="coord-campo-protegido" key={campo.id}>
        <CampoFlutuante {...campo} readOnly tabIndex={-1} aria-describedby={`${campo.id}-motivo`} />
        <span id={`${campo.id}-motivo`} className="coord-motivo-protecao" role="tooltip">
          {motivoConsulta || 'Edição indisponível.'}
        </span>
      </div>)}
    </div>;
  }

  return (
    <form ref={formulario} className="coord-form coord-form-matriz" data-criando={criando || undefined}
      inert={criando} aria-busy={ocupado} noValidate onInput={validacao.limpar} onSubmit={evento => {
      evento.preventDefault();
      if (desabilitado || modeloImpedido || !validacao.validar(evento.currentTarget)) return;
      const campos = new FormData(evento.currentTarget);
      aoSalvar({
        titulo: String(campos.get('titulo')).trim(),
        ano: Number(campos.get('ano')),
        qtd_optativas_necessarias: Number(campos.get('meta')),
        ...(modelo && {
          id_matriz_origem: modelo.id_matriz,
          ids_itens_origem: [...escolhidas],
          revisao_curriculo: modelo.revisao_curriculo,
        }),
      });
    }}>
      <fieldset className="coord-campos coord-campos-matriz" disabled={ocupado && !criando}>
        <legend className="somente-leitor">Dados gerais</legend>
        <CampoFlutuante id="matriz-titulo" name="titulo" rotulo="Nome"
          {...validacao.atributos('matriz-titulo')} required
          maxLength={255} value={campos.titulo} readOnly={bloqueado}
          onChange={evento => definirCampos({ ...campos, titulo: evento.target.value })} />
        <CampoFlutuante id="matriz-ano" name="ano" rotulo="Ano" type="number" required
          {...validacao.atributos('matriz-ano')}
          min={1} max={INTEIRO_MAXIMO} value={campos.ano} readOnly={bloqueado}
          onChange={evento => definirCampos({ ...campos, ano: evento.target.value })} />
        <CampoFlutuante id="matriz-meta" name="meta" rotulo="Meta de optativas" type="number" required
          {...validacao.atributos('matriz-meta')}
          min={0} max={INTEIRO_MAXIMO} value={campos.meta} readOnly={bloqueado}
          onChange={evento => definirCampos({ ...campos, meta: evento.target.value })} />
      </fieldset>
      {modelos && <section className="coord-modelo" aria-labelledby="coord-modelo-titulo">
        <h3 id="coord-modelo-titulo">Usar uma matriz como modelo <small>Opcional</small></h3>
        {modelos.matrizes.length > 0 ? <SeletorOpcoes
          id="coord-matriz-origem" variante="modelo" rotulo="Matriz de origem" valor={origem?.id ?? 0}
          placeholder="Começar do zero" aoSelecionar={selecionarOrigem} desabilitado={bloqueado}
          opcoes={[
            { id: 0, nome: 'Começar do zero', detalhe: 'Rascunho vazio' },
            ...modelos.matrizes.map(item => ({
              id: item.id_matriz,
              nome: item.titulo,
              situacao: { codigo: item.status, nome: situacoesMatriz[item.status].nome },
              detalhe: `${item.qtd_disciplinas} ${item.qtd_disciplinas === 1 ? 'disciplina' : 'disciplinas'}`,
            })),
          ]}
        /> : <p>Nenhuma matriz disponível como modelo.</p>}
        {carregandoModelo && <p className="coord-vazio" role="status"><CirculosCarregamento localizado /> Carregando disciplinas…</p>}
        {erroModelo && origem && <>
          <AvisoAcesso mensagem={erroModelo} />
          <Botao variante="secundario" disabled={desabilitado} onClick={() => selecionarOrigem(origem.id)}>
            Consultar novamente
          </Botao>
        </>}
        {modelo && incluidas && !erroModelo && (modelo.disciplinas.length === 0
          ? <p role="status">A matriz de origem não possui disciplinas cadastradas.</p>
          : <>
            <fieldset className="coord-modelo-disciplinas" disabled={bloqueado}>
              <legend className="somente-leitor">Disciplinas a copiar</legend>
              <p>Ao selecionar disciplinas, os pré-requisitos necessários serão incluídos automaticamente.</p>
              <div className="coord-modelo-acoes">
                <strong>Disciplinas a copiar</strong>
                <Botao variante="secundario" onClick={() => definirEscolhidas(
                  escolhidas.size === modelo.disciplinas.length ? new Set() : new Set(modelo.disciplinas.map(item => item.id_item_matriz))
                )}>{escolhidas.size === modelo.disciplinas.length ? 'Desmarcar todas' : 'Selecionar todas'}</Botao>
              </div>
              <div className="coord-modelo-lista">
                {modelo.disciplinas.map(item => {
                  const escolhida = escolhidas.has(item.id_item_matriz);
                  return <label className="coord-requisito coord-copia-item" data-automatica={!escolhida && incluidas.has(item.id_item_matriz) || undefined} key={item.id_item_matriz}>
                    <input type="checkbox" checked={escolhida}
                      onChange={evento => selecionarDisciplina(item.id_item_matriz, evento.target.checked)} />
                    <span className="coord-requisito-texto"><span><strong>{item.codigo}</strong> · {item.nome}</span>
                      {!escolhida && incluidas.has(item.id_item_matriz) && <small className="coord-copia-automatica">Incluída automaticamente</small>}
                    </span>
                    {item.tipo === 'OPTATIVA' && <span className="coord-requisito-tipo">{rotuloTipoDisciplina(item.tipo)}</span>}
                  </label>;
                })}
              </div>
            </fieldset>
            <p className="coord-modelo-contagem" role="status">
              {escolhidas.size} {escolhidas.size === 1 ? 'disciplina escolhida' : 'disciplinas escolhidas'} ·{' '}
              {totalAutomaticas} {totalAutomaticas === 1 ? 'pré-requisito automático' : 'pré-requisitos automáticos'} ·{' '}
              {incluidas.size} no total
            </p>
            <details className="coord-modelo-revisao">
              <summary>Conferir disciplinas que serão incluídas <strong>{incluidas.size}</strong></summary>
              {incluidas.size === 0 ? <p>Nenhuma disciplina selecionada.</p> : <ul>
                {modelo.disciplinas.filter(item => incluidas.has(item.id_item_matriz)).map(item => (
                  <li className="coord-disciplina" key={item.id_item_matriz}>
                    <div>
                      <div className="coord-disciplina-titulo">
                        <strong className="coord-disciplina-codigo">{item.codigo}</strong><h3>{item.nome}</h3>
                      </div>
                      <p>{item.semestre}º semestre</p>
                      {item.min_creditos > 0 && <p className="coord-credito-minimo">{item.min_creditos} créditos mínimos concluídos</p>}
                      <p>Pré-requisitos: {item.pre_requisitos.map(id => disciplinasPorId.get(id)?.nome ?? 'Disciplina indisponível').join(', ') || 'Nenhum'}</p>
                    </div>
                    <div className="coord-revisao-disciplina">
                      {item.tipo === 'OPTATIVA' && <span className="coord-requisito-tipo">{rotuloTipoDisciplina(item.tipo)}</span>}
                      {!escolhidas.has(item.id_item_matriz) && <em>Incluída por pré-requisito</em>}
                    </div>
                  </li>
                ))}
              </ul>}
            </details>
          </>)}
      </section>}
      <AvisoAcesso id="coord-erro-campo" mensagem={validacao.erro} />
      {!bloqueado && <div className="coord-acoes">
        <Botao className="coord-acao-primaria" type="submit" disabled={ocupado || modeloImpedido}>
          {matriz ? 'Salvar alterações' : 'Criar matriz'}
        </Botao>
      </div>}
    </form>
  );
}

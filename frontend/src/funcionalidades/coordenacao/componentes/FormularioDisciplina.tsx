import { CirculosCarregamento } from '../../../componentes/CirculosCarregamento';
import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import { Botao } from '../../../componentes/Botao';
import { CampoFlutuante } from '../../../componentes/CampoFlutuante';
import { SeletorOpcoes } from '../../../componentes/SeletorOpcoes';
import { AvisoAcesso } from '../../autenticacao/componentes/AvisoAcesso';
import {
  consultarCodigo, mensagemMatrizes,
  type DadosDisciplina, type DisciplinaMatriz,
} from '../repositorioMatrizes';
import {
  avaliarCodigo, mesmosRequisitos, numerosDeFormularioIguais, rotuloTipoDisciplina,
  type ConsultaDisciplina, type EstadoEdicao,
} from '../regrasFormularios';
import { INTEIRO_MAXIMO, useValidacaoFormulario } from './useValidacaoFormulario';

const tipos = [
  { id: 1, nome: rotuloTipoDisciplina('OBRIGATORIA') },
  { id: 2, nome: rotuloTipoDisciplina('OPTATIVA') },
];

interface Propriedades {
  disciplina?: DisciplinaMatriz;
  disciplinas: DisciplinaMatriz[];
  ocupado: boolean;
  ref?: Ref<EstadoEdicao>;
  aoCancelar: () => void;
  aoSalvar: (dados: DadosDisciplina) => void;
}

export function FormularioDisciplina({ disciplina, disciplinas, ocupado, ref, aoCancelar, aoSalvar }: Propriedades) {
  const formulario = useRef<HTMLFormElement>(null);
  const validacao = useValidacaoFormulario();
  const [codigo, definirCodigo] = useState(disciplina?.codigo ?? '');
  const [nome, definirNome] = useState(disciplina?.nome ?? '');
  const [ementa, definirEmenta] = useState(disciplina?.ementa ?? '');
  const [semestre, definirSemestre] = useState(String(disciplina?.semestre ?? 1));
  const [tipo, definirTipo] = useState(disciplina?.tipo === 'OPTATIVA' ? 2 : 1);
  const [requisitos, definirRequisitos] = useState(disciplina?.pre_requisitos ?? []);
  const [consulta, definirConsulta] = useState<ConsultaDisciplina>();
  const [revisao, definirRevisao] = useState(0);
  const [confirmacao, definirConfirmacao] = useState<{ revisao: number; id: number | null }>();
  const codigoNormalizado = codigo.replace(/\s/g, '').toUpperCase();
  const consultar = !disciplina && codigoNormalizado.length > 0 && codigoNormalizado.length <= 50;
  const resultado = consultar ? avaliarCodigo(consulta, revisao, confirmacao, disciplinas) : undefined;
  const reaproveitada = resultado?.tipo === 'confirmada' ? resultado.disciplina : undefined;
  const geraisBloqueados = !!reaproveitada || !!disciplina?.campos_gerais_bloqueados;
  const geraisPendentes = !disciplina && resultado?.tipo !== 'nova' && !reaproveitada;

  useImperativeHandle(ref, () => ({
    temAlteracoes() {
      const elementos = formulario.current?.elements;
      const numeros = [
        ['disc-semestre', disciplina?.semestre ?? 1],
        ['disc-creditos', disciplina?.creditos],
        ['disc-horas', disciplina?.horas],
        ['disc-min-creditos', disciplina?.min_creditos ?? 0],
      ] as const;
      return (!disciplina && codigoNormalizado !== '')
        || (!geraisBloqueados && (nome.trim() !== (disciplina?.nome ?? '').trim() || ementa !== (disciplina?.ementa ?? '')))
        || tipo !== (disciplina?.tipo === 'OPTATIVA' ? 2 : 1)
        || !mesmosRequisitos(requisitos, disciplina?.pre_requisitos ?? [])
        || numeros.some(([id, inicial]) => {
          const campo = elementos?.namedItem(id);
          return campo instanceof HTMLInputElement
            && (campo.validity.badInput || !numerosDeFormularioIguais(campo.value, String(inicial ?? '')));
        });
    },
  }));

  useEffect(() => {
    if (!consultar) return;
    const controlador = new AbortController();
    const atraso = window.setTimeout(() => {
      consultarCodigo(codigoNormalizado, controlador.signal).then(
        encontrada => {
          if (!controlador.signal.aborted) definirConsulta({ revisao, disciplina: encontrada });
        },
        erro => {
          if (!controlador.signal.aborted) definirConsulta({
            revisao, erro: mensagemMatrizes(erro, 'Não foi possível consultar o catálogo.'),
          });
        },
      );
    }, 250);
    return () => {
      window.clearTimeout(atraso);
      controlador.abort();
    };
  }, [codigoNormalizado, consultar, revisao]);

  const grupos = new Map<number, DisciplinaMatriz[]>();
  for (const item of disciplinas) {
    if (item.id_item_matriz !== disciplina?.id_item_matriz && item.semestre < Number(semestre)) {
      const grupo = grupos.get(item.semestre) ?? [];
      grupo.push(item);
      grupos.set(item.semestre, grupo);
    }
  }
  const elegiveis = new Set([...grupos.values()].flat().map(item => item.id_item_matriz));
  const invalidos = requisitos.filter(id => !elegiveis.has(id));
  const aguardarCodigo = resultado !== undefined && resultado.tipo !== 'nova' && resultado.tipo !== 'confirmada';

  function decidirReaproveitamento(id: number | null) {
    definirConfirmacao({ revisao, id });
    document.getElementById(id === null ? 'disc-codigo' : 'disc-semestre')?.focus();
  }

  function alternarRequisito(id: number) {
    definirRequisitos(atual => atual.includes(id) ? atual.filter(item => item !== id) : [...atual, id]);
  }

  return (
    <form ref={formulario} className="coord-form coord-form-disciplina" noValidate onInput={validacao.limpar} onSubmit={evento => {
      evento.preventDefault();
      if (ocupado || !validacao.validar(evento.currentTarget) || aguardarCodigo || invalidos.length > 0) return;
      const campos = new FormData(evento.currentTarget);
      aoSalvar({
        ...(!disciplina && { codigo: codigoNormalizado }),
        ...(reaproveitada && { id_disciplina_reaproveitada: reaproveitada.id_disciplina }),
        ...(!geraisBloqueados && nome.trim() !== (disciplina?.nome ?? '') && { nome: nome.trim() }),
        ...(!geraisBloqueados && ementa !== (disciplina?.ementa ?? '') && { ementa }),
        semestre: Number(semestre),
        tipo: tipo === 2 ? 'OPTATIVA' : 'OBRIGATORIA',
        creditos: Number(campos.get('creditos')),
        horas: Number(campos.get('horas')),
        min_creditos: Number(campos.get('min_creditos')),
        pre_requisitos: requisitos,
      });
    }}>
      <fieldset className="coord-campos" disabled={ocupado}>
        <CampoFlutuante id="disc-codigo" rotulo="Código" required maxLength={50}
          {...validacao.atributos('disc-codigo')}
          value={codigo} readOnly={!!disciplina} autoFocus={!disciplina}
          onChange={evento => {
            definirCodigo(evento.target.value.replace(/\s/g, '').toUpperCase());
            definirRevisao(atual => atual + 1);
          }} />
        <CampoFlutuante id="disc-nome" rotulo="Nome" required maxLength={255}
          {...validacao.atributos('disc-nome')}
          value={reaproveitada?.nome ?? nome} readOnly={geraisBloqueados || geraisPendentes}
          onChange={evento => definirNome(evento.target.value)} />
        {resultado?.tipo === 'consultando' && <small className="coord-largura" role="status"><CirculosCarregamento localizado /> Consultando o catálogo…</small>}
        {resultado?.tipo === 'confirmar' && <section className="coord-largura coord-reaproveitar"
          aria-labelledby="coord-reaproveitar" aria-describedby="coord-disc-encontrada">
          <h3 id="coord-reaproveitar">Reaproveitar disciplina?</h3>
          <p id="coord-disc-encontrada" role="status">
            Encontramos <strong>{resultado.disciplina.codigo} · {resultado.disciplina.nome}</strong> no catálogo do curso.
          </p>
          <div className="coord-acoes">
            <Botao variante="secundario" onClick={() => decidirReaproveitamento(null)}>Cancelar reaproveitamento</Botao>
            <Botao onClick={() => decidirReaproveitamento(resultado.disciplina.id_disciplina)}>Reaproveitar disciplina</Botao>
          </div>
        </section>}
        {reaproveitada && <div className="coord-largura">
          <AvisoAcesso sucesso mensagem="Nome e ementa serão reaproveitados do catálogo." />
        </div>}
        {resultado?.tipo === 'duplicada' && <div className="coord-largura">
          <AvisoAcesso mensagem="Essa disciplina já faz parte da matriz." />
        </div>}
        {resultado?.tipo === 'cancelada' && <div className="coord-largura">
          <AvisoAcesso mensagem="Reaproveitamento cancelado. Informe outro código ou revise a decisão." />
          <Botao variante="texto" onClick={() => definirConfirmacao(undefined)}>Revisar reaproveitamento</Botao>
        </div>}
        {disciplina?.campos_gerais_bloqueados && <small className="coord-largura">
          Nome e ementa estão protegidos pelos outros vínculos desta disciplina.
        </small>}
        {resultado?.tipo === 'erro' && <div className="coord-largura">
          <AvisoAcesso mensagem={resultado.mensagem} />
          <Botao variante="texto" onClick={() => {
            definirRevisao(atual => atual + 1);
          }}>Tentar novamente</Botao>
        </div>}
        <label className="coord-ementa coord-largura">
          Ementa (opcional)
          <textarea rows={3} readOnly={geraisBloqueados || geraisPendentes}
            value={reaproveitada ? reaproveitada.ementa ?? '' : ementa}
            onChange={evento => definirEmenta(evento.target.value)} />
        </label>
        <CampoFlutuante id="disc-semestre" rotulo="Semestre" type="number" min={1} max={INTEIRO_MAXIMO}
          {...validacao.atributos('disc-semestre')}
          required value={semestre} onChange={evento => definirSemestre(evento.target.value)} />
        <SeletorOpcoes id="disc-tipo" rotulo="Tipo" opcoes={tipos} valor={tipo}
          aoSelecionar={definirTipo} placeholder="Selecione o tipo" desabilitado={ocupado} />
        <CampoFlutuante id="disc-creditos" name="creditos" rotulo="Créditos" type="number"
          {...validacao.atributos('disc-creditos')}
          min={0} max={INTEIRO_MAXIMO} required defaultValue={disciplina?.creditos} />
        <CampoFlutuante id="disc-horas" name="horas" rotulo="Carga horária" type="number"
          {...validacao.atributos('disc-horas')}
          min={0} max={INTEIRO_MAXIMO} required defaultValue={disciplina?.horas} />
        <CampoFlutuante id="disc-min-creditos" name="min_creditos" rotulo="Créditos mínimos concluídos"
          {...validacao.atributos('disc-min-creditos')}
          type="number" min={0} max={INTEIRO_MAXIMO} required defaultValue={disciplina?.min_creditos ?? 0} />
      </fieldset>
      <AvisoAcesso id="coord-erro-campo" mensagem={validacao.erro} />

      <fieldset className="coord-requisitos" disabled={ocupado}>
        <legend className="somente-leitor">Pré-requisitos</legend>
        <div className="coord-cabecalho">
          <div>
            <h3>Pré-requisitos</h3>
            <p>Selecione disciplinas dos semestres anteriores.</p>
          </div>
          <small className="coord-status coord-status--VIGENTE" role="status">{requisitos.length} selecionados</small>
        </div>
        {invalidos.length > 0 && <div className="coord-requisitos-invalidos">
          <AvisoAcesso mensagem="Remova os pré-requisitos incompatíveis com o semestre informado." />
          {invalidos.map(id => (
            <Botao key={id} variante="secundario" onClick={() => alternarRequisito(id)}>
              Remover {disciplinas.find(item => item.id_item_matriz === id)?.nome ?? 'pré-requisito indisponível'}
            </Botao>
          ))}
        </div>}
        {grupos.size === 0 && <p className="coord-vazio">Nenhuma disciplina elegível como pré-requisito.</p>}
        {grupos.size > 0 && <div className="coord-requisitos-lista">
          {[...grupos].sort(([a], [b]) => a - b).map(([periodo, itens]) => (
            <div className="coord-requisitos-grupo" key={periodo}>
              <h4>{periodo}º semestre</h4>
              <div className="coord-requisitos-grade">
                {itens.map(item => (
                  <label key={item.id_item_matriz} className="coord-requisito">
                    <span className="coord-requisito-texto">
                      <strong>{item.codigo}</strong>
                      <span>{item.nome}</span>
                      <small className="coord-requisito-tipo">{rotuloTipoDisciplina(item.tipo)}</small>
                    </span>
                    <input type="checkbox" checked={requisitos.includes(item.id_item_matriz)}
                      onChange={() => alternarRequisito(item.id_item_matriz)} />
                  </label>
                ))}
              </div>
            </div>
          ))}
        </div>}
      </fieldset>
      <div className="coord-acoes">
        <Botao variante="secundario" disabled={ocupado} onClick={aoCancelar}>Cancelar</Botao>
        <Botao type="submit" disabled={ocupado || aguardarCodigo || invalidos.length > 0}>
          Salvar disciplina
        </Botao>
      </div>
    </form>
  );
}

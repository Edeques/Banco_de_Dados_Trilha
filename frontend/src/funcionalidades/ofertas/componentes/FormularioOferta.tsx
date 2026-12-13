import { useEffect, useMemo, useState } from 'react';
import { Botao } from '../../../componentes/Botao';
import { BotaoVoltar } from '../../../componentes/BotaoVoltar';
import { CampoFlutuante } from '../../../componentes/CampoFlutuante';
import { DialogoTrilha } from '../../../componentes/DialogoTrilha';
import { NotificacaoTemporaria } from '../../../componentes/NotificacaoTemporaria';
import {
  aplicarMascaraDataCivil, criarEncontrosUece, dataCivilParaIso,
  DIAS, HORARIOS_UECE, isoParaDataCivil, obterHorarioUece, validarDadosOferta,
  type HorarioUece, type TurnoHorario,
} from '../regrasOfertas';
import type { CatalogoOferta, DadosEncontro, DadosOferta, OfertaCoordenacao } from '../tipos';

interface Props {
  catalogo: CatalogoOferta;
  oferta?: OfertaCoordenacao;
  ocupado: boolean;
  bloqueado: boolean;
  erro: string;
  aoSalvar: (dados: DadosOferta) => void;
  aoVoltar: () => void;
}

interface AgendaEncontro {
  turno: TurnoHorario;
  dias: number[];
  periodos: HorarioUece['codigo'][];
}

interface GrupoEncontro {
  chave: string;
  rotulo: string;
  registros: { indice: number; dia: number }[];
}

const AGENDA_INICIAL: AgendaEncontro = { turno: 'manha', dias: [], periodos: [] };

const TURNOS_DISPONIVEIS: { id: number; valor: TurnoHorario; nome: string; faixa: string }[] = [
  { id: 1, valor: 'manha', nome: 'Manhã', faixa: '07:30–12:50' },
  { id: 2, valor: 'tarde', nome: 'Tarde', faixa: '13:20–17:50' },
  { id: 3, valor: 'noite', nome: 'Noite', faixa: '18:30–22:00' },
];

function agruparEncontros(encontros: DadosEncontro[]): GrupoEncontro[] {
  const grupos = new Map<string, GrupoEncontro>();
  encontros.forEach((encontro, indice) => {
    const identificado = obterHorarioUece(encontro);
    const chave = `${identificado?.turno ?? 'personalizado'}:${identificado?.horario.codigo ?? ''}:${encontro.horario_inicio}:${encontro.horario_fim}`;
    const grupo = grupos.get(chave) ?? {
      chave,
      rotulo: identificado
        ? `${identificado.turno === 'manha' ? 'Manhã' : identificado.turno === 'tarde' ? 'Tarde' : 'Noite'} · ${identificado.horario.codigo} · ${encontro.horario_inicio}–${encontro.horario_fim}`
        : `Horário existente · ${encontro.horario_inicio}–${encontro.horario_fim}`,
      registros: [],
    };
    grupo.registros.push({ indice, dia: encontro.dia_semana });
    grupos.set(chave, grupo);
  });
  return [...grupos.values()];
}

export function FormularioOferta({ catalogo, oferta, ocupado, bloqueado, erro, aoSalvar, aoVoltar }: Props) {
  const [dados, definirDados] = useState<Omit<DadosOferta, 'data_publicacao' | 'data_encerramento'>>(() => ({
    semestre_letivo: oferta?.semestre_letivo ?? '',
    disciplinas: oferta?.disciplinas.map(i => ({
      id_disciplina: i.id_disciplina,
      encontros: i.encontros.map(({ dia_semana, horario_inicio, horario_fim }) => ({ dia_semana, horario_inicio, horario_fim })),
    })) ?? [],
    ...(oferta ? { revisao: oferta.revisao } : {}),
  }));
  const [inicioTexto, definirInicioTexto] = useState(() => isoParaDataCivil(oferta?.dia_publicacao ?? null));
  const [fimTexto, definirFimTexto] = useState(() => isoParaDataCivil(oferta?.dia_encerramento ?? null));
  const [agenda, definirAgenda] = useState<Record<number, AgendaEncontro>>({});
  const [editoresAbertos, definirEditoresAbertos] = useState<number[]>([]);
  const [busca, definirBusca] = useState('');
  const [aviso, definirAviso] = useState<{ id: number; mensagem: string } | null>(null);
  const [confirmarSaida, definirConfirmarSaida] = useState(false);
  const publicada = oferta?.status === 'PUBLICADA';
  const situacao = publicada ? 'PUBLICADA' : oferta?.status === 'AGENDADA' ? 'AGENDADA' : 'RASCUNHO';
  const desabilitado = ocupado || bloqueado;
  const [inicial] = useState(() => JSON.stringify({ dados, inicioTexto, fimTexto }));
  const selecionadas = useMemo(() => new Set(dados.disciplinas.map(i => i.id_disciplina)), [dados.disciplinas]);
  const porId = useMemo(() => new Map(catalogo.disciplinas.map(d => [d.id_disciplina, d])), [catalogo]);
  const normalizar = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
  const visiveis = catalogo.disciplinas.filter(d => normalizar(`${d.codigo} ${d.nome}`).includes(normalizar(busca.trim())));
  const modificada = JSON.stringify({ dados, inicioTexto, fimTexto }) !== inicial;

  useEffect(() => {
    if (erro) definirAviso(anterior => ({ id: (anterior?.id ?? 0) + 1, mensagem: erro }));
  }, [erro]);

  function avisar(mensagem: string) {
    definirAviso(anterior => ({ id: (anterior?.id ?? 0) + 1, mensagem }));
  }

  function alternar(id: number) {
    definirDados(anterior => ({ ...anterior, disciplinas: anterior.disciplinas.some(i => i.id_disciplina === id)
      ? anterior.disciplinas.filter(i => i.id_disciplina !== id) : [...anterior.disciplinas, { id_disciplina: id, encontros: [] }] }));
    definirEditoresAbertos(anterior => anterior.filter(item => item !== id));
  }

  function alterarEncontros(id: number, alterar: (e: DadosEncontro[]) => DadosEncontro[]) {
    definirDados(anterior => ({ ...anterior, disciplinas: anterior.disciplinas.map(i => i.id_disciplina === id ? { ...i, encontros: alterar(i.encontros) } : i) }));
  }

  function obterAgenda(id: number): AgendaEncontro {
    return agenda[id] ?? AGENDA_INICIAL;
  }

  function alterarAgenda(id: number, alterar: (atual: AgendaEncontro) => AgendaEncontro) {
    definirAgenda(anterior => ({ ...anterior, [id]: alterar(anterior[id] ?? AGENDA_INICIAL) }));
  }

  function alternarEditorAgenda(id: number) {
    definirEditoresAbertos(anterior => anterior.includes(id)
      ? anterior.filter(item => item !== id)
      : [...anterior, id]);
  }

  function adicionarHorarios(id: number) {
    const atual = obterAgenda(id);
    if (!atual.dias.length || !atual.periodos.length) {
      avisar('Selecione pelo menos um dia da semana e um horário.');
      return;
    }
    const horarios = HORARIOS_UECE[atual.turno].filter(h => atual.periodos.includes(h.codigo));
    const novos = criarEncontrosUece(atual.dias, horarios);
    const existentes = dados.disciplinas.find(item => item.id_disciplina === id)?.encontros ?? [];
    const chaves = new Set(existentes.map(e => `${e.dia_semana}:${e.horario_inicio}:${e.horario_fim}`));
    const unicos = novos.filter(e => {
      const chave = `${e.dia_semana}:${e.horario_inicio}:${e.horario_fim}`;
      if (chaves.has(chave)) return false;
      chaves.add(chave);
      return true;
    });
    if (!unicos.length) {
      avisar('Os dias e horários selecionados já estão cadastrados.');
      return;
    }
    alterarEncontros(id, anteriores => [...anteriores, ...unicos]);
    alterarAgenda(id, valor => ({ ...valor, dias: [], periodos: [] }));
    definirEditoresAbertos(anterior => anterior.filter(item => item !== id));
  }

  function removerEncontro(id: number, indice: number) {
    alterarEncontros(id, existentes => existentes.filter((_, i) => i !== indice));
  }

  function sair() {
    if (ocupado) return;
    if (modificada) definirConfirmarSaida(true);
    else aoVoltar();
  }

  function salvar(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (desabilitado) return;
    const inicio = dataCivilParaIso(inicioTexto);
    const fim = dataCivilParaIso(fimTexto);
    if (inicioTexto && !inicio) {
      avisar('Informe uma data de início válida no formato DD/MM/AAAA.');
      return;
    }
    if (fimTexto && !fim) {
      avisar('Informe uma data de encerramento válida no formato DD/MM/AAAA.');
      return;
    }
    const dadosSalvar = { ...dados, data_encerramento: fim, ...(!publicada ? { data_publicacao: inicio } : {}) };
    const falha = validarDadosOferta(dadosSalvar, situacao);
    if (falha) {
      avisar(falha);
      return;
    }
    aoSalvar(dadosSalvar);
  }

  return <>
    {aviso && <NotificacaoTemporaria key={aviso.id} mensagem={aviso.mensagem} tipo="advertencia" />}
    <form className="oferta-formulario" noValidate onSubmit={salvar}>
      <div className="oferta-formulario__voltar">
        <BotaoVoltar rotulo="Voltar às ofertas" desabilitado={ocupado} aoVoltar={sair}>Voltar</BotaoVoltar>
      </div>
      <section className="oferta-painel oferta-painel--geral">
        <h2>{oferta ? `Editar oferta ${oferta.semestre_letivo}` : 'Nova oferta'}</h2>
        <div className="oferta-campos">
          <CampoFlutuante id="oferta-semestre" rotulo="Semestre letivo" value={dados.semestre_letivo} required pattern="[0-9]{4}\.[12]" maxLength={6}
            disabled={desabilitado || publicada} aria-invalid={!/^\d{4}\.[12]$/.test(dados.semestre_letivo) && !!dados.semestre_letivo}
            onChange={e => definirDados(a => ({ ...a, semestre_letivo: e.target.value }))} />
          <CampoFlutuante id="oferta-inicio" rotulo="Data de início" value={inicioTexto} disabled={desabilitado || publicada}
            inputMode="numeric" autoComplete="off" maxLength={10} aria-invalid={!!inicioTexto && !dataCivilParaIso(inicioTexto)}
            onChange={e => definirInicioTexto(aplicarMascaraDataCivil(e.target.value))} />
          <CampoFlutuante id="oferta-encerramento" rotulo="Data de encerramento" value={fimTexto} disabled={desabilitado}
            inputMode="numeric" autoComplete="off" maxLength={10} aria-invalid={!!fimTexto && !dataCivilParaIso(fimTexto)}
            onChange={e => definirFimTexto(aplicarMascaraDataCivil(e.target.value))} />
        </div>
      </section>

      <div className="oferta-editor-grade">
        <section className="oferta-painel oferta-painel--catalogo">
          <h2>Disciplinas de matrizes vigentes</h2>
          <CampoFlutuante id="oferta-busca" rotulo="Buscar por código ou nome" value={busca} disabled={desabilitado} onChange={e => definirBusca(e.target.value)} />
          <p className="oferta-ajuda">Somente disciplinas vinculadas a matrizes vigentes do curso podem ser ofertadas.</p>
          <div className="oferta-catalogo" aria-label="Disciplinas vinculadas às matrizes vigentes">
            {visiveis.map(d => <label className="oferta-escolha" key={d.id_disciplina} data-selecionada={selecionadas.has(d.id_disciplina)}>
              <input type="checkbox" checked={selecionadas.has(d.id_disciplina)} disabled={desabilitado} onChange={() => alternar(d.id_disciplina)} />
              <span className="oferta-escolha__conteudo">
                <small className="oferta-escolha__codigo">{d.codigo}</small>
                <strong>{d.nome}</strong>
                <span className="oferta-escolha__matrizes" aria-label="Matrizes vigentes e tipo curricular">
                  {d.matrizes_vigentes.map(matriz => <span className="oferta-matriz-vinculo" key={matriz.id_matriz}>
                    <strong className="oferta-matriz-chip">{matriz.titulo}</strong>
                    <small className="oferta-tipo-chip" data-tipo={matriz.tipo}>
                      {matriz.tipo === 'OPTATIVA' ? 'Optativa' : 'Obrigatória'}
                    </small>
                  </span>)}
                </span>
              </span>
            </label>)}
            {!visiveis.length && <p className="oferta-ajuda">Nenhuma disciplina vinculada a matriz vigente foi encontrada.</p>}
          </div>
        </section>

        <section className="oferta-painel oferta-painel--itens">
          <h2>Disciplinas e horários <small>({dados.disciplinas.length})</small></h2>
          {!dados.disciplinas.length && <p className="oferta-ajuda">Selecione disciplinas para configurar os encontros da oferta.</p>}
          <div className="oferta-itens-editor">
            {dados.disciplinas.map(item => {
              const disciplina = porId.get(item.id_disciplina);
              const configuracao = obterAgenda(item.id_disciplina);
              const horariosDisponiveis = HORARIOS_UECE[configuracao.turno];
              const grupos = agruparEncontros(item.encontros);
              const editorAberto = editoresAbertos.includes(item.id_disciplina);
              const agendaId = `oferta-agenda-${item.id_disciplina}`;
              return <article className="oferta-item-editor" key={item.id_disciplina}>
                <header>
                  <div><small>{disciplina?.codigo ?? `Disciplina ${item.id_disciplina}`}</small><strong>{disciplina?.nome ?? `Disciplina ${item.id_disciplina}`}</strong></div>
                  <Botao variante="texto" disabled={desabilitado} onClick={() => alternar(item.id_disciplina)}>Remover</Botao>
                </header>
                <div className="oferta-encontros-salvos">
                  <strong>Horários cadastrados ({item.encontros.length})</strong>
                  {!grupos.length && <small className="oferta-ajuda">Nenhum horário cadastrado.</small>}
                  {grupos.map(grupo => <div className="oferta-encontro-grupo" key={grupo.chave}>
                    <header><span>{grupo.rotulo}</span>
                      <Botao variante="texto" disabled={desabilitado} onClick={() => {
                        const indices = new Set(grupo.registros.map(r => r.indice));
                        alterarEncontros(item.id_disciplina, es => es.filter((_, indice) => !indices.has(indice)));
                      }}>Remover</Botao>
                    </header>
                    <div className="oferta-dias-cadastrados">
                      {grupo.registros.map(registro => <span key={registro.indice}>
                        {DIAS[registro.dia - 1] ?? 'Dia inválido'}
                        <button type="button" disabled={desabilitado} aria-label={`Remover ${DIAS[registro.dia - 1] ?? 'dia'} deste horário`}
                          onClick={() => removerEncontro(item.id_disciplina, registro.indice)}>×</button>
                      </span>)}
                    </div>
                  </div>)}
                </div>
                <Botao variante="secundario" className="oferta-adicionar-horario" disabled={desabilitado}
                  aria-expanded={editorAberto} aria-controls={agendaId}
                  onClick={() => alternarEditorAgenda(item.id_disciplina)}>
                  {editorAberto ? 'Fechar opções de horário' : '+ Adicionar horário'}
                </Botao>
                {editorAberto && <section id={agendaId} className="oferta-agenda-editor" aria-label={`Adicionar horário para ${disciplina?.nome ?? 'disciplina'}`}>
                  <header className="oferta-agenda-editor__cabecalho">
                    <strong>Adicionar horário</strong>
                    <span>{item.encontros.length} encontro(s) salvo(s)</span>
                  </header>
                  <div className="oferta-selecao-agenda">
                    <span className="oferta-selecao-agenda__rotulo">Turno</span>
                    <div className="oferta-opcoes-turno" role="group" aria-label="Turno do encontro">
                      {TURNOS_DISPONIVEIS.map(turno => <Botao key={turno.valor} type="button"
                        variante="secundario" className="oferta-opcao-turno"
                        data-selecionado={configuracao.turno === turno.valor || undefined}
                        aria-pressed={configuracao.turno === turno.valor} disabled={desabilitado}
                        onClick={() => alterarAgenda(item.id_disciplina, atual => ({ ...atual, turno: turno.valor, periodos: [] }))}>
                        <span>{turno.nome}</span><small>{turno.faixa}</small>
                      </Botao>)}
                    </div>
                  </div>
                  <div className="oferta-selecao-agenda">
                    <span className="oferta-selecao-agenda__rotulo">Dias da semana</span>
                    <div className="oferta-opcoes-agenda" role="group" aria-label="Dias da semana do encontro">
                      {DIAS.map((dia, indice) => {
                        const selecionado = configuracao.dias.includes(indice + 1);
                        return <button key={dia} type="button" className="oferta-opcao-agenda"
                          aria-pressed={selecionado} data-selecionado={selecionado || undefined} disabled={desabilitado}
                          onClick={() => alterarAgenda(item.id_disciplina, atual => ({
                            ...atual,
                            dias: selecionado ? atual.dias.filter(d => d !== indice + 1) : [...new Set([...atual.dias, indice + 1])],
                          }))}>{dia.slice(0, 3)}</button>;
                      })}
                    </div>
                  </div>
                  <div className="oferta-selecao-agenda">
                    <span className="oferta-selecao-agenda__rotulo">Horários do turno</span>
                    <div className="oferta-opcoes-horario" role="group" aria-label="Blocos de horário">
                      {horariosDisponiveis.map(horario => {
                        const selecionado = configuracao.periodos.includes(horario.codigo);
                        return <button key={horario.codigo} type="button" className="oferta-opcao-horario"
                          aria-pressed={selecionado} data-selecionado={selecionado || undefined} disabled={desabilitado}
                          onClick={() => alterarAgenda(item.id_disciplina, atual => ({
                            ...atual,
                            periodos: selecionado ? atual.periodos.filter(p => p !== horario.codigo) : [...new Set([...atual.periodos, horario.codigo])],
                          }))}>
                          <strong>{horario.codigo}</strong><small>{horario.inicio}–{horario.fim}</small>
                        </button>;
                      })}
                    </div>
                  </div>
                  <div className="oferta-agenda-editor__acoes">
                    <Botao variante="texto" disabled={desabilitado} onClick={() => alternarEditorAgenda(item.id_disciplina)}>Fechar</Botao>
                    <Botao variante="primario" disabled={desabilitado || !configuracao.dias.length || !configuracao.periodos.length}
                      onClick={() => adicionarHorarios(item.id_disciplina)}>Adicionar horário</Botao>
                  </div>
                </section>}
              </article>;
            })}
          </div>
        </section>
      </div>
      <div className="oferta-acoes oferta-acoes--fixas">
        <Botao type="submit" disabled={desabilitado}>{situacao === 'RASCUNHO' ? 'Salvar rascunho' : 'Salvar alterações'}</Botao>
      </div>
    </form>

    {confirmarSaida && <DialogoTrilha titulo="Descartar alterações?" aoFechar={() => definirConfirmarSaida(false)}>
      <p>As alterações ainda não foram salvas.</p>
      <div className="oferta-acoes">
        <Botao variante="secundario" onClick={() => definirConfirmarSaida(false)}>Continuar editando</Botao>
        <Botao variante="destrutivo" onClick={aoVoltar}>Descartar</Botao>
      </div>
    </DialogoTrilha>}
  </>;
}

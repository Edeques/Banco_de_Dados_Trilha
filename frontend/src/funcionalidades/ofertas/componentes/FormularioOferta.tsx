import { useMemo, useState } from 'react';
import { Botao } from '../../../componentes/Botao';
import { CampoFlutuante } from '../../../componentes/CampoFlutuante';
import { SeletorOpcoes } from '../../../componentes/SeletorOpcoes';
import { DialogoTrilha } from '../../../componentes/DialogoTrilha';
import { DIAS, validarDadosOferta } from '../regrasOfertas';
import type { CatalogoOferta, DadosEncontro, DadosOferta, OfertaCoordenacao } from '../tipos';

interface Props {
  catalogo: CatalogoOferta;
  oferta?: OfertaCoordenacao;
  ocupado: boolean;
  bloqueado: boolean;
  erro: string;
  aoSalvar: (dados: DadosOferta) => void;
  aoCancelar: () => void;
}

export function FormularioOferta({ catalogo, oferta, ocupado, bloqueado, erro, aoSalvar, aoCancelar }: Props) {
  const [dados, definirDados] = useState<DadosOferta>(() => ({
    semestre_letivo: oferta?.semestre_letivo ?? '',
    data_encerramento: oferta?.dia_encerramento ?? null,
    disciplinas: oferta?.disciplinas.map(i => ({ id_disciplina: i.id_disciplina, encontros: i.encontros.map(({ dia_semana, horario_inicio, horario_fim }) => ({ dia_semana, horario_inicio, horario_fim })) })) ?? [],
    ...(oferta ? { revisao: oferta.revisao } : {}),
  }));
  const [inicial] = useState(() => JSON.stringify(dados));
  const [matriz, definirMatriz] = useState(0);
  const [busca, definirBusca] = useState('');
  const [erroLocal, definirErroLocal] = useState('');
  const [confirmarSaida, definirConfirmarSaida] = useState(false);
  const publicada = oferta?.status === 'PUBLICADA';
  const selecionadas = useMemo(() => new Set(dados.disciplinas.map(i => i.id_disciplina)), [dados.disciplinas]);
  const porId = useMemo(() => new Map(catalogo.disciplinas.map(d => [d.id_disciplina, d])), [catalogo]);
  const normalizar = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
  const visiveis = catalogo.disciplinas.filter(d => (!matriz || d.ids_matrizes.includes(matriz)) && normalizar(`${d.codigo} ${d.nome}`).includes(normalizar(busca.trim())));
  const desabilitado = ocupado || bloqueado;

  function alternar(id: number) {
    definirErroLocal('');
    definirDados(anterior => ({ ...anterior, disciplinas: anterior.disciplinas.some(i => i.id_disciplina === id)
      ? anterior.disciplinas.filter(i => i.id_disciplina !== id) : [...anterior.disciplinas, { id_disciplina: id, encontros: [] }] }));
  }
  function alterarEncontros(id: number, alterar: (e: DadosEncontro[]) => DadosEncontro[]) {
    definirErroLocal('');
    definirDados(anterior => ({ ...anterior, disciplinas: anterior.disciplinas.map(i => i.id_disciplina === id ? { ...i, encontros: alterar(i.encontros) } : i) }));
  }
  function sair() {
    if (ocupado) return;
    if (JSON.stringify(dados) !== inicial) definirConfirmarSaida(true);
    else aoCancelar();
  }

  return <>
    <form className="oferta-formulario" onSubmit={e => {
      e.preventDefault();
      if (desabilitado) return;
      const falha = validarDadosOferta(dados, publicada);
      definirErroLocal(falha);
      if (!falha) aoSalvar(dados);
    }}>
      <section className="oferta-painel">
        <h2>{oferta ? `Editar oferta ${oferta.semestre_letivo}` : 'Nova oferta'}</h2>
        <div className="oferta-campos">
          <CampoFlutuante id="oferta-semestre" rotulo="Semestre letivo" value={dados.semestre_letivo} required pattern="[0-9]{4}\.[12]" maxLength={6}
            disabled={desabilitado || publicada} onChange={e => definirDados(a => ({ ...a, semestre_letivo: e.target.value }))} />
          <label className="oferta-campo">Data de encerramento<input type="date" value={dados.data_encerramento ?? ''} required={publicada} disabled={desabilitado}
            onChange={e => definirDados(a => ({ ...a, data_encerramento: e.target.value || null }))} /></label>
        </div>
        <p className="oferta-ajuda">A oferta atende a todo o curso. O prazo inclui o dia final informado (horário de Fortaleza).</p>
      </section>
      <div className="oferta-editor-grade">
        <section className="oferta-painel">
          <h2>Disciplinas do curso</h2>
          <SeletorOpcoes id="oferta-matriz-filtro" rotulo="Filtrar por matriz" valor={matriz} placeholder="Todas as matrizes" desabilitado={desabilitado}
            opcoes={[{ id: 0, nome: 'Todas as matrizes' }, ...catalogo.matrizes.map(m => ({ id: m.id_matriz, nome: m.titulo, detalhe: `${m.ano} · ${m.status}` }))]} aoSelecionar={definirMatriz} />
          <CampoFlutuante id="oferta-busca" rotulo="Buscar por código ou nome" value={busca} disabled={desabilitado} onChange={e => definirBusca(e.target.value)} />
          <p className="oferta-ajuda">A matriz é apenas um filtro. A escolha é mantida ao trocar de matriz.</p>
          <div className="oferta-catalogo" aria-label="Disciplinas do catálogo">
            {visiveis.map(d => <label className="oferta-escolha" key={d.id_disciplina} data-selecionada={selecionadas.has(d.id_disciplina)}>
              <input type="checkbox" checked={selecionadas.has(d.id_disciplina)} disabled={desabilitado} onChange={() => alternar(d.id_disciplina)} />
              <span><small>{d.codigo}</small><strong>{d.nome}</strong></span>
            </label>)}
            {!visiveis.length && <p>Nenhuma disciplina encontrada.</p>}
          </div>
        </section>
        <section className="oferta-painel">
          <h2>Disciplinas e encontros <small>({dados.disciplinas.length})</small></h2>
          {!dados.disciplinas.length && <p className="oferta-ajuda">Selecione disciplinas para cadastrar seus dias e horários.</p>}
          <div className="oferta-itens-editor">
            {dados.disciplinas.map(i => <article className="oferta-item-editor" key={i.id_disciplina}>
              <header><div><small>{porId.get(i.id_disciplina)?.codigo}</small><strong>{porId.get(i.id_disciplina)?.nome ?? `Disciplina ${i.id_disciplina}`}</strong></div>
                <Botao variante="texto" disabled={desabilitado} onClick={() => alternar(i.id_disciplina)}>Remover</Botao></header>
              {i.encontros.map((encontro, indice) => <div className="oferta-encontro-editor" key={indice}>
                <label className="oferta-campo">Dia<select value={encontro.dia_semana} disabled={desabilitado} onChange={e => alterarEncontros(i.id_disciplina, es => es.map((v, n) => n === indice ? { ...v, dia_semana: Number(e.target.value) } : v))}>
                  {DIAS.map((dia, n) => <option key={dia} value={n + 1}>{dia}</option>)}
                </select></label>
                {(['horario_inicio', 'horario_fim'] as const).map(campo => <label className="oferta-campo" key={campo}>{campo === 'horario_inicio' ? 'Início' : 'Fim'}
                  <input type="time" required value={encontro[campo]} disabled={desabilitado} onChange={e => alterarEncontros(i.id_disciplina, es => es.map((v, n) => n === indice ? { ...v, [campo]: e.target.value } : v))} />
                </label>)}
                <Botao variante="destrutivo" disabled={desabilitado} aria-label={`Remover encontro ${indice + 1} de ${porId.get(i.id_disciplina)?.nome ?? i.id_disciplina}`} onClick={() => alterarEncontros(i.id_disciplina, es => es.filter((_, n) => n !== indice))}>−</Botao>
              </div>)}
              <Botao variante="secundario" disabled={desabilitado} onClick={() => alterarEncontros(i.id_disciplina, es => [...es, { dia_semana: 1, horario_inicio: '08:00', horario_fim: '10:00' }])}>+ Adicionar encontro</Botao>
              {!i.encontros.length && <small className="oferta-ajuda">Sem encontros cadastrados.</small>}
            </article>)}
          </div>
        </section>
      </div>
      {(erroLocal || erro) && <p className="oferta-erro" role="alert">{erroLocal || erro}</p>}
      <div className="oferta-acoes"><Botao variante="secundario" disabled={ocupado} onClick={sair}>Cancelar</Botao>
        <Botao type="submit" disabled={desabilitado}>{publicada ? 'Salvar alterações' : 'Salvar rascunho'}</Botao></div>
    </form>
    {confirmarSaida && <DialogoTrilha titulo="Descartar alterações?" aoFechar={() => definirConfirmarSaida(false)}>
      <p>As alterações ainda não foram salvas.</p><div className="oferta-acoes"><Botao variante="secundario" onClick={() => definirConfirmarSaida(false)}>Continuar editando</Botao><Botao variante="destrutivo" onClick={aoCancelar}>Descartar</Botao></div>
    </DialogoTrilha>}
  </>;
}

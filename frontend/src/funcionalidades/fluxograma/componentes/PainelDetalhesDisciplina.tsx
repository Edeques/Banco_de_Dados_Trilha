import { Botao } from '../../../componentes/Botao';
import { DialogoTrilha } from '../../../componentes/DialogoTrilha';
import type { DisciplinaFluxo, SituacaoDisciplina } from '../../progresso/modelo/tipos';
import { alterarSituacao } from '../../progresso/servicos/repositorioProgresso';
import type { useProgresso } from '../../progresso/servicos/useProgresso';
import { FeedbackProgresso } from '../../progresso/componentes/FeedbackProgresso';
import { rotulosSituacao } from './CartaoDisciplina';

const situacoes: SituacaoDisciplina[] = ['CURSADA', 'CURSANDO', 'A_CURSAR'];

interface Propriedades {
  disciplina: DisciplinaFluxo;
  disciplinasPorId: Map<number, DisciplinaFluxo>;
  estado: ReturnType<typeof useProgresso>;
  aoFechar: () => void;
}

export function PainelDetalhesDisciplina({ disciplina, disciplinasPorId, estado, aoFechar }: Propriedades) {
  const bloqueado = estado.visao?.bloqueado_por_oferta;
  const creditosSuficientes = disciplina.creditos_para_requisitos >= disciplina.min_creditos;
  return (
    <DialogoTrilha titulo="Informações da disciplina" aoFechar={aoFechar} ocupado={estado.escrevendo}>
      <div className="fluxo-detalhes">
        <span className="fluxo-detalhes__codigo">{disciplina.codigo} · Semestre {disciplina.semestre}</span>
        <h3>{disciplina.nome}</h3>
        <p className="fluxo-detalhes__meta">
          {disciplina.tipo === 'OPTATIVA' ? 'Optativa' : 'Obrigatória'} · {disciplina.creditos} créditos · {disciplina.horas} h
        </p>
        <fieldset className="fluxo-detalhes__situacao" disabled={estado.indisponivel || bloqueado}>
          <legend>Minha situação</legend>
          <div className="fluxo-detalhes__radios">
            {situacoes.map(situacao => {
              const ativa = disciplina.situacao === situacao;
              return (
                <label key={situacao} data-atual={ativa}>
                  <input type="radio" name="situacao-academica" checked={ativa}
                    disabled={!ativa && situacao !== 'A_CURSAR' && !disciplina.requisitos_atendidos}
                    onChange={() => void alterarSituacao(disciplina.id_item_matriz, situacao)} />
                  {rotulosSituacao[situacao]}
                </label>
              );
            })}
          </div>
        </fieldset>
        {bloqueado && <p className="fluxo-aviso" role="note">Há uma oferta publicada neste curso. A situação acadêmica está bloqueada.</p>}
        {disciplina.inconsistente && (
          <p className="fluxo-aviso" role="note">A situação registrada foi preservada. Há requisitos curriculares pendentes.</p>
        )}
        <FeedbackProgresso mensagem={estado.erroConsulta || estado.erroEscrita}
          recuperar={!!estado.erroConsulta || estado.requerConsulta || !!bloqueado} consultando={estado.consultando} atualizando={estado.atualizando} />

        <div className="fluxo-detalhes__requisitos" data-atendidos={disciplina.requisitos_atendidos}>
          <strong>Pré-requisitos</strong>
          {disciplina.pre_requisitos.length === 0 ? <p>Nenhum</p> : (
            <ul>
              {disciplina.pre_requisitos.map(id => {
                const requisito = disciplinasPorId.get(id);
                const pendente = disciplina.pre_requisitos_pendentes.includes(id);
                return <li key={id} data-pendente={pendente}>
                  {requisito ? `${requisito.codigo} · ${requisito.nome}` : `Item curricular #${id} indisponível`}
                  <small>{pendente ? 'Pendente' : 'Cumprido'}</small>
                </li>;
              })}
            </ul>
          )}
          <p>Créditos mínimos exigidos <strong>{disciplina.min_creditos}</strong> · {creditosSuficientes ? 'Cumprido' : 'Pendente'}</p>
          <p>Créditos concluídos <strong>{estado.visao?.resumo.creditos_concluidos}</strong></p>
          {disciplina.situacao === 'CURSADA' && <p>Créditos sem esta disciplina <strong>{disciplina.creditos_para_requisitos}</strong></p>}
        </div>

        <section className="fluxo-detalhes__sobre">
          <h4>Sobre a disciplina</h4>
          <p>{disciplina.ementa?.trim() || 'A ementa ainda não está cadastrada no Trilha.'}</p>
        </section>
        <div className="fluxo-detalhes__acoes">
          <Botao variante="secundario" disabled={estado.escrevendo} onClick={aoFechar}>Fechar detalhes</Botao>
        </div>
      </div>
    </DialogoTrilha>
  );
}

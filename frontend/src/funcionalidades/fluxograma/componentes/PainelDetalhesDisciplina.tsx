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
  const pendente = estado.pendente;
  const situacaoExibida = pendente?.id === disciplina.id_item_matriz && 'situacao' in pendente
    ? pendente.situacao : disciplina.situacao;
  const faltamCreditos = disciplina.creditos_para_requisitos < disciplina.min_creditos;
  const pendencias = disciplina.pre_requisitos_pendentes;
  const mostrarRequisitos = !bloqueado && (pendencias.length > 0 || faltamCreditos);
  return (
    <DialogoTrilha titulo="Informações da disciplina" aoFechar={aoFechar} ocupado={estado.escrevendo}>
      <div className="fluxo-detalhes">
        <div className="fluxo-detalhes__identidade">
          <span className="fluxo-detalhes__codigo">{disciplina.codigo} · Semestre {disciplina.semestre}</span>
          <h3>{disciplina.nome}</h3>
          <p className="fluxo-detalhes__meta">
            {disciplina.tipo === 'OPTATIVA' ? 'Optativa' : 'Obrigatória'} · {disciplina.creditos} créditos · {disciplina.horas} h
          </p>
        </div>
        <fieldset className="fluxo-detalhes__situacao" disabled={estado.indisponivel || bloqueado}>
          <legend>Minha situação</legend>
          <div className="fluxo-detalhes__estado" data-bloqueado={!!bloqueado}>
            <div className="fluxo-detalhes__radios">
              {situacoes.map(situacao => {
                const ativa = situacaoExibida === situacao;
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
            {bloqueado && <div className="fluxo-detalhes__bloqueio">
              <p className="progresso-feedback" role="note"><span aria-hidden="true" className="fluxo-detalhes__alerta-icone">!</span>Há uma oferta publicada neste curso. A situação acadêmica está bloqueada.</p>
            </div>}
          </div>
        </fieldset>
        {disciplina.inconsistente && (
          <p className="fluxo-aviso" role="note">A situação registrada foi preservada. Há requisitos curriculares pendentes.</p>
        )}
        <FeedbackProgresso mensagem={estado.erroConsulta || estado.erroEscrita}
          recuperar={!bloqueado && (!!estado.erroConsulta || estado.requerConsulta)} consultando={estado.consultando} />

        {mostrarRequisitos && <section className="fluxo-detalhes__requisitos" aria-label="Requisitos ainda não cumpridos">
          {pendencias.length > 0 && <div className="fluxo-detalhes__requisito">
            <span className="fluxo-detalhes__indicador" aria-hidden="true">!</span>
            <div className="fluxo-detalhes__condicao">
              <h4>Pré-requisitos pendentes</h4>
              <p>Conclua as disciplinas abaixo para liberar esta disciplina.</p>
              <ul>
                {pendencias.map(id => <li key={id}>{disciplinasPorId.get(id)?.nome ?? `Item curricular #${id} indisponível`}</li>)}
              </ul>
            </div>
          </div>}
          {faltamCreditos && <div className="fluxo-detalhes__requisito">
            <span className="fluxo-detalhes__indicador" aria-hidden="true">!</span>
            <div className="fluxo-detalhes__condicao">
              <h4>Créditos mínimos</h4>
              <p>Faltam {disciplina.min_creditos - disciplina.creditos_para_requisitos} créditos concluídos.</p>
              <div className="fluxo-detalhes__creditos">
                <progress aria-label="Cumprimento dos créditos mínimos" value={Math.min(disciplina.creditos_para_requisitos, disciplina.min_creditos)} max={disciplina.min_creditos} />
                <strong>{disciplina.creditos_para_requisitos} de {disciplina.min_creditos}</strong>
              </div>
            </div>
          </div>}
        </section>}

        <section className="fluxo-detalhes__sobre">
          <h4>Sobre a disciplina</h4>
          <p>{disciplina.ementa?.trim() || 'A ementa desta disciplina ainda não está cadastrada no Trilha. Consulte a coordenação para obter as informações oficiais.'}</p>
        </section>
        <div className="fluxo-detalhes__acoes">
          <Botao variante="secundario" disabled={estado.escrevendo} onClick={aoFechar}>Fechar detalhes</Botao>
        </div>
      </div>
    </DialogoTrilha>
  );
}

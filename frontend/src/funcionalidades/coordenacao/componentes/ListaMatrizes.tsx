import { Botao } from '../../../componentes/Botao';
import { agruparMatrizes } from '../regrasFormularios';
import type { ResumoMatriz } from '../repositorioMatrizes';
import { IndicadorSituacaoMatriz } from './IndicadorSituacaoMatriz';

interface Propriedades {
  matrizes: ResumoMatriz[];
  desabilitado: boolean;
  bloquearAbertura: boolean;
  aoAbrir: (id: number) => void;
  aoPedirVigencia: (matriz: ResumoMatriz) => void;
  aoPedirExclusao: (matriz: ResumoMatriz) => void;
}

export function ListaMatrizes({
  matrizes, desabilitado, bloquearAbertura, aoAbrir, aoPedirVigencia, aoPedirExclusao,
}: Propriedades) {
  if (matrizes.length === 0) return <p className="coord-vazio">Nenhuma matriz cadastrada.</p>;

  return (
    <div className="coord-grupos-matrizes">
      {agruparMatrizes(matrizes).map(({ situacao, titulo, itens }) => (
        <section className="coord-grupo-matrizes" key={situacao} aria-labelledby={`coord-grupo-${situacao}`}>
          <h2 id={`coord-grupo-${situacao}`}>{titulo} <span>{itens.length}</span></h2>
          <div className="coord-matrizes">
            {itens.map(item => (
              <article className="coord-cartao" key={item.id_matriz}>
                <button type="button" className="coord-abrir-matriz" disabled={bloquearAbertura}
                  onClick={() => aoAbrir(item.id_matriz)}>
                  <span className="coord-cartao-titulo">
                    <strong>{item.titulo}</strong>
                    <IndicadorSituacaoMatriz status={item.status} />
                  </span>
                  <small>{item.ano}</small>
                  <span className="coord-cartao-contagens">
                    <small className="no-wrap">{item.qtd_disciplinas} {item.qtd_disciplinas === 1 ? 'disciplina' : 'disciplinas'}</small>
                    <small className="no-wrap">{item.qtd_alunos} {item.qtd_alunos === 1 ? 'aluno vinculado' : 'alunos vinculados'}</small>
                  </span>
                </button>
                {item.status !== 'ARQUIVADA' && <div className="coord-matriz-acoes">
                  {item.status === 'RASCUNHO' && <Botao className="coord-vigencia"
                    disabled={desabilitado} onClick={() => aoPedirVigencia(item)}>Tornar vigente</Botao>}
                  <Botao variante="destrutivo" className="coord-excluir-matriz" disabled={desabilitado}
                    aria-label={`Excluir matriz ${item.titulo}`} title="Consultar opções de exclusão ou arquivamento"
                    onClick={() => aoPedirExclusao(item)}>
                    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor"
                      strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M3 6h18M8 6V4h8v2m3 0-1 15H6L5 6m5 4v7m4-7v7" />
                    </svg>
                  </Botao>
                </div>}
              </article>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

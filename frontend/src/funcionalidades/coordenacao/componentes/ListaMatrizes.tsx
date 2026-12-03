import { Botao } from '../../../componentes/Botao';
import { IconeSituacao } from '../../curriculo/componentes/IconeSituacao';
import { situacoesMatriz } from '../../curriculo/situacoesMatriz';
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
  return (
    <>
      <ul className="coord-legenda" aria-label="Situações das matrizes">
        {Object.values(situacoesMatriz).map(({ nome, classe }) => <li key={classe}>
          <span className={`coord-legenda-ponto perfil-indicador--${classe}`} aria-hidden="true" />
          {nome}
        </li>)}
      </ul>
      {matrizes.length === 0 && <p className="coord-vazio">Nenhuma matriz cadastrada.</p>}
      <div className="coord-matrizes">
        {matrizes.map(item => (
          <article className={`coord-cartao perfil-indicador--${situacoesMatriz[item.status].classe}`} key={item.id_matriz}>
            <button type="button" className="coord-abrir-matriz" disabled={bloquearAbertura}
              onClick={() => aoAbrir(item.id_matriz)}>
              <span className="coord-cartao-titulo">
                <IconeSituacao status={item.status} />
                <strong>{item.titulo}</strong>
                <IndicadorSituacaoMatriz status={item.status} />
              </span>
              <small>{item.ano}</small>
              <span className="coord-cartao-contagens">
                <small>{item.qtd_disciplinas} {item.qtd_disciplinas === 1 ? 'disciplina' : 'disciplinas'}</small>
                <small>{item.qtd_alunos} {item.qtd_alunos === 1 ? 'aluno vinculado' : 'alunos vinculados'}</small>
              </span>
            </button>
            <div className="coord-matriz-acoes">
              {item.status === 'RASCUNHO' && <Botao variante="secundario"
                disabled={desabilitado} onClick={() => aoPedirVigencia(item)}>Tornar vigente</Botao>}
              <Botao variante="destrutivo" disabled={desabilitado} onClick={() => aoPedirExclusao(item)}>
                Excluir
              </Botao>
            </div>
          </article>
        ))}
      </div>
    </>
  );
}

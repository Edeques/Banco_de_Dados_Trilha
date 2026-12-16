import { useState } from 'react';
import { Botao } from '../../../componentes/Botao';
import { CampoFlutuante } from '../../../componentes/CampoFlutuante';
import type { DetalheMatriz, DisciplinaMatriz } from '../repositorioMatrizes';

interface Propriedades {
  matriz: DetalheMatriz;
  desabilitado: boolean;
  aoAdicionar: () => void;
  aoEditar: (disciplina: DisciplinaMatriz) => void;
  aoExcluir: (disciplina: DisciplinaMatriz) => void;
}

export function ListaDisciplinas({ matriz, desabilitado, aoAdicionar, aoEditar, aoExcluir }: Propriedades) {
  const [busca, definirBusca] = useState('');
  const filtro = busca.trim().toLocaleLowerCase('pt-BR');
  const disciplinas = matriz.disciplinas.filter(item =>
    item.nome.toLocaleLowerCase('pt-BR').includes(filtro) || item.codigo.toLowerCase().includes(filtro));
  const porId = new Map(matriz.disciplinas.map(item => [item.id_item_matriz, item]));
  const optativas = matriz.disciplinas.filter(item => item.tipo === 'OPTATIVA').length;
  const editavel = !matriz.acoes.editar;

  return (
    <section className="painel-trilha" aria-labelledby="coord-disciplinas-titulo">
      <header className="painel-trilha__cabecalho coord-disciplinas-cabecalho">
        <div>
          <h2 id="coord-disciplinas-titulo">Disciplinas</h2>
          <p className="coord-disciplinas-total">
            <strong>{matriz.qtd_disciplinas}</strong> {matriz.qtd_disciplinas === 1 ? 'disciplina cadastrada' : 'disciplinas cadastradas'}
            {' · '}<strong>{optativas}</strong> {optativas === 1 ? 'optativa' : 'optativas'}
          </p>
        </div>
        {editavel && <Botao className="coord-acao-primaria" disabled={desabilitado} onClick={aoAdicionar}>+ Adicionar disciplina</Botao>}
      </header>
      <div className="painel-trilha__conteudo coord-corpo">
        <div className="coord-busca">
          <CampoFlutuante id="busca-disciplinas" rotulo="Buscar por nome ou código" type="search"
            value={busca} onChange={evento => definirBusca(evento.target.value)} />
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
                </div>
                {item.tipo === 'OPTATIVA' && (
                    <div className="coord-disciplina-etiquetas">
                    <span className="coord-disciplina-optativa">
                      Disciplina optativa
                    </span>
                    </div>
                )}
                <p>{item.semestre}º semestre |
                  Pré-requisitos: {item.pre_requisitos.map(id => porId.get(id)?.nome ?? 'Disciplina indisponível').join(', ') || 'Nenhum'}
                </p>
                {item.min_creditos > 0 && <p className="coord-credito-minimo">
                  {item.min_creditos} créditos mínimos concluídos
                </p>}
              </div>
              {editavel && <div className="coord-acoes coord-disciplina-acoes">
                <Botao variante="secundario" disabled={desabilitado} aria-label={`Editar ${item.nome}`}
                  title={`Editar ${item.nome}`} onClick={() => aoEditar(item)}>
                  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 20h9M16 4a2.12 2.12 0 0 1 3 3L8 18l-4 1 1-4Z" /></svg>
                </Botao>
                <Botao variante="destrutivo" disabled={desabilitado} aria-label={`Excluir ${item.nome}`}
                  title={`Excluir ${item.nome}`} onClick={() => aoExcluir(item)}>
                  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2m3 0-1 15H6L5 6m5 4v7m4-7v7" /></svg>
                </Botao>
              </div>}
            </li>
          ))}
        </ul>}
      </div>
    </section>
  );
}

import { useState } from 'react';
import { Botao } from '../../../componentes/Botao';
import { CampoFlutuante } from '../../../componentes/CampoFlutuante';
import { rotuloTipoDisciplina } from '../regrasFormularios';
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
          {editavel && <Botao disabled={desabilitado} onClick={aoAdicionar}>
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
                    {rotuloTipoDisciplina(item.tipo)}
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
                  onClick={() => aoEditar(item)}>Editar</Botao>
                <Botao variante="destrutivo" disabled={desabilitado} aria-label={`Excluir ${item.nome}`}
                  onClick={() => aoExcluir(item)}>Excluir</Botao>
              </div>}
            </li>
          ))}
        </ul>}
      </div>
    </section>
  );
}

import { CirculosCarregamento } from '../../../componentes/CirculosCarregamento';
import { useEffect, useState } from 'react';
import { Botao } from '../../../componentes/Botao';
import { DialogoTrilha } from '../../../componentes/DialogoTrilha';
import { SeletorOpcoes, type OpcaoSelecao } from '../../../componentes/SeletorOpcoes';
import { consultarMatrizesDoUsuario, type MatrizApi } from '../../../dados/repositorioCatalogo';
import { situacoesMatriz } from '../../curriculo/situacoesMatriz';
import { FeedbackProgresso } from '../../progresso/componentes/FeedbackProgresso';
import { consultarProgresso, limparErroEscrita, trocarMatrizAtiva } from '../../progresso/servicos/repositorioProgresso';
import type { useProgresso } from '../../progresso/servicos/useProgresso';

type EstadoProgresso = ReturnType<typeof useProgresso>;
type EstadoOpcoes = 'carregando' | 'erro' | OpcaoSelecao[];

function DialogoTrocaMatriz({ matriz, estado, aoFechar }: {
  matriz: MatrizApi;
  estado: EstadoProgresso;
  aoFechar: () => void;
}) {
  const [idNova, definirIdNova] = useState<number | null>(null);
  const [opcoes, definirOpcoes] = useState<EstadoOpcoes>('carregando');
  const [tentativa, definirTentativa] = useState(0);

  useEffect(() => {
    const controlador = new AbortController();
    consultarMatrizesDoUsuario(matriz.id_curso, controlador.signal).then(matrizes => {
      if (controlador.signal.aborted) return;
      definirOpcoes(matrizes.filter(item =>
        item.id_curso === matriz.id_curso && item.id_matriz !== matriz.id_matriz && item.status === 'VIGENTE'
      ).map(item => ({ id: item.id_matriz, nome: item.titulo, detalhe: String(item.ano) })));
    }).catch(() => {
      if (!controlador.signal.aborted) definirOpcoes('erro');
    });
    return () => controlador.abort();
  }, [matriz.id_curso, matriz.id_matriz, tentativa]);

  const nova = Array.isArray(opcoes) ? opcoes.find(opcao => opcao.id === idNova) : undefined;
  return (
    <DialogoTrilha titulo="Trocar matriz curricular" aoFechar={aoFechar} ocupado={estado.escrevendo}>
      <div className="perfil-troca-matriz">
        <div className="perfil-troca-matriz__atual">
          <span>Matriz atual</span>
          <strong>{matriz.titulo}</strong>
          <small>{matriz.ano} · {situacoesMatriz[matriz.status].nome}</small>
        </div>
        <SeletorOpcoes id="perfil-nova-matriz" rotulo="Nova matriz"
          opcoes={Array.isArray(opcoes) ? opcoes : []} valor={idNova} aoSelecionar={definirIdNova}
          carregando={opcoes === 'carregando'} desabilitado={!Array.isArray(opcoes) || opcoes.length === 0 || estado.indisponivel}
          placeholder={opcoes === 'carregando' ? 'Carregando matrizes…' : 'Selecione uma matriz vigente'} />
        {Array.isArray(opcoes) && opcoes.length === 0 && <p>Não há outra matriz vigente disponível no curso.</p>}
        {opcoes === 'erro' && (
          <>
            <p role="alert">Não foi possível consultar as matrizes vigentes.</p>
            <Botao variante="secundario" onClick={() => {
              definirOpcoes('carregando');
              definirTentativa(atual => atual + 1);
            }}>Tentar novamente</Botao>
          </>
        )}
        {nova && (
          <p className="perfil-troca-matriz__nota">Trocar para <strong>{nova.nome}</strong>? Seus dados da matriz anterior serão preservados.</p>
        )}
        {estado.visao?.bloqueado_por_oferta && <p role="note">A troca está bloqueada enquanto houver oferta publicada no curso.</p>}
        <FeedbackProgresso mensagem={estado.erroConsulta || estado.erroEscrita}
          recuperar={estado.requerConsulta || !!estado.erroConsulta} consultando={estado.consultando}
          atualizando={estado.atualizando} />
        <div className="dialogo-trilha__acoes">
          <Botao variante="secundario" autoFocus disabled={estado.escrevendo} onClick={aoFechar}>Cancelar</Botao>
          <Botao disabled={!nova || estado.indisponivel || estado.visao?.bloqueado_por_oferta}
            onClick={() => {
              if (nova) void trocarMatrizAtiva(matriz.id_matriz, nova.id).then(salvou => { if (salvou) aoFechar(); });
            }}>Confirmar troca</Botao>
        </div>
      </div>
    </DialogoTrilha>
  );
}

export function MatrizAtivaPerfil({ estado }: { estado: EstadoProgresso }) {
  const [matrizEmEdicao, definirMatrizEmEdicao] = useState<number | null>(null);
  const matriz = estado.visao?.matriz;
  const editando = matriz && matrizEmEdicao === matriz.id_matriz;
  return (
    <div className="perfil-cracha__linha">
      <dt className="perfil-matriz__rotulo">
        Matriz curricular
        {matriz && !estado.visao?.bloqueado_por_oferta && (
          <Botao variante="texto" disabled={estado.indisponivel} onClick={() => {
            limparErroEscrita();
            definirMatrizEmEdicao(matriz.id_matriz);
          }}>
            <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8"
              strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9M16 4a2.12 2.12 0 0 1 3 3L8 18l-4 1 1-4Z" /></svg>
            Trocar matriz
          </Botao>
        )}
      </dt>
      <dd>
        {matriz ? (
          <>{matriz.titulo}{matriz.status === 'ARQUIVADA' && <small className="perfil-matriz__arquivada">Arquivada</small>}</>
        ) : (
          estado.erroConsulta ? <span role="alert">{estado.erroConsulta}</span>
            : <span className="perfil-carregamento" role="status"><CirculosCarregamento localizado /> Carregando matriz…</span>
        )}
        {estado.visao?.bloqueado_por_oferta && (
          <div className="perfil-matriz__aviso">
            <p role="note">A troca de matriz fica bloqueada enquanto houver oferta publicada no curso.</p>
            <Botao variante="texto" disabled={estado.consultando} onClick={() => void consultarProgresso(true)}>Atualizar dados</Botao>
          </div>
        )}
        {!editando && <FeedbackProgresso mensagem={matriz ? estado.erroConsulta || estado.erroEscrita : ''}
          recuperar={estado.requerConsulta || !!estado.erroConsulta} consultando={estado.consultando}
          atualizando={estado.atualizando} />}
      </dd>
      {editando && <DialogoTrocaMatriz matriz={matriz} estado={estado} aoFechar={() => definirMatrizEmEdicao(null)} />}
    </div>
  );
}

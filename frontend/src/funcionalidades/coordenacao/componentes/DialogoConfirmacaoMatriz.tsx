import { Botao } from '../../../componentes/Botao';
import { DialogoTrilha } from '../../../componentes/DialogoTrilha';
import { AvisoAcesso } from '../../autenticacao/componentes/AvisoAcesso';

interface Propriedades {
  acao: {
    titulo: string;
    mensagem: string;
    impedimento?: string | null;
    botao: string | null;
    destrutiva: boolean;
  };
  erro: string;
  ocupado: boolean;
  aoFechar: () => void;
  aoConfirmar: () => void;
}

export function DialogoConfirmacaoMatriz({ acao, erro, ocupado, aoFechar, aoConfirmar }: Propriedades) {
  return (
    <DialogoTrilha titulo={acao.titulo} aoFechar={aoFechar} ocupado={ocupado}>
      <div className="coord-confirmacao">
        {acao.impedimento
          ? <AvisoAcesso mensagem={acao.impedimento} />
          : <p>{acao.mensagem}</p>}
        {acao.botao === 'Arquivar matriz' && <p>Deseja arquivar a matriz e manter os vínculos existentes?</p>}
        <AvisoAcesso mensagem={erro} />
        <div className="dialogo-trilha__acoes">
          <Botao variante="secundario" onClick={aoFechar} autoFocus disabled={ocupado}>
            {acao.botao ? 'Cancelar' : 'Fechar'}
          </Botao>
          {acao.botao && <Botao variante={acao.destrutiva ? 'destrutivo' : 'primario'}
            className={acao.botao === 'Arquivar matriz' ? 'coord-arquivar' : ''}
            disabled={ocupado} onClick={aoConfirmar}>{ocupado ? 'Aguarde…' : acao.botao}</Botao>}
        </div>
      </div>
    </DialogoTrilha>
  );
}

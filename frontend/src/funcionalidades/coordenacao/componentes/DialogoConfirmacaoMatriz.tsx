import { Botao } from '../../../componentes/Botao';
import { DialogoTrilha } from '../../../componentes/DialogoTrilha';
import { AvisoAcesso } from '../../autenticacao/componentes/AvisoAcesso';

interface Propriedades {
  acao: {
    titulo: string;
    mensagem: string;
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
        <p>{acao.mensagem}</p>
        <AvisoAcesso mensagem={erro} />
        <div className="dialogo-trilha__acoes">
          <Botao variante="secundario" onClick={aoFechar} autoFocus disabled={ocupado}>
            {acao.botao ? 'Cancelar' : 'Fechar'}
          </Botao>
          {acao.botao && <Botao variante={acao.destrutiva ? 'destrutivo' : 'primario'}
            className={acao.botao === 'Arquivar matriz' ? 'coord-arquivar' : ''}
            disabled={ocupado} onClick={aoConfirmar}>{acao.botao}</Botao>}
        </div>
      </div>
    </DialogoTrilha>
  );
}

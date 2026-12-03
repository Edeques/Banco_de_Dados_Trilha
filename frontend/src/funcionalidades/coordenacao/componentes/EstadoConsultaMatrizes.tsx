import { Botao } from '../../../componentes/Botao';
import { AvisoAcesso } from '../../autenticacao/componentes/AvisoAcesso';

interface Propriedades {
  carregando: boolean;
  erro: string;
  recuperar: boolean;
  aoConsultar: () => void;
}

export function EstadoConsultaMatrizes({ carregando, erro, recuperar, aoConsultar }: Propriedades) {
  return (
    <>
      {(recuperar || erro) && <div>
        <AvisoAcesso mensagem={erro} />
        <Botao variante="secundario" onClick={aoConsultar}>
          {erro ? 'Tentar novamente' : 'Atualizar dados'}
        </Botao>
      </div>}
      {carregando && <p className="coord-vazio" role="status">Carregando…</p>}
    </>
  );
}

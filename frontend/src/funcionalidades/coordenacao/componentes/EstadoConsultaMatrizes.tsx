import { CirculosCarregamento } from '../../../componentes/CirculosCarregamento';
import { Botao } from '../../../componentes/Botao';
import { AvisoAcesso } from '../../autenticacao/componentes/AvisoAcesso';

interface Propriedades {
  carregando: boolean;
  atualizando: boolean;
  erro: string;
  recuperar: boolean;
  aoConsultar: () => void;
}

export function EstadoConsultaMatrizes({ carregando, atualizando, erro, recuperar, aoConsultar }: Propriedades) {
  return (
    <>
      {!carregando && !atualizando && (recuperar || erro) && <div>
        <AvisoAcesso mensagem={erro} />
        <Botao variante="secundario" onClick={aoConsultar}>
          {erro ? 'Tentar novamente' : 'Consultar novamente'}
        </Botao>
      </div>}
      {carregando && <p className="coord-vazio" role="status">Carregando…</p>}
      {atualizando && <p className="coord-atualizando" role="status">
        <CirculosCarregamento localizado /> Atualizando matrizes…
      </p>}
    </>
  );
}

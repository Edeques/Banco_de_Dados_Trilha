import { CirculosCarregamento } from '../../../componentes/CirculosCarregamento';
import { Botao } from '../../../componentes/Botao';
import { consultarProgresso } from '../servicos/repositorioProgresso';

interface Propriedades {
  mensagem: string;
  recuperar: boolean;
  consultando: boolean;
  atualizando?: boolean;
}

export function FeedbackProgresso({ mensagem, recuperar, consultando, atualizando }: Propriedades) {
  if (atualizando && !mensagem && !recuperar) return <small role="status"><CirculosCarregamento localizado /> Atualizando progresso…</small>;
  if (!mensagem && !recuperar) return null;
  return (
    <div className="progresso-feedback">
      {mensagem && <p role="alert">{mensagem}</p>}
      {recuperar && (
        <Botao variante="secundario" disabled={consultando} onClick={() => void consultarProgresso(true)}>
          {consultando && <CirculosCarregamento localizado />} Consultar novamente
        </Botao>
      )}
    </div>
  );
}

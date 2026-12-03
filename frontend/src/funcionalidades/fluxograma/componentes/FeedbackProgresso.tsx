import { Botao } from '../../../componentes/Botao';
import { consultarProgresso } from '../servicos/repositorioProgresso';

interface Propriedades {
  mensagem: string;
  recuperar: boolean;
  consultando: boolean;
}

export function FeedbackProgresso({ mensagem, recuperar, consultando }: Propriedades) {
  if (!mensagem && !recuperar) return null;
  return (
    <div className="progresso-feedback">
      {mensagem && <p role="alert">{mensagem}</p>}
      {recuperar && (
        <Botao variante="secundario" disabled={consultando} onClick={() => void consultarProgresso(true)}>
          {consultando ? 'Consultando…' : 'Atualizar dados'}
        </Botao>
      )}
    </div>
  );
}

import { CirculosCarregamento } from '../../../componentes/CirculosCarregamento';

export function IndicadorOperacaoPlanejamento({ mensagem }: { mensagem: string }) {
  return (
    <span className="editor-planejamento__indicador" role="status">
      {mensagem && <>
        <CirculosCarregamento localizado />
        {mensagem}
      </>}
    </span>
  );
}

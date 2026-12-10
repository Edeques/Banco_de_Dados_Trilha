export function CirculosCarregamento({ localizado = false }: { localizado?: boolean }) {
  return <span className="carregamento-sobreposto__circulos" data-localizado={localizado || undefined} aria-hidden="true">
    <span /><span /><span /><span /><span />
  </span>;
}

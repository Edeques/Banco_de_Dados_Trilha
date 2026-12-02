interface PropriedadesAviso {
  mensagem: string;
  sucesso?: boolean;
  versao?: number;
}


export function AvisoAcesso({
  mensagem,
  sucesso = false,
  versao = 0,
}: PropriedadesAviso) {

  if (!mensagem) {
    return null;
  }

  return (
    <p
      key={versao}
      className={
        sucesso
          ? 'aviso-acesso aviso-acesso--sucesso'
          : 'aviso-acesso aviso-acesso--erro'
      }
      role={sucesso ? 'status' : 'alert'}
    >
      <span
        className="aviso-acesso__icone"
        aria-hidden="true"
      >
        {sucesso ? '✓' : '!'}
      </span>

      <span>
        {mensagem}
      </span>
    </p>
  );
}
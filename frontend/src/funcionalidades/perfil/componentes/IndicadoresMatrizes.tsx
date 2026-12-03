import type {
  MatrizApi,
} from '../../../dados/repositorioCatalogo';


interface PropriedadesIndicadores {
  matrizes: MatrizApi[];
}


type SituacaoMatriz = MatrizApi['status'];


const SITUACOES: {
  status: SituacaoMatriz;
  rotulo: string;
  classe: string;
}[] = [
  {
    status: 'VIGENTE',
    rotulo: 'Ativas',
    classe: 'vigente',
  },
  {
    status: 'RASCUNHO',
    rotulo: 'Rascunhos',
    classe: 'rascunho',
  },
  {
    status: 'ARQUIVADA',
    rotulo: 'Arquivadas',
    classe: 'arquivada',
  },
];


export function IconeSituacao({
  status,
}: {
  status: SituacaoMatriz;
}) {

  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >

      {status === 'ARQUIVADA' ? (

        <>
          <rect
            x="3"
            y="4"
            width="18"
            height="5"
            rx="1"
          />

          <path d="M5 9v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9" />

          <path d="M10 13h4" />
        </>

      ) : (

        <>
          <path d="M7 3h7l4 4v14H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z" />

          <path d="M14 3v5h5" />

          {status === 'VIGENTE' ? (
            <path d="m9 15 2.5 2.5L16 13" />
          ) : (
            <path d="M9 13h5M9 17h3" />
          )}
        </>

      )}

    </svg>
  );
}


export function IndicadoresMatrizes({
  matrizes,
}: PropriedadesIndicadores) {

  return (
    <div
      className="perfil-indicadores-matrizes"
      aria-label="Quantidade de matrizes por situação"
    >

      {SITUACOES.map(situacao => {

        const quantidade = matrizes.filter(
          matriz => matriz.status === situacao.status
        ).length;

        return (
          <div
            key={situacao.status}
            className={
              'perfil-indicador ' +
              `perfil-indicador--${situacao.classe}`
            }
          >

            <IconeSituacao
              status={situacao.status}
            />

            <strong>{quantidade}</strong>

            <span>{situacao.rotulo}</span>

          </div>
        );
      })}

    </div>
  );
}

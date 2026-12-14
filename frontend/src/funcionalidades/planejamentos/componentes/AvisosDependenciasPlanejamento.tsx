import type { MatrizDisciplinaApi } from '../../../dados/repositorioCatalogo';
import type { DetalhePlanejamentoApi, DisciplinaSimuladaPlanejamentoApi } from '../tipos';

interface PropriedadesAvisosDependencias {
  planejamento: DetalhePlanejamentoApi;
  catalogo: MatrizDisciplinaApi[];
}

interface AvisoDependencia {
  chave: string;
  mensagem: string;
}

function criarAvisosDependencias({
  planejamento,
  catalogo,
}: PropriedadesAvisosDependencias): AvisoDependencia[] {
  const disciplinasPorId = new Map(
    catalogo.map(disciplina => [disciplina.id_item_matriz, disciplina]),
  );
  const simulacoesPorItem = new Map<number, DisciplinaSimuladaPlanejamentoApi>(
    planejamento.simulacao.semestres.flatMap(semestre =>
      semestre.disciplinas.map(disciplina => [
        disciplina.id_item_planejamento,
        disciplina,
      ] as const),
    ),
  );

  const avisos: AvisoDependencia[] = [];

  for (const semestre of [...planejamento.semestres].sort((a, b) => a.ordem - b.ordem)) {
    for (const item of semestre.disciplinas) {
      const simulacao = simulacoesPorItem.get(item.id_item_planejamento);
      const disciplina = disciplinasPorId.get(item.id_item_matriz);

      if (!simulacao || simulacao.ja_cursada || !disciplina) {
        continue;
      }

      const nomeDisciplina = disciplina.nome.toLocaleUpperCase('pt-BR');

      if (simulacao.pre_requisitos_pendentes.length > 0) {
        const nomesRequisitos = simulacao.pre_requisitos_pendentes
          .map(idRequisito => disciplinasPorId.get(idRequisito)?.nome)
          .filter((nome): nome is string => Boolean(nome))
          .map(nome => nome.toLocaleUpperCase('pt-BR'));

        if (nomesRequisitos.length > 0) {
          const listaRequisitos = nomesRequisitos.length === 1
            ? nomesRequisitos[0]
            : `${nomesRequisitos.slice(0, -1).join(', ')} e ${nomesRequisitos[nomesRequisitos.length - 1]}`;
          const referenciaSemestre = nomesRequisitos.length === 1
            ? 'em semestre anterior'
            : 'em semestres anteriores';

          avisos.push({
            chave: `${item.id_item_planejamento}-pre-requisitos`,
            mensagem: `${nomeDisciplina} requer ${listaRequisitos} ${referenciaSemestre}.`,
          });
        }
      }

      if (simulacao.deficit_creditos > 0) {
        avisos.push({
          chave: `${item.id_item_planejamento}-creditos`,
          mensagem: `${nomeDisciplina} exige no mínimo ${simulacao.min_creditos} créditos concluídos; há ${simulacao.creditos_disponiveis} disponíveis no início deste semestre (faltam ${simulacao.deficit_creditos}).`,
        });
      }
    }
  }

  return avisos;
}

export function AvisosDependenciasPlanejamento(
  propriedades: PropriedadesAvisosDependencias,
) {
  const avisos = criarAvisosDependencias(propriedades);

  if (avisos.length === 0) {
    return null;
  }

  return (
    <section
      className="aviso-acesso aviso-acesso--erro avisos-dependencias-planejamento"
      aria-labelledby="titulo-avisos-dependencias"
      role="alert"
    >
      <span className="aviso-acesso__icone" aria-hidden="true">!</span>
      <div className="avisos-dependencias-planejamento__conteudo">
        <h2 id="titulo-avisos-dependencias">Dependências a revisar</h2>
        <ul>
          {avisos.map(aviso => (
            <li key={aviso.chave}>
              <strong>{aviso.mensagem}</strong>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

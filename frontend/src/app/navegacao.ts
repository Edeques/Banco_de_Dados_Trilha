import type {
  PerfilUsuario,
} from '../funcionalidades/autenticacao/tipos';


export type Pagina =
  | 'fluxograma'
  | 'matricula'
  | 'planejamentos'
  | 'perfil'
  | 'coordenacao';


export interface OpcaoNavegacao {
  id: Pagina;
  titulo: string;
}


const PAGINAS_ALUNO: readonly OpcaoNavegacao[] = [
  {
    id: 'fluxograma',
    titulo: 'Fluxograma',
  },
  {
    id: 'matricula',
    titulo: 'Matrícula',
  },
  {
    id: 'planejamentos',
    titulo: 'Planejar',
  },
  {
    id: 'perfil',
    titulo: 'Perfil',
  },
];


const PAGINAS_COORDENADOR: readonly OpcaoNavegacao[] = [
  {
    id: 'coordenacao',
    titulo: 'Coordenação',
  },
];


export function resolverPagina(papel: PerfilUsuario['papel'], pagina: Pagina): Pagina {
  if (papel === 'COORDENADOR') return 'coordenacao';
  return podeNavegar(papel, pagina) ? pagina : 'perfil';
}


export function obterPaginas(
  papel: PerfilUsuario['papel']
): readonly OpcaoNavegacao[] {

  return papel === 'ALUNO'
    ? PAGINAS_ALUNO
    : PAGINAS_COORDENADOR;
}


export function podeNavegar(
  papel: PerfilUsuario['papel'],
  pagina: Pagina
): boolean {

  return obterPaginas(papel).some(
    opcao => opcao.id === pagina
  );
}

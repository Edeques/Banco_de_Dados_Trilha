interface PerfilBase {
  id_usuario: number;
  nome: string;
  email: string;
  id_curso: number;
}


export interface PerfilAluno extends PerfilBase {
  papel: 'ALUNO';
  id_matriz_ativa: number;
}


export interface PerfilCoordenador extends PerfilBase {
  papel: 'COORDENADOR';
}


export type PerfilUsuario =
  | PerfilAluno
  | PerfilCoordenador;


export interface DadosLogin {
  email: string;
  senha: string;
}


export interface RespostaLogin {
  access: string;
  refresh: string;
  perfil: PerfilUsuario;
}


export interface RespostaRenovacao {
  access: string;
}


export interface DadosCadastroAluno {
  nome: string;
  email: string;
  senha: string;
  id_curso: number;
  id_matriz_ativa: number;
}
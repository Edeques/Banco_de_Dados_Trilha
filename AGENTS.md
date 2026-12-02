# AGENTS.md — Trilha

## 1. Contexto do projeto

Trilha é um sistema de planejamento acadêmico desenvolvido como projeto universitário em equipe.

O desenvolvimento é organizado por histórias de usuário, com implementação, testes e aprovação antes de avançar.

A versão atual do repositório é a fonte de verdade sobre o código implementado.

## 2. Arquitetura

- Frontend: React, TypeScript, Vite e CSS.
- Backend: Django, Django REST Framework e ORM.
- Banco de dados: PostgreSQL hospedado no Supabase.
- Comunicação: API REST JSON, prefixo /api/v1/.
- Autenticação: JWT com access token e refresh token.
- Preservar a organização modular existente.
- Manter nomes em português conforme as convenções do projeto.
- Reutilizar componentes, serviços e repositórios existentes.
- Não introduzir frameworks ou dependências sem autorização.
- Não utilizar localStorage como substituto da persistência no backend.

## 3. Metodologia de desenvolvimento

- Implementar somente a história ou etapa autorizada.
- Consultar os arquivos relevantes antes de modificar código.
- Não reconstruir funcionalidades anteriormente aprovadas.
- Não realizar refatorações fora do escopo.
- Preservar alterações preexistentes dos integrantes da equipe.
- Não iniciar outra história sem aprovação.
- Em caso de conflito entre requisitos e código existente, informar o problema antes de alterar a arquitetura.

## 4. Regras de negócio vigentes

- Um aluno só pode criar planejamentos na sua matriz ativa vigente.
- Planejamentos existentes mantêm a matriz original, mesmo após mudança de matriz ativa.
- Planejamentos são privados e pertencem ao aluno autenticado.
- Nomes de planejamentos são únicos por aluno e matriz, desconsiderando capitalização e espaços nas extremidades conforme a validação existente.
- Uma disciplina não pode aparecer mais de uma vez no mesmo planejamento.
- A inclusão de disciplinas deve utilizar o catálogo da matriz do planejamento.
- A movimentação de disciplinas deve preservar o identificador do item planejado.
- Semestres ocupados não podem ser excluídos.
- A exclusão de planejamentos e itens não pode excluir dados curriculares originais.
- Matrizes arquivadas vinculadas ao histórico devem permanecer acessíveis ao aluno autorizado.
- Não disponibilizar renomeação de planejamentos na interface por enquanto.
- Não implementar duplicação de planejamentos ou limite de quantidade.
- Preservar as regras de autorização e validação do backend.

## 5. Segurança e banco de dados

- Não ler, exibir, copiar ou modificar arquivos de credenciais, especialmente .env.
- Não revelar senhas, tokens JWT ou URLs de conexão com credenciais.
- Não conectar ao Supabase ou a outros serviços externos sem autorização específica.
- Não executar migrações, seeds, scripts de limpeza ou testes contra o banco compartilhado sem autorização.
- Testes automatizados que utilizem banco devem executar em ambiente isolado e previamente aprovado.
- Não modificar configurações de autenticação ou conexão com o banco fora do escopo.

## 6. Git

- Consultar git status antes de modificar arquivos.
- Preservar a branch atual e as alterações preexistentes.
- Não executar git add, commit, push, pull, merge, rebase, reset, clean, stash ou checkout sem autorização.
- Não descartar alterações realizadas por outras pessoas.
- Não incluir credenciais, ambientes virtuais ou dependências geradas no versionamento.
- Apresentar git diff --stat e revisar as diferenças ao finalizar.

## 7. Validação

Para alterações no frontend:

- npm run verificar
- npm run build
- Executar os testes automatizados relevantes disponíveis.
- Criar testes para novas regras e comportamentos quando viável com a infraestrutura existente.

Para alterações no backend:

- python manage.py check
- python manage.py makemigrations --check --dry-run
- python manage.py migrate --plan
- Executar essas verificações e testes apenas quando a configuração do ambiente e o acesso ao banco estiverem autorizados.

Não alterar ou remover testes apenas para fazê-los passar. Não mascarar erros de tipagem com any, @ts-ignore ou desativação de verificações.

## 8. Interface e experiência do usuário

- Preservar a identidade visual e os componentes compartilhados do Trilha.
- Manter responsividade e acessibilidade por teclado.
- Tratar carregamento, falha de comunicação e recuperação de erros.
- Impedir operações de escrita duplicadas.
- Considerar o backend como fonte de verdade dos dados persistidos.

## 9. Relatório de entrega

Ao terminar uma etapa, apresentar:

1. Resumo das alterações.
2. Arquivos modificados ou criados.
3. Decisões técnicas relevantes.
4. Comandos e testes executados, com resultados reais.
5. Testes manuais necessários.
6. Limitações, riscos e pendências.

Não declarar testes não executados como aprovados. Não declarar a história concluída antes da aceitação do responsável.

## 10. Economia de contexto

- Ler apenas os arquivos necessários à tarefa atual.
- Evitar analisar node_modules, venv, dist, arquivos ZIP e histórico completo do Git.
- Não repetir verificações que não estejam relacionadas às alterações.
- Manter relatórios objetivos e suficientes para revisão.
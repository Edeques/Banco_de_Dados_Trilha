# Acompanhamento do desenvolvimento — Trilha

## Metodologia

Cada história é implementada e validada como uma unidade. As subetapas organizam o desenvolvimento e os testes, com uma rodada de aceitação ao final da história antes do início da próxima.

## Ordem das histórias

US-01 → US-03 → US-02 → US-06 → US-09 → US-07 → US-08 → US-10 → US-05 → US-11 → US-14 → US-04 → US-13 → US-12.

## US-01 — Planejamento acadêmico

Integrada à `main` no commit `467b7d4`. A aceitação manual final, a execução dos testes de integração em PostgreSQL isolado e a validação de concorrência real seguem pendentes.

### Etapas aprovadas

- 3.8.1 — Preparação da estrutura React.
- 3.8.2 — Infraestrutura de autenticação.
- 3.8.3 — Interfaces de login e cadastro.
- 3.8.4 — Área autenticada e perfil.
- 3.8.5 — Backend de planejamentos.
- 3.8.6.1 — Tipagem e repositórios.
- 3.8.6.2 — Listagem de planejamentos.
- 3.8.6.3 — Criação e exclusão de planejamentos.
- 3.8.6.4 — Estrutura visual do editor.
- Ajuste complementar — Restrição de criação à matriz ativa.
- 3.8.6.5 — Gerenciamento dos semestres.
- 3.8.6.6 — Catálogo, inclusão e remoção de disciplinas.
- 3.8.6.7 — Movimentação e reordenação de disciplinas.
- 3.8.6.8 — Integração e testes funcionais (aprovada após revisão independente e testes no navegador).
- 3.8.7.1 — Revisão visual e de UX das telas iniciais, incluindo a correção complementar baseada nos estilos do protótipo.
- 3.8.7.2.1 — Diagnóstico técnico de desempenho. Aprovadas as prioridades de paralelização, reaproveitamento de consultas e redução de requisições após escritas.
- 3.8.7.2.2 — Otimização das consultas. Abertura em paralelo, cache em memória e 32 testes aprovados pelo responsável.

### Implementação final integrada

- 3.8.7.2.3 — Otimização das escritas e consultas SQL. Criação de semestre, inclusão de disciplina e reordenação usam o detalhe confirmado na resposta. Catálogo e perfil reaproveitam o papel validado na mesma requisição.
- 3.8.7.3 — Listagem e diálogos revisados. O cartão mantém ações separadas e o botão de abertura ocupa apenas a largura necessária. O diálogo de criação omite a identificação visual da matriz, mantendo o vínculo com a matriz ativa vigente. Falhas com resultado incerto fecham o diálogo e exigem atualização da lista antes de nova escrita.
- 3.8.7.4 — Editor e catálogo revisados. A inclusão e o fechamento de diálogos restauram o foco quando possível. O quadro mantém controles acessíveis em telas estreitas e permite rolar nos dois eixos durante o arraste.
- 3.8.7.5 — Quadro responsivo, com rolagem nos dois eixos e arraste em escala normal. Zoom e tela cheia foram removidos intencionalmente na rodada de correções da aceitação.
- 3.8.8 e 3.8.9 — Validação técnica executada e documentação atualizada. Aceitação manual da história pendente.

### Última validação aprovada — 3.8.6.7

- Revisão independente do código aprovada.
- Compilação de produção aprovada.
- Seis testes automatizados de ordenação aprovados.
- Testes funcionais no navegador aprovados.

### Validações anteriores

- `npm run verificar` e `npm run build` aprovados na etapa 3.8.6.6, com 64 módulos transformados na compilação.
- Testes funcionais da etapa 3.8.6.6 aprovados.
- Testes anteriores de regressão do backend aprovados.

### Validação local — 3.8.6.8

- `npm run verificar` passou.
- `npm run testar` passou com 12 testes, incluindo os seis de ordenação e seis de classificação de falhas de escrita.
- `npm run build` passou com 65 módulos transformados.
- Validação funcional da etapa aprovada pelo responsável.

### Validação da correção visual — 3.8.7.1

- TypeScript verificado e 18 testes Node aprovados (12 anteriores e 6 de mensagens de acesso).
- Teste auxiliar em Chromium com API simulada: hover, loading, cadastro, perfil e fechamento de diálogo aprovados nos cenários executados.
- Build Vite real pendente no Windows: dependência nativa do Rollup para Linux ausente no ambiente de revisão.
- Etapa aprovada pelo responsável.

### Validação local — 3.8.7.2.2

- `npm run verificar` passou.
- `npm run testar` passou com 32 testes, incluindo os 18 anteriores.
- `npm run build` passou com 66 módulos transformados, com saída em pasta temporária.
- Medições aprovadas no navegador: perfil 936,37 ms sem cache e 0,02 ms sem requisições no cache. Editor 2354,75 ms em série, 1232,79 ms em paralelo e 1124,11 ms na reabertura com cache.

### Contrato e validação — 3.8.7.2.3

- Em `/api/v1/me/planejamentos/{id}/`, os endpoints `POST semestres/`, `POST disciplinas/` e `PUT semestres/{id_semestre}/ordenacao/` aceitam `?incluir_planejamento=1`. A resposta de sucesso acrescenta `planejamento_atualizado`, com o mesmo formato do GET de detalhe, mantendo os campos e códigos HTTP existentes. Sem o parâmetro, o formato anterior continua disponível.
- O Django lê e serializa o detalhe dentro da transação da escrita, sob o mesmo bloqueio do planejamento. O editor verifica os identificadores antes de usar o detalhe e consulta o servidor quando a resposta usa o formato anterior ou quando a recuperação é exigida. Movimentação e exclusões continuam com GET posterior.
- `npm run verificar`, `npm run testar` (35 testes) e `npm run build` (66 módulos) passaram. `node ferramentas/medir-consultas.mjs --escritas` confirmou a redução de duas requisições para uma em cada operação prioritária, em modo simulado.
- `check` e `makemigrations --check --dry-run` passaram com configurações temporárias e backend `dummy`. Seis testes de integração foram descobertos e aguardam execução em PostgreSQL isolado e autorizado. O tempo real das escritas e a concorrência simultânea entre abas permanecem pendentes.

### Decisões e pendências

- A revisão visual pontual dos planejamentos usou o Tweek como referência de composição. O editor exibe colunas planas, linhas compactas com tons distintos, totais por semestre e do planejamento e ações secundárias em um menu de três pontos. Cache, consultas paralelas, respostas confirmadas e recuperação de erros foram preservados.
- A revisão pontual passou em `npm run verificar`, `npm run testar` (36 testes) e `npm run build` (66 módulos). O Chromium headless com API simulada em localhost verificou o menu por teclado e toque, o foco no diálogo de criação, os totais, subir, descer, mover e os eventos de arraste em tela de 390 px.
- As correções de aceitação usaram a ordem de estilos do protótipo em `referencia-visual-us01`. A referência é local e fica fora do versionamento. A rodada revisou acesso, cabeçalho, navegação, crachá, lista, editor, catálogo e diálogos. Objetivos do planejamento seguem fora do escopo.
- `npm run verificar`, `npm run testar` (36 testes) e `npm run build` (66 módulos) passaram após as correções. A rodada anterior tinha 38 testes. Os dois testes exclusivos de zoom foram removidos junto com a funcionalidade.
- Chromium headless com API simulada em localhost validou acesso e cadastro, e-mail preenchido após cadastro, cores e foco por teclado, cabeçalho passivo, navegação, dimensões do perfil, abertura pelo botão do cartão, diálogos, editor e catálogo em 390 px, inclusão sem GET, movimentação, arraste em escala normal e recuperação da lista.
- A criação de planejamentos utiliza exclusivamente a matriz ativa.
- Renomeação de planejamentos indisponível na interface por enquanto.
- Manter os dados curriculares de teste até finalizar os testes da US-01.
- Preservar os scripts de regressão existentes.
- Configurar testes de integração com banco isolado em etapa específica.
- A concorrência real entre requisições ainda precisa de validação específica.

## US-03 — Cadastro e gerenciamento de matrizes curriculares

Implementada na branch `desenvolvimento/us-03` e aguardando aceitação.

### Regras implementadas

- A matriz recebe um ID automático e conserva curso, ID e vínculos em todas as edições. O cadastro recebe nome, ano e meta de optativas e inicia em RASCUNHO. A coluna `versao` sai do modelo e das respostas da API. As consultas de matrizes ordenam por ano decrescente, título e ID.
- Uma oferta PUBLICADA no período de vigência impede edição, exclusão e arquivamento de matrizes VIGENTES e impede a ativação de qualquer matriz do curso. Rascunhos continuam editáveis, inclusive nas associações com disciplinas de uma oferta. A verificação considera encerrada uma publicação cujo prazo já passou. A futura US-05 fará a transição do estado persistido antes de uma nova publicação, sob o mesmo bloqueio do curso.
- Para tornar-se VIGENTE e permanecer válida após edição, a matriz precisa ter dados válidos, ao menos uma disciplina obrigatória, optativas suficientes e pré-requisitos da própria matriz com semestres estritamente anteriores. A exigência sobre os semestres também impede ciclos. Alterar um semestre valida as disciplinas dependentes.
- A consulta de código identifica o cadastro geral no mesmo curso, com comparação em maiúsculas e sem espaços. Se houver códigos legados ambíguos após normalização, a escrita retorna conflito até revisão do catálogo. A associação de uma disciplina existente exige confirmação explícita e reaproveita seu ID, nome e ementa. Alterar o código invalida a confirmação. O código fica imutável, e outros vínculos em matrizes ou ofertas protegem nome e ementa. Alterações curriculares permitidas mantêm os IDs e os valores atuais de créditos e carga horária ficam disponíveis aos planejamentos.
- A remoção de um item verifica dependências, progresso e itens planejados, além da validade da matriz VIGENTE e do histórico de ofertas quando aplicável. Para um item vigente, a proteção histórica abrange ofertas publicadas, encerradas ou com data de publicação, inclusive após o prazo. Excluir uma associação preserva a disciplina no catálogo geral.
- A exclusão física de uma matriz verifica alunos, planejamentos, progresso, relações externas de pré-requisito e itens de oferta do curso que usam as suas disciplinas atuais. Como a oferta identifica o curso e a disciplina geral, cada correspondência protege conservadoramente a matriz. Uma correspondência pode indicar apenas o reaproveitamento da disciplina. Associações curriculares que já foram removidas não podem ser identificadas pelo modelo atual.
- A interface oferece arquivamento por confirmação explícita no fluxo de exclusão bloqueada. A matriz ARQUIVADA permanece disponível à coordenação e aos alunos autorizados por vínculo existente, conforme a regra anterior de consulta.

### Contratos da API

Todas as operações administrativas usam `SomenteCoordenador` e o curso da sessão. Recursos de outro curso retornam 404. A tabela usa o prefixo `/api/v1/matrizes/gestao/`.

| Método e caminho | Entrada e resposta |
| --- | --- |
| `GET /` | `{ resultados }` com os dados da matriz, `qtd_alunos`, `qtd_disciplinas`, `vinculos` e `acoes`. |
| `POST /` | `titulo`, `ano` e `qtd_optativas_necessarias` (padrão 0). Retorna detalhe com HTTP 201. |
| `GET /{id}/` e `PATCH /{id}/` | O GET lê o detalhe. O PATCH aceita os campos do cadastro e devolve o detalhe confirmado. |
| `POST /{id}/vigencia/` e `POST /{id}/arquivamento/` | Mudanças explícitas de situação. Retornam detalhe com HTTP 200. |
| `DELETE /{id}/` | HTTP 204 para exclusão física. Vínculos protegidos retornam HTTP 409 com `codigo: matriz_protegida` quando o bloqueio por oferta ativa de uma matriz VIGENTE não se aplica. |
| `GET /catalogo/?codigo=...` | `{ disciplina: null }` ou `{ disciplina: { id_disciplina, codigo, nome, ementa } }` no próprio curso. |
| `POST /{id}/disciplinas/` | `codigo`, `nome` quando nova, `ementa` opcional, `semestre`, `tipo`, `creditos`, `horas`, `min_creditos` (padrão 0) e `pre_requisitos` (lista de IDs curriculares, vazia por padrão). Para reaproveitar, envie também `id_disciplina_reaproveitada` com o ID confirmado. Sem esse campo, a intenção é cadastrar um código novo. O backend confere a correspondência entre código e ID no curso dentro da transação. Um código que passou a existir ou um ID confirmado que deixou de corresponder retorna HTTP 409. A criação retorna o detalhe com HTTP 201. |
| `PATCH /{id}/disciplinas/{item}/` e `DELETE /{id}/disciplinas/{item}/` | O PATCH aceita os campos curriculares e edita o cadastro geral quando permitido. Ambos devolvem o detalhe confirmado com HTTP 200. |

Em `acoes`, `null` indica ação disponível e uma mensagem indica o motivo do bloqueio. O detalhe inclui `disciplinas` com ementa, créditos mínimos, IDs de pré-requisitos, `campos_gerais_bloqueados` e `motivo_exclusao`. Erros de validação retornam HTTP 400 e conflitos de estado ou vínculos retornam HTTP 409. As escritas reavaliam as condições dentro da transação. Os caminhos públicos de consulta, cadastro, perfil e planejamentos continuam disponíveis. As respostas de matrizes deixam de incluir `versao`.

### Migração e concorrência

- A primeira tentativa de aplicar `matrizes.0003_remover_versao` no Supabase falhou porque o Django procurava `chk_matriz_versao`. O diagnóstico de leitura encontrou `matriz_versao_check` e `matriz_id_curso_titulo_ano_versao_key` e retornou zero grupos duplicados.
- A `0003` corrigida bloqueia `matriz` e mantém a verificação prévia de duplicidades por curso, título e ano. A introspecção reconhece o par de nomes do Supabase e o par `chk_matriz_versao` e `uq_matriz` criado pelo Django. Confere os tipos e as colunas, interrompe diante de combinações inesperadas e protege as demais restrições. Na mesma transação, cria `uq_matriz` sobre `id_curso`, `titulo` e `ano` e remove `versao` com `RESTRICT`. `SeparateDatabaseAndState` mantém o estado do Django alinhado à estrutura final.
- A `0003` é explicitamente irreversível no Django porque a remoção da coluna elimina os valores de `versao`. Recuperar a estrutura e esses valores exige um backup anterior à aplicação. Planejar uma janela de implantação que coordene o esquema e o código da API.
- Em 3 de dezembro de 2026, o responsável confirmou a aplicação bem-sucedida da `0003` no banco autorizado e a aprovação das verificações posteriores. A rodada de aceitação preservou essa migração.
- As escritas da gestão bloqueiam `Curso` com `FOR NO KEY UPDATE` e depois a matriz, quando existente. Exclusões bloqueiam os itens afetados em ordem crescente de ID antes de reler os vínculos. A US-05 deve usar o mesmo bloqueio de curso antes de ler matrizes ou gravar publicação, encerramento ou itens de oferta. O bloqueio de curso é compatível com o bloqueio de chave estrangeira durante o cadastro de aluno.
- O cadastro segue bloqueando a matriz ao verificar a vigência. A criação de planejamento mantém a ordem aluno → matriz. A inclusão de disciplina planejada mantém o bloqueio do planejamento primeiro e bloqueia depois o item curricular, para que a exclusão espere pela inclusão e releia o vínculo. A gestão curricular consulta os vínculos após bloquear matriz e itens e evita bloquear linhas de aluno ou planejamento.
- O frontend usa o detalhe devolvido pela API após a escrita e invalida as listas pública e privada do curso e o catálogo afetado. Após falha com resultado incerto, invalida as mesmas chaves e exige nova leitura antes de permitir outra escrita. O cache privado continua separado por sessão e usuário. Outros navegadores ou abas podem usar valores anteriores até uma nova consulta, respeitando a validade de 60 segundos dos caches.

### Validação e aceitação

- A referência acessível neste checkout foi `referencia-visual-us01`. A ordem de importação no protótipo aplicava `coordenacao.css`, a revisão de estado e oferta e, por fim, `revisao-matrizes-parte5-r2.css` e `revisao-matrizes-parte5-r3.css`. A cópia contém os estilos e a entrada do protótipo. Os componentes e as regras TypeScript solicitados da Coordenação não estavam disponíveis.
- Os 38 testes frontend passaram, incluindo os 36 anteriores. TypeScript, build Vite, `manage.py check` e `manage.py makemigrations --check --dry-run` passaram. O grafo da migração foi conferido offline e dois testes de backend sem banco verificaram a validade dos pré-requisitos e a detecção de duplicidades na migração.
- Os 18 testes de integração descobertos aguardam PostgreSQL isolado e autorizado. Use um cluster descartável em loopback e configure `TRILHA_TESTE_POSTGRES=1`, `TRILHA_TESTE_PG_PORT`, `TRILHA_TESTE_PG_USUARIO` e, se aplicável, `TRILHA_TESTE_PG_SENHA`. Em `backend/`, execute `python manage.py test apps.matrizes apps.planejamentos --settings=config.settings_isolado`. O runner cria e remove o banco `trilha_us03_isolado`. A mesma configuração também permite conferir `migrate --plan` depois de autorizado o cluster. A validação offline usa o backend `dummy` com a variável de habilitação desativada.
- Após a correção da `0003`, `manage.py check`, `manage.py makemigrations --check --dry-run`, a conferência do grafo e do estado final e cinco testes offline passaram. Cinco testes adicionais foram preparados para PostgreSQL isolado. Eles cobrem os dois pares reais de nomes, duplicidades, índice de expressão dependente e rollback diante de uma dependência externa. Execute apenas esse conjunto com `python manage.py test apps.matrizes.test_migracao_0003.Migracao0003PostgreSQLTest --settings=config.settings_isolado` no ambiente isolado descrito acima.
- Na aceitação, usar dois coordenadores de cursos diferentes e uma sessão de aluno. Criar e editar um rascunho, vincular uma disciplina existente, configurar pré-requisitos, testar a vigência antes e durante uma publicação e verificar a edição de créditos de um item já planejado. Conferir a confirmação de exclusão e a alternativa de arquivamento, o acesso ao planejamento original e a recuperação após perda da resposta. Repetir no teclado e em tela estreita.

### Rodada consolidada de aceitação

- A listagem usa as cores e os ícones do perfil do coordenador, com legenda compacta e contagens lado a lado. As ações de vigência e exclusão ficam nos cartões. Tornar vigente abre um aviso quando há impedimento ou pede confirmação quando a matriz está apta. Gestão de ofertas abre a tela de funcionalidade em desenvolvimento, com retorno para matrizes.
- Criação e edição compartilham a seção Dados gerais e os campos compactos. A criação abre o detalhe com o ID devolvido pela API. A lista de disciplinas e o painel de pré-requisitos retomam a composição visual da referência. Os formulários usam o aviso existente e indicadores de foco e erro próprios.
- Os 44 testes frontend passaram, incluindo os 38 anteriores e seis cenários de reaproveitamento e vigência. TypeScript e build Vite passaram. Em Edge headless a 390 px, com API simulada em localhost, passaram a navegação de Ofertas, o aviso de vigência, a confirmação e cancelamento de reaproveitamento, o descarte de resposta antiga, a seleção de pré-requisito, a validação com foco e a abertura do detalhe após criação.
- `manage.py check`, `manage.py makemigrations --check --dry-run` e cinco testes sem banco passaram novamente. Dois testes adicionais de integração cobrem a gravação concorrente entre consulta e associação e a confirmação de ID incompatível. Eles aguardam execução em PostgreSQL isolado.

## Ferramentas de desenvolvimento

ChatGPT: planejamento, requisitos, arquitetura e revisão.

Codex: implementação local, testes automatizados e relatório técnico.

Responsável pelo projeto: revisão do Git, testes funcionais e aprovação.

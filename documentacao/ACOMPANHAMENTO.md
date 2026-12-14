# Acompanhamento do desenvolvimento — Trilha

## Metodologia

Cada etapa segue para aceitação. O responsável liberou o bloco US-02, US-06, US-07, US-08, US-09 e US-14 para continuidade do desenvolvimento após validar a correção de Planejar no navegador. Os refinamentos visuais e os demais testes manuais seguem para a rodada consolidada.

## Ordem das histórias

US-01 → US-03 → bloco US-02, US-06, US-07, US-08, US-09 e US-14 → US-04 → revisão geral do sistema → retomada das histórias pendentes.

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

Integrada à `main` no merge `1eb87621c884822c76a451eba1b7ae2a85837bf0`, base da branch `desenvolvimento/fluxograma-aluno`. A migração `matrizes.0003_remover_versao` foi aplicada com sucesso ao banco autorizado, conforme confirmação do responsável. Os refinamentos visuais restantes foram adiados pelo responsável. As pendências de integração em PostgreSQL isolado continuam registradas abaixo.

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
| `POST /` | `titulo`, `ano` e `qtd_optativas_necessarias` (padrão 0). A US-04 acrescenta o modelo opcional descrito abaixo. Retorna detalhe com HTTP 201. |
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

## US-02, US-06, US-07, US-08, US-09 e US-14 — Matriz ativa e progresso do aluno

As seis histórias foram integradas à `main` pelo merge `60b1739` e **liberadas para continuidade do desenvolvimento** pelo responsável. A US-04 foi definida como a próxima implementação, na branch `desenvolvimento/us-04` criada a partir desse commit, que também contém as US-01 e US-03. As pendências de aceitação do bloco permanecem registradas nesta seção.

- **US-02.** O Perfil permite escolher outra matriz vigente do curso. A confirmação apresenta a origem, o destino e a preservação do histórico. Uma matriz ativa arquivada continua utilizável até o aluno trocar seu vínculo. A troca atualiza a sessão e a elegibilidade para criar planejamentos. Cada planejamento mantém a matriz original.
- **US-06 e US-07.** O fluxograma organiza obrigatórias por semestre e optativas selecionadas em Minhas optativas. O foco destaca as relações transitivas nos modos Caminho completo, Pré-requisitos e Disciplinas posteriores. O painel de detalhes informa ementa, carga horária, requisitos e situação. As setas contornam colunas intermediárias e são recalculadas com a geometria do painel e o zoom. O mapa acompanha a tela cheia nativa quando disponível e usa ampliação por CSS como alternativa.
- **US-08 e US-09.** As regras acadêmicas usam o currículo atual e os registros do aluno. Os estados persistidos são CURSADA, CURSANDO e A_CURSAR. Uma disciplina A_CURSAR é liberada quando todos os pré-requisitos estão cursados e o mínimo de créditos está satisfeito. O painel indica requisitos pendentes em registros históricos sem alterar a situação registrada. Uma correção pode melhorar o progresso mesmo quando há outra pendência histórica. A retirada de uma conclusão exige revisar antes qualquer dependente direto cursando ou cursado, e não pode aumentar o déficit de créditos de outra disciplina nessas condições.
- **US-14.** Escolher uma optativa registra a intenção de cursá-la. Optativas cursadas ou cursando aparecem selecionadas e só podem ser removidas da seleção depois de voltar a A_CURSAR. A meta conta conclusões e a lista aceita escolhas acima dela. O planejamento continua independente dessas escolhas.
- **Coordenação.** A sessão abre em Gestão de matrizes curriculares. O cabeçalho mantém conta, curso e saída. A ação Gestão de ofertas continua acessível. A navegação do aluno mantém Fluxograma, Matrícula, Planejar e Perfil.

### Contratos e sincronização

Os caminhos usam o prefixo `/api/v1`. As novas rotas usam `SomenteAluno` e identificam o aluno pela conta autenticada.

| Método e caminho | Entrada e resposta |
| --- | --- |
| `PATCH /me/matriz-ativa/` | Recebe `id_matriz_anterior` e `id_matriz_ativa`. Confere o vínculo esperado e o destino vigente do curso. Retorna o perfil confirmado com HTTP 200. |
| `GET /me/progresso/` | Retorna `matriz`, `disciplinas`, `resumo` e `bloqueado_por_oferta`. Disciplinas trazem `id_item_matriz`, código, nome, ementa, semestre, créditos, horas, tipo, mínimo de créditos, IDs de pré-requisitos e IDs pendentes, créditos elegíveis, situação, seleção e indicador de inconsistência. |
| `PATCH /me/progresso/disciplinas/{id_item_matriz}/` | Aceita `situacao` canônica. Retorna a visão de progresso confirmada. |
| `PATCH /me/progresso/optativas/{id_item_matriz}/` | Aceita `optativa_selecionada` booleana. Retorna a mesma visão de progresso. A situação acadêmica do item permanece independente. |

- O contrato anterior de `GET /me/` e de alteração de nome em `PATCH /me/` continua disponível. Erros de validação retornam HTTP 400. Matriz esperada divergente, item fora da matriz ativa e bloqueio de escrita por oferta retornam HTTP 409.
- A regra de oferta efetiva é compartilhada com a US-03. O curso deve ter uma oferta PUBLICADA com encerramento ausente ou posterior à hora da consulta. A oferta efetiva impede trocar matriz ou alterar situação. Selecionar ou remover uma optativa A_CURSAR continua permitido.
- A US-03 e as novas escritas usam o serviço de ofertas para adquirir `FOR NO KEY UPDATE` no curso. As novas escritas adquirem depois o bloqueio do aluno e releem o vínculo. A trava do curso estabiliza matriz, itens, pré-requisitos e oferta durante essas escritas. Essas operações seguem curso → aluno e dispensam travas explícitas adicionais em matriz ou itens. A ordem de criação e inclusão de itens em planejamentos permanece como documentada na US-03. Na US-05, as escritas de oferta devem adquirir a mesma trava de curso antes de validar e gravar a oferta.
- Fluxograma e Perfil compartilham um snapshot por identidade da sessão, matriz ativa e revisão do vínculo. O cache em memória tem validade de 30 segundos. Alterações válidas usam a resposta do servidor. Trocar o vínculo invalida o progresso e o catálogo privado. Após um resultado incerto ou conflito, a interface exige uma nova leitura antes de outra escrita e preserva o resultado confirmado do servidor. Uma leitura que encontra outra matriz sincroniza o perfil por `GET /me/`.
- Abas e navegadores não recebem atualizações em tempo real. Fluxograma e Perfil reconsultam ao voltar à aba e permitem recuperar erros e atualizar o bloqueio por oferta. Uma aba aberta pode exibir dados anteriores até uma nova leitura. O servidor revalida todas as escritas com o vínculo e a oferta atuais.

### Fórmulas e modelagem

- Créditos concluídos e horas cumpridas somam os valores curriculares atuais de todos os itens CURSADA da matriz ativa, cada item uma vez. Optativas concluídas acima da meta continuam nesses totais. Horas iguais a zero são contabilizadas como zero. A elegibilidade desconta os créditos do próprio item quando ele já está CURSADA.
- O percentual geral mede cumprimento por quantidade. O numerador é obrigatórias concluídas mais o menor valor entre optativas concluídas e a meta. O denominador é o total de obrigatórias mais a meta. O resultado é arredondado para baixo. Quando o denominador é zero, o currículo está 100% cumprido. O Perfil mostra as horas efetivamente cumpridas, sem projetar a carga total das optativas que o aluno ainda pode escolher.
- A migração `progresso.0002_selecao_optativas` acrescenta `optativa_selecionada` com padrão falso e preenche as optativas CURSADA ou CURSANDO. As referências locais do banco declaram `situacao` como texto sem enumeração. A migração verifica os valores existentes antes de criar `chk_progresso_situacao` e interrompe a transação com os valores divergentes e suas contagens para revisão, se necessário. A atualização preserva IDs, datas, situações e vínculos.
- A ausência de linha representa A_CURSAR. Leituras e operações idempotentes dispensam inserir linhas. Ao desmarcar uma optativa, a linha existente é preservada, inclusive quando estiver a cursar. As proteções de progresso da US-03 continuam impedindo a exclusão física de itens ou matrizes com esses vínculos.
- Reverter a `0002` para `0001` remove o campo de seleção e sua informação independente, além da nova restrição de situação. As linhas e situações existentes permanecem. Reaplicar a migração recupera somente as seleções deriváveis das optativas CURSADA ou CURSANDO.

### Validação, implantação e aceitação

- Todos os componentes e estilos solicitados de `referencia-prototipo/src` foram consultados, incluindo a ordem em `main.tsx`. As verificações de interface usaram os componentes do Trilha com API simulada.
- Em `frontend/`, passaram `npm run verificar`, `npm run testar` (55 testes, incluindo os 44 anteriores) e `npm run build` (86 módulos). `node ferramentas/testar-fluxograma-navegador.mjs` passou no Edge headless com API local simulada. Cobriu confirmação e cancelamento de troca, matriz arquivada, os três modos de setas, zoom, ampliação alternativa à tela cheia, situação, zero horas, edição de seleção durante oferta, resumo do Perfil, responsividade a 390 px e navegação da Coordenação. O teste usa o Edge instalado por padrão. Pode-se indicar outro executável compatível com `TRILHA_TESTE_NAVEGADOR`.
- Com `config.settings_isolado` e PostgreSQL desabilitado, passaram `manage.py check`, `manage.py makemigrations --check --dry-run` e 11 testes sem banco. O grafo, a dependência de `matrizes.0003` e o estado final de `progresso.0002` foram verificados com `MigrationLoader(None)`.
- Sete testes de integração da API estão preparados e aguardam PostgreSQL isolado, descartável e autorizado. Nesse ambiente, em `backend/`, executar `python manage.py test apps.progresso.tests.ProgressoAPITest --settings=config.settings_isolado`. As pendências de integração, concorrência real e aceitação da US-01 e da US-03 continuam conforme os registros anteriores.
- No ambiente autorizado, o responsável pode conferir os valores preexistentes com `SELECT situacao, COUNT(*) FROM progresso GROUP BY situacao ORDER BY situacao;`. Em `backend/`, verificar o plano com `python manage.py migrate progresso 0002_selecao_optativas --plan` e, após a revisão, aplicar com `python manage.py migrate progresso 0002_selecao_optativas`. A migração deve anteceder a execução do backend desta entrega no ambiente de aceitação. O plano do banco autorizado, a aplicação da migração, a tela cheia nativa e a aceitação manual permanecem pendentes.
- Roteiro único de aceitação. Entrar como coordenador, verificar a Gestão de matrizes e abrir Ofertas. Entrar como aluno com duas matrizes vigentes no mesmo curso, registrar progresso, selecionar optativas e criar ou abrir um planejamento. Testar cancelamento e confirmação da troca no Perfil, conferir Fluxograma e Planejar e voltar à matriz original para confirmar a restauração da visualização do histórico. Usar teclado e tela estreita para selecionar cartões, alternar os três caminhos, abrir detalhes e testar zoom e tela cheia. Verificar pré-requisitos, crédito mínimo, proteção contra retirada de conclusão, totais e meta. Com oferta publicada preparada no ambiente autorizado, conferir bloqueio de situação e matriz, seleção de A_CURSAR permitida e desbloqueio após prazo, encerramento ou cancelamento. Em duas abas, verificar a atualização ao voltar e a rejeição segura de escrita desatualizada.

### Correção de aceitação — Planejar por matriz ativa

- A listagem, o detalhe e as operações de planejamento usam a matriz ativa do aluno. Planos de outras matrizes retornam HTTP 404 nas rotas de detalhe, semestres e itens. Os dados permanecem na matriz original e voltam a ficar disponíveis quando ela se torna ativa novamente. Uma matriz ativa arquivada permite consultar e editar os planos existentes. Criar um plano continua exigindo uma matriz ativa VIGENTE.
- A criação mantém a ordem aluno → matriz. As demais escritas bloqueiam primeiro o aluno, revalidam a matriz ativa e só então bloqueiam o planejamento e, quando necessário, o item curricular. A troca de matriz mantém a ordem curso → aluno. As proteções de vínculos históricos da US-03 continuam valendo.
- Ao confirmar a mudança na sessão, Planejar descarta lista, seleção, detalhe e respostas pendentes do vínculo anterior. As leituras de planejamentos enviam `Cache-Control: no-store`. Fluxograma e Perfil continuam sincronizados pela sessão.
- Passaram `npm run verificar`, `npm run testar` (58 testes, incluindo os 55 anteriores) e `npm run build`. Com `config.settings_isolado` e PostgreSQL desabilitado, passaram `manage.py check`, `manage.py makemigrations --check --dry-run` e 13 testes sem banco. Os três novos testes de integração de Planejar aguardam PostgreSQL isolado, descartável e autorizado.
- O responsável validou no navegador a correção dos planejamentos por matriz ativa. Por sua decisão, os refinamentos visuais e os demais testes manuais do roteiro do bloco seguem pendentes para a revisão consolidada após a US-04.

### Decisão futura para US-05 e US-11 — Optativas na matrícula

A consulta de ofertas deve considerar todas as optativas ofertadas que pertencem à matriz ativa do aluno. A elegibilidade deve aplicar pré-requisitos, créditos mínimos, situação acadêmica e as demais regras de matrícula. Uma optativa ofertada e elegível fica disponível mesmo sem seleção no fluxograma. Uma optativa selecionada que esteja fora da oferta fica indisponível para matrícula. O campo `optativa_selecionada` é independente da oferta e fica fora dos critérios de filtragem e elegibilidade.

## US-04 — Cópia de disciplinas entre matrizes

Implementada em `desenvolvimento/us-04`, **validada pelo responsável no navegador e liberada para integração à `main`**. O formulário compacto, em uma página, permite começar do zero ou escolher uma matriz do mesmo curso em qualquer uma das três situações. A coordenação consulta somente o detalhe do modelo escolhido, com descarte de respostas da origem ou sessão anterior. Trocar de modelo limpa a seleção. A prévia distingue escolhas explícitas de pré-requisitos automáticos e permite conferir o resultado antes de gravar.

### Contrato e regras da cópia

- `GET /api/v1/matrizes/gestao/{id}/?modelo=1` inclui `revisao_curriculo`, a impressão digital do currículo consultado, e `motivo_copia`, uma mensagem quando o modelo é inconsistente ou `null` quando é válido. O detalhe padrão mantém seu formato anterior.
- `POST /api/v1/matrizes/gestao/` mantém `titulo`, `ano` e `qtd_optativas_necessarias`. Ao criar com modelo, envie juntos `id_matriz_origem`, `ids_itens_origem` com os IDs curriculares escolhidos explicitamente e `revisao_curriculo` recebida no GET da origem. A lista pode ser vazia. Para começar do zero, omita os três campos. O PATCH rejeita esses campos.
- A API valida o papel de coordenador, o curso da origem, os dados gerais e a unicidade de nome e ano. Origem indisponível ou de outro curso retorna HTTP 404, itens de outra matriz retornam HTTP 400 e currículo alterado ou inconsistente retorna HTTP 409. Uma seleção desatualizada exige nova consulta.
- O servidor calcula os pré-requisitos transitivos a partir da origem e rejeita relações externas e relações que contrariem a ordem de semestres, incluindo ciclos. Uma escolha explícita permanece quando deixa de ser necessária para outra disciplina. A criação permite rascunhos incompletos, inclusive durante oferta publicada e com disciplinas ofertadas.
- O rascunho preserva os dados gerais informados e reaproveita cada `Disciplina` do catálogo. Cada `MatrizDisciplina` recebe um novo ID e preserva semestre, créditos, horas, tipo e mínimo de créditos. Os pré-requisitos são reconstruídos somente entre os novos itens. Alunos, progresso, seleção de optativas, planejamentos, ofertas e vínculos históricos ficam fora da cópia. Nome e ementa seguem protegidos pelos vínculos do cadastro geral.

### Transação e recuperação

- A criação bloqueia primeiro o curso, depois a matriz de origem. As escritas da gestão curricular, do progresso e do vínculo acadêmico já compartilham o bloqueio inicial do curso. Isso estabiliza a leitura curricular e preserva a ordem de bloqueios existente. A revisão é recalculada sob os bloqueios antes de gravar. A matriz, os itens e os pré-requisitos são persistidos numa transação única, com inserções em lote para itens e relações.
- A resposta HTTP 201 fornece o ID e o detalhe do rascunho. O frontend invalida os caches da gestão, abre o detalhe confirmado e consulta a listagem atualizada ao voltar. Quando o frontend recebe uma falha de resultado incerto, exige atualizar os dados para conferir se a matriz foi criada antes de permitir outra escrita. A unicidade de nome e ano por curso também protege contra repetições pelo transporte.

### Validação e aceitação

- Passaram `npm run verificar`, `npm run testar` com 60 testes e `npm run build` com 86 módulos. Os 58 testes frontend anteriores foram preservados.
- Foram consultados os componentes, regras e estilos de `referencia-prototipo/src`, com a ordem de importação em `main.tsx`. O cenário em Edge headless passou com a API simulada em loopback. Em 390 px, verificou a abertura do seletor pelo teclado, a consulta sob demanda, a troca de origem com resposta atrasada, a seleção individual e em lote, a revisão transitiva, a abertura do detalhe pelo ID confirmado e a recuperação após interrupção da resposta HTTP 201.
- Com `config.settings_isolado` e PostgreSQL desabilitado, passaram `manage.py check`, `manage.py makemigrations --check --dry-run` e 16 testes sem banco, incluindo os 13 anteriores. O grafo offline manteve `matrizes.0003` e `progresso.0002` como últimas migrações dos respectivos apps.
- Foram descobertos nove novos testes de integração da US-04. A execução, a validação de concorrência real e o plano conectado de migrações aguardam PostgreSQL descartável e autorizado. Nesse ambiente, em `backend/`, executar `python manage.py test apps.matrizes.test_copia.CopiaMatrizesPostgreSQLTest --settings=config.settings_isolado` seguindo a configuração de loopback da US-03.
- Para a revisão funcional, fica registrado o roteiro manual da US-04. Criar um rascunho vazio, repetir com uma origem arquivada, conferir uma cópia transitiva e outra integral, alterar os dados curriculares da cópia e conferir a origem. Testar a recuperação após conflito ou perda da resposta, teclado e tela estreita.

## Revisão geral do sistema

O desenvolvimento de novas histórias fica temporariamente suspenso para a revisão geral do Trilha. Os refinamentos visuais e os testes manuais que continuam pendentes serão tratados nas etapas correspondentes.

0. Consolidação da versão atual.
1. Revisão funcional completa.
2. Diagnóstico de arquitetura, desempenho e interface.
3. Refatoração estrutural.
4. Otimização de desempenho.
5. Revisão e padronização visual.
6. Validação final.

As histórias US-10, US-05, US-11, US-12 e US-13 serão retomadas após a revisão.

### Revisão funcional — aprovação e escopo

- O responsável aprovou no navegador as partes 1 a 6 e a parte 8 da revisão funcional manual. A revisão funcional manual está concluída dentro do escopo atual.
- Por decisão de escopo, foram adiadas a continuidade do desenvolvimento dos planejamentos e a parte 7 da revisão funcional, dedicada a esse fluxo. A aba Planejar permanece na navegação do aluno e apresenta temporariamente o mesmo painel de funcionalidade em desenvolvimento da aba Matrícula.
- A implementação da US-01 continua no projeto. Telas, regras, mecanismos de invalidação e isolamento, testes, endpoints protegidos e dados existentes são preservados. A tela de planejamentos fica fora da interface disponível e o acesso à aba deixa de consultar planejamentos.
- A edição do nome no Perfil permanece adiada. O nome permanece informativo, com a troca de matriz ativa e os indicadores acadêmicos disponíveis.
- O responsável anotou os ajustes visuais identificados durante a revisão. Eles serão tratados na etapa de revisão e padronização visual.
- O ajuste passou em `npm run verificar`, `npm run testar` com 60 testes e `npm run build` com 76 módulos. Com PostgreSQL desabilitado, passaram `manage.py check`, `manage.py makemigrations --check --dry-run` e os 16 testes Django sem banco. O Edge headless com API simulada confirmou as quatro abas, o painel compartilhado, a ausência de consultas ao acessar Matrícula e Planejar, o nome informativo, a troca de matriz e a atualização dos indicadores acadêmicos.
- Os testes de integração em PostgreSQL isolado foram adiados devido à apresentação acadêmica de 04/12/2026 e seguem pendentes de execução. As validações relacionadas às ofertas permanecem registradas nas histórias.
- A próxima etapa é o diagnóstico técnico de arquitetura, desempenho e interface. Os testes em PostgreSQL isolado deverão ser retomados antes das alterações estruturais da refatoração.

### Revisão acelerada antes da apresentação

- O responsável autorizou a revisão acelerada de arquitetura, desempenho e interface antes da apresentação de 04/12/2026. A base é o merge `0c64dc3` do PR #5 e a branch de trabalho é `revisao/ajustes`.
- A decisão vigente adia os testes em PostgreSQL isolado para depois da apresentação e suspende temporariamente a condição registrada acima. Os testes de integração e concorrência real seguem pendentes de execução.
- A Etapa 2, diagnóstico técnico do frontend e do backend, foi concluída e aprovada pelo responsável. A priorização considerou a revisão estática, os resultados da API simulada e o impacto na apresentação.

### Etapa 3 — Refatoração estrutural do frontend

- **A1.** O único ponto de montagem do Perfil atende alunos. A tela passa a receber `PerfilAluno` e o ramo inacessível da coordenação foi removido. O ícone e as situações de matriz passaram para `funcionalidades/curriculo`. Os indicadores acadêmicos e a troca de matriz continuam no Perfil do aluno.
- **A2.** A Coordenação ganhou componentes locais para listas, cartões, indicador de matriz, estados de consulta e confirmações com `DialogoTrilha`. `TelaCoordenacao` mantém a coordenação de navegação, consultas, escritas e restauração de foco. Os rótulos de tipo de disciplina usados nos formulários e na listagem ficaram em `regrasFormularios.ts`.
- **A3.** `funcionalidades/progresso` passou a reunir `useProgresso`, o repositório, os tipos e `FeedbackProgresso`. Perfil e Fluxograma usam a mesma instância de estado e cache, com validade de 30 segundos. Os quatro arquivos foram movidos com o conteúdo preservado. O teste do repositório passou a importar o novo caminho.
- `npm.cmd run verificar` e `npm.cmd run testar` passaram após cada bloco, com 60 testes e zero falhas. `npm.cmd run build` passou com 82 módulos após nova execução autorizada, pois o sandbox retornou `spawn EPERM` ao iniciar o esbuild.
- O Edge headless passou com API simulada em loopback. O roteiro confirmou entrada por papel, abas temporárias, Perfil, troca de matriz, situação acadêmica, optativas, cópia curricular e recuperação de resposta perdida. A regressão acrescentada confirmou edição de matriz e disciplina, exclusão protegida sem requisição de escrita e restauração de foco. Os testes de PostgreSQL isolado continuam pendentes.
- A proposta A4 de reorganização do backend e revisão de dependências permanece pendente. As otimizações D1–D6 e as propostas visuais V1–V4 aguardam suas respectivas etapas. A Etapa 4 — Otimização de desempenho será a próxima após aceitação da refatoração pelo responsável.

### Etapa 4 — Otimização de desempenho

- O responsável aprovou a Etapa 3 após validação automatizada e funcional no navegador. A otimização partiu do commit `df51d71` na branch `revisao/ajustes`.
- **D1 e D3, Gestão de matrizes.** Lista e detalhe reaparecem imediatamente quando há dados válidos. Durante revalidação, os dados anteriores do mesmo recurso permanecem visíveis, com indicador discreto e bloqueio de escritas até a confirmação. O cache em memória reutiliza `CacheConsultas`, com 15 segundos de validade para limitar a exposição a mudanças externas nas ações. A chave combina a geração da sessão, o usuário, o curso e, para detalhes, o ID da matriz. Há limite de uma lista e 16 detalhes. O logout e uma mudança de sessão descartam leituras pendentes e resultados.
- Uma escrita confirmada publica o detalhe e atualiza o resumo na lista disponível. A lista é revalidada na próxima consulta para confirmar o conjunto e a ordem do servidor. A exclusão remove o detalhe. Cópia, inclusão e remoção de associações ou exclusão de matriz vencem os demais detalhes do curso porque podem alterar a proteção de disciplinas compartilhadas. Conflitos e resultados incertos vencem as leituras da gestão e exigem novo GET. Modelo de origem e consulta de código continuam indo à API.
- **D3, progresso.** O cache segue com 30 segundos. Uma leitura válida deixa de acionar carregamento. `focus` e `visibilitychange` de um mesmo retorno compartilham a revalidação em uma janela de 250 ms. Atualizações explícitas, recuperação e outros retornos continuam consultando o servidor. A troca de matriz e as escritas confirmadas preservam a sincronização existente.
- **D2.** `planejamentos.css` passou a ser importado por `TelaPlanejamentos`. O build confirmou que os estilos exclusivos saíram do CSS inicial. Com um único recurso de cada tipo, o JavaScript passou de 299,57 para 303,23 kB (gzip de 91,38 para 92,62 kB) e o CSS de 66,93 para 48,83 kB (gzip de 13,17 para 10,25 kB). O total inicial de JS e CSS passou de 366,50 para 352,06 kB (gzip de 104,55 para 102,87 kB). Planejar continua preservado com seu painel temporário.
- **D4.** O Fluxograma reutiliza os índices de pré-requisitos e dependentes enquanto a lista de disciplinas da visão permanece a mesma. Em Node, com 120 disciplinas e 30 seleções por amostra, a comparação local registrou mediana de 0,491 ms antes e 0,139 ms no ensaio final em 30 amostras por versão. Esse ensaio mede cálculo, sem pintura, geometria ou tempo de carregamento real. A geometria, os filtros, os cartões e o carregamento de código por funcionalidade ficaram para uma investigação com evidência de custo.
- **Comparação simulada.** Listar, abrir, voltar e reabrir na gestão passou de quatro para dois GETs com o cache válido. O par consecutivo de eventos de retorno passou de dois para um GET. As escritas medidas e a troca de matriz mantiveram as contagens anteriores. O Edge confirmou abertura fria e falha de revalidação com atraso configurado de 300 ms, além de recuperação por GET sem reenviar escrita. O atraso é apenas da simulação.
- **Validação.** TypeScript e os 69 testes frontend passaram. O build de produção passou com 81 módulos em 579 ms após execução autorizada fora do sandbox, que havia retornado `spawn EPERM`. O Edge headless com API local simulada passou os cenários de gestão, Perfil, Fluxograma, zoom, tela cheia, ofertas, recuperação e navegação responsiva. O roteiro estabilizou o clique de tela cheia com verificação de visibilidade e estado explícito do botão do mouse. Nenhuma latência de produção foi medida.
- **Pendências.** D5 foi adiado porque prazos globais exigem critérios distintos para leitura, autenticação e escrita e validação sob latência representativa. D6 e os testes em PostgreSQL isolado seguem pendentes para depois da apresentação. A Etapa 5 — Revisão visual e UX será a próxima após aprovação do responsável.

### Etapa 5 — Parte 1 · Login, cadastro e navegação inicial

- Login e cadastro passaram a usar o mesmo painel com largura máxima de 420 px e padding horizontal de 16 a 30 px. Campos e seletores medem 46 px, botões de acesso medem 44 px e o símbolo mede 40 px. O login usa 12 px entre campos, o cadastro usa 10 px e a marca tem 18 px de margem inferior. Os painéis crescem com o conteúdo e a página permite rolagem vertical em janelas baixas.
- `CarregamentoSobreposto` usa um diálogo modal acessível com fundo branco a 65% e cinco círculos de 14 px, espaçados em 10 px. A pulsação de 1,5 s segue o conceito atribuído a adamgiebl, da Uiverse.io, com as cores do Trilha e suporte a movimento reduzido. A sobreposição acompanha apenas os envios de login e cadastro após validação local. Os botões mantêm texto e aparência, e a combinação de formulário inerte, botões desabilitados e guarda de envio impede duplicidade. O carregamento de cursos e matrizes continua nos seletores.
- A confirmação de cadastro reutiliza `AvisoAcesso` em uma notificação superior com fechamento antecipado e duração total de quatro segundos. O login recebe o e-mail retornado pela API e o foco vai para a senha. As mensagens de erro continuam no formulário até nova ação.
- A página inicial é definida por papel na montagem da área autenticada. Alunos abrem no Fluxograma, inclusive após restaurar a sessão ou resolver um destino inválido. Coordenadores abrem na Coordenação. A troca de matriz ativa conserva a aba selecionada.
- `npm.cmd run verificar` e `npm.cmd run testar` passaram com 70 testes e zero falhas. `npm.cmd run build` passou com 83 módulos após execução autorizada fora do sandbox, que retornou `spawn EPERM` ao iniciar o esbuild na primeira tentativa.
- O roteiro Edge headless com API simulada passou em 1366×768, 1920×1080, 390×844 e 320×568, com rolagem também verificada em 320×420. Cobriu falhas locais e da API, respostas pendentes controladas, prevenção de duplicidade, teclado, movimento reduzido, confirmação de cadastro, foco, rótulos, exibição da senha e navegação por papel. O estilo de autofill foi verificado com a pseudoclasse forçada no DevTools e pelos atributos `autocomplete`. A sugestão de um gerenciador de senhas real segue para validação manual.
- A Parte 2 da revisão visual aguarda o aceite do responsável. Os testes em PostgreSQL isolado seguem pendentes.

### Etapa 5 — Parte 2 · Recuperação de falhas e Gestão de matrizes

- O responsável aprovou a Parte 1 no commit `f5c37fc`. A Parte 2 parte desse commit na branch `revisao/ajustes`.
- O cadastro passou a mostrar um aviso persistente junto ao seletor quando a consulta de cursos falha, orientando a atualizar a página. A lista vazia tem estado próprio. O cancelamento e o cache de cursos continuam ativos, assim como a recuperação da consulta de matrizes.
- A Gestão usa os grupos Vigentes, Rascunhos e Arquivadas, com contagens e ordenação por ano decrescente e título. Os cartões são brancos, com etiqueta de situação e ações independentes. O calendário, a lixeira, os botões institucionais e as linhas compactas de disciplina seguem a composição final do protótipo. A criação e a edição usam os mesmos campos em proporção aproximada de 3:1:1 em desktop e reorganizam a grade em telas estreitas. Dados permanentemente bloqueados usam rótulo e valor.
- A criação exibe `CarregamentoSobreposto` durante a escrita validada e retorna à lista após confirmação. A lista reaproveita o resumo publicado pelo repositório e revalida o conjunto com as guardas existentes. Erros confirmados e respostas incertas mantêm o usuário no formulário até ação explícita. O resultado incerto exige consulta de recuperação.
- `NotificacaoTemporaria` compartilha a confirmação aprovada no cadastro com a Coordenação. Sucessos duram quatro segundos. Impedimentos confirmados de vigência mostram a advertência do servidor por seis segundos. Cada ocorrência reinicia o temporizador, e o X permite fechamento antecipado.
- A proteção de alterações não salvas compara campos, origem e seleções contra os valores confirmados e trata pré-requisitos como conjuntos. Voltar, Cancelar, X e Escape preservam o formulário até a decisão. A revalidação mantém valores em edição, e o salvamento confirmado atualiza a referência. Escape fecha primeiro um seletor aberto.
- `npm.cmd run verificar`, `npm.cmd run testar` e `npm.cmd run build` passaram. A suíte passou com 73 testes, incluindo os 70 anteriores. O build passou com 83 módulos após execução autorizada fora do sandbox, que retornou `spawn EPERM` na primeira tentativa.
- O Edge headless com API simulada passou as regressões de acesso e Gestão, incluindo revalidação, cópia, vigência, exclusão, arquivamento, reaproveitamento de disciplina, diálogos, notificações e recuperação. As capturas da Gestão em 1366×768, 1920×1080, 390×844 e 320×568 confirmaram a reorganização dos campos sem transbordamento horizontal.
- Os testes em PostgreSQL isolado seguem pendentes. A Parte 3 aguarda o aceite do responsável.

## Etapa 5 — Parte 2, revisão 1 (aguarda aceite)

- Retirado o X do diálogo compartilhado; Cancelar/Fechar e Escape continuam disponíveis segundo as guardas existentes. O X das notificações temporárias foi mantido.
- Corrigida a cor do texto no hover das confirmações destrutivas. Lista de disciplinas simplificada e ações de edição/exclusão representadas por ícones acessíveis. Seletor de origem com nome, situação e contagem em regiões distintas, conforme a referência visual.
- Restaurados os campos somente para consulta, com readOnly, sem reverter a compactação, a detecção de alterações pendentes ou a composição das escritas.
- A animação de cinco círculos foi compartilhada entre o carregamento sobreposto e os indicadores locais. A sobreposição usa os estados existentes de sessão, Gestão e progresso; revalidações comuns preservam o conteúdo, sem alterar os caches, sem novos GETs e sem atrasos artificiais. Planejar permanece indisponível.
- Validação na cópia isolada do ZIP: TypeScript passou; 73 testes passaram em Node 22 com flags experimentais equivalentes; CSS e sintaxe do roteiro de navegador conferidos. O build Vite foi bloqueado pela ausência do binário Rollup Linux (dependências do ZIP para Windows); o roteiro de navegador atualizado e a aceitação visual precisam ser executados localmente após o build. Nenhum acesso ao Supabase ou aos arquivos de credenciais. PostgreSQL isolado permanece pendente.

## Etapa 5 — Parte 3 · Disciplinas, Fluxograma e Perfil (aguarda aceite)

- Parte 2 e Revisão 1 aprovadas pelo responsável: commit `b51e5e5`, árvore limpa na branch `revisao/ajustes`, 73 testes, TypeScript, build e roteiro Edge aprovados no Windows. PostgreSQL isolado permanece pendente.
- Formulário de disciplina compactado; nome e ementa podem ser preenchidos antes do código. A decisão de reaproveitamento continua explícita, preservando os valores locais até confirmar e mantendo as guardas do catálogo e os campos protegidos. Pré-requisitos e cópia seletiva recuperam a composição visual do protótipo; pendências de semestre continuam bloqueando salvamento e podem ser removidas individualmente.
- Impedimentos de exclusão já confirmados nos dados da API são exibidos como advertências temporárias por seis segundos, sem abrir confirmação nem enviar escrita. Arquivamento permitido, conflitos e recuperação obrigatória preservados.
- Fluxograma: refinamento da densidade de cartões e colunas, seleção, barra de foco, controles, optativas e diálogo de situação com base no protótipo. Mantidas as relações, zoom, tela cheia, situações, elegibilidade, optativas e bloqueios. Nenhuma história pendente reativada.
- Perfil: mantidas as dimensões do crachá da referência (430 px, capa 88 px e avatar 68 px); papel no cabeçalho e nome nos dados; resumo expansível com indicador circular e valores confirmados. Diálogo de troca apresenta matriz atual e aviso curto; lista rola dentro do formulário, sem alterar as opções elegíveis.
- Validação na cópia do ZIP: TypeScript e 73 testes frontend passaram no Node 22 com flags experimentais equivalentes; roteiro de navegador atualizado para os comportamentos intencionais. Build Vite bloqueado pela ausência de Rollup Linux nas dependências Windows; build e roteiro Edge precisam ser executados no computador do responsável. Não houve acesso a banco, credenciais ou backend. Sem alterações de contrato, cache ou sessão.

## Etapa 5 — Parte 3, revisão 1 (aguarda aceite)

- A aplicação do patch inicial da Parte 3, TypeScript, 73 testes, build e roteiro Edge com API simulada foram confirmados pelo responsável no Windows; o aceite visual motivou esta revisão incremental.
- Formulário de disciplina: ordem código, nome, tipo; segunda linha com semestre, créditos, carga horária e créditos mínimos concluídos; ementa abaixo. Grade responsiva sem alteração das validações. Painel de pré-requisitos preservado, com cartões mais compactos e etiqueta de optativa conforme referência.
- Cópia: instrução simplificada, ação única de selecionar/desmarcar todas e revisão expansível com contagem e somente disciplinas incluídas, identificando requisitos automáticos. Preservados os IDs curriculares e as regras de cópia.
- Fluxograma: recuperadas dimensões de referência (coluna 174 px, cartões com mínimo 166 px e intervalo de 24 px), zoom, foco, animação de hover, seleção da optativa pelo cartão e indicador dos créditos mínimos. Mantidos dados confirmados pela API, guardas, modo de tela cheia, detalhes acessíveis e ausência de prioridades sugeridas. Cartões podem crescer para nomes longos; não se afirma equivalência visual pixel a pixel sem navegador.
- Perfil: detalhes de obrigatórias e optativas em frações, apresentados lateralmente no hover; em telas estreitas, abaixo do painel. Abertura por teclado e toque; indicador circular, créditos e horas preservados. Sem contagem de optativas escolhidas nessa informação flutuante.
- Validação local: TypeScript, 73 testes frontend (Node 22 com flags experimentais equivalentes), sintaxe das nove folhas CSS e do roteiro de navegador passaram. Build Vite bloqueado pelo binário Rollup Linux ausente nas dependências Windows do ZIP. Roteiro de navegador ampliado, ainda pendente de execução. Sem alteração de backend, credenciais, contratos, cache ou sessão; PostgreSQL isolado permanece pendente.

## Etapa 5 — Parte 3, revisão 2 (aguarda aceite)

- Aplicação da revisão 1, TypeScript, 73 testes, build e roteiro Edge com API simulada aprovados no Windows. Novos ajustes visuais solicitados exclusivamente no Fluxograma.
- Removida a identificação da matriz sob o título; barra de foco verde-clara, código conforme a situação, modos segmentados e instrução de segundo acionamento como na referência. Controles de zoom e tela cheia com dimensões e cores da referência, preservadas as APIs de tela cheia e zoom.
- Diálogo de disciplina com identidade, divisores, opções de situação, pendências e ementa segundo o protótipo; oferta publicada mantém campos bloqueados e aviso visível. Mantido botão Fechar detalhes, sem X, e recuperação de erros, carga horária real (inclusive zero) e permissões da API.
- Cartões de escolha de optativas compactados (mínimo 150 px de altura, grade com mínimo 195 px por coluna); coluna de optativas escolhidas reduzida para 174 px, mantendo altura dos cartões do mapa. Contador mostra escolhidas e necessárias, com barra de seleção conforme o protótipo, não de conclusão acadêmica. Os cálculos do progresso no Perfil não foram alterados.
- TypeScript, 73 testes frontend no Node 22 com flags experimentais equivalentes, nove CSS e sintaxe do roteiro passaram na cópia isolada. Build novamente bloqueado pelo Rollup Linux ausente no ZIP Windows; roteiro atualizado para os novos controles e contador, ainda não executado. Sem alteração de backend, regras acadêmicas, cache ou contratos; sem acesso ao banco ou credenciais. Validação visual e PostgreSQL isolado permanecem pendentes.

## US-05, US-11 e US-12 — Módulo de matrícula (ajustes implementados; validação manual pendente)

Incremento único desenvolvido pela equipe sobre a versão mais recente. Decisões aprovadas: excluir fisicamente rascunhos; preservar histórico de publicadas; não adicionar motivos/datas de cancelamento nem dados de última alteração; manter somente detalhe visual de oferta nos cartões do Fluxograma (modal sem horários); manter a navegação Matrícula e exibir tela de indisponibilidade quando não houver oferta efetiva; aluno consulta apenas disciplinas da matriz ativa com situação A_CURSAR e requisitos atendidos; optativas não precisam estar previamente selecionadas no Fluxograma. Não implementar seleção provisória, conflitos, alternativas, comparação, persistência de alternativas ou matrícula oficial.

A oferta pertence ao curso, não à matriz. O formulário não possui filtro por matriz; mostra apenas disciplinas ligadas a pelo menos uma matriz VIGENTE do curso e identifica as matrizes correspondentes. A API rejeita disciplina vinculada exclusivamente a rascunhos/arquivadas. Publicação exige disciplina, encontro para cada item, prazo futuro e ausência de outra oferta publicada no curso. Rascunho vazio pode ser excluído fisicamente; itens e encontros são removidos sem afetar o catálogo. Horários aceitam somente os blocos oficiais UECE: manhã AB 07:30–09:10, CD 09:20–11:00, E 11:10–12:00, F 12:00–12:50; tarde AB 13:20–15:00, CD 15:10–16:50, E 17:00–17:50; noite AB 18:30–20:10 e CD 20:20–22:00. O coordenador seleciona vários dias e blocos em uma operação; data usa máscara DD/MM/AAAA. Filtros de Matrícula incluem Todos, Manhã, Tarde e Noite.

Foi criado `frontend/src/infraestrutura/useAtualizacaoAutomatica.ts`: revalida telas ao recuperar foco/visibilidade e no prazo de encerramento conhecido, sem polling periódico. O cache de ofertas conserva validade de 15 segundos, mas isso não agenda consultas nem exibe carregamento repetido. Não há atualização push em tempo real; mudanças feitas em outra sessão são percebidas quando o usuário retorna à janela/aba ou quando ocorre uma revalidação por prazo. Botões de atualização rotineira foram removidos; ações de recuperação após falhas/resultado incerto permanecem. As disciplinas elegíveis da aba Matrícula são filtradas na API. O Fluxograma, em contraste, mantém marca de oferta em todos os itens da matriz necessários à indicação visual, inclusive itens que não podem aparecer como elegíveis na Matrícula.

Não foram criadas tabelas, colunas ou migrações. A US-10 continua sendo simulação integrada ao Planejar, não uma página independente; seus indicadores do backend ainda precisam ser integrados à interface. Detalhes dos contratos e decisões: `documentacao/IMPLEMENTACAO_US05_US11_US12.md`.

Validações realizadas nesta revisão em cópia isolada: TypeScript passou; suíte frontend 84/84 com `node --experimental-strip-types --experimental-test-isolation=none --test "tests/*.test.mjs"`; sintaxe Python verificada com `compileall`; CSS analisado com PostCSS; diff sem erros de whitespace. Os testes backend Django, integração PostgreSQL isolado, concorrência real, build Vite e inspeção visual no navegador ainda precisam ser executados no ambiente Windows/equipe. O build não foi possível neste ambiente Linux porque o ZIP contém dependências Windows e não inclui o binário Rollup Linux. Nenhuma conexão ao Supabase, credencial ou dado da demonstração foi acessado; nenhuma migração foi criada.

## Ferramentas de desenvolvimento


## US-10 — Simulação de semestres

### Implementação do backend — 10/12/2026

A história US-10 foi retomada após a revisão funcional do sistema.

- Prioridade: Alta.
- Dependências: US-06 e US-09.
- Objetivo: permitir ao aluno simular a distribuição de disciplinas em semestres futuros, avaliar a viabilidade acadêmica do planejamento e projetar a conclusão curricular.

### Critérios de aceitação

- O aluno consegue incluir disciplinas pendentes em blocos correspondentes a semestres futuros.
- O aluno consegue reorganizar disciplinas entre os semestres simulados.
- O sistema verifica se os pré-requisitos estão previstos em semestres anteriores do próprio planejamento.
- O sistema valida se o plano simulado respeita os requisitos acadêmicos em cada etapa.

Os quatro critérios possuem implementação e cobertura de testes no backend. A apresentação dos novos resultados na interface será realizada na etapa de integração do frontend.

### Regras de negócio

- A simulação é independente do Fluxograma e não consulta situações acadêmicas reais do aluno.
- Uma disciplina só satisfaz pré-requisitos e créditos mínimos quando estiver prevista em um semestre anterior do próprio planejamento.
- Os semestres são avaliados em ordem crescente.
- As disciplinas de um mesmo semestre utilizam exclusivamente as conclusões disponíveis no início daquele período.
- Pré-requisitos previstos para o mesmo semestre, para semestres posteriores ou ausentes geram avisos quando ainda não foram concluídos.
- A insuficiência de créditos mínimos gera um aviso com o déficit correspondente.
- As inconsistências acadêmicas não impedem a inclusão ou movimentação de disciplinas.
- Disciplinas com requisitos pendentes não são consideradas concluídas na projeção.
- Disciplinas marcadas como cursadas no Fluxograma continuam sujeitas às mesmas regras da simulação; sua situação real não libera requisitos no Planejar.
- A projeção de conclusão curricular considera todas as disciplinas obrigatórias e a meta de optativas da matriz.
- Nenhuma operação de simulação consulta ou altera o progresso acadêmico real.
- As regras existentes de autorização, privacidade, persistência, ordenação e isolamento entre matrizes foram preservadas.
- A recomendação automática de disciplinas permanece fora do escopo da US-10, sendo responsabilidade da US-13.

### Arquitetura

Foi criado o módulo `backend/apps/planejamentos/simulacao.py`, contendo duas funções principais:

- `simular_planejamento()`: realiza a avaliação acadêmica em memória, sem consultas ou escritas no banco durante o cálculo.
- `obter_simulacao_planejamento()`: recupera os dados curriculares, os pré-requisitos e os semestres planejados, sem consultar o progresso real.

O algoritmo reutiliza as funções `avaliar_requisitos()`, `total_creditos_concluidos()` e `resumir_progresso()` do módulo `apps/progresso/regras_academicas.py`.

Não foram introduzidas novas dependências, tabelas ou migrações. Os módulos de progresso acadêmico e gestão curricular não foram modificados.

### Contrato da API

O endpoint `GET /api/v1/me/planejamentos/{id}/` passa a incluir o campo `simulacao` por meio do `DetalhePlanejamentoSerializer`.

Os campos anteriormente disponibilizados permanecem inalterados.

A simulação também está presente no objeto `planejamento_atualizado` retornado pelas operações compatíveis com o parâmetro `?incluir_planejamento=1`.

Os principais campos disponibilizados são:

| Campo | Descrição |
|---|---|
| `creditos_reais_concluidos` | Créditos efetivamente concluídos |
| `creditos_projetados` | Total de créditos reais e conclusões projetadas válidas |
| `novos_creditos_projetados` | Créditos adicionais decorrentes da simulação |
| `horas_projetadas` | Carga horária acumulada projetada |
| `percentual_projetado` | Percentual de cumprimento curricular projetado |
| `possui_pendencias` | Existência de disciplinas planejadas com requisitos pendentes |
| `quantidade_disciplinas_com_pendencias` | Total de disciplinas planejadas com pendências |
| `curriculo_concluido` | Indicação de conclusão curricular na projeção |
| `semestre_conclusao` | Ordem do primeiro semestre em que a conclusão é projetada |
| `obrigatorias_pendentes` | Identificadores das obrigatórias ainda não concluídas |
| `optativas_faltantes` | Quantidade de optativas necessárias para atingir a meta |
| `semestres` | Resultados individuais dos semestres e disciplinas |

O campo `semestre_conclusao` retorna zero quando o currículo já está concluído, um inteiro positivo quando há previsão de conclusão ou `null` quando o planejamento ainda não permite concluir o currículo.

Os avisos acadêmicos são identificados pelos códigos:

- `PRE_REQUISITOS_PENDENTES`;
- `CREDITOS_INSUFICIENTES`.

A projeção pressupõe aprovação nas disciplinas academicamente elegíveis, não constituindo garantia de formatura ou de oferta futura.

### Desempenho

A implementação reutiliza os relacionamentos previamente carregados pelo serviço de detalhe do planejamento.

O teste de desempenho confirmou quatro consultas adicionais durante a serialização do detalhe previamente carregado, tanto no planejamento vazio quanto no planejamento contendo três disciplinas.

Não foram introduzidas consultas individuais para cada disciplina planejada.

### Testes e validação

Foram implementados 26 novos testes automatizados:

- 16 testes unitários do algoritmo de simulação.
- 10 testes de integração envolvendo API, persistência, autorização e desempenho.

Os testes verificam pré-requisitos reais e projetados, créditos mínimos, ausência de dupla contabilização, propagação de pendências, conclusão curricular, movimentação de disciplinas, privacidade e preservação do progresso real.

Resultados:

- 37 testes do módulo de planejamentos aprovados, incluindo os 26 novos testes.
- 49 testes de backend aprovados na rodada final de regressão dos módulos selecionados.
- 60 testes de frontend aprovados na rodada anterior à integração dos novos indicadores.
- Django System Check aprovado.
- Nenhuma nova migração necessária.

Os testes de integração foram executados em PostgreSQL local isolado, com criação e destruição de um banco exclusivo de testes, sem utilização do banco compartilhado do projeto.

### Validação com dados demonstrativos

Foi utilizada uma matriz fictícia com oito disciplinas, cinco obrigatórias e três optativas, totalizando 38 créditos e 646 horas.

Um planejamento contendo seis disciplinas distribuídas em três semestres apresentou:

- 30 créditos planejados.
- 20 créditos projetados válidos.
- 340 horas projetadas.
- 50% de cumprimento curricular projetado.
- Duas disciplinas com pendências acadêmicas.
- Uma disciplina obrigatória e três optativas faltantes para conclusão curricular na projeção.

O resultado confirmou a identificação de pré-requisito pendente no mesmo semestre e a insuficiência de créditos mínimos.

### Arquivos criados

- `backend/apps/planejamentos/simulacao.py`
- `backend/apps/planejamentos/test_simulacao.py`

### Arquivos modificados

- `backend/apps/planejamentos/serializers.py`
- `backend/apps/planejamentos/tests.py`
- `documentacao/ACOMPANHAMENTO.md`

### Pendências e próximas etapas

- Integrar os novos indicadores e avisos acadêmicos ao frontend.
- Refinar a interface do quadro de planejamento.
- Validar a responsividade e a acessibilidade.
- Executar os testes finais de integração entre frontend e backend.
- Realizar a validação funcional completa da US-10 e obter a aceitação do responsável.

O backend encontra-se funcionalmente implementado dentro do escopo definido. A história de usuário permanece em desenvolvimento até a conclusão da integração e da validação final.


## Retorno temporário do painel de desenvolvimento em Planejar — 10/12/2026

- A aba Planejar permanece na navegação do aluno, mas volta a apresentar o painel compartilhado “Esta funcionalidade está em desenvolvimento.” até a equipe concluir os testes manuais e a validação da US-10.
- A alteração é temporária e exclusivamente de interface. Os componentes, serviços, rotas, regras, testes e implementação da simulação no backend permanecem preservados no projeto. A tela não monta o módulo de Planejamentos nem realiza suas consultas enquanto estiver neste estado.

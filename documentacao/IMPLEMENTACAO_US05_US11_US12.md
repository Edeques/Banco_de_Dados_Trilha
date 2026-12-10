# Trilha — US-05, US-11 e US-12 (incremento único)

Base: Banco_de_Dados_Trilha(9).zip. Referências: histórias originais, Arquitetura e Modelagem de Dados (seções 2.4 e 3.4.3), RN-13 a RN-20, RN-22, código atual e protótipo `src.zip`. As decisões do responsável prevalecem sobre comportamentos locais de demonstração. Situação: código entregue para revisão; aceite e testes de integração pendentes.

## Escopo e decisões

- Oferta é por curso; o filtro de matriz no formulário não é vínculo persistido. Disciplinas pertencem ao catálogo do curso, não à associação curricular.
- Vários rascunhos podem coexistir, inclusive durante uma publicação. Rascunhos são excluídos fisicamente com seus itens/encontros, sem excluir disciplinas do catálogo. Não há vínculos acadêmicos externos ao rascunho na modelagem atual.
- Uma única PUBLICADA por curso; publicação exige semestre AAAA.1/AAAA.2, pelo menos uma disciplina, ao menos um encontro por disciplina, e prazo futuro. Rascunhos podem ter zero disciplinas, encontros ou prazo. Dias de segunda a sábado (1–6); horários com precisão de minutos e fim posterior ao início; encontros idênticos são rejeitados.
- Uma publicada pode ter prazo, disciplinas e encontros editados, mas deve manter os critérios de publicação. Semestre imutável após publicar. Encerradas/canceladas preservadas em histórico somente de leitura. Sem motivo ou data de cancelamento e sem campos de última alteração. A data de encerramento armazenada é o limite do período previsto, não a data de cancelamento.
- O último dia inclui todo o dia civil em America/Fortaleza; data_encerramento armazena meia-noite do dia seguinte (limite exclusivo). Encerramento efetivo é considerado nas consultas existentes e transição persistida para ENCERRADA nas próximas leituras do módulo de ofertas ou escritas acadêmicas sob a trava do curso. Não há tarefa agendada nem publicação futura automática. Uma transação que falha reverte também a transição; a próxima consulta ou escrita bem-sucedida a materializa.
- A aba Matrícula do aluno consulta somente a oferta publicada efetiva e somente itens presentes em sua matriz ativa, inclusive optativas não escolhidas. Mostra todas as ofertadas, com situação e elegibilidade, e todos os encontros. Filtros Todos os turnos/Manhã/Tarde: manhã antes de 12h, tarde entre 12h e 18h; basta um encontro interceptar o turno; horários permanecem completos. Não há filtro de noite. Uma disciplina com encontros mistos pode aparecer nos dois filtros. Não há turma alternativa, escolha provisória, conflitos, comparação, alternativas persistidas, notificações, matrícula oficial ou US-10/13.
- No Fluxograma, somente a indicação visual `Ofertada` nos cartões de disciplinas correspondentes, incluindo as optativas da seção de escolha. Modal inalterado, sem horários. Mantêm-se situações e bloqueios, optativas a cursar editáveis, matriz e progresso bloqueados durante oferta. Rascunhos de matrizes permanecem editáveis, conforme comportamento aprovado da implementação atual (qualificar RN-12 para vigentes e manter proteção dos vínculos existentes).

## API

Prefixo `/api/v1/ofertas/`. Autorização por JWT e especialização. O curso e o criador vêm da sessão, nunca da entrada. IDs aninhados são validados pelo recurso pai e curso. Erros 400 (dados), 403 (papel), 404 (recurso fora do escopo), 409 (estado ou revisão conflitante).

| Método | Caminho relativo | Acesso |
| --- | --- | --- |
| GET | `/` (semestre_letivo opcional) | aluno/coordenação |
| GET | `/catalogo/` | coordenação |
| POST | `/` | coordenação |
| GET/PATCH/DELETE | `/{id_oferta}/` | leitura aluno/coordenação; escrita coordenação |
| POST | `/{id_oferta}/publicacao/` | coordenação |
| POST | `/{id_oferta}/cancelamento/` | coordenação |
| GET/POST | `/{id_oferta}/disciplinas/` | leitura aluno/coordenação; escrita coordenação |
| DELETE | `/{id_oferta}/disciplinas/{id_item_oferta}/` | coordenação |
| POST | `/{id_oferta}/disciplinas/{id_item_oferta}/encontros/` | coordenação |
| PATCH/DELETE | `/{id_oferta}/disciplinas/{id_item_oferta}/encontros/{id_encontro}/` | coordenação |

O formulário usa POST/PATCH composto e transacional para evitar gravação parcial ou dezenas de requisições independentes. A lista `disciplinas`, quando enviada, representa o conjunto completo desejado; cada item contém `id_disciplina` e `encontros` (dia_semana, horario_inicio, horario_fim). Campos omitidos no PATCH permanecem; omitir encontros de um item enviado significa lista vazia. As associações mantidas e encontros inalterados preservam IDs. Na edição de publicada, nova disciplina deve trazer pelo menos um encontro na mesma operação. O contrato de entrada `data_encerramento` usa data YYYY-MM-DD (ou null para rascunho); a resposta contém o limite ISO com fuso e `dia_encerramento` para exibição. A revisão SHA-256 da representação de coordenação é enviada pelo formulário nas alterações, publicação, cancelamento e exclusão; uma revisão antiga provoca 409. Rotas granulares mantidas para o contrato do documento; a revisão é opcional nessas operações administrativas. Não há tabela/coluna/migração nova.

GET de aluno devolve também `id_matriz_ativa` e campos de elegibilidade de cada associação curricular, sem revisão de gestão ou disciplinas de outras matrizes. O progresso recebe campos adicionais `id_disciplina`, `ofertada`, `oferta_encerramento`, mantendo os demais campos e rotas. O frontend identifica mudança de vínculo, invalida leituras de gestão após mutações, e expira o snapshot de progresso quando a consulta de matrícula detecta diferença. Atualizações por reentrada, foco, botão e prazo conhecido; sem polling contínuo nem comunicação em tempo real. Servidor continua autoritativo. Erro de resultado incerto exige nova leitura, sem reenvio automático da escrita. Não há persistência local de ofertas.

## Validação planejada (não executada nesta entrega)

- TypeScript e sintaxe Python/JS/CSS foram verificados na cópia local; não houve acesso a banco, credenciais ou Supabase. Build Vite e testes funcionais ficam para próxima etapa. Dependências extraídas do ZIP Windows apenas para TypeScript; binário Rollup Linux não consta no ZIP.
- `backend/apps/ofertas/tests.py`: testes de serialização, prazo, API, escopo, rascunho, publicação única, validações, edição atômica, cancelamento, expiração, concorrência PostgreSQL. Executar usando a configuração isolada já existente e banco PostgreSQL descartável autorizado (nunca o banco de demonstração). `frontend/tests/ofertas.test.mjs`: validação e turno. Roteiro de navegador existente atualizado para Matrícula real simulada, filtros e indicação no Fluxograma; necessita build e execução. Testes de regressão das funcionalidades anteriores permanecem.
- Revisão manual: criar rascunho vazio, filtrar catálogo por duas matrizes, selecionar disciplinas, inserir/editar/remover encontros, salvar, publicar, criar outro rascunho, tentar segunda publicação, consultar horários/filtros, conferir optativa não escolhida, marcas visuais sem modificar modal, bloqueios de progresso e matriz, cancelar, verificar histórico, excluir rascunho, testar prazo, erros e responsividade em desktop e móvel. Confirmar ausência de funcionalidades fora do escopo.
- Limitações conhecidas: sem inspeção visual real; paginação é somente visual no histórico (GET retorna todas as ofertas do curso); não há auditoria de alterações intermediárias, apenas histórico final de ofertas; não há atualização instantânea entre sessões — revalidação em navegação/foco/prazo conhecido, e a API valida todas as escritas.

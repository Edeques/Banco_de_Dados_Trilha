# Acompanhamento do desenvolvimento — Trilha

## Metodologia

Cada história é implementada e validada como uma unidade. As subetapas organizam o desenvolvimento e os testes, com uma rodada de aceitação ao final da história antes do início da próxima.

## Ordem das histórias

US-01 → US-03 → US-02 → US-06 → US-09 → US-07 → US-08 → US-10 → US-05 → US-11 → US-14 → US-04 → US-13 → US-12.

## História atual: US-01

Status: Implementada e aguardando aceitação.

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

### Implementação final — aguardando aceitação da US-01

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
- Não iniciar outra história antes da aprovação integral da US-01.

## Ferramentas de desenvolvimento

ChatGPT: planejamento, requisitos, arquitetura e revisão.

Codex: implementação local, testes automatizados e relatório técnico.

Responsável pelo projeto: revisão do Git, testes funcionais e aprovação.

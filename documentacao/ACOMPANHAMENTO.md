# Acompanhamento do desenvolvimento — Trilha

## Metodologia

Desenvolvimento incremental por histórias de usuário.

Cada história deve possuir implementação integrada, validação técnica, testes funcionais e aprovação antes do início da próxima.

## Ordem das histórias

US-01 → US-03 → US-02 → US-06 → US-09 → US-07 → US-08 → US-10 → US-05 → US-11 → US-14 → US-04 → US-13 → US-12.

## História atual: US-01

Status: Em desenvolvimento.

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

### Etapas implementadas e aguardando aceitação

- 3.8.7.2.2 — Otimização das consultas. Detalhe e catálogo abrem em paralelo. Cursos, matrizes e catálogos usam cache em memória por 60 segundos, com separação entre dados públicos e privados e invalidação dos vínculos privados na exclusão de planejamentos. As leituras de verificação após escritas foram preservadas.

### Etapas restantes

- 3.8.7.2 — Demais otimizações de desempenho. Medições iniciais somando escrita e consulta: criação de semestre 2,68 s, inclusão 2,80 s e movimentação 2,89 s.
- 3.8.7.3 — Revisão visual da listagem de planejamentos.
- 3.8.7.4 — Revisão visual do editor e catálogo.
- 3.8.7.5 — Zoom, tela cheia e responsividade.
- 3.8.8 — Testes de aceitação.
- 3.8.9 — Documentação e finalização.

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
- Medições no navegador e aceitação funcional pendentes.

### Decisões e pendências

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

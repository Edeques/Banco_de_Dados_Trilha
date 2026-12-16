# Trilha — Sistema de Planejamento Acadêmico

O **Trilha** é uma aplicação web desenvolvida para apoiar estudantes e coordenadores de graduação na gestão curricular, acompanhamento de progresso acadêmico, organização de ofertas semestrais e montagem de planos de estudo personalizados.

---

## Principais Funcionalidades

### Para Estudantes
* **Fluxograma Curricular Interativo:** visualização da grade curricular por semestre, com status de conclusão, pré-requisitos, créditos mínimos e escolha de disciplinas optativas.
* **Planejamento Acadêmico:** criação e edição de cenários de estudo na matriz ativa, com validação automática de dependências e pré-requisitos.
* **Acompanhamento de Progresso:** consolidação de disciplinas cursadas, carga horária integralizada e requisitos pendentes.
* **Consulta de Ofertas e Matrícula:** visualização das disciplinas ofertadas no semestre vigente, horários, turnos e elegibilidade.
* **Perfil Acadêmico:** consulta de informações do curso vinculado e histórico de matrizes curriculares.

### Para Coordenadores
* **Gestão de Matrizes Curriculares:** criação, edição e controle do ciclo de vida das matrizes do curso (`Rascunho`, `Vigente` e `Arquivada`).
* **Catálogo de Disciplinas:** manutenção de disciplinas obrigatórias e optativas, carga horária, semestre sugerido e pré-requisitos.
* **Gestão de Ofertas de Matrícula:** criação, agendamento, publicação e histórico de ofertas semestrais com definição de turnos e horários.

---

## Tecnologias Utilizadas

* **Frontend:** React, TypeScript e Vite
* **Backend:** Python, Django e Django REST Framework
* **Banco de Dados:** PostgreSQL
* **Autenticação:** Controle de acesso baseado em perfis (`Aluno` e `Coordenador`) via tokens JWT

---

## Execução em Ambiente Local

### Pré-requisitos
* Python 3.12+
* Node.js 20+ e npm
* Banco de dados PostgreSQL configurado localmente

### 1. Variáveis de Ambiente
Crie um arquivo `.env` na raiz do projeto a partir do modelo `.env.example` e preencha com as credenciais do seu ambiente local.

### 2. Backend
```bash
cd backend
python -m venv .venv
source .venv/bin/activate  # No Windows: .venv\Scripts\activate
pip install -r requirements.txt
python manage.py migrate
python manage.py runserver
```

### 3. Frontend
Em outro terminal:
```bash
cd frontend
npm install
npm run dev
```

---

## Equipe de Desenvolvimento

* **Adriel Angelino**
* **Eduardo Perotti Ribeiro**
* **João Italo**
* **Kauã Sousa**
* **Nicolas Vieira**
* **Nicollas Ney**
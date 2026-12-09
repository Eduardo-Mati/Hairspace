# Arquitetura

## Visão geral

O repositório contém duas aplicações independentes:

```text
Frontend (React/Vite) -> HTTP/JSON -> Backend (Express) -> PostgreSQL
```

O frontend usa `VITE_API_URL` e não acessa o banco. `src/app.js` monta os
routers; `index.js` inicia o servidor. O backend valida entradas nos
controllers e concentra SQL nos models.

## Backend

- `src/routes/` define método, URL e middleware.
- `src/controllers/` valida a requisição e monta a resposta.
- `src/models/` executa queries via o pool compartilhado.
- `src/middlewares/` contém autenticação JWT e tratamento de erros.
- `src/app.js` monta o Express e os routers; `index.js` inicia o servidor HTTP.
- `db/schema.sql` e `db/seed.sql` são a fonte do schema e dos dados locais.
- `db/migrations/` guarda migrations aditivas para bancos existentes;
  `npm run db:migrate:domain` adiciona o modelo de contas/profissionais sem
  apagar registros.
- Cada unidade pode ser uma barbearia ou um salão; pode ficar sem admin até a
  atribuição. Unidades sem `owner_id` ficam ocultas nos endpoints públicos.
  Serviços, reservas e produtos pertencem a uma unidade.
- Profissionais têm conta de usuário e perfil ligado a uma unidade. A tabela
  de associação limita seus serviços à mesma unidade; horários semanais e
  pausas são guardados por profissional.
- Reservas antigas não são associadas automaticamente a clientes/profissionais.
  Fotos antigas do portfólio mantêm `professional_id` nulo até atribuição
  administrativa.
- Clientes e profissionais usam telefone normalizado para login; admins e
  gerência geral usam e-mail. Cadastro público cria somente clientes. A
  gerência geral é criada por CLI interativo privado.
- O banco restringe a reserva por barbearia/data/horário e garante que o
  serviço da reserva pertença à mesma barbearia.
- As rotas administrativas resolvem a barbearia pelo `id` do usuário no JWT e
  pelo `owner_id`; identificadores enviados pelo cliente não definem escopo.

Rotas públicas incluem catálogo e criação/consulta de agendamento. Listagem e
alteração de status de agendamentos exigem JWT.

## Frontend

`src/App.jsx` define as rotas de tela. Cada fluxo fica em uma pasta de tela e
os componentes compartilhados estão em `src/components/`. `src/lib/api.js`
centraliza as chamadas HTTP e `src/lib/format.js` concentra formatação.

## Limites

Não há fila, cache, ORM, serviço de observabilidade ou pipeline de CI
versionado observado. PostgreSQL é uma dependência real do backend, mas os
checks estáticos não exigem uma conexão.

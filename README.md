# Hairspace

Hairspace é um MVP de agendamento para várias barbearias. Clientes podem
descobrir barbearias no mapa, consultar serviços e produtos e reservar um
horário sem criar uma conta. Cada barbearia tem um painel administrativo para
gerenciar reservas e personalizar o próprio perfil.

## Funcionalidades

- Mapa com barbearias e catálogo de serviços e produtos por unidade.
- Agendamento com nome e telefone; confirmação consultável após a reserva.
- Painel administrativo com acesso restrito à própria barbearia.
- Personalização do nome e das cores de cada barbearia.
- Portfólio compartilhado entre as barbearias.

## Tecnologias

- **Frontend:** React 19, Vite, React Router e Leaflet/OpenStreetMap.
- **Backend:** Node.js (ES modules), Express 5 e PostgreSQL com `pg`.
- **Testes de API:** `node:test`.

## Estrutura do repositório

- [`Frontend/`](./Frontend/) — aplicação React e experiência do cliente/admin.
- [`Backend/`](./Backend/) — API, autenticação, schema, seed e testes.
- [`docs/`](./docs/) — documentação de produto, arquitetura, onboarding e qualidade.

## Configuração local

Pré-requisitos: Node.js, npm e PostgreSQL local.

1. Configure o backend:

   ```powershell
   Copy-Item Backend\.env.example Backend\.env
   ```

   Edite `Backend/.env` para usar um banco PostgreSQL **local** e defina um
   `JWT_SECRET` adequado. Nunca versione nem compartilhe o arquivo `.env`.

2. Instale as dependências e inicialize o banco de desenvolvimento:

   ```powershell
   Push-Location Backend
   npm install
   npm run db:reset
   Pop-Location
   ```

   `db:reset` apaga e recria o schema `public` e executa o seed. Ele recusa
   conexões que não apontem para localhost; use apenas um banco local
   descartável.

3. Inicie o backend e o frontend em terminais separados:

   ```powershell
   Push-Location Backend
   npm run dev
   ```

   ```powershell
   Push-Location Frontend
   npm install
   npm run dev
   ```

   O frontend usa `http://localhost:3000` como API padrão. Para outra URL,
   configure `VITE_API_URL` em `Frontend/.env`.

## Verificação

```powershell
Push-Location Frontend
npm run lint
npm run build
Pop-Location

Push-Location Backend
node --check index.js
Get-ChildItem src -Recurse -Filter *.js | ForEach-Object { node --check $_.FullName }
Pop-Location
```

Para executar os testes de API, configure `DATABASE_URL` na sessão do terminal
para um PostgreSQL local descartável chamado `hairspace_test` e rode:

```powershell
Push-Location Backend
npm test
Pop-Location
```

Consulte
[`Backend/README.md`](./Backend/README.md) para detalhes do banco, migrações e
endpoints.

## Documentação

- [Visão do produto](./PRODUCT.md)
- [Arquitetura](./docs/architecture.md)
- [Onboarding e deploy](./docs/onboarding.md)
- [Qualidade e testes](./docs/quality.md)
- [Plano de casos de teste](./docs/TestCasePlan_revisado.md)

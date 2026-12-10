# Hairspace

Hairspace é um MVP para barbearias e salões. Clientes descobrem unidades,
consultam catálogos, criam conta e acompanham reservas. Cada unidade tem admin
próprio; profissionais e gerência geral têm papéis separados.

## Funcionalidades

- Mapa com barbearias e catálogo de serviços e produtos por unidade.
- Reservas de clientes autenticados com seleção de profissional, data e horário
  calculados a partir da escala, pausas e agendamentos existentes.
- Painéis de cliente e profissional com estados, histórico, remarcações e
  ganhos; agenda administrativa mensal por unidade.
- Estimativa opcional de atendimento domiciliar por OpenRouteService.
- Notificações internas persistidas e chat privado por reserva, com polling.
- Entrega opcional de e-mail por Resend via configuração externa.
- Painel administrativo com acesso restrito à própria barbearia.
- Personalização do nome e das cores de cada barbearia.
- Cadastro e login de cliente/profissional por telefone; admin e gerência geral
  autenticam por e-mail.
- Cadastro administrativo de profissionais, serviços, expediente e pausas.
- Portfólio legado preservado, com associação opcional a profissionais.

## Tecnologias

- **Frontend:** React 19, Vite, React Router e Leaflet/OpenStreetMap.
- **Backend:** Node.js (ES modules), Express 5 e PostgreSQL com `pg`.
- **Testes de API e banco:** `node:test`, incluindo regressões de migration.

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
   `JWT_SECRET` adequado. Para estimativas domiciliares, configure também
   `OPENROUTESERVICE_API_KEY`. Para notificações por e-mail, configure
   `RESEND_API_KEY` e `RESEND_FROM_EMAIL`. Nunca versione nem compartilhe o arquivo `.env`.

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

4. Com o backend e o frontend iniciados e o seed local aplicado, use as contas
   de admin das unidades em `http://localhost:5173/login`:

   | Unidade | E-mail |
   |---|---|
   | Barbearia Horizonte | `admin.horizonte@hairspace.test` |
   | Navalha Fina | `admin.navalha@hairspace.test` |
   | Ponto e Corte | `admin.pontoecorte@hairspace.test` |
   | Casa do Barbeiro | `admin.casa@hairspace.test` |
   | Oficina da Barba | `admin.oficina@hairspace.test` |

   A senha compartilhada é `HairspaceDevOnly2026!`. São contas admin de
   barbearia, não de gerência geral; use essas credenciais somente localmente.

   - **Gerência geral:** não há conta pré-criada no seed. Em `Backend`, execute
     `npm run db:create-manager` e informe nome, e-mail e senha no terminal;
     depois, entre em `/login`.
   - **Cliente:** não há conta de demonstração no seed. Crie uma em
     `http://localhost:5173/client/register` e entre em
     `http://localhost:5173/client/login` com o telefone e a senha escolhidos.
   - **Profissional:** não há conta de demonstração no seed. Entre como admin,
     cadastre o profissional no painel da unidade em “Profissionais e
     expedientes”, definindo telefone e senha inicial; depois, entre em
     `http://localhost:5173/professional/login`.

   Nunca use as credenciais de desenvolvimento em produção. Mais detalhes do
   seed estão em [`Backend/README.md`](./Backend/README.md).

   Para um banco local existente, aplique `npm run db:migrate:products` se a
   migration de produtos ainda não tiver sido executada e depois
   `npm run db:migrate:domain`, `npm run db:migrate:scheduling` e
   `npm run db:migrate:communication`, sempre após confirmar o destino e fazer
   backup.
   Para provisionar a conta privada de gerência geral, use
   `npm run db:create-manager` num terminal interativo.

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

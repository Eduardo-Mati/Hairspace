# Hairspace — Backend

## Arquitetura

```
src/app.js              → cria o app Express e monta os routers
index.js                → inicia o servidor HTTP
src/routes/*.routes.js  → só define URL + método HTTP, chama o controller
src/controllers/*.js    → recebe req, valida entrada, chama o model, monta a resposta
src/models/*.model.js   → toda query SQL fica aqui (usa o pool do src/config/db.js)
src/middlewares/*.js    → auth (JWT) e tratamento de erro central
db/schema.sql           → cria as tabelas
db/seed.sql             → popula cinco barbearias fictícias, serviços e catálogo
db/migrations/          → alterações aditivas para bancos existentes
```

Fluxo de uma requisição, por exemplo `GET /services`:

`index.js` → `src/app.js` → `services.routes.js` → `services.controller.js` (chama o model) → `services.model.js` (faz o SELECT) → volta pro controller → `res.json(...)`.

Nenhum router chama o banco diretamente, e nenhum model sabe nada sobre req/res do Express, cada camada só conhece a camada logo abaixo dela.

## Setup

1. Copie `.env.example` para `.env` e configure `DATABASE_URL` para um PostgreSQL local.
2. Instale as dependências: `npm install`
3. Inicialize o banco de desenvolvimento: `npm run db:reset`
4. Suba o servidor: `npm run dev` (reinicia sozinho a cada alteração) ou `npm start`

`npm run db:reset` apaga e recria o schema `public` e executa o seed. O comando
recusa qualquer `DATABASE_URL` que não aponte para localhost; use apenas um
banco local descartável. `npm run db:setup` e `npm run db:seed` continuam
disponíveis para execução manual.

Para bancos existentes que já receberam `001_products_per_barbershop.sql`,
execute `npm run db:migrate:domain` após conferir o destino e fazer backup.
Não aplique migrations remotas sem autorização explícita. Em banco novo,
`db:reset` usa diretamente o schema atualizado.

`npm run db:create-manager` solicita nome, e-mail e senha sem exibir a senha.
O comando cria somente `general_manager`, não oferece cadastro público e
recusa banco remoto por padrão. O uso de `--allow-remote` exige confirmação
interativa do host/banco e autorização explícita.

### Testes automatizados

`npm test` executa testes HTTP com `node --test`. Crie `hairspace_test` como
banco UTF-8 no PostgreSQL local, usando `template0` e `encoding=UTF8`. A
variável `DATABASE_URL` deve ser definida somente na sessão do terminal e
apontar para esse banco. A suíte recusa outro host ou nome de banco e limpa as
tabelas desse banco antes de cada caso e ao final da execução.

Inicialize o schema do banco de teste uma vez com `npm run db:reset`, depois
de confirmar que a URL da sessão aponta para localhost e para
`hairspace_test`. Não use o banco de desenvolvimento para os testes.

## Endpoints

| Método | Rota | Auth | Descrição |
|---|---|---|---|
| GET | `/barbershops` | não | Lista unidades ativas com admin atribuído, tipo e logo |
| GET | `/barbershops/:id` | não | Detalha unidade ativa com admin, tipo, logo e serviços ativos |
| GET | `/services` | não | Lista serviços ativos de barbearias ativas |
| GET | `/portfolio` | não | Lista as fotos do portfólio global |
| GET | `/products?barbershop_id=:id` | não | Lista produtos ativos da barbearia indicada |
| GET | `/bookings/available?barbershop_id=&date=AAAA-MM-DD` | não | Retorna grade, horários livres e ocupados da barbearia |
| POST | `/bookings` | não | Cria reserva com `barbershop_id` e `service_id`; telefone aceita no máximo 11 dígitos |
| GET | `/bookings/:id?code=...` | não | Consulta reserva, barbearia, serviço e cores pelo código |
| POST | `/auth/register` | não | Cadastra cliente por nome, telefone e senha; e-mail/endereço opcionais; retorna JWT e dados da conta sem hash |
| POST | `/auth/login` | não | Cliente/profissional por telefone; admin/gerente geral por e-mail; retorna JWT com `id` e `role` |
| GET | `/admin/barbershop` | admin | Consulta a barbearia vinculada ao usuário autenticado |
| PATCH | `/admin/barbershop` | admin | Atualiza somente `name`, `primary_color` e `accent_color` |
| GET | `/admin/bookings?date=AAAA-MM-DD` | admin | Lista as reservas da própria barbearia na data |
| PATCH | `/admin/bookings/:id/status` | admin | Altera status somente de reserva da própria barbearia |

As rotas administrativas exigem `Authorization: Bearer <token>`. Ausência ou
invalidade do token responde 401; papel diferente de `admin` responde 403.
Reservas de outra barbearia em uma alteração administrativa respondem 404.

O cadastro público cria somente clientes; se o corpo incluir `role`, responde
400. Clientes e profissionais autenticam por telefone; admins e gerência geral,
por e-mail. Telefones têm 10 ou 11 dígitos normalizados, e e-mails são
normalizados para minúsculas. Unidades antigas recebem
`business_type=barbershop`; reservas e fotos antigas mantêm associações
opcionais nulas.

Em bancos já existentes, aplique `npm run db:migrate:products` para vincular
os produtos globais atuais a cada barbearia ativa antes de publicar a nova API.
A migração preserva cada registro e cria uma cópia por barbearia ativa. Faça
backup e confira o destino da conexão antes de executar a migração.

### Credenciais do seed — desenvolvimento somente

| Barbearia | E-mail |
|---|---|
| Barbearia Horizonte | `admin.horizonte@hairspace.test` |
| Navalha Fina | `admin.navalha@hairspace.test` |
| Ponto e Corte | `admin.pontoecorte@hairspace.test` |
| Casa do Barbeiro | `admin.casa@hairspace.test` |
| Oficina da Barba | `admin.oficina@hairspace.test` |

Senha compartilhada: `HairspaceDevOnly2026!`. Essas credenciais servem somente
para desenvolvimento local; nunca as use em produção.

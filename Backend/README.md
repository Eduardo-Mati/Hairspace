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
execute as migrations `db:migrate:domain`, `db:migrate:scheduling` e
`db:migrate:communication` após
conferir o destino e fazer backup.
Não aplique migrations remotas sem autorização explícita. Em banco novo,
`db:reset` usa diretamente o schema atualizado.

O atendimento domiciliar usa OpenRouteService. Configure
`OPENROUTESERVICE_API_KEY` no ambiente do backend; não coloque a chave no
frontend nem em arquivos versionados. O endereço informado pelo cliente é
enviado ao provedor para geocodificação e cálculo de rota. A taxa inicial
usa R$ 2,00 por quilômetro, mínimo de R$ 10,00 e limite padrão de 15 km; cada
unidade pode ajustar os valores pelo painel administrativo.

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
| GET | `/health` | não | Informa se a API está respondendo |
| GET | `/barbershops` | não | Lista unidades ativas com admin atribuído, tipo e logo |
| GET | `/barbershops/:id` | não | Detalha unidade ativa com admin, tipo, logo e serviços ativos |
| GET | `/barbershops/:id/professionals?service_id=:id` | não | Lista profissionais ativos que atendem o serviço da unidade |
| GET | `/services` | não | Lista serviços ativos de barbearias ativas |
| GET | `/portfolio?barbershop_id=:id` | não | Lista o portfólio global ou as fotos da unidade indicada |
| GET | `/products?barbershop_id=:id` | não | Lista produtos ativos da barbearia indicada |
| GET | `/bookings/available?barbershop_id=&service_id=&professional_id=&date=AAAA-MM-DD` | não | Retorna os horários calculados pela escala, pausas, indisponibilidades e reservas |
| POST | `/bookings/home-estimate` | client | Calcula distância e taxa domiciliar aproximadas via OpenRouteService |
| POST | `/bookings` | client | Cria reserva autenticada; nome/telefone vêm da conta, com preço e duração copiados |
| GET | `/bookings/mine` | client | Lista as reservas da conta e o histórico de mudanças |
| PATCH | `/bookings/:id/cancel` | client | Cancela reserva própria antes do início do atendimento |
| POST | `/bookings/:id/reschedule-response` | client | Aceita ou rejeita proposta de remarcação |
| GET | `/bookings/:id?code=...` | não | Consulta reserva, unidade, profissional e histórico pelo código |
| POST | `/auth/register` | não | Cadastra cliente por nome, telefone e senha; e-mail/endereço opcionais; retorna JWT e dados da conta sem hash |
| POST | `/auth/login` | não | Cliente/profissional por telefone; admin/gerente geral por e-mail; retorna JWT com `id` e `role` |
| GET | `/auth/me` | JWT | Retorna os dados públicos da conta autenticada |
| PATCH | `/auth/me` | client | Atualiza nome e endereço da própria conta |
| GET | `/admin/barbershop` | admin | Consulta a barbearia vinculada ao usuário autenticado |
| PATCH | `/admin/barbershop` | admin | Atualiza nome, cores e parâmetros domiciliares permitidos |
| GET | `/admin/bookings?date=AAAA-MM-DD` ou `?month=AAAA-MM` | admin | Lista reservas da própria unidade, incluindo propostas de remarcação |
| PATCH | `/admin/bookings/:id/status` | admin | Confirma, recusa, conclui ou propõe remarcação; escopo é a própria unidade |
| GET/POST | `/admin/professionals` | admin | Consulta equipe ou cria profissional com serviços, expediente e pausas |
| PATCH | `/admin/professionals/:id` | admin | Atualiza profissional, vínculos de serviço, expediente e pausas da unidade |
| GET/POST/PATCH | `/admin/services[/:id]` | admin | Lista, cria e atualiza serviços da própria unidade |
| GET/POST/PATCH | `/admin/products[/:id]` | admin | Lista, cria e atualiza produtos da própria unidade |
| GET | `/admin/portfolio` | admin | Lista fotos do portfólio administrado |
| GET | `/admin/portfolio-professionals` | admin | Lista profissionais disponíveis para associação às fotos |
| POST/PATCH/DELETE | `/admin/portfolio[/:id]` | admin | Cria, atualiza e remove fotos do portfólio da unidade |
| GET | `/admin/earnings?month=AAAA-MM` | admin | Soma serviços concluídos da unidade, sem taxa de deslocamento |
| GET | `/professional/bookings?month=AAAA-MM` | professional | Lista somente as reservas atribuídas ao profissional |
| PATCH | `/professional/bookings/:id` | professional | Confirma, recusa, conclui ou propõe remarcação de reserva própria |
| GET | `/professional/earnings?month=AAAA-MM` | professional | Soma serviços concluídos atribuídos ao profissional |
| GET/POST | `/professional/unavailability` | professional | Consulta e registra indisponibilidades próprias |
| DELETE | `/professional/unavailability/:id` | professional | Remove indisponibilidade própria futura |
| GET | `/communication/notifications` | JWT | Lista notificações da conta autenticada |
| PATCH | `/communication/notifications/:id/read` | JWT | Marca uma notificação como lida |
| PATCH | `/communication/notifications/read-all` | JWT | Marca todas as notificações como lidas |
| GET | `/communication/bookings/:bookingId/messages` | JWT | Lista conversa privada por reserva; participante deve ser cliente, profissional ou admin da unidade |
| POST | `/communication/bookings/:bookingId/messages` | JWT | Envia mensagem privada; conversa é bloqueada depois de concluída, recusada ou cancelada |
| GET | `/general-manager/barbershops` | general_manager | Lista unidades sem informações de clientes ou agenda |
| GET | `/general-manager/admin-candidates` | general_manager | Lista contas admin disponíveis para associação |
| POST | `/general-manager/barbershops` | general_manager | Cadastra unidade |
| PATCH | `/general-manager/barbershops/:id` | general_manager | Atualiza unidade e/ou associa uma conta admin |

Rotas protegidas exigem `Authorization: Bearer <token>`. Ausência ou
invalidade do token responde 401; papel diferente de `admin` responde 403.
Reservas de outra barbearia em uma alteração administrativa respondem 404.

Os horários são gerados no backend em passos de 30 minutos, limitados ao
expediente configurado e ao término da duração do serviço. Pausas,
indisponibilidades, reservas sobrepostas e reservas legadas sem profissional
são consideradas. Criação e mudanças de horário usam bloqueio transacional por
unidade/data para evitar que duas requisições confirmem o mesmo intervalo.
Mudanças de estado são registradas em `booking_events`; clientes e painéis
atualizam a lista periodicamente para exibir confirmações e propostas.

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

O seed não cria contas de cliente, profissional ou gerência geral. Clientes se
cadastram em `/client/register`; o admin cria profissionais no painel da
unidade e define telefone/senha inicial; a gerência geral é provisionada com
`npm run db:create-manager`. Não há senha fixa para esses papéis.

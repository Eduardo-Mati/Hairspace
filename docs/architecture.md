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
  `npm run db:migrate:domain` adiciona contas/profissionais e
  `npm run db:migrate:scheduling` adiciona agenda e ciclo de reservas sem
  apagar registros.
- Cada unidade pode ser uma barbearia ou um salão; pode ficar sem admin até a
  atribuição. Unidades sem `owner_id` ficam ocultas nos endpoints públicos.
  Serviços, reservas e produtos pertencem a uma unidade.
- Profissionais têm conta de usuário e perfil ligado a uma unidade. A tabela
  de associação limita seus serviços à mesma unidade; horários semanais e
  pausas são guardados por profissional. O admin da unidade cria e atualiza
  perfis, vínculos e escalas; profissionais podem registrar indisponibilidades
  próprias, sem sobrepor reservas ativas.
- Reservas antigas não são associadas automaticamente a clientes/profissionais.
  Fotos antigas do portfólio mantêm `professional_id` nulo até atribuição
  administrativa.
- Clientes e profissionais usam telefone normalizado para login; admins e
  gerência geral usam e-mail. Cadastro público cria somente clientes. A
  gerência geral é criada por CLI interativo privado.
- Clientes autenticados podem atualizar somente nome e endereço em
  `PATCH /auth/me`; telefone e e-mail são somente leitura nessa operação.
- Reservas novas exigem sessão de cliente e são vinculadas ao serviço,
  profissional e cliente autenticado. Nome e telefone vêm da conta, não do
  corpo da requisição; preço e duração são snapshots.
- O backend gera disponibilidade em passos de 30 minutos, considerando
  expediente, pausas, indisponibilidades, duração e intervalos reservados.
  Bloqueios transacionais por unidade/data serializam criação e remarcação.
- `booking_events` registra criação, confirmação, recusa, remarcação,
  cancelamento e conclusão. Os painéis atualizam as listas periodicamente.
- `notifications` persiste avisos internos por usuário e reserva. Quando
  `RESEND_API_KEY` e `RESEND_FROM_EMAIL` estão configurados, a API HTTP do
  Resend envia o e-mail pelo backend; a ausência de configuração ou falha do
  provedor é registrada, sem criar dados fictícios ou afirmar sucesso. Novos
  agendamentos notificam cliente, profissional vinculado e admin da unidade;
  os painéis de cliente e admin atualizam a lista periodicamente.
- `booking_messages` guarda mensagens privadas por reserva. A API autoriza
  somente cliente, profissional atribuído e admin da unidade; a conversa é
  encerrada após cancelamento, recusa ou conclusão. Cliente e profissional
  consultam novos dados por polling a cada 5 segundos.
- A estimativa domiciliar usa OpenRouteService via `fetch` nativo e a chave
  `OPENROUTESERVICE_API_KEY` somente no backend. O cliente é avisado de que o
  endereço é enviado para cálculo; coordenadas do provedor não são persistidas.
  A taxa domiciliar fica separada do preço do serviço e não integra os ganhos.
- As rotas administrativas resolvem a barbearia pelo `id` do usuário no JWT e
  pelo `owner_id`; identificadores enviados pelo cliente não definem escopo.
- O portfólio público sem filtro mostra somente fotos legadas sem profissional
  atribuído. `GET /portfolio?barbershop_id=...` retorna fotos da unidade ativa,
  incluindo os nomes do profissional e da unidade; a tela usa o tema do local.
- A confirmação de reserva usa `/confirmation/:id?code=...`, além de preservar
  os dados de navegação existentes, para continuar acessível após atualização
  da página.

Catálogo e consulta por código são públicos. Criação, histórico, cancelamento e
resposta a propostas exigem papel `client`; gestão de reservas, equipe,
serviços, produtos e portfólio da unidade exige papel `admin`. O admin só pode
alterar registros associados à unidade cujo `owner_id` corresponde ao usuário
do JWT. A gerência geral usa `/general-manager` para criar/editar/ativar
unidades e atribuir admins; essas respostas não incluem reservas nem dados de
clientes. Leitura/alteração de reservas, ganhos e indisponibilidades próprias
exige papel `professional`. Os escopos são derivados do JWT.

## Frontend

`src/App.jsx` define as rotas de tela. Cada fluxo fica em uma pasta de tela e
os componentes compartilhados estão em `src/components/`. `src/lib/api.js`
centraliza as chamadas HTTP e `src/lib/format.js` concentra formatação.

## Limites

Não há fila, cache, ORM, serviço de observabilidade ou pipeline de CI
versionado observado. PostgreSQL é uma dependência real do backend, mas os
checks estáticos não exigem uma conexão.

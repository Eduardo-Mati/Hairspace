# Onboarding

## Pré-requisitos

- Node.js compatível com as dependências instaladas.
- npm.
- PostgreSQL para executar os endpoints que consultam ou alteram dados.

## Instalação

1. No backend, copie `.env.example` para `.env` e configure `DATABASE_URL` para
   um PostgreSQL local. Nunca versione o `.env`.
2. Instale e inicialize o banco:

   ```powershell
   Push-Location Backend
   npm install
   npm run db:reset
   Pop-Location
   ```

   `db:reset` apaga e recria o schema `public`, aplica o seed e recusa URLs que
   não apontem para localhost. Use somente um banco local descartável.

3. Em um terminal, execute `Push-Location Backend; npm run dev`.
4. Em outro terminal, execute `Push-Location Frontend; npm install; npm run dev`.
5. Abra o endereço exibido pelo Vite. A API responde em `/health`.

## Contas e atualização de banco

Em banco existente, aplique `npm run db:migrate:products` se essa migration
ainda não tiver sido executada e depois `npm run db:migrate:domain` e
`npm run db:migrate:scheduling` e `npm run db:migrate:communication`, a partir de `Backend`. As migrations são
aditivas; confira o destino da conexão e faça backup antes de aplicá-las em
qualquer ambiente compartilhado. Não use `db:reset` em Render ou outro banco
remoto.

O cadastro público da API cria somente clientes. Clientes e profissionais
entram com telefone e senha; admins e gerência geral usam e-mail e senha. Para
criar a gerência geral, execute `npm run db:create-manager` em um terminal
interativo; a senha não é exibida nem passada como argumento. O comando bloqueia
destinos remotos por padrão. `--allow-remote` exige confirmação digitando o
host e o nome do banco e só deve ser usado após autorização explícita e backup.

Clientes autenticados podem atualizar nome e endereço em `/client/profile`;
telefone e e-mail são exibidos sem edição. A tela de confirmação da reserva
mantém o identificador e o código na URL para permitir atualização direta.

Admins entram em `/admin` para cuidar da equipe, serviços, produtos e portfólio
da própria unidade. A gerência geral entra em `/general-manager` para gerenciar
unidades e associar contas de admin existentes; essa área não mostra reservas
nem dados de clientes. Profissionais registram seus próprios bloqueios de
disponibilidade no painel, desde que não conflitem com reservas ativas.

O atendimento domiciliar depende de `OPENROUTESERVICE_API_KEY` no ambiente do
backend. O endereço é enviado ao provedor para geocodificação e cálculo de
rota; mantenha a chave fora do frontend e de arquivos versionados.

Notificações persistidas funcionam sem provedor externo. Para entrega por
e-mail, configure `RESEND_API_KEY` e `RESEND_FROM_EMAIL` no backend. O endereço
destinatário precisa estar cadastrado na conta do usuário. O status de envio
fica em `notifications.email_status`; falhas não são mascaradas como sucesso.

## Deploy do frontend na Vercel

Configure o diretório raiz do projeto Vercel como `Frontend`. O arquivo
`Frontend/vercel.json` reescreve rotas da aplicação para o documento principal,
permitindo abrir ou atualizar diretamente telas internas do React Router.

## Verificação sem banco

O lint/build do frontend e `node --check` do backend não conectam no
PostgreSQL. Use-os para uma verificação rápida antes de abrir o banco.

## Diagnóstico

- Erros de conexão: confira `DATABASE_URL` e se o PostgreSQL está em execução.
- Erros de CORS: confira `CORS_ORIGIN` e a porta do Vite.
- Erros de autenticação: confira `JWT_SECRET` e use o usuário criado pelo seed
  apenas em desenvolvimento.

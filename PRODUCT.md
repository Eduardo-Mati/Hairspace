# Hairspace

## Produto

Hairspace é uma aplicação web para várias barbearias. O cliente escolhe uma
barbearia no mapa, consulta seus serviços e produtos, agenda informando nome e
telefone e recebe uma confirmação. Cada barbearia tem um admin que personaliza
seu perfil e consulta ou altera o status das próprias reservas.

## Fluxos observados

1. Escolher uma barbearia no mapa e consultar seus serviços e produtos; o
   portfólio continua global.
2. Selecionar um horário disponível e enviar nome, telefone, data, horário e
   local.
3. Consultar a confirmação usando o identificador e o código retornados pela
   API.
4. Autenticar o barbeiro em `/login` para as rotas administrativas da API.

## Contratos e restrições

- Frontend: React 19, Vite e React Router.
- Backend: Node.js ESM, Express e PostgreSQL.
- Serviços, reservas e produtos pertencem a uma barbearia; portfólio continua
  global. O catálogo de produtos é somente de leitura no MVP.
- Clientes não criam conta; informam nome e telefone ao solicitar uma reserva.
- O banco impede reservas duplicadas para a mesma data e horário.
- A configuração local usa variáveis de ambiente; segredos não entram no Git.
- Não há requisito observado para troca de framework, ORM, banco, deploy ou
  novo provedor.

## Critérios de aceite deste setup

- Um novo colaborador encontra os comandos de instalação e verificação.
- O contexto canônico não promete funcionalidades que ainda não existem.
- Lint, build e checagem de sintaxe são reproduzíveis sem conectar em
  produção.
- O setup preserva mudanças locais e distingue evidência validada de itens
  pendentes.

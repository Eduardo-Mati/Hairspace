# Hairspace

## Produto

Hairspace é uma aplicação web para barbearias e salões com unidades
independentes. O cliente descobre unidades, consulta serviços e produtos e
pode criar uma conta com telefone e senha. Cada unidade tem um admin; também
há contas de profissionais e uma gerência geral provisionada de forma privada.

## Fluxos observados

1. Escolher uma unidade no mapa e consultar seus serviços e produtos; as fotos
   de portfólio existentes continuam preservadas.
2. O fluxo de agendamento atual ainda registra nome e telefone sem associar uma
   conta; a integração com contas e profissionais será feita nas próximas
   fases.
3. A API permite cadastrar clientes e autenticar clientes/profissionais por
   telefone e senha. Admins e gerência geral autenticam por e-mail e senha; a
   integração dessas contas à interface será feita nas próximas fases.
4. Admins continuam limitados à própria unidade. Profissionais são associados
   a uma unidade, serviços e horários; gerentes gerais são provisionados por
   comando privado, sem cadastro público.

## Contratos e restrições

- Frontend: React 19, Vite e React Router.
- Backend: Node.js ESM, Express e PostgreSQL.
- Serviços, reservas e produtos pertencem a uma unidade. Fotos de portfólio
  antigas permanecem sem profissional associado até atribuição administrativa.
- Contas de cliente guardam telefone único, senha e endereço opcional; e-mail
  também é opcional para clientes e profissionais.
- Reservas e fotos existentes não recebem vínculos de cliente/profissional
  inferidos durante a migration.
- Unidades podem ficar temporariamente sem admin enquanto a gerência geral
  conclui a atribuição.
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

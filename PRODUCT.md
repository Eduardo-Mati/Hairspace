# Hairspace

## Produto

Hairspace é uma aplicação web para barbearias e salões com unidades
independentes. O cliente descobre unidades, consulta serviços e produtos e
pode criar uma conta com telefone e senha. Cada unidade tem um admin; também
há contas de profissionais e uma gerência geral provisionada de forma privada.

## Fluxos observados

1. Escolher uma unidade no mapa e consultar seus serviços e produtos; as fotos
   de portfólio existentes continuam preservadas.
2. O cliente cria conta com telefone e senha, escolhe serviço, profissional,
   data e horário disponíveis, acompanha o estado da reserva na própria conta
   e pode reabrir a confirmação pelo link após atualizar a página.
3. Para atendimento domiciliar, informa o endereço e recebe uma estimativa de
   rota e taxa; o endereço é enviado ao OpenRouteService para o cálculo.
4. O admin gerencia perfis profissionais, serviços, produtos e portfólios da
   própria unidade, além de configurar expedientes e pausas. Clientes,
   profissionais e admins recebem notificações internas de novos agendamentos;
   clientes e profissionais acompanham mudanças de estado e propostas de
   remarcação.
5. A API permite cadastrar clientes e autenticar clientes/profissionais por
   telefone e senha. Admins e gerência geral autenticam por e-mail e senha; a
   interface inclui áreas próprias para clientes, profissionais e admins.
6. Admins continuam limitados à própria unidade. Profissionais são associados
   a uma unidade, serviços e horários e podem registrar indisponibilidades
   próprias, sem conflitar com reservas ativas. Gerentes gerais são
   provisionados por comando privado, podem administrar unidades e associar
   contas admin existentes, sem ver dados pessoais nem detalhes da agenda.

## Contratos e restrições

- Frontend: React 19, Vite e React Router.
- Backend: Node.js ESM, Express e PostgreSQL.
- Serviços, reservas e produtos pertencem a uma unidade. Fotos de portfólio
  antigas permanecem sem profissional associado até atribuição administrativa.
- Contas de cliente guardam telefone único, senha e endereço opcional; e-mail
  também é opcional para clientes e profissionais.
- Reservas e fotos existentes não recebem vínculos de cliente/profissional
  inferidos durante a migration.
- Reservas novas guardam snapshots de preço e duração; a taxa de deslocamento
  domiciliar é separada e excluída dos ganhos profissionais.
- A disponibilidade é calculada no backend em passos de 30 minutos, a partir
  de expediente, pausas, indisponibilidades, duração e reservas existentes.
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

# Hairspace — Plano e Casos de Teste

**Versão:** 1.5
**Data:** 2026-12-10
**Escopo:** Frontend React/Vite, API Express e PostgreSQL local multi-barbearias.

## 1. Objetivo

Validar os fluxos críticos observados no produto: mapa e catálogo por unidade,
disponibilidade, criação/consulta de agendamentos, perfil de cliente,
notificações e autenticação por papel. O plano também cobre migrations
aditivas, validações de entrada, isolamento entre unidades e checks
automatizados.

## 2. Pré-condições

1. Node.js e npm instalados.
2. PostgreSQL local ou autorizado disponível.
3. Arquivo `Backend/.env` criado a partir de `Backend/.env.example`, sem versionar o arquivo.
4. Banco de desenvolvimento preparado:

   ```powershell
   Push-Location Backend
   npm install
   npm run db:setup
   npm run db:seed
   Pop-Location
   ```

Para a suíte, inicialize o banco UTF-8 `hairspace_test` local com o schema
atual usando `npm run db:reset`, depois de confirmar que a URL aponta para
localhost e para esse banco. A migration automatizada usa schema isolado nesse
banco e remove o schema de teste ao terminar.

5. Backend iniciado com `Push-Location Backend; npm run dev`.
6. Frontend iniciado com `Push-Location Frontend; npm run dev`.

Em banco existente que já recebeu a migration de produtos, aplicar
`npm run db:migrate:domain` e `npm run db:migrate:scheduling` após confirmar
ambiente e backup. `db:reset` deve ser usado somente num banco local
descartável.

Para executar `npm test`, crie um banco UTF-8 local separado chamado
`hairspace_test` e defina `DATABASE_URL` somente na sessão do terminal. A suíte
recusa qualquer host fora de localhost ou nome de banco diferente. Antes de
usar `npm run db:reset`, confirme tanto o host quanto o nome `hairspace_test`;
nunca use esse comando contra produção ou contra o banco de desenvolvimento.

O usuário criado pelo seed deve ser usado somente em desenvolvimento. Não reutilize credenciais reais em testes.

## 3. Critérios de entrada e saída

### Entrada

- Dependências instaladas sem erro.
- Banco de desenvolvimento acessível.
- API respondendo em `GET /health` com `{ "status": "ok" }`.

### Saída

- Todos os casos críticos foram executados e seus resultados registrados.
- Nenhum teste deixa dados reais, segredos ou processos persistentes.
- Lint, build, sintaxe e auditoria de dependências foram executados; eventuais falhas foram registradas e avaliadas.
- Falhas são registradas com caso, evidência, ambiente e passos para reprodução.

> Um caso só deve ser marcado como aprovado depois de sua execução. A existência deste plano não significa que todos os casos já foram executados.

## 4. Casos de teste

### 4.1 Saúde, catálogo e navegação

| ID | Caso | Passos | Resultado esperado |
|---|---|---|---|
| TC-001 | Health check | `GET /health` | HTTP 200 e status `ok`. |
| TC-002 | Listar serviços | `GET /services` | HTTP 200; somente serviços ativos são retornados. |
| TC-003 | Listar portfólio | `GET /portfolio` | HTTP 200; resposta é uma lista de fotos. |
| TC-004 | Listar produtos por barbearia | `GET /products?barbershop_id=:id` para uma barbearia ativa | HTTP 200; somente produtos ativos associados à barbearia são retornados. |
| TC-005 | Navegação do frontend | Abrir o mapa, selecionar uma barbearia e acessar seus serviços e produtos; acessar o portfólio global | Cada tela renderiza sem erro; catálogo de produtos tem botão para voltar à barbearia. |

### 4.2 Disponibilidade e criação de agendamento

| ID | Caso | Passos | Resultado esperado |
|---|---|---|---|
| TC-006 | Horários disponíveis | `GET /bookings/available?barbershop_id=:id&service_id=:id&professional_id=:id&date=AAAA-MM-DD` | HTTP 200; slots respeitam expediente, pausas, indisponibilidades, duração e reservas. |
| TC-007 | Data ausente | `GET /bookings/available` | HTTP 400 com mensagem indicando data obrigatória ou formato inválido. |
| TC-008 | Agendamento válido | Cliente autenticado envia data futura, horário, local, `barbershop_id`, `service_id` e `professional_id` válidos em `POST /bookings` | HTTP 201; reserva `pending` associada ao cliente autenticado, barbearia, serviço e profissional. |
| TC-009 | Campos obrigatórios | Omitir individualmente os campos obrigatórios do pedido autenticado | Cada tentativa retorna HTTP 400; nenhuma reserva é criada. |
| TC-010 | Data inválida | Enviar `2026-02-31` ou formato diferente de `AAAA-MM-DD` | HTTP 400; nenhuma reserva nem registro relacionado é criado. |
| TC-011 | Data passada | Enviar uma data anterior ao dia atual | HTTP 400; nenhuma reserva é criada. |
| TC-012 | Domingo | Enviar um domingo futuro | HTTP 400; nenhuma reserva é criada. |
| TC-013 | Local inválido | Enviar local diferente de `barbershop` ou `home` | HTTP 400; nenhuma reserva é criada. |
| TC-014 | Horário inválido | Enviar horário fora da lista de slots | HTTP 400; nenhuma reserva é criada. |
| TC-015 | Horário duplicado | Criar duas reservas para a mesma unidade, profissional, data e horário | Primeira chamada HTTP 201; segunda HTTP 409; somente uma reserva fica persistida. |
| TC-016 | Identidade do cliente | Enviar `name` e `phone` adulterados no corpo de um pedido autenticado | HTTP 201; nome e telefone persistidos vêm da conta do cliente, não do corpo. |

### 4.3 Confirmação

| ID | Caso | Passos | Resultado esperado |
|---|---|---|---|
| TC-017 | Consultar reserva com código | Usar `GET /bookings/:id?code=...` com dados retornados na criação | HTTP 200 e detalhes autorizados, incluindo unidade e serviço. |
| TC-018 | Código ausente/incorreto | Consultar o mesmo ID sem código ou com código errado | Sem código: HTTP 400; código incorreto: HTTP 404; dados da reserva não são expostos. |
| TC-019 | Tela de confirmação | Concluir agendamento pelo frontend | Tela exibe barbearia, serviço, profissional, valores e estado correto. |

### 4.4 Autenticação e autorização

| ID | Caso | Passos | Resultado esperado |
|---|---|---|---|
| TC-020 | Login válido | `POST /auth/login` com credenciais de um admin local | HTTP 200; token JWT e dados não sensíveis do usuário, incluindo `role=admin`. |
| TC-021 | Login inválido | Usar senha errada ou e-mail inexistente | HTTP 401; mensagem genérica, sem indicar qual credencial falhou. |
| TC-022 | Corpo incompleto no login | Omitir e-mail ou senha | HTTP 400. |
| TC-023 | Rotas protegidas sem token | Chamar uma rota de cliente, admin e profissional sem `Authorization` | Todas retornam HTTP 401; nenhuma alteração ocorre. |
| TC-024 | Token inválido | Enviar Bearer token inválido a uma rota de admin | HTTP 401; nenhum dado administrativo é retornado. |
| TC-025 | Papel sem permissão | Autenticar usuário com `role=client` e chamar rotas admin de leitura e alteração | HTTP 403; os dados permanecem inalterados. |
| TC-026 | Isolamento entre barbearias | Admin A lista reservas no mês de uma reserva de B e tenta alterar a reserva de B | A listagem de A não contém reservas de B; a alteração da reserva de B retorna HTTP 404. |
| TC-027 | Cor inválida | Admin envia cor fora do formato `#RRGGBB` em `PATCH /admin/barbershop` | HTTP 400; nome e cores persistidos não mudam. |
| TC-028 | Serviço de outra barbearia | Criar reserva com `barbershop_id` de A e `service_id` de B | HTTP 400; nenhuma reserva é inserida. |
| TC-029 | Alteração autorizada de status | Admin confirma, recusa, conclui ou propõe remarcação para uma reserva própria | HTTP 200; estado e evento são persistidos. |
| TC-030 | Reserva multi-barbearia e duplicidade | Criar reserva válida com barbearia/serviço correspondentes e repetir a mesma data e horário | Primeira chamada HTTP 201; repetição HTTP 409; a reserva mantém a associação correta. |
| TC-031 | Telefone acima do limite | Enviar mais de 11 dígitos no telefone ao criar uma reserva | HTTP 400; nenhuma reserva é inserida. O formulário aceita até 11 dígitos e remove caracteres não numéricos. |
| TC-032 | Isolamento de produtos | Consultar produtos das barbearias A e B, omitir `barbershop_id` e informar ID inexistente | Cada consulta retorna apenas os produtos da unidade indicada; sem ID retorna HTTP 400 e barbearia inexistente HTTP 404. |
| TC-033 | Cadastro de cliente | `POST /auth/register` com nome, telefone formatado, senha e e-mail/endereço opcionais | HTTP 201; papel é `client`, telefone é normalizado, senha é armazenada como hash e resposta contém JWT sem hash. |
| TC-034 | Telefone duplicado | Registrar dois clientes com o mesmo telefone, incluindo formatos distintos | Primeiro cadastro HTTP 201; segundo HTTP 409; só uma conta permanece. |
| TC-035 | E-mail opcional e duplicado | Registrar cliente sem e-mail; depois tentar cadastrar e-mail já usado com outra capitalização | Cadastro sem e-mail funciona; duplicidade normalizada retorna HTTP 409. |
| TC-036 | Escalada de papel no cadastro público | Enviar `role=admin`, `professional` ou `general_manager` para `/auth/register` | HTTP 400; nenhuma conta privilegiada é criada. |
| TC-037 | Login por papel | Cliente/profissional usam telefone; admin/gerente usam e-mail; tentar e-mail para cliente | Papéis usam somente o identificador autorizado; credenciais inválidas recebem HTTP 401. |
| TC-038 | Isolamento de serviços por profissional | Associar profissional da unidade A a serviço da unidade B e reservar esse serviço com profissional A | O banco rejeita os vínculos cruzados; nenhum dado é alterado. |
| TC-039 | Migrations de domínio e agenda em dados legados | Executar migrations 002 e 003 em schema legado e repetir ambas | Registros permanecem; horários legados são convertidos; vínculos de cliente/profissional não são inventados; reexecução não falha. |
| TC-040 | Unidade sem admin | Criar unidade ativa com `owner_id` nulo e consultar lista/detalhe públicos | Registro permitido; unidade não aparece em `GET /barbershops` nem é consultável em `GET /barbershops/:id`. |
| TC-041 | Provisionamento privado da gerência | Executar `db:create-manager` em terminal local e tentar sem terminal; tentar destino remoto sem confirmação | Conta é criada somente após prompts válidos; senha não aparece; modo não interativo/remoto não autorizado é recusado. A suíte automatizada verifica as recusas; o caminho interativo de sucesso permanece manual. |
| TC-042 | Cadastro de profissional e escala | Admin cria profissional com serviço da própria unidade, expediente e pausa | HTTP 201; senha não é exposta; profissional autentica com papel próprio e escala/pausa aparecem no painel. |
| TC-043 | Proposta e resposta de remarcação | Admin propõe novo horário; cliente aceita ou rejeita | Estados e horário seguem a resposta; histórico registra proposta e decisão; cliente só altera reserva própria. |
| TC-044 | Cancelamento de cliente | Cliente cancela reserva própria antes do atendimento e tenta cancelar reserva alheia ou passada | Própria é cancelada; demais operações são recusadas sem alterar dados; eventos são registrados. |
| TC-045 | Agenda mensal e ganhos | Consultar agenda/ganhos como admin e profissional, incluindo taxa domiciliar | Cada papel vê somente seu escopo; ganhos somam serviços concluídos e excluem taxa de deslocamento. |
| TC-046 | Estimativa domiciliar | Com `fetch` do OpenRouteService mockado, solicitar estimativa e criar reserva domiciliar | Distância e taxa retornam conforme configuração da unidade; POST recalcula valores e persiste snapshots sem chamada real ao provedor. |
| TC-047 | Disponibilidade por profissional | Consultar profissional com expediente, pausa e reserva existente | Horários bloqueados não aparecem como disponíveis; slots são calculados pela API e respeitam a duração do serviço. |
| TC-048 | Chat privado por reserva | Cliente, profissional atribuído e usuário alheio acessam `GET/POST /communication/bookings/:id/messages` | Participantes autorizados trocam mensagens; usuário alheio recebe 404; mensagens são bloqueadas após cancelamento, recusa ou conclusão. |
| TC-049 | Notificações e leitura | Criar reserva e consultar notificações como cliente/profissional | Conta recebe notificação persistida da própria reserva; marcação individual usa escopo do usuário; usuário alheio não vê nem altera a notificação. |
| TC-050 | Atualização do perfil do cliente | Cliente atualiza nome/endereço em `PATCH /auth/me` e consulta `GET /auth/me`; tenta enviar campo não permitido | Alterações são persistidas apenas na conta autenticada; campos extras recebem HTTP 400. |
| TC-051 | Portfólio por unidade | Consultar `GET /portfolio?barbershop_id=:id` para unidades diferentes e sem filtro | Cada unidade retorna somente fotos de profissionais ativos dela; sem filtro, fotos legadas sem profissional são preservadas. |
| TC-052 | Notificação de novo agendamento | Cliente cria reserva atribuída a profissional; cliente, profissional e admin consultam notificações | Os três papéis autorizados recebem notificação da reserva, com “Novo agendamento” para profissional e admin. |

## 5. Checks automatizados

Executar a partir da raiz:

```powershell
Push-Location Frontend
npm run lint
npm run build
npm audit --omit=dev --audit-level=high
Pop-Location

Push-Location Backend
node --check index.js
Get-ChildItem src -Recurse -Filter *.js | ForEach-Object { node --check $_.FullName }
npm test
npm audit --omit=dev --audit-level=high
Pop-Location
```

Os comandos acima devem ser conferidos com os scripts e a estrutura reais dos diretórios. Se algum script ou caminho não existir, registrar o ajuste necessário em vez de marcar o check como aprovado.

## 6. Matriz de rastreabilidade

| Requisito observado | Casos |
|---|---|
| Catálogo público | TC-002 a TC-005 e TC-032 |
| Disponibilidade de agenda | TC-006 e TC-007 |
| Criação e regras de reserva | TC-008 a TC-016 |
| Confirmação protegida por código | TC-017 a TC-019 |
| Login administrativo | TC-020 a TC-022 |
| Rotas administrativas e papéis | TC-023 a TC-026 |
| Validação multi-barbearias | TC-027 a TC-030 |
| Contas e migração de domínio | TC-033 a TC-041 |
| Disponibilidade, ciclo de reserva e horário | TC-006 a TC-016, TC-038, TC-042 a TC-044, TC-047 |
| Atendimento domiciliar e ganhos | TC-045 a TC-046 |
| Perfil, portfólio por unidade e avisos de reserva | TC-050 a TC-052 |
| Qualidade de build e dependências | Checks automatizados |

## 7. Registro de execução

Para cada execução, registrar data, ambiente, commit, executor, caso, status, evidência e observação. Não registrar tokens, senhas, `DATABASE_URL` ou dados reais de clientes.

| Data | Ambiente/commit | Casos | Resultado | Evidência | Observações |
|---|---|---|---|---|---|
| 2026-11-16 | Desenvolvimento local | Checks estáticos e health check | Passou | Lint, build, sintaxe, audit e `/health` | Registro histórico anterior à suíte automatizada. |
| 2026-11-26 | Windows, commit `bfe2aa4` | TC-023 a TC-030 e checks automatizados | Aprovado | `npm test`: 6/6; `db:reset`; lint, build, `node --check` e audits sem vulnerabilidades altas | PostgreSQL 17 temporário, local e UTF-8; cluster e dados descartáveis removidos. Teste detectou e corrigiu resposta desatualizada no PATCH de status. |
| 2026-12-03 | Windows, worktree local | TC-031 e checks de regressão | Aprovado | `npm test`: 7/7; lint, build e `node --check` passaram | PostgreSQL 17 temporário localhost/hairspace_test UTF-8; cluster descartável removido. |
| 2026-12-03 | Windows, branch `etapa-6-produtos-por-barbearia` | TC-004 e TC-032 | Aprovado | `npm test`: 8/8; seed: 20 produtos/5 barbearias; migração legada verificada duas vezes; lint, build e `node --check` passaram | PostgreSQL 17 temporário localhost/UTF-8; dados e clusters descartáveis removidos. |
| 2026-12-09 | Windows, branch `melhoria-fase-2-modelo-dominio` | Regressões de contas/papéis, isolamento, unidade sem admin, migration e guardas do CLI (TC-033 a TC-040 automatizados; TC-041 parcial) | Aprovado | `npm test`: 16/16; `npm run db:reset`; `node --check` em todos os `.js` do Backend; `git diff --check` | PostgreSQL 17 temporário localhost/hairspace_test UTF-8. O fluxo interativo bem-sucedido do CLI não foi executado; frontend não foi alterado nesta fase. |
| 2026-12-09 | Windows, branch `melhoria-fase-3-agenda-reservas` | Agenda por profissional, contas, reservas, remarcação, estimativa mockada, ganhos e migrations | Aprovado | `npm test`: 23/23; `npm run db:reset` somente em `localhost/hairspace_test`; lint, build, `node --check` e demonstração browser do mapa à confirmação | PostgreSQL 17 temporário localhost/UTF-8; OpenRouteService foi mockado nos testes; fixtures e senha do cliente eram fictícios/temporários. |
| 2026-12-10 | Windows, branch `melhoria-fase-7-regressao-fechamento` | Regressão da confirmação por código e casos automatizados TC-050 a TC-052, além dos checks | Testes e checks estáticos aprovados; audit parcial | `node --test`: 29/29; lint, build, `node --check` em `index.js` e 40 módulos de `src/` | PostgreSQL 17 temporário em `127.0.0.1/hairspace_test`, criado e removido. Audit Backend: 0; Frontend: 1 alta e 1 moderada em `react-router`/`react-router-dom`. Browser não executado. |

**Status sugeridos:** Não executado, Aprovado, Reprovado, Bloqueado ou Não aplicável.

## 8. Pendências

- Expandir a automação para os casos públicos de datas/horários e concorrência.
- Executar os casos manuais restantes usando banco de teste descartável.
- Executar a validação do fluxo principal no navegador.
- Testar concorrência no TC-015 e confirmar a proteção contra duplicidade no banco.
- Avaliar a atualização segura de `react-router`/`react-router-dom` para corrigir o audit do Frontend.

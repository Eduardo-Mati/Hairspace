# Setup e evidências

## Fonte e contexto

- Data da revisão: 2026-12-10.
- Toolkit consultado: `vibe-coding-toolkit`, revisão
  `21b68679679c11184f49c23168852014bf6dde8b`.
- Projeto: Hairspace; cliente principal: VS Code com Copilot SDK.
- Stack observada: React/Vite + Node/Express + PostgreSQL.
- Sistema de execução desta sessão: Windows/PowerShell.
- O recurso Superpowers não estava disponível; o protocolo de brainstorming e
  design foi aplicado diretamente.

## Matriz de cobertura

| Componente | Estado | Decisão e evidência |
|---|---|---|
| Contexto compartilhado | Validado | `AGENTS.md`, `CLAUDE.md`, `PRODUCT.md` e docs canônicos criados |
| Brainstorming/design | Validado | Decisões e assunções registradas em `docs/design.md` |
| RTK | Inaplicável | Nenhum hook/instalação oficial disponível nesta sessão; comandos mantêm saída normal |
| Context7 | Não executado | Nenhum servidor Context7 carregado; consultar documentação oficial quando uma API mudar |
| Graphify | Não adotado | Não há necessidade concreta de exportar o grafo; segredos e dependências não devem ser enviados |
| Vercel/Next.js | Inaplicável | O frontend é Vite; não será migrado para Next.js |
| PostgreSQL | Reutilizado | Banco continua como fonte de persistência; migrations de domínio e agenda são aditivas e cobertas por teste isolado |
| GitHub CI/gh-fix-ci | Pendente | Não há workflow observado nem execução autorizada de conta |
| differential-review | Pendente | A revisão desta entrega foi manual e read-only |
| shadcn/ui | Inaplicável | O projeto usa CSS e componentes próprios; não adicionar outra biblioteca |
| Sentry MCP | Pendente/inaplicável | Não há serviço ou organização autorizada |
| Browser/DevTools | Pendente | Validação visual completa requer servidor local e ferramenta de navegador |
| Memória externa/Obsidian | Inaplicável | A documentação versionada é suficiente; nenhum vault deve ser criado |
| Harness2 nativo | Configurado | Comandos reproduzíveis e critérios registrados; comparação de candidatos não se aplica sem falha observada |
| Subagentes | Não necessários | O escopo coube em uma execução direta; não foi criado roster fixo |
| Security review | Pendente | Prompt reutilizável referenciado em `docs/quality.md`; auditoria independente requer escopo/relatório próprio |

## Checks

| Item | Estado | Evidência |
|---|---|---|
| Frontend lint | Validado após mudança | `npm run lint` |
| Frontend build | Validado com aviso | `npm run build`; bundle JS minificado de 507,60 kB excede o limite informativo de 500 kB |
| Backend sintaxe | Validado | `node --check` em `index.js` e `src/` |
| Banco/schema e migration de domínio | Validado em banco descartável | `npm run db:reset`; suíte automatizada executou a migration duas vezes em schema isolado e preservou os registros legados |
| API, agenda, comunicação e migrations | Validado | `node --test`: 29/29 testes em PostgreSQL 17 temporário `127.0.0.1/hairspace_test`; cluster e dados descartáveis removidos |
| Regressão de confirmação por código | Validado | Teste HTTP cobre código correto (200), ausente (400) e incorreto (404), sem expor dados |
| Fluxo browser nesta revisão | Não executado | Frontend e API não estavam em execução; a mudança de fase foi documental e de cobertura HTTP |
| Auditoria de dependências | Parcial, risco pendente | Backend: 0 vulnerabilidades; Frontend: `npm audit --omit=dev --audit-level=high` encontrou uma vulnerabilidade alta e uma moderada em `react-router`/`react-router-dom` |
| CI | Não executado | Workflow não observado |

## Manutenção

Repita os checks após mudanças em API, telas, schema ou dependências. Atualize
este arquivo junto com comandos, integrações e decisões. Não copie credenciais,
logs pessoais ou caminhos locais para a documentação.

## Pendências

1. Expandir os testes automatizados para concorrência simultânea e fluxo interativo bem-sucedido do CLI.
2. Executar uma revisão de segurança com relatório privado e escopo explícito.
3. Definir CI e uma validação browser quando houver autorização e ambiente
   descartável.

# Qualidade

## Comandos

| Comando | Evidência |
|---|---|
| `Push-Location Frontend; npm run lint; npm run build; Pop-Location` | Regras Oxlint e bundle de produção |
| `Push-Location Backend; node --check index.js; Get-ChildItem src -Recurse -Filter *.js \| ForEach-Object { node --check $_.FullName }; Pop-Location` | Sintaxe de todos os módulos JS |
| `Push-Location Backend; npm run db:reset; Pop-Location` | Recria schema e seed; o comando só aceita `DATABASE_URL` de localhost |
| `Push-Location Backend; npm test; Pop-Location` | Testes HTTP de contas, papéis, perfil de cliente, agenda, confirmação por código, catálogos e portfólios por unidade, gestão geral, indisponibilidade, chat isolado, notificações, estimativa mockada, ganhos, migrations repetíveis e guardas do CLI; exige `localhost/hairspace_test` |
| `npm audit --omit=dev --audit-level=high` em cada aplicação | Vulnerabilidades de dependências de produção |

Há testes HTTP de API e de migration com `node --test` em `Backend/test/`;
Eles exigem `DATABASE_URL` apontando para localhost e para o banco descartável
`hairspace_test`. As migrations de domínio e agenda são exercitadas em schema
isolado dentro desse banco, preservando dados legados e comprovando execução
repetida. A estimativa domiciliar usa `fetch` mockado e não chama o provedor
externo. Não há typecheck ou CI versionados. Não foi instalado
ESLint/TypeScript apenas para satisfazer um checklist: Oxlint e JavaScript são
as ferramentas existentes.

Na validação de 2026-12-10, a suíte passou com 29/29 testes em um PostgreSQL
17 descartável e local. O audit do Backend encontrou zero vulnerabilidades;
o audit do Frontend reportou uma alta e uma moderada em `react-router` e
`react-router-dom`. O build do Frontend passou com o aviso existente de bundle
minificado acima de 500 kB. A atualização dessas dependências não foi incluída
nesta revisão.

## Baseline e critérios

O histórico do baseline está no registro de execução de
`docs/TestCasePlan_revisado.md`. Nesta fase, a validação inclui build/lint,
sintaxe backend e testes com banco local descartável; essa evidência não
representa deploy nem chamadas reais ao OpenRouteService.

## Testes futuros

Expandir a suíte para cobrir concorrência simultânea e o caminho interativo
bem-sucedido de provisionamento da gerência. Mocks, geração de SQL e chamadas
reais ao provedor devem ser registrados como evidências distintas.

## Revisão

O diff desta entrega foi revisado quanto a contratos de API, configuração,
segredos, documentação e regressões de build. A revisão não substitui uma
auditoria de segurança nem valida produção.

## Segurança

O prompt de revisão de segurança do toolkit é uma referência reutilizável, mas
não foi executado como auditoria independente nesta entrega. A revisão deve ser
read-only, com escopo de diff ou baseline explícito e relatório privado.

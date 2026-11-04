# 0002. Base técnica do HighSDK

- Estado: aceita
- Data: 2026-11-03

## Contexto

O HighSDK é o padrão da casa. O Sistema Asset divergiu dele: um Next único com server actions e sem API. Essa divergência foi consciente, mas deixou o sistema sem contrato estável para integrações (portal do cotista, BI, administradores). A arquitetura-alvo pede uma API tipada e versionada.

## Decisão

- O repositório segue o HighSDK:
  - **backend:** Express 5, Prisma 7 com Postgres, Zod, `AppError`, Swagger;
  - **frontend:** Next 16 e React 19, separado do backend;
  - Storybook como vitrine de componentes;
  - lint, Prettier, Husky e testes;
  - os agentes de `.claude/agents`.
- **Copia-se a infraestrutura**: configurações, `shared/`, autenticação, tratamento de erro, validação, armazenamento de arquivos (Azure Blob) e a estrutura de `modules/<domínio>/<módulo>/`.
- **Não se copiam os módulos de CRM** do exemplo (clients, leads, prospects, journeys…). Oportunidades os reconstrói pelo protocolo de migração, se e quando forem necessários.
- **Onde este repositório diverge do HighSDK, o ADR correspondente registra.** As divergências já conhecidas:
  - o quinto domínio, `investment` (ADR 0006);
  - rotas do frontend com o nome da seção em português (ADR 0009);
  - o padrão bitemporal no lugar do soft delete simples (ADR 0004);
  - o design próprio no lugar do `design-system.md` do HighSDK (ADR 0010).
- **Motores de risco e quantitativos** podem rodar num serviço Python atrás da mesma API, quando o VaR histórico e as curvas exigirem. Até lá, tudo é TypeScript.

## Consequências

- O time trabalha num padrão que já conhece e que a governança da casa revisa.
- A API passa a existir desde o primeiro dia, com contrato documentado.
- A separação entre frontend e backend custa mais que server actions numa tela simples, e paga em cada integração.

## Adendo (2026-11-03) — divergências encontradas ao montar a base

Registradas ao copiar a infraestrutura do HighSDK para o rascunho do portal. A decisão acima não muda.

- **O que veio:** configurações de lint, Prettier, TypeScript e Vitest; `shared/` do backend (config, database, errors, logger, storage, email, utils agnósticos) e do frontend (`Button`, `Field`, `Modal`, `api.ts`); os middlewares de autenticação, autorização, CORS, CSRF, validação e erro; os módulos `management/auth`, `users` e `permissions`; o Storybook; os agentes de `.claude/agents` (adaptados); os docs técnicos, em `docs/highsdk/`.
- **O que não veio, além do CRM:** a integração Kamino, o banco externo `dashboard` (`prisma-dashboard`), os utilitários de cliente (status, filtros, responsáveis, estágios, gênero, código de conta), o `ObjectId`, os relatórios de comissão e faturamento, as equipes responsáveis, o workflow de deploy do CRM, o agente `mentor-highpar` (do programa Embaixadores de IA) e os `.env` com valores.
- **Áreas de trabalho:** o catálogo de áreas do Wealth foi trocado pelas filas da gestora (backoffice, cada mesa, risco e compliance, comercial, gestão), em `backend/src/shared/domain/areas.ts`. O recorte por área (`areaScope`) não veio, porque servia às atividades do CRM; volta com o domínio `task`.
- **Escopo do usuário:** além de papel e área, o usuário ganha **escopo** (`UserScope`: mesa ou fundo, e `scopeAll`), como pede a arquitetura-alvo (permissão por capacidade e por escopo). A migration só é criada com autorização.
- **Papéis iniciais:** Administrador, Gestão, Mesa, Risco e compliance, Backoffice, no lugar dos papéis do Wealth. A matriz papel × capacidade de verdade entra pelo protocolo de migração.
- **Testes do backend:** o `npm test` do HighSDK sobe um Postgres em Docker e roda e2e de CRM. Aqui ele roda unitários e integração **sem banco**; os e2e entram com o primeiro módulo de negócio, numa configuração própria.
- **Husky:** um gancho só, na raiz do repositório (`.husky/pre-commit`), que roda lint e formatação nas duas pontas.
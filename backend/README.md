# Backend — API da plataforma de investimentos Highpar

Express 5, Prisma 7 (PostgreSQL), Zod e Vitest, sobre a base do HighSDK (ADR 0002). Regras em
[`AGENTS.md`](AGENTS.md) e no `AGENTS.md` da raiz.

## Rodar localmente

```bash
npm install
cp .env.example .env
npm run dev
```

A API sobe em `http://localhost:3001`, com o Swagger em `/docs` e o `/health`. Sem banco,
só as rotas que não leem dados respondem. Com banco: `npm run dev:db` num terminal (Postgres
embutido) e, na primeira vez, `npm run db:setup` — que aplica migrations e por isso só deve
rodar depois de a migration ser autorizada.

## Validar

```bash
npm run lint && npm run format:check && npm run typecheck && npm test
```

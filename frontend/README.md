# Frontend — portal da plataforma de investimentos Highpar

Next.js 16, React 19, Tailwind CSS 4, Zod e Vitest, sobre a base do HighSDK (ADR 0002). Regras
em [`AGENTS.md`](AGENTS.md) e no `AGENTS.md` da raiz; visual em `docs/design/DESIGN.md`.

## Rodar localmente

```bash
npm install
cp .env.local.example .env.local
npm run dev
```

O portal abre em `http://localhost:3000` e, com `NEXT_PUBLIC_DISABLE_AUTH=true`, entra direto
em `/inicio` com a identidade de desenvolvimento.

## Validar

```bash
npm run lint && npm run format:check && npm run typecheck && npm test
```

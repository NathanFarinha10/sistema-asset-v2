# Regras do backend

Valem junto com o [`AGENTS.md`](../AGENTS.md) da raiz, que tem prioridade. Este arquivo só
detalha o que é específico da API.

## Leitura obrigatória

1. O `AGENTS.md` da raiz, por completo.
2. [`../docs/domains.md`](../docs/domains.md) — em qual dos cinco domínios a mudança nasce.
3. [`../docs/highsdk/architecture.md`](../docs/highsdk/architecture.md) e
   [`../docs/highsdk/api-conventions.md`](../docs/highsdk/api-conventions.md).
4. Para o banco: [`../docs/highsdk/database.md`](../docs/highsdk/database.md) e os ADRs 0003 e 0004.

## Estrutura

```text
src/
├── api/            # app.ts (agregador), server.ts, middlewares/, swagger/swagger.json
├── modules/<domínio>/<módulo>/   # routes.ts, controllers/, services/, repositories/, schemas/, types/, utils/, tests/unit/
├── shared/         # config, database (prisma, bitemporal), domain, errors, logger, storage, email, utils
└── tests/          # integração (sem banco) e suporte
```

`<domínio>` ∈ `registration`, `opportunity`, `management`, `task`, `investment`. Cada domínio
tem um `README.md` com os módulos previstos. Fluxo único:
`routes.ts → controllers/ → services/ → repositories/ → Prisma`.

## Regras que mais se erram

- **Zod na borda** com `validateRequest`; o service recebe dado válido.
- **Erro é `AppError`** com `code` estável; o middleware de erro é o último no `app.ts`.
- **Escrita em mais de uma tabela** roda numa transação, exposta como uma operação do repository.
- **Contrato externo** em português `snake_case`; paths em inglês; conversão no controller.
- **`PUT`/`PATCH` são merge parcial.** Ausente não muda, `null` limpa, lista substitui.
- **Corrigir não apaga.** Tabela de negócio é bitemporal (ADR 0004) e usa
  `shared/database/bitemporal`; boleta e movimentação só se acrescentam: cancela-se e anula-se,
  com motivo (ADR 0003, adendo de 14/12/2026). O soft delete com
  `deletedAt` existe só nas tabelas de configuração herdadas (usuários, permissões, status).
- **Motor de cálculo é função pura** (ADR 0008), sem Prisma nem `req/res`.
- **Swagger** (`src/api/swagger/swagger.json`) atualizado na mesma entrega de qualquer rota,
  com `**Campos obrigatórios:**` e `**Campos opcionais:**` na `description` de `POST`, `PUT` e `PATCH`.
- **`onDelete` explícito** em toda relação: posse = `Cascade`; referência opcional = `SetNull`;
  referência obrigatória = `Restrict`.

## Banco

- Mudança estrutural = `prisma/schema.prisma` + migration versionada.
- **Pergunte ao usuário antes** de criar ou aplicar qualquer migration
  (`prisma:migrate:create`, `migrate deploy`, `db push`, `db execute`).
- Nunca edite migration já criada.
- Desenvolvimento local: `npm run dev:db` sobe um PostgreSQL embutido (PGlite) na porta do
  `DATABASE_URL`; por isso o `.env` traz `DATABASE_POOL_MAX=1`.

## Antes de finalizar

```bash
npm run lint && npm run format:check && npm run typecheck && npm test
```

O `npm test` não precisa de banco. Nada de `eslint-disable`, `@ts-ignore`,
`@ts-expect-error` ou `prettier-ignore`.

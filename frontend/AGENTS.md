<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Regras do frontend

Valem junto com o [`AGENTS.md`](../AGENTS.md) da raiz, que tem prioridade. O projeto usa
Next.js 16 e React 19: `params` e `searchParams` são `Promise` nas páginas.

## Leitura obrigatória

1. O `AGENTS.md` da raiz, por completo.
2. [`../docs/design/DESIGN.md`](../docs/design/DESIGN.md), por completo.
3. [`../docs/referencia/arquitetura-de-paginas.md`](../docs/referencia/arquitetura-de-paginas.md).
4. [`../docs/domains.md`](../docs/domains.md).

## Estrutura

```text
app/
├── (auth)/                      # login, recuperação de senha, seleção de perfil
└── (hub)/                       # casca: Sidebar + SectionBand
    ├── (dashboard)/inicio/…     # um route group por seção; a URL leva o nome da seção
    ├── (atividades)/atividades/…
    ├── (cadastro)/cadastro/…
    ├── (oportunidades)/oportunidades/…
    ├── (operacao)/operacao/…
    └── (gestao)/gestao/…
modules/<domínio>/<módulo>/      # components, hooks, services, schemas, types, utils, tests/unit, index.ts
shared/
├── components/ui/               # componentes base, cada um com story no pacote storybook/
├── config/navigation.ts         # mapa tipado gerado de docs/plano/navegacao.json
└── lib/                         # cliente da API, contexto da URL
```

`app/` é só casca de rota. `<domínio>` ∈ `registration`, `opportunity`, `management`,
`task`, `investment`. Aliases: `@/*`, `@/modules/*`, `@/shared/*`.

## Princípios

1. **Isolamento:** um módulo nunca importa arquivo interno de outro; contrato público é o `index.ts`.
2. **Zod na borda:** formulário, query param, `localStorage` e resposta de API.
3. **Componente não chama `fetch`:** quem fala com a API é o `services/` do módulo.
4. **A tela lê resultado:** nunca soma posições nem refaz conta (ADR 0008).
5. **`shared/` só para o que é agnóstico** e usado por 2+ módulos; quem precisa de um
   componente pela segunda vez o promove para `shared/components/ui`.
6. **Componente nasce no Storybook** (`../storybook`) antes de entrar numa tela.
7. **Navegação vem do JSON:** página nova entra primeiro em `docs/plano/navegacao.json`; o
   teste de paridade confere `shared/config/navigation.ts`.
8. **Só testes unitários**, em `modules/<domínio>/<módulo>/tests/unit/` ou `shared/tests/unit/`.
9. **Sem backend aqui:** nenhum Route Handler, banco ou regra de negócio no Next.
10. **Inglês no código, português na tela**, com acentuação correta.

## Antes de finalizar

```bash
npm run lint && npm run format:check && npm run typecheck && npm test
```

Nada de `eslint-disable`, `@ts-ignore`, `@ts-expect-error`, `prettier-ignore` ou entrada no
`.prettierignore` para arquivo criado ou alterado.

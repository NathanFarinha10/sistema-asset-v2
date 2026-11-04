# 🏗️ Arquitetura do HighSDK

> **Adaptado à plataforma de investimentos.** Os exemplos (`clients`, `contatos`) são do CRM de origem e ficam só como ilustração das camadas. Aqui valem: **cinco domínios** (ADR 0006, `docs/domains.md`), **rotas com o prefixo da seção** em português (`/operacao/fundos`, ADR 0009) e route groups `(dashboard)`, `(atividades)`, `(cadastro)`, `(oportunidades)`, `(operacao)`, `(gestao)`. A dívida de imports cruzados citada abaixo não veio para este repositório: os módulos de CRM não foram copiados.

O HighSDK usa **Monolito Modular** nas duas pontas. O código é agrupado por **domínio de
negócio**, não por tipo técnico: a árvore de pastas revela o que o sistema faz, não com quais
bibliotecas ele foi escrito.

A novidade em relação a um monolito modular clássico é uma camada a mais: **domínio → módulo**.

```text
modules/<domínio>/<módulo>/<camada>/<arquivo>
        │          │        └── controllers, services, repositories, schemas, ...
        │          └── clients, journeys, users, activities, ...
        └── registration, opportunity, management, task
```

---

## 📂 Backend (`backend/`)

```text
backend/
├── prisma/
│   ├── schema.prisma          # fonte estrutural da verdade do banco
│   ├── migrations/            # 37 migrations versionadas (NUNCA editar antiga)
│   ├── seed.ts                # dados de referência: status, estágios, tipos, jornadas
│   ├── journeysSeed.ts        # esteiras e etapas padrão
│   └── scripts/               # tooling (criar migration sem shadow DB, auditar CPF)
├── prisma-dashboard/          # schema introspectado do banco externo (SOMENTE LEITURA)
├── docs/                      # documentação do backend, incl. crm-database.md
├── src/
│   ├── api/
│   │   ├── app.ts             # agregador: registra os routers de todos os módulos
│   │   ├── server.ts          # sobe o HTTP server
│   │   ├── middlewares/       # cors, csrfOriginGuard, authenticate, authorize,
│   │   │                      # validateRequest, areaScope, notFound, errorHandler
│   │   └── swagger/           # swagger.json — contrato público documentado
│   ├── modules/
│   │   ├── registration/      # DOMÍNIO: Cadastro (17 módulos)
│   │   │   ├── clients/
│   │   │   │   ├── routes.ts        # ponto de entrada do módulo
│   │   │   │   ├── controllers/     # HTTP ↔ domínio
│   │   │   │   ├── services/        # regra de negócio
│   │   │   │   ├── repositories/    # único ponto de acesso ao Prisma
│   │   │   │   ├── schemas/         # validação Zod da borda
│   │   │   │   ├── types/           # DTOs, entidades e contratos internos
│   │   │   │   ├── utils/           # helpers exclusivos do módulo
│   │   │   │   └── tests/unit/      # testes de lógica pura
│   │   │   └── leads/ prospects/ contacts/ files/ institutions/ …
│   │   ├── opportunity/       # DOMÍNIO: Oportunidade (12 módulos)
│   │   ├── management/        # DOMÍNIO: Gestão (5 módulos)
│   │   └── task/              # DOMÍNIO: Tarefas (5 módulos)
│   ├── shared/
│   │   ├── config/            # env validada no bootstrap
│   │   ├── database/          # prisma (principal) e dashboardPrisma (externo, leitura)
│   │   ├── domain/            # áreas de atuação e recorte por usuário
│   │   ├── errors/            # AppError
│   │   ├── email/             # envio via SMTP
│   │   ├── kamino/            # integração externa de cadastro de pessoa
│   │   ├── storage/           # Azure Blob + SAS de download temporário
│   │   ├── logger/            # log estruturado
│   │   └── utils/             # funções puras agnósticas (cpf, email, paginação, status…)
│   └── tests/                 # e2e, integração e suporte (sobem PostgreSQL em Docker)
└── tsconfig.json              # aliases @modules/*, @shared/*, @config/*
```

### Duas formas de módulo (herança do CRM de origem)

A maioria dos módulos usa `routes.ts` + `controllers/`. Cinco deles — `contacts`,
`attachments`, `journeys`, `activities` e `solicitacoes` — usam `routes/` (pasta) +
`presenters/`, sem camada de controller.

**A forma canônica é `routes.ts` + `controllers/`.** Módulo novo nasce assim. Os cinco
acima ficaram como estavam para manter a cópia fiel ao que roda hoje; não use como modelo.

### Fluxo de uma requisição

```text
HTTP → app.ts → routes.ts → authenticate → [areaScope] → validateRequest(schema) → controller
                                                                                       ↓
                                                                                    service  (regra)
                                                                                       ↓
                                                                                  repository (Prisma)
                                                                                       ↓
                                             controller monta a resposta em pt-BR/snake_case
                                                                                       ↓
                                            erro? → next(error) → errorHandler global
```

`areaScope` (`resolveAreaScope`) só entra nas rotas de atividades e solicitações: é ele que
faz cada pessoa enxergar apenas o que é da sua área.

### Por que essas camadas

| Camada         | Justificativa técnica                                                                                                                     |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `routes.ts`    | Deletar um módulo = deletar a pasta + remover uma linha do `app.ts`. Nada mais quebra.                                                     |
| `schemas/`     | _Fail fast_: o service nunca recebe dado malformado, então o teste unitário não precisa cobrir "e se vier string vazia".                    |
| `services/`    | Regra de negócio testável sem HTTP e sem banco. É onde vive o valor do produto.                                                            |
| `repositories/`| Blindagem do Prisma. Trocar de ORM ou otimizar uma query não vaza para a regra de negócio.                                                 |
| `shared/config`| Falta de variável de ambiente derruba o processo no _bootstrap_, não em produção às 3h da manhã.                                            |
| `types/`       | Separar DTO (contrato da API) de entidade (contrato do banco) impede que uma mudança de coluna quebre o contrato externo silenciosamente.  |

---

## 📂 Frontend (`frontend/`)

```text
frontend/
├── app/                            # App Router — apenas casca de rota
│   ├── layout.tsx
│   ├── globals.css                 # paleta, tipografia e tokens (ponto único da marca)
│   ├── (auth)/                     # login, recuperação de senha, seleção de perfil
│   ├── (hub)/                      # área autenticada, com shell comum
│   │   ├── layout.tsx
│   │   ├── _components/            # Sidebar e Topbar do hub
│   │   ├── _lib/hubContext.ts      # lê e valida a sessão do cookie
│   │   ├── (cadastro)/contatos/
│   │   ├── (oportunidade)/{jornadas,esteiras,financeiro,comercial}/
│   │   ├── (gestao)/{painel,dashboard,configuracoes}/
│   │   └── (tarefa)/{atividades,solicitacoes}/
│   └── api/financial/              # Route Handlers do Financeiro (exceção documentada)
├── modules/
│   ├── registration/contacts/
│   │   ├── index.ts                # ⚠️ contrato público do módulo
│   │   ├── components/ hooks/ services/ schemas/ types/ utils/ tests/unit/
│   ├── opportunity/{journeys,pipelines,financial,tax-rates}/
│   ├── management/{auth,users,dashboard}/
│   └── task/{activities,solicitacoes}/
└── shared/
    ├── components/ui/              # Button, Field, Modal
    ├── hooks/                      # useDebouncedValue
    └── lib/                        # api.ts (cliente HTTP), users-directory.ts
```

> **Os parênteses são _route groups_ do Next.** `app/(hub)/(cadastro)/contatos` continua
> respondendo em `/contatos`: o grupo organiza a pasta sem entrar na URL. É assim que a
> divisão em quatro seções fica visível no código sem quebrar nenhum link existente.

### A fronteira entre sessão e casca visual

`getHubContext()` (`app/(hub)/_lib/`) é quem lê a sessão do cookie, valida com Zod e
redireciona para `/login` quando ela não existe. As páginas recebem o contexto já resolvido;
componentes de `shared/` não sabem o que é sessão.

### Fluxo de dados no frontend

```text
page.tsx (app/) → View do módulo → hook → service → apiFetch → API
                                            ↓
                                     schema.parse(resposta)
                                            ↓
                        componente recebe dado já validado e tipado
```

**Nenhum componente chama `fetch` diretamente.** A resposta da API é sempre validada por um
schema Zod antes de chegar na tela — assim uma mudança de contrato quebra em um ponto só,
com mensagem clara, em vez de virar `undefined` no meio do JSX.

---

## 🔗 Regras de dependência (as que não podem ser quebradas)

```text
✅ módulo → shared
✅ app/ → módulo (via index.ts)
✅ camada superior → camada inferior (controller → service → repository)

❌ módulo → módulo            (nem dentro do mesmo domínio)
❌ shared → módulo
❌ app/ → arquivo interno de módulo
❌ controller → repository    (pular o service)
❌ service → Prisma           (pular o repository)
```

Se dois módulos precisam da mesma coisa, ela é **promovida** para `shared/`. Promover custa
um _commit_; um import cruzado custa um acoplamento permanente.

> Cinco violações vieram herdadas do CRM de origem e estão listadas em
> [`domains.md`](domains.md#️-dívida-herdada--declarada-para-não-virar-exemplo). Elas são
> dívida a pagar, não precedente a seguir.

---

## 🧭 Path aliases

**Backend** (`tsconfig.json`):

```json
{
  "paths": {
    "@modules/*": ["./src/modules/*"],
    "@shared/*": ["./src/shared/*"],
    "@config/*": ["./src/shared/config/*"]
  }
}
```

Com a camada de domínio, o alias passou a incluí-la:
`@modules/registration/clients/services/clientService`.

**Frontend** (`tsconfig.json`):

```json
{
  "paths": {
    "@/*": ["./*"],
    "@/modules/*": ["./modules/*"],
    "@/shared/*": ["./shared/*"],
    "@/tests/*": ["./tests/*"]
  }
}
```

Caminho relativo com `../../../` para fora do módulo é sinal de que o alias não foi usado —
corrija.

---

## 🧨 Como o template quer que você apague código

Um módulo bem construído é descartável:

1. `rm -rf src/modules/<domínio>/<módulo>`
2. Remover a linha do `app.ts` (backend) ou a pasta de rota em `app/` (frontend)
3. Remover os models do `prisma/schema.prisma` e criar uma migration

Se apagar um módulo quebrar outro, a Regra de Ouro do Import foi violada em algum lugar.

# 🧱 Criando um módulo novo

> **Adaptado à plataforma de investimentos.** Antes do passo 1: se a funcionalidade tem equivalente no sistema anterior, siga o **protocolo de migração** (`docs/migracao/protocolo.md`, skill `migrar-modulo`) e só construa com o pacote em mãos. Os domínios são **cinco** (`investment` incluso, ADR 0006). Entidade de negócio nasce bitemporal (ADR 0004), não com `deletedAt`. A referência de schema é `docs/highsdk/database.md` (não existe `crm-database.md`).

Roteiro completo, do domínio à tela. O exemplo cria o módulo `loss-reasons` (motivos de
perda) dentro do domínio **Oportunidade**.

---

## Passo 0 — Escolher o domínio

Responda o questionário de [`domains.md`](domains.md#-em-qual-domínio-a-minha-feature-nasce).
Motivo de perda só existe dentro do funil → domínio **Oportunidade** (`opportunity`).

> Se a resposta for "nenhum dos quatro", **pare e pergunte**. Não crie um quinto domínio
> por conta própria.

---

## Passo 1 — Modelar o banco

Em `backend/prisma/schema.prisma`:

```prisma
model LossReason {
  id             String    @id @default(uuid())
  name           String
  nameNormalized String
  createdAt      DateTime  @default(now())
  updatedAt      DateTime  @updatedAt
  deletedAt      DateTime?

  @@index([deletedAt])
  @@index([nameNormalized])
}
```

Regras que valem sempre (ver [`database.md`](database.md)):

- `deletedAt` em toda entidade que a API expõe — `DELETE` é soft delete.
- `nameNormalized` (via `normalizeText`) em todo catálogo: é o que faz a busca e a checagem
  de duplicidade ignorarem acento e caixa.
- `onDelete` explícito em **toda** relação.
- Índice para toda coluna usada em filtro ou ordenação.

Gere a migration (o script compara o schema com o banco real, sem shadow database) e
revise o SQL antes de aplicar:

```bash
npm run prisma:migrate:create -- add_loss_reason
```

```bash
npm run prisma:migrate:deploy
```

Atualize `backend/docs/crm-database.md` na mesma entrega — é obrigatório.

---

## Passo 2 — Criar a pasta do módulo (backend)

```bash
cp -r templates/backend-module backend/src/modules/opportunity/loss-reasons
```

Substitua os marcadores em todos os arquivos:

| Marcador       | Vira                | Onde aparece                                    |
| -------------- | ------------------- | ----------------------------------------------- |
| `__module__`   | `lossReason`        | variáveis, funções, `prisma.lossReason`         |
| `__Module__`   | `LossReason`        | tipos, modelo do Prisma                         |
| `__modules__`  | `lossReasons`       | coleções e variáveis no plural                  |
| `__Modules__`  | `LossReasons`       | nomes de função no plural (`listLossReasons`)   |
| `__MODULE__`   | `LOSS_REASON`       | `code` dos erros (`LOSS_REASON_NOT_FOUND`)      |
| `__path__`     | `loss-reasons`      | path HTTP e nome da pasta                       |
| `__recurso__`  | `motivo_perda`      | chave do objeto na resposta JSON                |
| `__recursos__` | `motivos_perda`     | chave do array na resposta paginada             |
| `__Módulo__`   | `Motivo de perda`   | mensagens em português                          |

> Os marcadores em português (`__recurso__`, `__recursos__`, `__Módulo__`) existem porque o
> **contrato externo é em português com `snake_case`** — regra 12 do `AGENTS.md`. O interno
> nunca vaza para o externo, e vice-versa.

Estrutura resultante:

```text
backend/src/modules/opportunity/loss-reasons/
├── routes.ts
├── controllers/lossReasonController.ts
├── services/lossReasonService.ts
├── repositories/lossReasonRepository.ts
├── schemas/lossReasonSchemas.ts
├── types/lossReason.types.ts
└── tests/unit/lossReasonService.test.ts
```

---

## Passo 3 — Escrever de dentro para fora

A ordem que gera menos retrabalho:

1. **`types/`** — o contrato interno: entidade, input de criação, input de atualização.
2. **`schemas/`** — o contrato externo em Zod (`snake_case`, mensagens em português).
3. **`repositories/`** — as queries. Único arquivo que importa o Prisma.
4. **`services/`** — a regra de negócio. Recebe o repository por injeção (testabilidade).
5. **`controllers/`** — tradução HTTP ↔ domínio, nos dois sentidos.
6. **`routes.ts`** — endpoints + `authenticate` + `validateRequest`.
7. **`tests/unit/`** — service com repository em memória, e os schemas.

---

## Passo 4 — Registrar no agregador

Em `backend/src/api/app.ts`:

```ts
import { lossReasonRouter } from '@modules/opportunity/loss-reasons/routes';

app.use('/loss-reasons', lossReasonRouter);
```

> O `errorHandler` e o `notFoundHandler` continuam sendo os **últimos** `app.use` do arquivo.

---

## Passo 5 — Documentar a API

Em `backend/src/api/swagger/swagger.json`, adicione as rotas. Toda `POST`/`PUT`/`PATCH`
precisa, na `description`:

```text
Cria um motivo de perda. Exige autenticação.

**Campos obrigatórios:**
- nome

**Campos opcionais:**
- ativo
```

Em `PUT`/`PATCH`, explique também o merge parcial. Ver [`api-conventions.md`](api-conventions.md).

---

## Passo 6 — Criar o módulo no frontend

```bash
cp -r templates/frontend-module frontend/modules/opportunity/loss-reasons
```

Substitua os mesmos marcadores. Estrutura:

```text
frontend/modules/opportunity/loss-reasons/
├── index.ts                     # contrato público
├── components/LossReasonsView.tsx
├── hooks/useLossReasons.ts
├── services/lossReason.service.ts
├── schemas/lossReason.schemas.ts
└── tests/unit/lossReason.schemas.test.ts
```

E crie a casca da rota **dentro do route group da seção** —
`frontend/app/(hub)/(oportunidade)/motivos-de-perda/page.tsx`:

```tsx
import { LossReasonsView } from '@/modules/opportunity/loss-reasons';

import { Topbar } from '../../_components/Topbar';

export default function LossReasonsPage() {
  return (
    <>
      <Topbar title="Motivos de perda" subtitle="Por que uma oportunidade não avançou" />
      <div className="px-7 py-6">
        <LossReasonsView />
      </div>
    </>
  );
}
```

O parêntese `(oportunidade)` **não entra na URL**: a tela responde em `/motivos-de-perda`.
A página monta o cabeçalho e a view — nenhuma regra de negócio em `app/`.

---

## Passo 7 — Fechar

```bash
npm run lint && npm run format:check && npm test
```

Percorra o [checklist do `AGENTS.md`](../AGENTS.md#-checklist-antes-de-cada-entrega).

---

## 🧪 Anatomia de um service testável

O padrão de _factory_ com injeção de dependência é o que torna o service testável sem banco:

```ts
export const createLossReasonService = (
  lossReasonRepository: LossReasonRepository = defaultLossReasonRepository,
) => {
  const create = async (input: CreateLossReasonInput): Promise<LossReason> => {
    if (await lossReasonRepository.findByNameNormalized(input.name)) {
      throw new AppError('Motivo de perda já cadastrado', 409, {
        code: 'LOSS_REASON_ALREADY_EXISTS',
      });
    }

    return lossReasonRepository.create(input);
  };

  return { create };
};

export const lossReasonService = createLossReasonService();
```

No teste, você passa um repository falso — sem Prisma, sem Docker, sem banco:

```ts
const service = createLossReasonService({
  findByNameNormalized: async () => ({ id: '1', name: 'Preço' }),
  create: async () => {
    throw new Error('não deveria criar');
  },
} as unknown as LossReasonRepository);

await expect(service.create({ name: 'Preço' })).rejects.toThrow('Motivo de perda já cadastrado');
```

# 🗄️ Banco de dados

> **Adaptado à plataforma de investimentos.** A seção 3 (soft delete) vale só para as tabelas de configuração herdadas do HighSDK (`User`, `Permission`, `Status`). **Tabela de negócio segue o ADR 0004:** colunas `validFrom`/`validTo` e `knownFrom`/`knownTo`, atualizar é fechar a linha vigente e abrir outra, e nada se apaga. As funções de leitura e escrita ficam em `backend/src/shared/database/bitemporal`. O livro de transações é só de acréscimo (ADR 0003). Toda mudança de schema atualiza este arquivo e, se estrutural, o ADR correspondente.

O `prisma/schema.prisma` é a **fonte estrutural da verdade**. Nada muda no banco por fora dele.

---

## 1. Regras inegociáveis

1. Toda mudança estrutural (tabela, coluna, enum, índice, relação) passa por
   `schema.prisma` + migration versionada em `prisma/migrations/`.
2. Nunca executar SQL manual no banco para alterar estrutura ou dados.
3. **Nunca** modificar, renomear ou remover uma migration já criada. Ajuste é migration nova.
4. **Perguntar ao usuário antes** de rodar qualquer comando que aplique migration
   (`prisma migrate dev`, `migrate deploy`, `db push`, `db execute`).
5. Bancos mantidos por outros sistemas são **somente leitura**: nada de migrations, nada
   de escrita. Introspecção (`prisma db pull`) em uma pasta separada, com client isolado.

---

## 2. `onDelete` explícito em toda relação

O default do Prisma é invisível na leitura, e o comportamento de exclusão do pai é uma
**decisão de modelagem** — não um acidente. Declare sempre.

| Situação                                                             | Use               | Exemplo                              |
| -------------------------------------------------------------------- | ----------------- | ------------------------------------ |
| **Posse** — o filho não existe sem o pai; é parte do agregado         | `Cascade`         | `ContactPhone`, `ContactAddress`     |
| **Referência opcional** — o filho existe sem o pai; a coluna é `null` | `SetNull`         | `Task.opportunityId`                 |
| **Referência obrigatória** — catálogo que não pode sumir             | `Restrict`        | `Opportunity.pipelineStageId`        |

Na dúvida entre posse e referência, pergunte: _"apagar o pai deveria apagar este dado?"_.
Se a resposta for "não, é histórico/referência/catálogo", **não é posse**.

`onUpdate` fica no default (`Cascade`) — ids do sistema são imutáveis.

> ⚠️ Cuidado com cascata + storage externo: apagar a linha do banco **não** apaga o arquivo
> no blob storage. Ele fica órfão. Trate isso explicitamente no service.

---

## 3. Soft delete

- Toda entidade exposta pela API tem `deletedAt DateTime?`.
- `DELETE` na API preenche `deletedAt`. **Nunca** apaga a linha.
- Toda leitura e listagem filtra `deletedAt: null`.
- Índice em `deletedAt` (ou índice composto que o inclua) para as listagens não degradarem.

**Soft delete e unicidade não se misturam bem.** Decida por campo e documente:

| Estratégia                      | Efeito                                                        |
| ------------------------------- | ------------------------------------------------------------- |
| Ignorar `deletedAt` na checagem | O valor continua ocupado após a remoção (recomendado para CPF/e-mail) |
| Filtrar `deletedAt: null`       | Remover libera o valor para reuso (típico de catálogos por nome) |

O HighSDK adota: **documento e e-mail continuam ocupados** após o soft delete; **nomes de
catálogo são liberados**.

---

## 4. Unicidade garantida pela aplicação

Quando a unicidade fica só no service (sem índice único no banco), o custo é conhecido —
assuma-o conscientemente e documente:

- Duas requisições simultâneas com o mesmo valor podem passar as duas pela checagem.
- Duplicatas anteriores à regra continuam no banco e só aparecem quando alguém edita.

Se isso for inaceitável, a correção é **índice único no banco** — e aí é preciso converter
o erro `P2002` do Prisma no mesmo `409` que o service já devolve, para o contrato não mudar.

Padrão do helper de unicidade (o registro nunca conflita consigo mesmo):

```ts
const ensureDocumentAvailable = async (document: string, currentId?: string) => {
  const existing = await contactRepository.findByDocument(document);

  if (existing && existing.id !== currentId) {
    throw documentAlreadyRegisteredError();
  }
};
```

---

## 5. Atomicidade

Todo fluxo que escreve em **mais de uma tabela** é atômico:

```ts
const moveStage = (input: MoveStageInput) =>
  prisma.$transaction(async (tx) => {
    const opportunity = await tx.opportunity.update({
      where: { id: input.opportunityId },
      data: { pipelineStageId: input.toStageId },
    });

    await tx.opportunityStageHistory.create({
      data: {
        opportunityId: opportunity.id,
        fromStageId: input.fromStageId,
        toStageId: input.toStageId,
        changedById: input.changedById,
      },
    });

    return opportunity;
  });
```

- O **repository** expõe a operação de negócio inteira (`moveStage`), não primitivas soltas.
- O **service** nunca encadeia duas chamadas de repository que escrevem — isso impede rollback.
- _Nested writes_ (`create: { … }` aninhado) já são atômicos e dispensam `$transaction`.

---

## 6. Índices

Crie índice para:

- toda FK (o Prisma não cria automaticamente em todos os bancos);
- toda coluna usada em `where` de listagem (`deletedAt`, `status`, `assigneeId`, `dueAt`);
- toda coluna usada em `orderBy` de listagem paginada;
- combinações frequentes, como índice composto `(assigneeId, status, dueAt)`.

Índice é barato de criar e caro de descobrir que faltava — em produção, às 3h da manhã.

---

## 7. Convenções de nomenclatura

| Elemento     | Convenção                        | Exemplo                       |
| ------------ | -------------------------------- | ----------------------------- |
| Model        | `PascalCase` singular            | `Contact`, `OpportunityStage` |
| Campo        | `camelCase`                      | `documentNumber`, `dueAt`     |
| Enum         | `PascalCase` / valores `UPPER`   | `TaskStatus.PENDING`          |
| Relação N:N  | Model explícito com `@@id([a,b])` | `UserPermission`              |
| Timestamps   | `createdAt`, `updatedAt`, `deletedAt` | sempre estes nomes       |

Todo model exposto pela API tem os três timestamps. Sem exceção.

---

## 8. Seed

`prisma/seed.ts` popula apenas **dados de referência obrigatórios** — aquilo sem o que o
sistema não sobe:

- status e enums materializados em tabela;
- catálogos mínimos (tipos de contato, origens);
- o funil padrão com suas etapas;
- o usuário administrador inicial.

O seed é **idempotente** (`upsert`): rodar duas vezes não duplica nada. Dados de demonstração
ficam em um script separado — nunca no seed.

---

## 9. Documentação do schema

Toda alteração estrutural atualiza, na **mesma entrega**, a referência humana do banco
(tabelas, colunas, tipos, nulos, defaults, enums e o que cada coluna armazena). Entregar
mudança de schema sem atualizar a documentação é o equivalente, no banco, a mudar uma rota
sem atualizar o Swagger.

## 10. Tabelas atuais da plataforma

Espelho do `backend/prisma/schema.prisma`. Ainda **não há migration**: ela só é criada com autorização.

| Tabela | O que guarda | Observação |
| --- | --- | --- |
| `Status` | Situação do usuário (`ACTIVE`, `INACTIVE`, `BLOCKED`) | Configuração herdada; soft delete |
| `User` | Usuário: nome, e-mail, senha (hash), situação, telefone, último login, `scope_all` | `scope_all` = vê todos os fundos e mesas |
| `Permission` | Papéis (Administrador, Gestão, Mesa, Risco e compliance, Backoffice) | Configuração herdada; soft delete |
| `UserPermission` | Papel atribuído ao usuário | Posse do usuário (`Cascade`) |
| `user_areas` | Área de trabalho do usuário (`area_slug` do catálogo em `shared/domain/areas.ts`) | Posse do usuário |
| `user_scopes` | Escopo do usuário: `kind` (`DESK` ou `FUND`) e `scope_ref` (slug da mesa ou id do fundo) | Sem FK para fundo até o cadastro de fundos existir |
| `PasswordResetCode` | Código de redefinição de senha (hash) com validade | Posse do usuário |
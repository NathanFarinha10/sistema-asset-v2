# 🌐 Convenções de API

> **Adaptado à plataforma de investimentos.** Vale tudo abaixo, com uma troca: **`DELETE` não é soft delete** em dado de negócio. Tabela de negócio é bitemporal (ADR 0004): `DELETE` encerra a vigência e a leitura padrão é "vigente em `?data=`, como sabemos hoje" (`?conhecido=` para a visão do passado). O livro de transações não aceita `DELETE`: corrigir é estornar (ADR 0003). Soft delete com `deletedAt` continua só nas tabelas de configuração herdadas (usuários, permissões).

O contrato externo é a parte mais cara de mudar: uma vez publicado, alguém depende dele.
Estas convenções existem para que todo endpoint do seu CRM se pareça com todos os outros.

---

## 1. Idioma e caixa

| Onde                                     | Idioma     | Caixa        |
| ---------------------------------------- | ---------- | ------------ |
| Path da rota (`/contacts/:id/phones`)    | Inglês     | `kebab-case` |
| Campos de entrada e saída                | Português  | `snake_case` |
| Mensagens de erro e sucesso              | Português  | —            |
| `code` de erro                           | Inglês     | `SCREAMING_SNAKE_CASE` |
| Código-fonte interno                     | Inglês     | `camelCase`  |

A tradução acontece **no controller**, explicitamente:

```ts
// externo (pt-BR, snake_case) → interno (en, camelCase)
const contact = await contactService.create({
  name: body.nome,
  documentNumber: body.documento ?? null,
  contactTypeId: body.tipo_contato_id ?? null,
});

// interno → externo
res.status(201).json({ contato: toContactResponse(contact) });
```

Nunca deixe `camelCase` interno vazar na resposta, nem renomeie o domínio interno para
agradar o contrato externo.

---

## 2. Métodos HTTP

| Método   | Semântica obrigatória                                                                 |
| -------- | -------------------------------------------------------------------------------------- |
| `GET`    | Leitura. Listagens sempre paginadas. Ignora registros com `deletedAt`.                  |
| `POST`   | Criação. Responde `201` com o recurso criado.                                           |
| `PUT`    | Atualização por **merge parcial** (sim, `PUT` também). Responde `200`.                  |
| `PATCH`  | Atualização parcial ou transição de estado dedicada. Responde `200`.                    |
| `DELETE` | **Soft delete** (`deletedAt`). Responde `204` sem corpo.                                |

### Contrato de merge parcial (`PUT` e `PATCH`)

| Valor enviado | Significado                    |
| ------------- | ------------------------------ |
| ausente       | não alterar o campo            |
| `null`        | limpar o campo (quando permitido) |
| valor         | atualizar o campo              |

- Vale também para **objetos aninhados**: cada sub-campo é tratado individualmente.
- **Listas são substituídas por completo** quando enviadas — não há merge item a item.
  Envie a lista inteira que deve permanecer.
- No schema Zod: campos `.optional()` e, quando limpáveis, `.nullable()`.
- No service: distinga `undefined` (não alterar) de `null` (limpar) ao montar a escrita.

### Transições de estado têm rota própria

Mudança de status, etapa ou estágio **nunca** acontece por um `PUT` genérico:

```text
PATCH /clients/:id/status              ← muda o status e grava ClientStatusHistory
PATCH /prospects/:id/materialization   ← Lead → Prospect, com os dados do destino
PATCH /clients/:id/materialization     ← Lead/Prospect → Cliente, com integração externa
```

Cada rota de mudança de status atende **apenas o seu estágio** e só aceita o conjunto de
status permitido para ele (`allowedStatusIdsForStage`). Um id fora do estágio responde `404`,
não `400`.

Motivo: a transição tem regras próprias (quais destinos são válidos, o que é obrigatório
em cada um, o que precisa ser auditado). Enfiar isso no `PUT` esconde a regra.

---

## 3. Formato das respostas

**Sucesso — recurso único**

```json
{
  "contato": {
    "id": "9f1c…",
    "nome": "Maria Souza",
    "documento": "12345678901",
    "criado_em": "2026-01-15T13:04:22.000Z"
  }
}
```

**Sucesso — listagem paginada**

```json
{
  "contatos": [],
  "paginacao": {
    "pagina": 1,
    "por_pagina": 20,
    "total": 137,
    "total_paginas": 7
  }
}
```

**Erro (sempre este formato)**

```json
{
  "success": false,
  "error": {
    "code": "CONTACT_NOT_FOUND",
    "message": "Contato não encontrado",
    "statusCode": 404,
    "path": "/contacts/9f1c",
    "method": "GET",
    "timestamp": "2026-01-15T13:04:22.000Z"
  }
}
```

**Erro de validação** traz `details` campo a campo:

```json
{
  "success": false,
  "error": {
    "code": "REQUEST_VALIDATION_ERROR",
    "message": "Dados da requisição inválidos",
    "statusCode": 400,
    "details": [
      { "segmento": "body", "campo": "nome", "codigo": "too_small", "mensagem": "Informe o nome" }
    ]
  }
}
```

---

## 4. Status codes

| Código | Quando usar                                                    |
| ------ | -------------------------------------------------------------- |
| `200`  | Leitura ou atualização bem-sucedida                            |
| `201`  | Recurso criado                                                 |
| `204`  | Remoção bem-sucedida (sem corpo)                               |
| `400`  | Entrada inválida (`REQUEST_VALIDATION_ERROR`)                  |
| `401`  | Não autenticado / sessão expirada                              |
| `403`  | Autenticado, mas sem permissão                                 |
| `404`  | Recurso inexistente ou fora do escopo do usuário               |
| `409`  | Conflito de regra de negócio (duplicidade, transição inválida) |
| `422`  | Entrada bem formada, mas semanticamente impossível             |
| `500`  | Erro inesperado — mensagem genérica, detalhe só no log         |

### Códigos de erro (`code`)

`code` é **contrato**: o frontend liga mensagem e comportamento a ele. Escolha um nome
estável e nunca o mude sem versionar.

| `code`                        | Status | Significado                          |
| ----------------------------- | ------ | ------------------------------------ |
| `REQUEST_VALIDATION_ERROR`    | 400    | Falha de schema na borda             |
| `UNAUTHENTICATED`             | 401    | Sem sessão válida                    |
| `FORBIDDEN`                   | 403    | Sem permissão                        |
| `<RESOURCE>_NOT_FOUND`        | 404    | Recurso inexistente                  |
| `DOCUMENT_ALREADY_REGISTERED` | 409    | CPF/CNPJ já cadastrado               |
| `EMAIL_ALREADY_REGISTERED`    | 409    | E-mail já cadastrado                 |
| `INVALID_STAGE_TRANSITION`    | 409    | Movimento de etapa não permitido     |
| `INTERNAL_SERVER_ERROR`       | 500    | Falha inesperada                     |

---

## 5. Paginação, filtros e ordenação

Toda listagem aceita:

| Query        | Padrão | Limite | Descrição                          |
| ------------ | ------ | ------ | ---------------------------------- |
| `pagina`     | `1`    | —      | Página, começando em 1             |
| `por_pagina` | `20`   | `100`  | Itens por página                   |
| `ordem`      | `desc` | —      | `asc` ou `desc` por data de criação |
| `busca`      | —      | —      | Texto livre nos campos principais   |

Filtros específicos usam o nome do campo em português (`status=ativo`, `etapa_id=…`).
Sempre valide o teto de `por_pagina` no schema — sem isso, um `por_pagina=1000000`
derruba a API.

---

## 6. Autenticação

- Sessão por **cookie httpOnly** (não `localStorage`): o token não fica acessível a JavaScript.
- Toda rota de negócio usa o middleware `authenticate`. Rotas administrativas somam `authorize`.
- O frontend envia `credentials: 'include'` em todas as chamadas.
- `CORS_ORIGIN` é uma lista explícita de origens — nunca `*` quando há cookie.
- `401` fora das rotas de autenticação significa **sessão expirada**: o cliente HTTP dispara
  o logout global. Dentro de `/auth/*`, `401` é credencial inválida e fica com o formulário.

---

## 7. Swagger é entrega, não enfeite

Alterou uma rota? Atualizou o Swagger na **mesma** entrega. Toda `POST`/`PUT`/`PATCH` traz:

```text
Atualiza os dados de um contato (merge parcial). A atualização é atômica.
Exige autenticação.

Todos os campos são opcionais — envie apenas os que deseja alterar. Campos não
enviados ficam inalterados; enviar null limpa o valor (quando permitido). Informe
ao menos um campo.

Atenção: a lista telefones é substituída por completo quando enviada (não há merge
item a item — envie a lista inteira que deve permanecer). O objeto endereco faz
merge por sub-campo.

**Campos obrigatórios:**
- (nenhum)

**Campos opcionais:**
- nome
- documento
- email
- telefones
- endereco
```

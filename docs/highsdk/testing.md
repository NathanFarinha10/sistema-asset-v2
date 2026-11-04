# 🧪 Estratégia de testes

> **Adaptado à plataforma de investimentos.** O `npm test` do backend roda os testes unitários e de integração **sem banco** (não há Docker no ambiente de referência). Testes e2e contra Postgres entram com o primeiro módulo de negócio, numa configuração própria. Regra de dado nova vira teste com o arquivo que a provocou; números do `docs/migracao/conjunto-ouro.md` viram testes de aceitação.

O HighSDK adota **testes unitários como base obrigatória**, com integração e E2E opcionais e
sob demanda. O objetivo é ter uma suíte que roda em segundos e que ninguém tem preguiça de rodar.

---

## O que é obrigatório

| Alvo                                  | Obrigatório? | Onde                                        |
| ------------------------------------- | ------------ | ------------------------------------------- |
| `services/` (regra de negócio)        | ✅ sim        | `modules/<domínio>/<módulo>/tests/unit/`    |
| `schemas/` (validação Zod)            | ✅ sim        | idem                                        |
| `utils/` exportados                   | ✅ sim        | idem, ou `shared/utils/*.test.ts`           |
| `hooks/` com lógica (frontend)        | ✅ sim        | idem                                        |
| `repositories/`                       | ❌ não        | são queries — cobertos por integração, se houver |
| `controllers/`                        | ❌ não        | são tradução — cobertos por E2E, se houver  |
| Componentes puros de `shared/ui`      | ❌ não        | mudam por design, não por regra             |

Regra prática: **se tem `if`, tem teste.**

---

## Onde os testes moram

```text
modules/<domínio>/<módulo>/tests/unit/<arquivo>.test.ts
```

Padrão de arquivo aceito: `*.test.ts` / `*.test.tsx`. Testes fora dessa pasta não são
encontrados pela configuração do Vitest do template.

---

## Teste de service: repository em memória

O service recebe o repository por injeção — então o teste não precisa de banco, Docker,
nem `beforeAll` de dez linhas.

```ts
import { describe, expect, it } from 'vitest';

import { createContactService } from '../../services/contactService';
import type { ContactRepository } from '../../repositories/contactRepository';

const buildRepository = (overrides: Partial<ContactRepository> = {}): ContactRepository =>
  ({
    findById: async () => null,
    findByDocument: async () => null,
    create: async (input) => ({ id: 'contact-1', ...input }),
    update: async () => null,
    softDelete: async () => undefined,
    ...overrides,
  }) as unknown as ContactRepository;

describe('contactService.create', () => {
  it('rejeita documento já cadastrado', async () => {
    const service = createContactService(
      buildRepository({ findByDocument: async () => ({ id: 'outro' }) as never }),
    );

    await expect(service.create({ name: 'Maria', documentNumber: '12345678901' } as never))
      .rejects.toMatchObject({ code: 'DOCUMENT_ALREADY_REGISTERED' });
  });

  it('aceita o próprio documento na atualização', async () => {
    const service = createContactService(
      buildRepository({ findByDocument: async () => ({ id: 'contact-1' }) as never }),
    );

    await expect(
      service.update('contact-1', { documentNumber: '12345678901' } as never),
    ).resolves.toBeDefined();
  });
});
```

---

## Teste de schema: o contrato da borda

Schemas merecem teste porque são contrato — e porque um `.optional()` esquecido só
aparece em produção.

```ts
describe('createContactBodySchema', () => {
  it('exige o nome', () => {
    const result = createContactBodySchema.safeParse({});
    expect(result.success).toBe(false);
  });

  it('normaliza o documento removendo máscara', () => {
    const result = createContactBodySchema.parse({ nome: 'Maria', documento: '123.456.789-01' });
    expect(result.documento).toBe('12345678901');
  });

  it('aceita null para limpar o e-mail na atualização', () => {
    expect(updateContactBodySchema.safeParse({ email: null }).success).toBe(true);
  });
});
```

---

## O que testar em cada camada

| Camada     | Teste isto                                                                  | Não teste isto                        |
| ---------- | --------------------------------------------------------------------------- | ------------------------------------- |
| `schema`   | obrigatoriedade, formato, normalização, `null` vs ausente, limites          | mensagens exatas do Zod               |
| `service`  | regra de negócio, erros lançados (`code`), transições válidas/inválidas     | se o Prisma foi chamado com o objeto X |
| `util`     | entradas de borda: vazio, `null`, negativo, acentuado, muito grande         | implementação interna                 |
| `hook`     | transições de estado, tratamento de erro, dependências do `useEffect`       | HTML renderizado                      |

---

## Convenções

- Nome do teste descreve **comportamento**, em português:
  `it('rejeita transição para uma etapa de outro funil')`.
- Um comportamento por `it`. Se precisa de "e", são dois testes.
- Padrão **Arrange / Act / Assert**, nessa ordem, separado por linha em branco.
- Nada de teste dependente de ordem, de relógio real ou de rede.
- Data e hora: injete o "agora" ou use `vi.useFakeTimers()`. Teste que quebra à meia-noite
  é pior do que teste nenhum.

---

## Rodando

```bash
npm test
```

```bash
npm run test:watch
```

Ao encontrar um bug: **primeiro** escreva o teste que falha, **depois** corrija. Assim o
bug não volta — e você prova que entendeu a causa.

---

## Integração e E2E (opcionais)

Não são obrigatórios no template, mas se você optar por eles:

- **Integração** (`modules/*/*/tests/integration/`): valida o repository contra um banco real
  descartável, com as migrations aplicadas. Um banco por execução, zerado a cada teste.
- **E2E** (`src/tests/e2e/`): chamadas HTTP reais contra a aplicação montada, validando
  middlewares (auth, CORS, erro) e o contrato externo de ponta a ponta.

Ambos são lentos e frágeis por natureza — use para os **fluxos críticos de receita**
(login, criar contato, mover oportunidade, concluir tarefa), não para cobertura.

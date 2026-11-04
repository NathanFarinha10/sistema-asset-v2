# ✅ Boas práticas

> **Adaptado à plataforma de investimentos.** Os exemplos vêm do CRM de origem. Os estados de toda tela aqui são **seis** (carregando, vazio, dado parcial, data fora de hoje, sem permissão, erro), conforme a arquitetura de páginas; o visual segue `docs/design/DESIGN.md`.

As regras obrigatórias estão no [`AGENTS.md`](../AGENTS.md). Este documento é o **porquê**
delas, com exemplos de código bom e ruim. Quando bater dúvida em revisão, a resposta
provavelmente está aqui.

---

## 1. Nomear é 80% do trabalho

```ts
// ❌ o que é `d`? o que é `flag`? por que 2?
const d = await repo.get(id);
if (d.flag === 2) return null;

// ✅ o nome carrega a regra
const contact = await contactRepository.findById(id);
if (contact.status === ContactStatus.ARCHIVED) return null;
```

- Booleano começa com `is`, `has`, `should`, `can`: `isOverdue`, `hasPendingTasks`.
- Função é verbo: `calculateCommission`, `moveOpportunityStage`.
- Nada de abreviação criativa: `qtd`, `usr`, `tmp` custam mais caro do que economizam.
- Coleção no plural, item no singular. Sempre.

---

## 2. Uma responsabilidade por unidade (SRP)

Sinais de que a função precisa ser quebrada:

- ela tem um "e" no nome (`validateAndSave`);
- você precisa de comentário para separar os blocos internos;
- o teste unitário dela precisa de mais de três mocks;
- o componente busca dados, formata, decide layout e ainda trata erro.

```tsx
// ❌ componente que faz tudo
function ContactsPage() {
  const [contacts, setContacts] = useState([]);
  useEffect(() => {
    fetch('/contacts')
      .then((r) => r.json())
      .then((d) => setContacts(d.contatos.map((c) => ({ ...c, nome: c.nome.toUpperCase() }))));
  }, []);
  return <table>{/* … */}</table>;
}

// ✅ responsabilidades separadas
function ContactsView() {
  const { contacts, isLoading, error } = useContacts(); // hook: estado
  if (isLoading) return <LoadingState />;
  if (error) return <ErrorState message={error} />;
  return <ContactsTable contacts={contacts} />; // componente: apresentação
}
```

O `useContacts` chama o service; o service chama a API e valida com o schema. Cada camada
tem um motivo para mudar — e só um.

---

## 3. Valide na borda, confie no miolo

```ts
// ❌ validação defensiva espalhada
const create = async (input: unknown) => {
  const data = input as CreateContactInput;
  if (!data.name || data.name.trim() === '') throw new Error('nome obrigatório');
  if (data.email && !data.email.includes('@')) throw new Error('email inválido');
  // …
};

// ✅ o schema barrou na borda; o service cuida de regra de negócio
const create = async (input: CreateContactInput) => {
  await ensureDocumentAvailable(input.documentNumber);
  return contactRepository.create(input);
};
```

Validação **estrutural** (obrigatório, formato, tipo, tamanho) é do schema. Validação de
**negócio** (já existe, transição inválida, saldo insuficiente) é do service. Não troque
os papéis nem duplique.

---

## 4. Erro é parte do contrato

```ts
// ❌ mensagem solta, sem código, formatada na mão
res.status(400).json({ erro: 'deu ruim' });

// ✅ AppError com código estável, formatado pelo middleware global
throw new AppError('Contato não encontrado', 404, { code: 'CONTACT_NOT_FOUND' });
```

- O `code` é o que o frontend usa para decidir a mensagem e o comportamento. Trate-o como
  API pública: escolha bem e não mude.
- A `message` é o que o usuário lê. Português, com acento, sem jargão técnico e sem culpa
  ("Não foi possível salvar o contato" > "Erro no update do registro").
- Erro inesperado vai **inteiro para o log** e **genérico para o cliente**.

---

## 5. Comente o porquê, nunca o quê

```ts
// ❌ narra o óbvio
// incrementa a página
page += 1;

// ✅ registra a decisão não óbvia
// Limite de segurança: se a paginação vier inconsistente, o laço não pode
// virar loop infinito e derrubar o navegador.
const MAX_PAGES = 1000;
```

Se o código precisa de comentário para ser entendido, geralmente o que falta é um nome
melhor ou uma função extraída — não um comentário.

---

## 6. Duplicação: a regra dos dois

- **1ª vez:** escreva no lugar onde faz sentido.
- **2ª vez:** copiou? Pare. Extraia para `utils/` do módulo.
- **3ª vez, em outro módulo:** promova para `shared/` e ajuste os imports dos dois lados.

Duplicar não é só volume de código: são duas verdades que vão divergir na primeira correção
feita em apenas um dos lados.

Mas cuidado com o oposto: abstrair cedo demais cria acoplamento entre coisas que só
_pareciam_ iguais. Duas regras com a mesma forma e motivos diferentes de mudar devem
permanecer separadas.

---

## 7. Tipagem: `any` é dívida

```ts
// ❌
const data: any = await response.json();

// ✅ desconhecido até que o schema prove o contrário
const payload: unknown = await response.json();
const data = contactResponseSchema.parse(payload);
```

- `unknown` + Zod na fronteira; tipos derivados com `z.infer` do lado de dentro.
- `as` só quando você sabe algo que o compilador não pode saber — e com comentário dizendo o quê.
- `@ts-ignore` e `@ts-expect-error` são proibidos (`AGENTS.md`, seção de validação).

---

## 8. Assíncrono sem armadilhas

```ts
// ❌ serial sem necessidade — soma as latências
const contact = await contactRepository.findById(id);
const tasks = await taskRepository.findByContact(id);

// ✅ independentes rodam juntos
const [contact, tasks] = await Promise.all([
  contactRepository.findById(id),
  taskRepository.findByContact(id),
]);
```

- Consulta dentro de laço é _N+1_: resolva com `in` ou `include`.
- Nunca `async` sem `await` correspondente e sem `catch` — promessa rejeitada silenciosa
  é o bug mais caro de achar.

---

## 9. Frontend: estados de tela não são opcionais

Toda tela que busca dados trata **quatro** estados. Faltando um, a tela está incompleta:

| Estado          | O que mostrar                                                   |
| --------------- | --------------------------------------------------------------- |
| Carregando      | _skeleton_ ou indicador — nunca a tela em branco                |
| Erro            | mensagem em português + ação de tentar novamente                |
| Vazio           | explicação do que aparece ali + atalho para criar o primeiro    |
| Com dados       | o conteúdo                                                      |

```tsx
if (isLoading) return <LoadingState />;
if (error) return <ErrorState message={error} onRetry={reload} />;
if (contacts.length === 0) return <EmptyState onCreate={openForm} />;
return <ContactsTable contacts={contacts} />;
```

Acessibilidade mínima: todo input com `label`, todo botão de ícone com `aria-label`, foco
visível preservado, contraste suficiente.

---

## 10. Performance com critério

- Otimize o que você **mediu**, não o que você imagina.
- No banco, o ganho quase sempre está no índice e no `select` enxuto — não no JavaScript.
- No React, `useMemo`/`useCallback` só quando há custo real: memoização também custa.
- Paginação com teto é obrigatória em toda listagem. Sem teto, existe um cliente com
  50 mil registros esperando para derrubar a sua API.

---

## 11. Segurança do dia a dia

- Segredo só em variável de ambiente, nunca no código nem em `NEXT_PUBLIC_*`.
- Senha só com hash forte (bcrypt/argon2). Nunca em log, nunca em resposta.
- Autorização é verificada **no servidor**, sempre. Esconder o botão não protege a rota.
- `CORS_ORIGIN` explícito. Nada de `*` quando há cookie de sessão.
- Não confie em id vindo do cliente para decidir escopo: derive do usuário autenticado.
- Log não carrega dado pessoal, token ou documento completo.

---

## 12. Commits e revisão

- Commit pequeno, com uma intenção só, no imperativo:
  `adiciona filtro por responsável na listagem de tarefas`.
- Não misture refatoração e mudança de comportamento no mesmo commit — a revisão fica cega.
- Abra o PR pelo [checklist do `AGENTS.md`](../AGENTS.md#-checklist-antes-de-cada-entrega).
- Revise a mudança de contrato (API, schema, `index.ts`) com mais atenção que o resto:
  o interno você reescreve amanhã; o contrato, não.

# Regras da Plataforma de Investimentos Highpar

Valem para qualquer pessoa ou agente de IA que altere este repositório. Têm prioridade sobre
hábitos trazidos de outros projetos — inclusive do sistema anterior (Sistema Asset), de onde
vem o conhecimento, mas não o código.

---

## 📖 Leitura obrigatória

Antes de criar, editar ou remover qualquer arquivo:

1. Este `AGENTS.md`, por completo.
2. `docs/referencia/arquitetura-alvo.md` — o porquê de tudo.
3. `docs/referencia/arquitetura-de-paginas.md` — onde cada coisa mora na tela.
4. Os ADRs em `docs/adr/` que tocam o que você vai mudar.

Para mexer em interface: `docs/design/DESIGN.md` por completo.

Para estruturar uma funcionalidade nova: `docs/migracao/protocolo.md` e a skill `migrar-modulo`.

Para mexer no banco: o ADR 0004 (bitemporalidade) e o ADR 0003 (livro de transações).

Sem essas leituras, nenhuma alteração.

---

## 🧭 O que este sistema é

O **livro de investimentos da própria gestora**:

- **A verdade nasce de transações e eventos.** O arquivo do administrador é fonte de
  **reconciliação**, não de posição (ADR 0003).
- **Uma identidade por coisa** no cadastro mestre (ADR 0005).
- **Tudo que muda tem duas datas:** quando valeu e quando soubemos (ADR 0004).
- **Uma definição por número** (ADR 0008).
- **Todo número sabe de onde veio.**

Na **Gestão Diária**, a posição anterior e os lançamentos do livro formam a carteira
paralela. O XML é a base do consolidado, com ajustes justificados. A aprovação de outra
pessoa publica a carteira da classe. As fontes e versões anteriores ficam guardadas
(adendo do ADR 0007).

---

## 🏗️ Arquitetura

### Base técnica

O HighSDK (ADR 0002) é a base: backend Express 5 + Prisma 7, frontend Next 16 separado, Storybook, Vitest no frontend e `node:test` ou Vitest no backend.

As camadas e o isolamento de módulos do HighSDK valem integralmente:

```text
backend:  routes.ts → controllers/ → services/ → repositories/ → Prisma
frontend: app/ (casca de rota) → modules/<domínio>/<módulo>/ (components, services, schemas, hooks)
```

- Um módulo nunca importa arquivo interno de outro; compartilhar é promover para `shared/`.
- Contrato público via `index.ts` (frontend) e `routes.ts` (backend).
- Componente nunca chama `fetch` direto; nunca fala com o banco.

### Domínios (ADR 0006)

| Seção da barra | Domínio do código                                    | Responde                                               |
| -------------- | ---------------------------------------------------- | ------------------------------------------------------ |
| Dashboard      | — (composição no frontend, lendo contratos públicos) | Como está a casa?                                      |
| Atividades     | `task`                                               | O que precisa acontecer, por quem e até quando?        |
| Cadastro       | `registration`                                       | O que é cada coisa e quem é cada pessoa? (dado mestre) |
| Oportunidades  | `opportunity`                                        | O que ainda não é carteira?                            |
| Operação       | `investment` (5º domínio, registrado no ADR 0006)    | O que temos, como está e o que fazemos com isso?       |
| Gestão         | `management`                                         | Quem usa o sistema e como ele está regulado?           |

Criar um domínio novo exige um ADR. Criar um item na barra lateral fora das seis seções é
proibido: página nova entra na faixa da seção (`docs/plano/navegacao.json`). Fora das seções
existem só as rotas fora da barra: `/conta` e o **Painel de Desenvolvimento** (`/desenvolvimento`,
só do papel Desenvolvimento, aberto pelo menu do círculo do usuário, no canto superior direito; ADR 0009, adendo).

### Motores de cálculo (ADR 0008)

- Função pura, sem banco nem `req/res`, com metodologia versionada.
- Cada execução grava as entradas, a versão e a saída.
- A tela **lê resultado**; ela nunca soma posições nem refaz conta.
- Número novo na tela exige a métrica no catálogo (nome, fórmula, unidade, fonte, dono).

---

## 📏 Regras de dado (aprendidas no sistema anterior — não negociáveis)

1. **Nunca deduzir operação da diferença entre duas fotos de carteira.** Operação nasce de
   boleta ou de evento. A diferença entre fotos é, no máximo, uma **quebra** a investigar.
2. **Identificador de preenchimento não identifica.** `BR0000000000`, o código de tipo de
   título público (210100 é toda LFT) e o nome igual de dois fundos são ausência de
   identificador.
3. **Campo vazio de uma fonte nunca apaga campo preenchido.** A precedência é declarada por
   campo e por fonte.
4. **Coluna se acha pelo nome, nunca pela posição.** Leiaute desconhecido é exceção, não
   tentativa.
5. **Corrigir não apaga.** O livro só recebe acréscimos (estorno + lançamento certo); o
   cadastro tem vigência. Nada de exclusão física de dado de negócio.
6. **Arquivo bruto é imutável** e guardado com hash (ADR 0007). Reprocessar é rodar de novo
   sobre o mesmo arquivo.
7. **O que não fecha vira pendência com dono**, nunca erro na tela nem dado errado em
   silêncio.
8. **Evento é registrado e aprovado**, nunca inferido de uma queda de cota.

Regra de dado nova vira **validação na ingestão, com teste e com o arquivo que a provocou**
— não um `if` dentro do cálculo.

---

## 🔁 Protocolo de migração (obrigatório)

O sistema anterior (Sistema Asset) tem regras, funções testadas, dados lançados à mão e
números de referência que custaram meses. **Toda funcionalidade ou ferramenta nova que
tenha equivalente lá começa pelo protocolo**, em `docs/migracao/protocolo.md`:

1. Identifique em `docs/migracao/mapa-de-modulos.md` quais módulos antigos correspondem.
2. **Oriente o usuário** a levar ao chat do sistema anterior o **pedido de base** que você
   escrever (modelo no protocolo). Não adivinhe a regra do sistema antigo; peça.
3. Espere o **pacote de migração**. Guarde-o em `docs/migracao/pacotes/<modulo>.md`.
4. Construa segundo a arquitetura nova:
   - a regra vira teste;
   - a função é portada com revisão (sem teste, não vem);
   - o dado entra pela ingestão ou como entrada manual com proveniência;
   - a tela segue a arquitetura de páginas.
5. O que divergir do pacote vai para um ADR ou para a seção "Divergências" do próprio pacote.

**Não copie código do sistema anterior para dentro de `modules/` sem passar por esse
caminho.**

---

## 🎨 Interface

Vale o `docs/design/DESIGN.md` inteiro. Os pontos que mais se erram:

- **Nunca cor literal em componente.** Só tokens; a marca mora no `globals.css`.
- **Uma ação primária por tela**, em pílula azul (`primary`). O dourado é acento, nunca
  fundo de botão com texto branco.
- **Vermelho de erro só para erro e exclusão.** Atraso e quebra usam terracota (`overdue`). O número
  negativo, em tabela, leva o token `negative` além do sinal (`isNegativeNumber`).
- **`tnum` em toda célula** de número, moeda, data, percentual e documento.
- **Selo de estado do dado** (oficial, gerencial, estimado, manual, quebra) em todo número
  que pode ter mais de uma origem.
- **Toda tela usa a casca:** barra lateral com as seis seções, faixa da seção, cabeçalho da
  página. A página de entidade usa o modelo de sete abas, e a aba sem conteúdo não aparece.
- **Componente nasce no Storybook** antes de entrar numa tela, e quem precisa de um componente pela segunda vez promove para `shared/components/ui`.
- **Acessibilidade mínima:**
  - `label` em todo campo;
  - `aria-label` em botão de ícone;
  - `role="alert"` em erro;
  - `aria-current` no item ativo;
  - foco visível sempre.

---

## ✅ Validação com Zod, erros e atomicidade

São as do HighSDK:

- Toda entrada externa é validada com Zod na borda.
- Erro esperado é `AppError` com `code` estável.
- Escrita em mais de uma tabela roda numa transação.
- Na tela, mostra-se a mensagem e nunca o prefixo técnico.

## 🌐 Idioma

- **Inglês:** código, nomes de arquivos e pastas, paths da API.
- **Português com acentuação correta:** tudo que o usuário lê, comentários, documentação e commits.
- **Rotas do frontend em português, sem acento** (ADR 0009).

## 🗄️ Banco

- Toda mudança estrutural entra por `schema.prisma` mais uma migration versionada.
- **Pergunte ao usuário antes** de aplicar qualquer migration.
- Nunca edite uma migration já criada.
- As tabelas de negócio seguem o padrão bitemporal do ADR 0004.

## ✅ Antes de finalizar

```bash
npm run lint && npm run format:check && npm test   # em backend/ e em frontend/
```

- Zero erro de lint, formatação ou teste.
- **Proibido silenciar problema:** nada de `eslint-disable`, `@ts-ignore`, `@ts-expect-error` ou `prettier-ignore` em código que você criou ou alterou.
- Se uma validação não puder rodar, diga qual ficou pendente e por quê.

## 📝 Governança

- Mudou a arquitetura? Atualize o ADR e este arquivo na mesma entrega.
- Mudou a navegação? Atualize o `docs/plano/navegacao.json` e a arquitetura de páginas.
- Regra mora aqui e nos docs; história mora nos ADRs e nos pacotes de migração.

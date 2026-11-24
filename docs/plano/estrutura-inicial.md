# Estrutura inicial: o rascunho do portal de pé

O objetivo da primeira entrega é **navegar pela plataforma inteira** antes de existir qualquer regra de negócio. Cada página mostra o que vai responder, e o design e a casca já estão definitivos. Depois disso, cada funcionalidade entra pelo protocolo de migração e substitui um rascunho por uma tela de verdade.

## Pronto quando

- [ ] O repositório segue a estrutura do HighSDK (ADR 0002) com o domínio `investment` registrado (ADR 0006) e `npm run lint`, `npm run format:check` e `npm test` passando em `backend/` e `frontend/`.
- [ ] A barra lateral tem **exatamente** as seis seções, na ordem do `navegacao.json`, com a busca no topo e o menu do usuário no rodapé.
- [ ] Toda tela tem a **faixa da seção** com as páginas agrupadas. A faixa não tem seletor de mesa nem data de referência; a data fica dentro das páginas de carteira.
- [ ] As **56 páginas** do `navegacao.json` existem e abrem, cada uma com:
  - título e pergunta;
  - o conteúdo previsto;
  - as ações como botões desativados.
  - As páginas marcadas `emBreve` aparecem na faixa com a marca "em breve".
- [ ] A **página de entidade** existe para os 8 tipos. Ela tem caminho, cabeçalho, faixa de números-chave, as abas do tipo (só as listadas no JSON), as sub-abas e o painel de contexto. Há uma entidade de exemplo por tipo.
- [ ] As **ferramentas das mesas** aparecem só com a mesa escolhida, ou todas com "Todas as mesas".
- [ ] A **busca (Ctrl+K)** encontra qualquer página e as entidades de exemplo.
- [ ] **O contexto fica na URL:** `?data=` (e a marca dourada quando a data não é hoje), `?mesa=` e `?fluxo=`, que abre o painel lateral do fluxo com os passos do JSON.
- [ ] Os **componentes base** estão no Storybook, nos dois temas.
- [ ] O portal roda localmente e o usuário navega pelas seis seções e por uma página de fundo, de ativo e de lastro.

## Base técnica

1. Copie do HighSDK a infraestrutura:
   - os dois `package.json` (sem as dependências exclusivas do CRM);
   - as configurações de lint, Prettier, TypeScript, Husky, Vitest e Docker;
   - o `shared/` do backend e do frontend;
   - autenticação;
   - o middleware de erro e de validação;
   - o Storybook;
   - os agentes de `.claude/agents`.
2. **Não** copie `modules/registration/*`, `modules/opportunity/*` e os demais módulos de exemplo do CRM.
3. Copie os docs técnicos do HighSDK (`api-conventions.md`, `database.md`, `testing.md`, `new-module.md`) para `docs/highsdk/` e ajuste o que divergir (os ADRs mandam).
4. Atualize o `docs/domains.md` com os cinco domínios e o mapa seção ↔ domínio (ADR 0006).

## Frontend

### Tokens e tema

- Traduza o `docs/design/DESIGN.md` para o `app/globals.css`, nos blocos `:root` e `@theme`, com o tema escuro.
- Fontes: Manrope (interface) e Lora (documento), via `@fontsource-variable`, já presentes no HighSDK.
- Nenhuma cor literal fora do `globals.css`.

### Componentes base (`shared/components/ui`, cada um com story)

| Componente                                                                           | Notas                                                                                                             |
| ------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------- |
| `Button`                                                                             | Variantes `primary` (pílula azul), `secondary`, `ghost`, `destructive`; tamanhos `sm` e `md`                      |
| `Field`, `TextInput`, `Select`, `TextArea`, `DateInput`                              | Rótulo associado, ajuda, erro com `role="alert"`                                                                  |
| `Card`, `FiguresBand`                                                                | Cartão e faixa de números-chave (rótulo em micro-cap, valor em `figure-xl` com `tnum`)                            |
| `Pill`, `StatusSeal`                                                                 | Etiqueta neutra e dourada; selo de estado do dado (oficial, gerencial, estimado, manual, quebra)                  |
| `DataTable`                                                                          | Densa, com cabeçalho fixo, número à direita com `tnum`, linha clicável, totais no rodapé, vazio `—`; virtualizada |
| `Tabs`, `SubTabs`                                                                    | Aba refletida na rota                                                                                             |
| `EmptyState`, `LoadingSkeleton`, `ErrorState`, `PartialDataBanner`, `NoPermission`   | Os estados de toda página                                                                                         |
| `Modal`, `SidePanel`                                                                 | O `SidePanel` é a casca dos fluxos guiados (passos no topo)                                                       |
| `CommandPalette`                                                                     | Busca Ctrl+K                                                                                                      |
| `Sidebar`, `SectionBand`, `PageHeader`, `EntityHeader`, `Breadcrumb`, `ContextPanel` | A casca                                                                                                           |
| `ReferenceDatePicker`, `ContextDateControl`                                          | Contexto na URL                                                                                                   |
| `ProvenanceDrawer`                                                                   | Gaveta "de onde vem este número"; no rascunho, com dado de exemplo                                                |
| `AtmosphericBand`                                                                    | A faixa de gradiente (SVG), só no login e no Dashboard                                                            |

### Navegação

- `shared/config/navigation.ts` é gerado (ou escrito tipado) a partir de `docs/plano/navegacao.json`. Um teste confere que os dois têm as mesmas rotas.
- O layout `app/(hub)/layout.tsx` monta `Sidebar` e `SectionBand`. A seção ativa é a da página de prefixo mais longo da rota.
- Route groups por seção: `(dashboard)`, `(atividades)`, `(cadastro)`, `(oportunidades)`, `(operacao)`, `(gestao)`.

### Páginas de rascunho

- **Gere todas** a partir da configuração, com um componente `DraftPage` só:
  - `PageHeader` com o título (`label`) e o subtítulo (`pergunta`);
  - um cartão "O que esta página vai mostrar" (`conteudo`);
  - as ações do JSON como botões desativados com dica "em construção";
  - um aviso discreto: "Rascunho: esta página ainda não tem dado".
- **Onde ajuda a enxergar**, com dados de exemplo marcados com um selo "exemplo":
  - Visão da gestora;
  - lista de Fundos;
  - lista de Ativos.

### Página de entidade

- **Rota:** `app/(hub)/(operacao)/operacao/<entidade>/[id]/[aba]/page.tsx`, ou um componente `EntityPage` genérico configurado pelo tipo.
- **Rotas curtas:** `/f/[id]`, `/a/[id]` e `/l/[id]` redirecionam.
- **Entidades de exemplo** (dados fictícios, marcados): "Fundo Exemplo FIM", "CRI Exemplo", "CCI Exemplo 001", "Gestora Exemplo", "Emissor Exemplo", "Portfólio Exemplo", "Cotista Exemplo", "Classe Sênior Exemplo".
- **Abas:** as do tipo, com sub-abas onde o JSON lista. Cada aba mostra a pergunta e o conteúdo previsto (a tabela "Os quatro níveis da cadeia" da arquitetura de páginas).

### Mesas

- Sem Visão das Mesas nem páginas de mesa (24/11/2026): o grupo Monitoramento tem Imóveis e Real Estate Equity (`/operacao/real-estate-equity`, com as visões Empreendimentos, Books e Organograma).
- Não há filtro por mesa na faixa.

## Backend

- Express com healthcheck, Swagger e o middleware de erro do HighSDK.
- Pastas `src/modules/<domínio>/` para os cinco domínios, cada uma com um `README.md` que lista os módulos previstos (ADR 0006). **Nenhum endpoint de negócio ainda.**
- Prisma com o modelo de usuários e permissões do HighSDK, mais o **escopo** (fundos e mesas) do usuário. Antes de criar a migration, pergunte ao usuário.
- Em `shared/`, o esqueleto das funções bitemporais (ADR 0004), com testes sobre uma tabela de exemplo em memória. Isso não toca o banco ainda.

## O que **não** fazer nesta etapa

- Nenhuma regra de negócio, motor de cálculo, ingestão ou importação de dado real.
- Nenhum código copiado do Sistema Asset: isso entra pelo protocolo de migração, funcionalidade por funcionalidade.
- Nenhum item na barra lateral além das seis seções.
- Nenhuma cor literal.

## Próximo passo

A primeira fatia de verdade é o **cadastro mestre de instrumentos**, seguido da **ingestão do XML como ABOR** num fundo (`primeiros-90-dias.md`). As duas começam com um pedido de base ao sistema anterior.

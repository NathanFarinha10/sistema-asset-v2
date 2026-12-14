---
version: alpha
name: highpar-plataforma
description: Linguagem visual da plataforma de investimentos da Highpar — a gramática do design da Stripe (tinta escura em vez de preto, um único CTA preenchido em pílula, display fino com tracking negativo, números tabulares, superfícies quase brancas e uma faixa atmosférica de gradiente) aplicada à paleta institucional Highpar 2026 (azul #1B365D, dourado #CE8B42, chumbo, sunset e os tons das verticais Asset, Investment e Wealth). É uma ferramenta de trabalho densa, não um site de marketing; onde as duas coisas conflitam, vence a leitura do dado.

colors:
  primary: "#1b365d"
  primary-press: "#10223b"
  primary-hover: "#22436f"
  primary-soft: "#3c617a"
  primary-subdued: "#dce4ee"
  brand-dark-900: "#142844"
  gold: "#ce8b42"
  gold-ink: "#9a6328"
  gold-subdued: "#f7efe2"
  sunset: "#f2cc9b"
  asset: "#1c4667"
  investment: "#3c617a"
  wealth: "#547d93"
  ink: "#282b30"
  ink-heading: "#1b365d"
  ink-secondary: "#3d4450"
  ink-mute: "#5b6271"
  on-primary: "#ffffff"
  canvas: "#ffffff"
  canvas-soft: "#f4f6f9"
  canvas-cream: "#f7efe2"
  hairline: "#e3e4e7"
  hairline-input: "#c9d1dc"
  success: "#2e7d5b"
  success-subdued: "#e3f0ea"
  overdue: "#c26a5f"
  overdue-subdued: "#f6e6e3"
  destructive: "#b43a2f"
  destructive-subdued: "#f6dfdc"
  negative: "#b43a2f"
  shadow-navy: "#0e1d33"

typography:
  display-xl:
    fontFamily: "'Manrope Variable', Manrope, system-ui, -apple-system, sans-serif"
    fontSize: 40px
    fontWeight: 300
    lineHeight: 1.1
    letterSpacing: -0.8px
  display-lg:
    fontFamily: "'Manrope Variable', Manrope, system-ui, -apple-system, sans-serif"
    fontSize: 32px
    fontWeight: 300
    lineHeight: 1.1
    letterSpacing: -0.64px
  display-md:
    fontFamily: "'Manrope Variable', Manrope, system-ui, -apple-system, sans-serif"
    fontSize: 26px
    fontWeight: 300
    lineHeight: 1.15
    letterSpacing: -0.26px
  heading-lg:
    fontFamily: "'Manrope Variable', Manrope, system-ui, -apple-system, sans-serif"
    fontSize: 20px
    fontWeight: 400
    lineHeight: 1.3
    letterSpacing: -0.2px
  heading-md:
    fontFamily: "'Manrope Variable', Manrope, system-ui, -apple-system, sans-serif"
    fontSize: 16px
    fontWeight: 500
    lineHeight: 1.4
    letterSpacing: 0
  body-lg:
    fontFamily: "'Manrope Variable', Manrope, system-ui, -apple-system, sans-serif"
    fontSize: 15px
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: 0
  body-md:
    fontFamily: "'Manrope Variable', Manrope, system-ui, -apple-system, sans-serif"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 1.45
    letterSpacing: 0
  body-tabular:
    fontFamily: "'Manrope Variable', Manrope, system-ui, -apple-system, sans-serif"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 1.4
    letterSpacing: -0.2px
    fontFeature: tnum
  figure-xl:
    fontFamily: "'Manrope Variable', Manrope, system-ui, -apple-system, sans-serif"
    fontSize: 28px
    fontWeight: 300
    lineHeight: 1.1
    letterSpacing: -0.56px
    fontFeature: tnum
  button-md:
    fontFamily: "'Manrope Variable', Manrope, system-ui, -apple-system, sans-serif"
    fontSize: 14px
    fontWeight: 500
    lineHeight: 1.0
    letterSpacing: 0
  button-sm:
    fontFamily: "'Manrope Variable', Manrope, system-ui, -apple-system, sans-serif"
    fontSize: 13px
    fontWeight: 500
    lineHeight: 1.0
    letterSpacing: 0
  caption:
    fontFamily: "'Manrope Variable', Manrope, system-ui, -apple-system, sans-serif"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 1.4
    letterSpacing: -0.1px
    fontFeature: tnum
  micro-cap:
    fontFamily: "'Manrope Variable', Manrope, system-ui, -apple-system, sans-serif"
    fontSize: 10.5px
    fontWeight: 600
    lineHeight: 1.15
    letterSpacing: 1.2px
  document-title:
    fontFamily: "'Lora Variable', Lora, Georgia, serif"
    fontSize: 28px
    fontWeight: 400
    lineHeight: 1.2
    letterSpacing: -0.28px

rounded:
  xs: 4px
  sm: 6px
  md: 8px
  lg: 12px
  xl: 16px
  pill: 9999px

spacing:
  xxs: 2px
  xs: 4px
  sm: 8px
  md: 12px
  lg: 16px
  xl: 24px
  xxl: 32px
  huge: 64px

components:
  button-primary-pill:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    typography: "{typography.button-md}"
    rounded: "{rounded.pill}"
    padding: 8px 16px
  button-primary-pill-pressed:
    backgroundColor: "{colors.primary-press}"
    textColor: "{colors.on-primary}"
    typography: "{typography.button-md}"
    rounded: "{rounded.pill}"
    padding: 8px 16px
  button-secondary:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.primary}"
    typography: "{typography.button-md}"
    rounded: "{rounded.pill}"
    padding: 8px 16px
  button-ghost:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink-secondary}"
    typography: "{typography.button-md}"
    rounded: "{rounded.pill}"
    padding: 8px 12px
  button-destructive:
    backgroundColor: "{colors.destructive}"
    textColor: "{colors.on-primary}"
    typography: "{typography.button-md}"
    rounded: "{rounded.pill}"
    padding: 8px 16px
  text-input:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink}"
    typography: "{typography.body-md}"
    rounded: "{rounded.sm}"
    padding: 8px 12px
  text-input-focused:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink}"
    typography: "{typography.body-md}"
    rounded: "{rounded.sm}"
    padding: 8px 12px
  card:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink}"
    typography: "{typography.body-md}"
    rounded: "{rounded.lg}"
    padding: 24px
  card-figures:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink-heading}"
    typography: "{typography.figure-xl}"
    rounded: "{rounded.lg}"
    padding: 20px
  card-cream-band:
    backgroundColor: "{colors.canvas-cream}"
    textColor: "{colors.ink}"
    typography: "{typography.body-md}"
    rounded: "{rounded.lg}"
    padding: 24px
  card-featured-dark:
    backgroundColor: "{colors.brand-dark-900}"
    textColor: "{colors.on-primary}"
    typography: "{typography.body-md}"
    rounded: "{rounded.lg}"
    padding: 24px
  data-table:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink}"
    typography: "{typography.body-tabular}"
    rounded: "{rounded.lg}"
    padding: 0px
  data-table-header:
    backgroundColor: "{colors.canvas-soft}"
    textColor: "{colors.ink-mute}"
    typography: "{typography.micro-cap}"
    rounded: "{rounded.xs}"
    padding: 8px 12px
  pill-tag-soft:
    backgroundColor: "{colors.primary-subdued}"
    textColor: "{colors.primary}"
    typography: "{typography.caption}"
    rounded: "{rounded.pill}"
    padding: 2px 8px
  pill-tag-gold:
    backgroundColor: "{colors.gold-subdued}"
    textColor: "{colors.gold-ink}"
    typography: "{typography.caption}"
    rounded: "{rounded.pill}"
    padding: 2px 8px
  status-official:
    backgroundColor: "{colors.success-subdued}"
    textColor: "{colors.success}"
    typography: "{typography.caption}"
    rounded: "{rounded.pill}"
    padding: 2px 8px
  status-break:
    backgroundColor: "{colors.overdue-subdued}"
    textColor: "{colors.overdue}"
    typography: "{typography.caption}"
    rounded: "{rounded.pill}"
    padding: 2px 8px
  sidebar:
    backgroundColor: "{colors.brand-dark-900}"
    textColor: "{colors.on-primary}"
    typography: "{typography.body-md}"
    rounded: "{rounded.xs}"
    padding: 16px 12px
  sidebar-item-active:
    backgroundColor: "{colors.primary-hover}"
    textColor: "{colors.on-primary}"
    typography: "{typography.body-md}"
    rounded: "{rounded.md}"
    padding: 8px 12px
  section-band:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink-heading}"
    typography: "{typography.heading-md}"
    rounded: "{rounded.xs}"
    padding: 12px 32px
  link-on-light:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.primary}"
    typography: "{typography.body-md}"
    rounded: "{rounded.xs}"
    padding: 0px
---

## Visão geral

A plataforma usa a gramática do design da Stripe com a voz da Highpar. Da Stripe vêm:

- **Tinta escura em vez de preto.**
- **Um único CTA preenchido**, em pílula.
- **Display fino** com tracking negativo.
- **Números tabulares** em tudo que é dinheiro.
- **Superfícies quase brancas** com bordas finas.
- **Uma faixa atmosférica de gradiente** onde há espaço para respirar.

Da Highpar vêm a paleta institucional 2026 e o tom de uma gestora de investimentos: sóbrio, preciso, sem brilho gratuito.

A diferença de fundo é o uso. A Stripe descreve um site de marketing; aqui é uma ferramenta de trabalho em que alguém passa oito horas lendo tabela. Toda adaptação abaixo segue uma regra: **onde estética e leitura do dado conflitam, vence a leitura.**

O sistema tem dois papéis de cor:

- **Azul institucional** (`{colors.primary}` — `#1B365D`): o CTA preenchido, o link e o foco. Aparece pouco: uma ação primária por tela.
- **Dourado** (`{colors.gold}` — `#CE8B42`): o acento. Item ativo, indicador de seleção, destaque de valor e a faixa atmosférica. Não é cor de botão: com texto branco, o dourado não passa no contraste AA.

**Características-chave**

- Uma ação primária por tela, em pílula azul. As demais são `button-secondary` ou `button-ghost`.
- Display em Manrope 300 com tracking negativo; corpo em Manrope 400. A Stripe usa 300 no corpo, mas numa grade densa o 300 cansa a leitura.
- `tnum` em toda célula de número, moeda, data, percentual e documento.
- Superfície em branco sobre `{colors.canvas-soft}`, com borda `{colors.hairline}` e sombra quase imperceptível.
- Faixa atmosférica (gradiente azul, Asset, Wealth e sunset) **só** no login e no topo do Dashboard, nunca atrás de dado.
- A barra lateral é a "casca escura" da Stripe: `{colors.brand-dark-900}` com o item ativo em `{colors.primary-hover}` e o filete dourado.

## Cores

### Marca e acento

- **Azul institucional** (`{colors.primary}` — `#1B365D`): CTA preenchido, link, foco de campo, cabeçalhos de seção.
- **Azul pressionado** (`{colors.primary-press}` — `#10223B`): estado pressionado do CTA.
- **Azul hover** (`{colors.primary-hover}` — `#22436F`): hover do CTA e item ativo da barra lateral.
- **Azul suave** (`{colors.primary-soft}` — `#3C617A`): informação, segunda série de gráfico.
- **Azul de fundo** (`{colors.primary-subdued}` — `#DCE4EE`): fundo de etiqueta e de seleção de linha.
- **Navy 900** (`{colors.brand-dark-900}` — `#142844`): barra lateral, cartão em destaque escuro, tema escuro.
- **Dourado** (`{colors.gold}` — `#CE8B42`): acento, item ativo, filete de seleção, gradiente.
- **Dourado para texto** (`{colors.gold-ink}` — `#9A6328`): o dourado quando é texto sobre branco (contraste 5:1).
- **Dourado de fundo** (`{colors.gold-subdued}` — `#F7EFE2`): etiqueta dourada, hover quente.
- **Sunset** (`{colors.sunset}` — `#F2CC9B`): parada clara do gradiente; nunca como fundo de texto longo.
- **Verticais** — Asset `#1C4667`, Investment `#3C617A`, Wealth `#547D93`: séries de gráfico e paradas do gradiente.

### Superfícies

- **Canvas** (`{colors.canvas}` — `#FFFFFF`): cartões, tabelas, painéis.
- **Canvas soft** (`{colors.canvas-soft}` — `#F4F6F9`): fundo da aplicação, um branco frio inclinado para o azul da marca.
- **Canvas cream** (`{colors.canvas-cream}` — `#F7EFE2`): faixa quente de destaque — aviso de contexto, resumo de uma decisão. O intervalo quente da Stripe, no dourado da Highpar.
- **Hairline** (`{colors.hairline}` — `#E3E4E7`): toda borda de cartão e de tabela.
- **Hairline input** (`{colors.hairline-input}` — `#C9D1DC`): borda de campo de formulário.

### Texto

- **Ink** (`{colors.ink}` — `#282B30`): o chumbo do manual; texto corrido.
- **Ink heading** (`{colors.ink-heading}` — `#1B365D`): títulos e números-chave.
- **Ink secondary** (`{colors.ink-secondary}` — `#3D4450`): texto de apoio que ainda precisa ser lido.
- **Ink mute** (`{colors.ink-mute}` — `#5B6271`): rótulo, legenda, cabeçalho de tabela, vazio (`—`).
- **On primary** (`{colors.on-primary}` — `#FFFFFF`): texto sobre azul e sobre navy.

### Semântica

A Stripe não tem paleta semântica no marketing; uma plataforma de investimentos não vive sem ela. As cores semânticas são separadas do acento e nunca se misturam com ele.

- **Sucesso** (`{colors.success}` — `#2E7D5B`): confirmado, reconciliado, oficial.
- **Atraso e alerta** (`{colors.overdue}` — `#C26A5F`): terracota. Atraso, quebra de reconciliação, limite perto do teto.
- **Destrutivo** (`{colors.destructive}` — `#B43A2F`): **só** erro e exclusão. Se tudo é vermelho, nada é.
- **Número negativo em tabela** (10/12/2026): sai em `{colors.negative}` (`#B43A2F`, claro; `#EE8A80`, escuro), além do sinal, em toda célula numérica do `DataTable` e nas tabelas montadas à mão. A cor só acompanha o sinal: o negativo continua sendo número com sinal, e não erro. Quem avalia a célula é `isNegativeNumber` (`shared/utils/negativeNumber.ts`); o texto sem número ("—", datas) não conta. `negative` é um token à parte do `destructive`, para o vermelho do negativo nunca virar o do erro e da exclusão.

### Estado do dado

Todo número que pode ter mais de uma origem mostra o seu estado com o mesmo selo:

| Estado    | Selo                               | Significado                                   |
| --------- | ---------------------------------- | --------------------------------------------- |
| Oficial   | `status-official` (verde)          | Reconciliado com o administrador              |
| Gerencial | `pill-tag-soft` (azul)             | Só no livro da gestora, ainda sem confirmação |
| Estimado  | `pill-tag-gold` (dourado)          | Calculado por modelo ou com premissa          |
| Manual    | contorno `{colors.hairline-input}` | Lançado ou corrigido à mão, com autor         |
| Quebra    | `status-break` (terracota)         | Diverge da fonte e tem pendência aberta       |

### Gráficos

A ordem das séries é sempre a mesma: azul institucional, dourado, sucesso, Investment, Wealth, sunset, terracota e cinza `#94A3B8`.

- **Uma série só:** azul institucional.
- **Duas séries comparadas:** azul e dourado.
- **Benchmark:** traço cinza pontilhado, nunca uma cor da marca.

## Tipografia

### Família

**Manrope** é a fonte de interface, no papel que a Stripe dá à Söhne: display em 300 com tracking negativo, corpo em 400, rótulos em 500 e 600. É a fonte da marca Highpar e tem versão variável, então uma família cobre todos os pesos.

**Lora** fica para o que é documento: título de relatório, ata, lâmina e PDF institucional (`{typography.document-title}`). Ela sai dos títulos de tela, porque título serifado ao lado de número tabular fino disputa atenção na interface.

O `ss01` da Stripe não se aplica: o Manrope não tem conjunto estilístico equivalente. O `tnum` se aplica em todo número.

### Hierarquia

| Token                         | Tamanho | Peso | Altura | Tracking | Uso                                                          |
| ----------------------------- | ------- | ---- | ------ | -------- | ------------------------------------------------------------ |
| `{typography.display-xl}`     | 40px    | 300  | 1.1    | -0.8px   | Título do login e do Dashboard                               |
| `{typography.display-lg}`     | 32px    | 300  | 1.1    | -0.64px  | Nome da entidade na página (fundo, ativo)                    |
| `{typography.display-md}`     | 26px    | 300  | 1.15   | -0.26px  | Título de tela                                               |
| `{typography.figure-xl}`      | 28px    | 300  | 1.1    | -0.56px  | Número-chave em cartão (PL, AUM), com `tnum`                 |
| `{typography.heading-lg}`     | 20px    | 400  | 1.3    | -0.2px   | Título de cartão grande                                      |
| `{typography.heading-md}`     | 16px    | 500  | 1.4    | 0        | Título de cartão e de faixa de seção                         |
| `{typography.body-lg}`        | 15px    | 400  | 1.5    | 0        | Texto explicativo                                            |
| `{typography.body-md}`        | 14px    | 400  | 1.45   | 0        | Corpo padrão da interface                                    |
| `{typography.body-tabular}`   | 13px    | 400  | 1.4    | -0.2px   | Célula de tabela, com `tnum`                                 |
| `{typography.button-md}`      | 14px    | 500  | 1.0    | 0        | Rótulo de botão                                              |
| `{typography.caption}`        | 12px    | 400  | 1.4    | -0.1px   | Legenda, ajuda, etiqueta, com `tnum`                         |
| `{typography.micro-cap}`      | 10.5px  | 600  | 1.15   | 1.2px    | Rótulo em caixa-alta (cabeçalho de tabela, rótulo de número) |
| `{typography.document-title}` | 28px    | 400  | 1.2    | -0.28px  | Título de documento e PDF (Lora)                             |

### Princípios

- **O fino é para o grande.** Peso 300 só a partir de 26px. Abaixo disso, 400; em rótulo pequeno, 500 ou 600.
- **Tracking negativo no display**, proporcional: -0,8px a 40px, -0,2px a 20px, zero no corpo.
- **`tnum` em todo número.** É o sinal da Stripe de que o produto é financeiro, e numa tabela de fundos é quase todo o conteúdo.
- **Caixa-alta espaçada só em rótulo**, nunca em frase.

## Layout

### Espaçamento

- Base de 8px, com 2, 4 e 12 para ajuste fino.
- Respiro de página: 32px nas laterais, 24px entre blocos.
- Cartão: 24px de padding; cartão de números, 20px.
- Tabela: linha de 36px (densa) ou 44px (confortável), escolhida por pessoa e lembrada.

### Grade e contêiner

- Barra lateral fixa de 256px, recolhível para 64px com ícones. **Abre recolhida** (26/11/2026), para dar espaço ao conteúdo; quem a expande tem a escolha lembrada no navegador.
- Faixa da seção no topo de cada tela, com o nome da seção e as páginas em grupos.
- Conteúdo fluido até 1600px; tabela larga rola dentro do próprio contêiner, nunca a página.
- Página de entidade: cabeçalho, faixa de números-chave, abas e, em telas largas, um painel lateral de contexto de 320px.

### Filosofia de espaço

A Stripe distribui muito espaço no marketing e aperta a 32px onde se compara e decide. Aqui quase tudo é comparar e decidir, então a densidade é a da segunda metade da Stripe. O ar fica em dois lugares: o login e o topo do Dashboard, sobre a faixa atmosférica.

## Elevação e profundidade

| Nível | Tratamento                                                                  | Uso                             |
| ----- | --------------------------------------------------------------------------- | ------------------------------- |
| 0     | Plano, só borda `{colors.hairline}`                                         | Cartão, tabela                  |
| 1     | `box-shadow: rgba(14,29,51,0.06) 0 1px 3px`                                 | Cartão sobre `canvas-soft`      |
| 2     | `box-shadow: rgba(14,29,51,0.08) 0 8px 24px, rgba(14,29,51,0.04) 0 2px 6px` | Popover, menu, painel flutuante |
| 3     | `box-shadow: rgba(14,29,51,0.18) 0 24px 48px`                               | Modal e busca global            |
| 4     | Faixa atmosférica                                                           | Login e topo do Dashboard       |

### Faixa atmosférica

É a adaptação do gradient mesh da Stripe: manchas difusas, nunca um gradiente linear. As paradas vão do navy `#142844` ao Asset `#1C4667` e ao Wealth `#547D93`, com um toque de sunset `#F2CC9B` e dourado `#CE8B42` na borda. Fica em SVG atrás do cabeçalho, ocupando no máximo 240px de altura.

Não entra atrás de tabela, de gráfico nem de formulário. O dado nunca disputa com o fundo.

## Formas

| Token            | Valor  | Uso                                   |
| ---------------- | ------ | ------------------------------------- |
| `{rounded.xs}`   | 4px    | Selo de tabela, marcador              |
| `{rounded.sm}`   | 6px    | Campo de formulário                   |
| `{rounded.md}`   | 8px    | Item de menu, alerta, cartão compacto |
| `{rounded.lg}`   | 12px   | Cartão, tabela, painel                |
| `{rounded.xl}`   | 16px   | Modal, busca global                   |
| `{rounded.pill}` | 9999px | Todo botão, etiqueta e selo de estado |

## Componentes

### Botões

- **`button-primary-pill`**: o único botão preenchido, um por tela. Azul `{colors.primary}`, texto branco, `8px 16px`, pílula. Pressionado: `{colors.primary-press}`.
- **`button-secondary`**: branco, texto azul, borda azul de 1px. Segunda ação.
- **`button-ghost`**: sem borda, texto `{colors.ink-secondary}`. Ação terciária, ação de linha.
- **`button-destructive`**: só para excluir, e só dentro de uma confirmação. Nunca na barra de ações da tela.

### Cartões

- **`card`**: branco, borda `{colors.hairline}`, raio 12px, sombra de nível 1 sobre `canvas-soft`.
- **`card-figures`**: a faixa de números-chave da página de entidade. Rótulo em `micro-cap`, valor em `figure-xl` e uma linha de contexto em `caption`.
- **`card-cream-band`**: faixa quente para contexto que muda a leitura ("datas-base entre 07/02 e 28/09", "mostrando só a mesa de crédito").
- **`card-featured-dark`**: navy, para o único destaque de uma tela (o total da gestora no Dashboard).

### Tabela de dados

É o componente mais importante da plataforma, e a Stripe não tem: é aqui que a adaptação mais se afasta do original.

- Cabeçalho em `{typography.micro-cap}` sobre `{colors.canvas-soft}`, fixo ao rolar.
- Células em `{typography.body-tabular}`. Número alinhado à direita; texto à esquerda.
- A linha abre a entidade. O hover usa `{colors.primary-subdued}` a 40%; a seleção usa um filete dourado à esquerda.
- Os totais por grupo e o total geral ficam no rodapé fixo, em peso 500.
- Vazio é `—`, em `{colors.ink-mute}`; nunca zero quando o dado não existe.

### Campos

- **`text-input`**: borda `{colors.hairline-input}`, raio 6px, `8px 12px`, altura mínima de 36px.
- **Foco** (`text-input-focused`): borda e anel em `{colors.primary}`.
- **Erro:** borda `{colors.destructive}`, com a mensagem abaixo do campo em `role="alert"`.

### Texto livre

Para o texto longo e livre (pauta da ata, parecer do gestor), no lugar da área de texto simples.

- **`rich-text-editor`** (`RichTextEditor`): uma folha branca e longa sobre `{colors.canvas-soft}`, na fonte de documento (`{typography.document}`, Lora), com a barra de formatação presa ao topo: desfazer e refazer, título 1 a 3, negrito, itálico, sublinhado, tachado, realce, código, alinhamento, listas (marcadores, numerada, tarefas), citação, linha horizontal, link, tabela, imagem, fórmula (LaTeX, com pré-visualização; clicar na fórmula a edita) e símbolos. Todo botão é de ícone com `aria-label` em português. A altura mínima é de 24rem e a folha cresce com o texto. Imagem vai embutida no texto (até 2 MB).
- **`rich-text-view`** (`RichTextView`): o mesmo documento só para ler, com a mesma tipografia, para a ata fechada e para a página de impressão (o `@media print` fica no `globals.css`, na classe `rich-text`). O valor guardado é o JSON do documento; texto simples antigo abre como parágrafos. Os helpers estão em `shared/lib/richText.ts`.

### Navegação

- **`sidebar`**: navy 900 com as seis seções macro (Dashboard, Atividades, Cadastro, Oportunidades, Operação, Gestão), na ordem fixa.
- **`sidebar-item-active`**: fundo `{colors.primary-hover}` e filete dourado de 3px à esquerda.
- **`section-band`**: faixa no topo de cada tela. Nome da seção em `heading-md`; à direita ficam só as ações globais (notificações). Não há seletor de mesa nem data de referência na faixa: a data mora dentro das páginas de carteira. Seção sem grupos nomeados: as páginas numa linha, a ativa sublinhada em dourado. Seção com grupos nomeados (Operação): **dois níveis**, os grupos em cima (o ativo sublinhado em dourado) e, numa segunda linha sobre `canvas-soft`, só as páginas do grupo ativo, em pílulas (a ativa em `primary-subdued`). Página que é visão de outra não entra na faixa: a troca de visão fica em sub-abas no topo do conteúdo.
- **`user-menu`** (26/11/2026): o usuário é um círculo de 32px com as iniciais, `sidebar` de fundo, no canto superior direito (na faixa da seção, ao lado das notificações). Abre um menu com nome, papel, Minha conta, o Painel de Desenvolvimento (só para quem tem o papel) e Sair. Não há usuário na barra lateral.`n- **Busca global** (Ctrl+K): modal de nível 3, raio 16px, resultados agrupados. Acha as telas na hora e, depois de uma pausa na digitação e com 2 letras ou mais, os dados reais do Cadastro: fundos, ativos, CCIs, emissores e pessoas, dentro da permissão de quem busca.

### Etiquetas e selos

- **`pill-tag-soft`**: categoria, mesa e outros rótulos neutros.
- **`pill-tag-gold`**: destaque comercial ou estimado.
- **`status-official`** e **`status-break`**: estado do dado (ver Cores › Estado do dado).

## Faça e não faça

### Faça

- Uma ação primária por tela, em pílula azul.
- `tnum` em todo número, data, percentual e documento.
- Selo de estado do dado em todo número que pode ser oficial, gerencial, estimado ou manual.
- Dourado como acento e indicador; `{colors.gold-ink}` quando o dourado for texto.
- Faixa atmosférica só no login e no topo do Dashboard.

### Não faça

- Não use dourado como fundo de botão com texto branco: o contraste reprova.
- Não use vermelho de erro (`destructive`) para atraso ou alerta: terracota para alerta. O número negativo usa `negative`, e só o número.
- Não escreva cor literal em componente: só tokens.
- Não use peso 300 abaixo de 26px.
- Não troque a pílula por retângulo arredondado nos botões.
- Não ponha gradiente atrás de dado.
- Não crie item de menu fora das seis seções macro.

## Comportamento responsivo

| Nome    | Largura     | Mudanças                                                                        |
| ------- | ----------- | ------------------------------------------------------------------------------- |
| Amplo   | ≥ 1440px    | Painel lateral de contexto visível na página de entidade                        |
| Desktop | 1024–1439px | Painel lateral recolhe para um botão; barra lateral fixa                        |
| Tablet  | 768–1023px  | Barra lateral vira gaveta; faixa da seção rola na horizontal                    |
| Celular | < 768px     | Consulta, não operação: números-chave e listas; tabelas viram cartões por linha |

- Alvo de toque com no mínimo 40×40px no celular.
- O display desce de 40 para 32 e 26px.

## Tema escuro

É a pista escura da Stripe, para quem passa o dia na mesa:

- **Fundo:** `#0E1D33`.
- **Superfície:** `#142844`.
- **Borda:** `#22436F`.
- **Texto:** `#E8ECF2`.
- **Texto mudo:** `#9AA6B8`.
- **CTA:** o azul fica pouco visível sobre o navy, então ele passa a azul claro `#8FB0D9` com texto navy.
- **Acento e semântica:** o dourado continua acento. As cores semânticas sobem um tom para manter o contraste AA.

## Guia de iteração

1. Um componente por vez.
2. Referencie tokens pelo nome (`{colors.primary}`, `{rounded.pill}`), nunca o hexadecimal.
3. Rode `npx @google/design.md lint DESIGN.md` depois de editar.
4. Variante nova entra como entrada nova em `components`, não como exceção num componente.
5. Corpo padrão em `{typography.body-md}`; célula numérica em `{typography.body-tabular}`.

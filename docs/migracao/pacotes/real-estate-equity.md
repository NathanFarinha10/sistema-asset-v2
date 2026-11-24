# Pacote de migração — Real Estate Equity (PE imobiliário)

**Lido em:** 24/11/2026, no commit `71a611b` (01/09/2026). A árvore de trabalho está à frente do commit. **Modificados:** `pe-imob-actions.ts`, `pe-imob-helpers.ts`, `pe-imob-types.ts`, `pe-imob.ts`, `pe-imob-book.tsx`, `pe-imob-empreendimento.tsx`, `pe-imob-fluxo-tab.tsx`, `pe-imob-panel.tsx`, `import-pe-imob.mjs`, `pe-metrics.test.ts`. **Não versionados:** `pe-imob-dcf.tsx`, `pe-imob-esquema.tsx`, `pe-imob-diagrama.ts`, `pe-imob-export.ts` e cinco testes (`pe-book-export`, `pe-consolidado`, `pe-curva-obra`, `pe-dcf`, `pe-diagrama`). O que está aqui é a árvore de trabalho, não o commit.
**Banco lido:** produção, só leitura, em 24/11/2026. Nada foi gravado.
**Dados:** `real-estate-equity/exportacao/`. **Código:** `real-estate-equity/codigo/` (arquivos `.txt`). Os números que dependem do dia (TIR realizada, capital ainda a aportar, NAV) usam a data de referência 24/11/2026, gravada em `aceitacao.json`.

## Em doze linhas

1. **A tela existe e está inteira.** Uma rota (`/monitoring/real-estate-equity`) com quatro abas — Dashboard, Empreendimentos, Organograma, Books — e, dentro do empreendimento, **oito abas**. Todo arquivo `pe-imob-*` é montado por ela.
2. **Dívida e waterfall não têm tela.** Mas o servidor roda os dois para cada empreendimento a cada abertura do módulo, e joga o resultado fora. Nenhum projeto tem configuração de dívida ou de waterfall (0 de 29), e `saveWaterfall`, `saveDebt` e `fetchIndexSeries` não têm chamador.
3. **Base real:** 29 empreendimentos, 4.667 meses de fluxo, 4.666 de projeção, 1.008 movimentos de capital, 26 marcações de NAV, 29 medições, 2 books (um de verdade). **Organograma: vazio** (foi testado em 23/09/2026 e apagado).
4. **A fonte é uma planilha**, "Fluxos de Caixa HDI" (113 abas, 29 MB), importada por **quatro scripts de linha de comando**. Não há tela de importação; **reimportar apaga e recria** o fluxo e os aportes de cada projeto.
5. **As duas tabelas de fluxo são a mesma informação.** As rubricas (`empreendimento_fluxos`) reproduzem a projeção (`empreendimento_projecoes`) em **4.666 de 4.666 meses**, com diferença máxima de R$ 0,03. TIR, capital exigido, payback, book e dashboard leem a projeção; a grade só edita as rubricas — **editar a grade não muda nenhum número de rentabilidade**.
6. **Aporte e distribuição não são caixa.** São as colunas "Necessidade de Investimento" e "Retorno" da planilha, cortadas na data-base de cada projeto, na base de 100% do projeto. DPI, TVPI, MOIC, curva J e "TIR agregada" nascem delas.
7. **Três números para a mesma posição.** O NAV da tela é R$ 311,0 mi (26 laudos de 01/12/2023 a 100% do projeto, mais 3 projetos pelo modelo). A carteira marca a HIGH DES IMO em R$ 155,0 mi. A soma dos laudos vezes a participação da HDI dá R$ 95,6 mi. Nada os reconcilia.
8. **Não há elo com a carteira.** Nenhum dos 29 empreendimentos tem nome igual a uma posição, e `cnpj` está vazio nos 29. **Brookfield Towers e Aldeia do Vale não são empreendimentos do Equity** no sistema antigo: são imóveis da carteira de dois fundos.
9. **A estrutura societária só existe como texto.** Fundo → HDI → holding (TGH 10, Palme 8, CINQDI22 6, HDI 2, Somos 2, Bird 1) → SPE está em `notes`. A tabela de sócios tem uma linha "HDI" por projeto (29), com a participação look-through (13 abaixo de 1%); `holding_empreendimento_id` nunca foi usado.
10. **As premissas de cadastro são um molde único** (uma só combinação nos 29). O motor de premissas roda sobre um palpite e dá resultado muito diferente da planilha (Santuá: R$ 15,3 mi pelo motor contra R$ 10,7 mi pela planilha, antes do financiamento).
11. **Dois defeitos no código:** a aba Cadastro **mostra "Unidades: 0"** e **salvar apaga `unidades`** (o formulário não carrega o campo); e a safra 2026 do dashboard exibe TIR de 16.782% (capital chamado de R$ 144 mil). Nenhum dos dois foi corrigido.
12. **Permissão:** `manage_pe_imob` (gestor e analista; admin sempre). Não existe segundo olho em nada. O banco tem **1 usuário** e toda a trilha do módulo (23 linhas) é de teste do dono.

### Índice das 14 perguntas

| Pergunta                                                        | Onde está |
| --------------------------------------------------------------- | --------- |
| 1. Quais empreendimentos e SPEs existem, e o elo com a carteira | 3.1 e 3.2 |
| 2. Participação, e se varia no tempo                            | 3.3       |
| 3. Projeção e DCF: premissas, convenções, versionamento         | 1.2       |
| 4. Curva de obra                                                | 1.3       |
| 5. Vendas e relação com Real Estate Assets                      | 1.4       |
| 6. Dívida e waterfall                                           | 1.6       |
| 7. Controle de capital                                          | 1.7       |
| 8. Books                                                        | 1.8       |
| 9. Organograma                                                  | 1.9       |
| 10. Dashboard e as oito abas                                    | 1.10      |
| 11. Permissões e aprovações                                     | 1.11      |
| 12. Valor do Equity × valor da carteira                         | 1.12      |
| 13. PDFs, relatórios e exportações                              | 1.13      |
| 14. Produção × rascunho                                         | 1.14      |

---

## 0. Mapa do que existe de fato

Linhas = todas as linhas do arquivo. "Em uso" = a rota que o monta.

### Em uso — `/monitoring/real-estate-equity` (Operação › Mesas, mesa `real_estate`)

| Arquivo                                            | Linhas | Papel                                                                                              |
| -------------------------------------------------- | -----: | -------------------------------------------------------------------------------------------------- |
| `app/(app)/monitoring/real-estate-equity/page.tsx` |      7 | monta `PeImobPanel`                                                                                |
| `components/pe-imob-panel.tsx`                     |    361 | as quatro abas, lista de empreendimentos, lista de books                                           |
| `components/pe-imob-empreendimento.tsx`            |    663 | as oito abas do projeto; curva de obra; controle de aportes; NAV                                   |
| `components/pe-imob-fluxo-tab.tsx`                 |    301 | grade de rubricas ("Fluxo (planilha)")                                                             |
| `components/pe-imob-projecao-tab.tsx`              |    116 | curva de caixa antes e após financiamento                                                          |
| `components/pe-imob-dcf.tsx`                       |    256 | simulador de DCF dentro da aba de NAV                                                              |
| `components/pe-imob-book.tsx`                      |    574 | book: alocações, resultado, obra, linha do tempo, Excel                                            |
| `components/pe-imob-esquema.tsx`                   |    716 | organograma (prancha livre)                                                                        |
| `components/spreadsheet-grid.tsx`                  |    316 | grade de planilha; **compartilhada** (também `fechamento-do-dia`, `market-panel`, `snapshot-view`) |
| `lib/pe-imob.ts`                                   |     20 | barrel                                                                                             |
| `lib/pe-imob-types.ts`                             |    801 | tipos, fórmulas da planilha (`fluxo*`), schemas Zod                                                |
| `lib/pe-imob-helpers.ts`                           |    906 | TIR, exposição, curva de obra, projeção, consolidação, DCF, insights                               |
| `lib/pe-imob-actions.ts`                           |    831 | 36 server actions                                                                                  |
| `lib/pe-imob-diagrama.ts`                          |    296 | geometria do desenho, arranjo, participação efetiva                                                |
| `lib/pe-imob-export.ts`                            |    169 | abas do Excel do book                                                                              |
| `lib/export-xlsx.ts`                               |    146 | gerador de planilha (compartilhado)                                                                |
| `lib/imovel-engine.ts`                             |    183 | motor de premissas (desenvolvimento e renda)                                                       |
| `lib/imovel-types.ts`                              |    100 | tipos das premissas                                                                                |
| `lib/imovel.ts`                                    |      4 | barrel do motor                                                                                    |
| `lib/capital-control.ts`                           |    183 | aportes e devoluções derivados do fluxo                                                            |

### Rodam no servidor, sem tela

| Arquivo            | Linhas | Situação                                                                                                                                                                         |
| ------------------ | -----: | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `lib/waterfall.ts` |    390 | `runWaterfall` roda em `loadAll` para cada projeto; o resultado entra em `EmpreendimentoDetail` e **nenhum componente o lê**. `saveWaterfall` e `fetchIndexSeries`: sem chamador |
| `lib/imob-debt.ts` |    174 | `runDebtSchedule` roda em `loadAll` para cada projeto; resultado não exibido. `saveDebt`: sem chamador                                                                           |

### Órfãos

| Arquivo                           | Linhas | Situação                                                                         |
| --------------------------------- | -----: | -------------------------------------------------------------------------------- |
| `components/imovel-panel.tsx`     |    126 | nenhuma rota o monta                                                             |
| `components/imovel-workspace.tsx` |    237 | só é montado pelo painel órfão                                                   |
| `lib/imovel-actions.ts`           |     68 | só o painel órfão chama; **a tabela `real_estate_projects` (1 linha) é só dele** |
| `lib/imovel-pdf.ts`               |     69 | só o painel órfão chama                                                          |

### Só teste

| Arquivo                         | Linhas |
| ------------------------------- | -----: |
| `tests/capital-control.test.ts` |    132 |
| `tests/waterfall.test.ts`       |    156 |
| `tests/pe-book-export.test.ts`  |    198 |
| `tests/pe-consolidado.test.ts`  |    237 |
| `tests/pe-curva-obra.test.ts`   |    226 |
| `tests/pe-dcf.test.ts`          |     79 |
| `tests/pe-diagrama.test.ts`     |    140 |
| `tests/pe-fluxo-grade.test.ts`  |    111 |
| `tests/pe-metrics.test.ts`      |    109 |
| `tests/pe-projecao.test.ts`     |    134 |

Total dos testes existentes: **128**. Os testes novos deste pacote: `equity-caracterizacao.test.ts.txt` (285 linhas, **30**, 158 no conjunto), que cobrem o que não tinha teste: `imovel-engine`, `imob-debt` e a ponte de NAV.

### Carga (só linha de comando)

| Script                                  | Linhas | Faz                                                                                                                            |
| --------------------------------------- | -----: | ------------------------------------------------------------------------------------------------------------------------------ |
| `scripts/import-pe-imob.mjs`            |    303 | cria/atualiza os empreendimentos a partir das abas "Resumo" e "(1) Cadastro de Viabilidades"; **casa por nome**, em minúsculas |
| `scripts/import-pe-fluxos.mjs`          |    251 | grava o fluxo mensal e os movimentos de capital de cada aba de projeto; **apaga e recria**                                     |
| `scripts/import-pe-projecao.mjs`        |    154 | grava `antes_fin` e `apos_fin` (colunas AR e AZ)                                                                               |
| `scripts/import-pe-valuations.mjs`      |    130 | grava as marcações da aba "Valuation"                                                                                          |
| `scripts/exportar-equity-plataforma.ts` |      — | só leitura; gera `exportacao/`                                                                                                 |

### Confirmação e correção do que o pacote anterior diz do lado Equity

**Confirmado:** `lib/imovel-*` (singular) é do Equity; `imovel-engine` e `imovel-types` estão em uso (chamados por `pe-imob-helpers.ts`, `pe-imob-actions.ts`, `pe-imob-empreendimento.tsx` e `pe-imob-panel.tsx`); `imovel-panel`, `imovel-workspace`, `imovel-actions` e `imovel-pdf` são órfãos; `real_estate_projects` tem 1 linha, "Edifício Highpar", `estudo`, 07/07/2026.
**Acrescento:** essa linha **é o molde padrão salvo sem edição** — `assumptions` é idêntico a `defaultAssumptions("desenvolvimento")` (VGV R$ 90 mi, terreno R$ 10 mi, obra R$ 40 mi, desconto 15%), só com a data de início de 07/07/2026. Nada de produção lê essa tabela, e ela não tem ligação com `empreendimentos`.
**Corrigido no pacote anterior (já reenviado):** a auditoria do Real Estate Assets não está vazia — tem 15 linhas (a ação fica em `action`, e eu tinha filtrado por `entity`). Isso não muda nada do lado Equity.

---

## 1. Regras de negócio vigentes

O AGENTS.md trata este módulo na **§15** (Equity imobiliário) e toca nele na **§22** e na **§29** (a participação "HIGH DES IMO" da carteira) e na pendência 6 (dívida e waterfall saíram da tela) e 7 (`is_gestora`). As regras abaixo citam a seção quando ela existe e o caso real que a provocou.

### 1.1 Ciclo de vida do empreendimento

- **Status** (`EmpStatus`): `estudo` → `lancamento` → `obras` → `entregue` → `encerrado`. Campo digitado; **não há transição, evento nem regra**. A planilha traduz: Prospecção e Legalização viram `estudo`, Lançamento vira `lancamento`, Obra vira `obras`, Entregue vira `entregue` (`import-pe-imob.mjs`). Hoje: 12 `estudo`, 1 `lancamento`, 5 `obras`, 11 `entregue`, 0 `encerrado`.
- **"Encerrado" para o track record** é `entregue` ou `encerrado` (`encerrado()` em `pe-imob-actions.ts`). O track record usa a **projeção** de projetos já entregues: BGreat, "entregue", tem payback projetado para 09/2029 e TIR de 0,3%.
- **Excluir** apaga em cascata sócios, aportes, medições, marcações, fluxos e projeções (`onDelete: Cascade`) e **não avisa os books**: a alocação guarda o id no JSON, e `simulateBook` ignora em silêncio o projeto que sumiu.
- **Projeto sem projeção importada** cai no motor de premissas, e a tela diz "números por premissas" (`fonte`). Hoje nenhum: os 29 têm planilha.
- **Cadastro novo** nasce do molde `defaultAssumptions` (VGV R$ 90 mi se não informado) e entra como `estudo`.

### 1.2 Projeção e DCF (pergunta 3)

**Premissas do motor** (`RealEstateAssumptions`, JSON em `empreendimentos.projection`): início, taxa de desconto (15% a.a.), terreno (valor e mês), obra (custo, início, duração, curva `linear` ou `s_curve`), vendas (VGV, início, duração, curva), comissão 4%, marketing 2%, impostos 4% sobre o recebido, outros 3%, entrada 20%, parcelas 36; e, para renda, aquisição, aluguel, ocupação 95%, reajuste 5% a.a., opex 8%, prazo 120 meses, cap de saída 8%. **Convenções:** mês 1 é a data de início; a curva S é parabólica normalizada (`(i+1)(n−i)`); a taxa anual vira mensal por **equivalência composta**, `(1+i)^(1/12)−1`; a TIR é anualizada por `(1+r)^12−1`; imposto incide sobre o **recebido** e custo de venda sobre o **vendido**. **Valor terminal:** só em renda (`saída = NOI do último mês × 12 ÷ cap`); em incorporação não há.
**Versionamento: nenhum.** `updateEmpreendimento` sobrescreve o JSON; não há histórico da premissa nem de quem a mudou (a trilha só diz "Editou o empreendimento X"). As 29 premissas reais são **um molde só** (uma única combinação distinta depois de tirar VGV, custo, datas e prazos).

**A projeção que manda é a da planilha** (§15, "A planilha importada manda"): `computeProjecao` lê `antes_fin` e `apos_fin` mês a mês e devolve resumo (resultado, custo do financiamento, exposição máxima, mês do pico, payback, TIR, "poupou de capital"). **O motor de premissas só responde sem planilha.** Os dois dão respostas diferentes — caso real: **Santuá, R$ 15,3 mi de lucro pelo motor contra R$ 10,7 mi pela planilha** (antes do financiamento), começando em anos diferentes.
**Recalculada a cada abertura, nunca gravada:** `loadAll` relê as linhas e refaz tudo. O que se grava são as linhas da planilha e, se o analista quiser, uma **marcação** (`empreendimento_valuations`).

**Regras de `computeProjecao` (cada uma nasceu de um erro):**

- **Exposição é negativa**; o capital exigido é o pior ponto do acumulado, partindo de zero (§15; o acumulado já foi positivo enquanto o ponto era negativo).
- **Payback é a volta ao positivo que ficou**, contada a partir do pior ponto: numa incorporação em fases o caixa volta ao positivo no fim da primeira torre e mergulha na obra da segunda.
- **Com e sem financiamento são cenários excludentes** (§15). O financiamento **custa** resultado (R$ 38,3 mi de juros e encargos no Palme Book) e **poupa** capital (R$ 49,6 mi).
- **A TIR é calculada sobre o vetor denso de meses** (preenche meses ausentes com zero).

**TIR** (`irrMonthly`, `pe-imob-helpers.ts`): descarta os meses vazios do começo, exige troca de sinal, varre de −50% a +100% ao mês em passos de 0,1% atrás do cruzamento **descendente**, e bissecciona até a faixa ficar menor que 1e-10. Devolve `NaN` — mostrado como 0 — quando não há TIR utilizável, em vez de 409.500% a.a.
**Existem outras quatro TIRs** com bissecção ingênua (−0,9999 a 1): em `imovel-engine.ts`, `imob-debt.ts`, `waterfall.ts` e `capital-control.ts`. É o mesmo cálculo com cinco implementações, e elas divergem (Santuá: 8,63% pela projeção, 8,3% pelo controle de capital).

**DCF** (`descontarFluxo`, §15): desconta **o fluxo que existe**, da data-base em diante (o passado já virou caixa); taxa a.a. efetiva (padrão **15%**), convertida por equivalência composta, `t = 0` no mês da data-base; perpetuidade de Gordon opcional (`g` padrão 0) **só se `i > g`**, sobre o último fluxo; sensibilidade ±2 pontos. Participação (padrão 100%) multiplica o valor; **"Marcar como NAV" grava a marcação com método `dcf`**. **Impostos:** não há ajuste no DCF; o fluxo da planilha já carrega a rubrica de impostos.

### 1.3 Curva de obra (pergunta 4)

Duas curvas diferentes na mesma aba **"Obra & vendas"**:

1. **A curva de obra de verdade** (`curvaDeObra`, §15): lê o fluxo da planilha. **Mede a linha `obra`, não o `custo_obra`** — o custo soma obra, taxa de obra e pós-obra, e a assistência técnica se arrasta anos (Santuá: obra até 06/2028, custo até 11/2032). **Cinco projetos legados** (Duo, Liv Marista, Natto, Orby, Talk Marista) não têm as parcelas, e a base é o custo cheio — a tela diz qual das duas usou. Valores entram em módulo. Marcos (lançamento, início de obra, fim de obra, entrega) vêm da **primeira ocorrência** de cada rótulo de evento, por texto sem acento.
2. **"Curvas por premissa — obra e vendas"** (`runRealEstateProjection`): mostra o que o molde de premissas diria. A própria tela avisa que não é a de verdade.

**Físico × financeiro:** a curva é **financeira** (custo de obra acumulado ÷ total). O **físico** é a **medição lançada** (`empreendimento_realizados.obra_pct`, ponto único por projeto: 29 pontos, de 04/2025 a 07/2026). **Quem lança:** o analista, pela aba (`upsertRealizado`), ou o importador, a partir da coluna de obra da aba "Resumo". **O realizado é comparado** à curva financeira: o ponto da medição entra como linha tracejada sobre a curva. Caso real: **Santuá** — a curva financeira diz 52,5% em 11/2026 e a medição lançada diz 31,3% em 07/2026. As duas medem coisas diferentes (custo contra avanço físico), e a tela as desenha juntas sem dizer qual é a defasagem.

### 1.4 Vendas e fluxo de caixa (pergunta 5)

- **VGV** do projeto: `empreendimentos.vgv` (planilha, **em milhares, convertido × 1.000**; conferido em 29 de 29: custo de obra × 1.000 bate com área × custo/m²). **Unidades:** campo próprio (6.238 em 27 de 29; ticket médio = VGV ÷ unidades). Vendas mês a mês: `unidades_vendidas`, `vgv_bruto`, `unidades_distratadas`, `vgv_distratado` no fluxo; receita: `receita_unidades`, `inadimplencia`, `estoque`, `devolucoes_distratos`, `outras_receitas`.
- **Fórmulas da planilha** (`pe-imob-types.ts`, conferidas em 35 projetos): vendas líquidas = vendas + distratos (já negativos); VGV líquido = bruto + distratado; **receita** = soma das rubricas de receita; **total de gastos** = impostos + `custo_obra` + terreno + `taxa_gestao` + incorporação + marketing + comercial + outras despesas; **fluxo antes do financiamento** = receita + gastos; **saldo mensal** = antes + liberação + amortização + despesas financeiras. **Convenção de sinal:** cada rubrica entra com o sinal que tem; custo é negativo e positivo é **estorno**.
- **`custo_obra` e `taxa_gestao` entram no total; suas parcelas não** — nos legados as parcelas vêm vazias e só o total vale (somar parcelas zeraria R$ 292 milhões de obra em cinco projetos).
- **Onde se lança:** a grade "Fluxo (planilha)" ou o importador. **Alimenta o fluxo automaticamente? Não.** O fluxo que alimenta TIR, capital exigido, payback, book e dashboard vem de `empreendimento_projecoes`, que **só o importador grava**. A grade edita `empreendimento_fluxos` e alimenta apenas a curva de obra, a linha do tempo, os totais da própria grade e o controle de capital da grade. Hoje as duas tabelas coincidem em todos os meses, mas **editar a grade cria uma divergência que nada avisa**.
- **Salvar a grade marca todas as linhas como `source = "manual"`**, inclusive as que vieram da planilha.
- **Relação com o Real Estate Assets:** nenhuma. Os 29 empreendimentos (Goiás e São Paulo) e as 43 unidades de Bella e Belvedere (Itumbiara/GO) não se cruzam em nome, em chave nem em lugar. "Unidades" em um é um número da planilha; no outro, uma linha por apartamento. A mesma unidade **não** está em dois lugares.

### 1.5 Fluxo de caixa e exposição realizada

`computeExposure` (§15): aporte é saída (negativo), distribuição é entrada, acumulado negativo enquanto há capital exposto. `capitalAindaExigido`: distância entre o acumulado de hoje e o pior ponto à frente, e **zero** se o projeto já passou do fundo do poço. `computeEmpMetrics`: números do **projeto inteiro**, não da fatia de ninguém (a "participação efetiva da gestora" saiu: dava R$ 6 mil de um lucro de R$ 15 mi, com participações de 0,04%).

### 1.6 Financiamento à produção e waterfall (pergunta 6)

**`imob-debt.ts`** (174 linhas; **sem teste até este pacote**, agora 11). Dimensiona por valor fixo ou LTC (60% do custo de obra), libera junto com a obra, capitaliza juros na carência (6 meses), amortiza por varredura de vendas (80% do recebido), SAC ou bullet, cobra taxa de estruturação (1%) na primeira liberação e calcula LTV de pico, DSCR mínimo (recebido − custo de venda − imposto ÷ serviço) e os covenants (LTV máximo 65%, DSCR mínimo 1,2). Roda **sobre o motor de premissas**, que é um palpite.
**`waterfall.ts`** (390 linhas; 14 testes). Dois modelos. **Europeu:** devolve capital, paga o retorno preferencial (8% a.a.), faz o **catch-up** do GP (100%) e divide o excedente por faixas de TIR (promote 20%). **Saldo corrigido** (SCP/SPE brasileira): o saldo do investidor é corrigido por IPCA, INCC ou IGP-M mais juros (12% a.a.); ao cruzar zero, o excedente é dividido com o gestor pela taxa de performance (20%); gatilhos ("Retorno Alvo I, II…") operam em cascata; **meses sem índice publicado usam uma premissa projetada** (`projected_index_pct`, padrão 4,5%). Divide LP e GP (80/20 de capital).
**Estão completos? Os motores sim. A integração não.** Os dados reais da dívida estão em outro lugar (as rubricas de liberação, amortização e despesas financeiras do fluxo, e a aba "Dividas" da planilha, que **não é importada**). **Nenhum projeto tem configuração** (`waterfall` e `debt` nulos nos 29), e as duas "estruturas" nunca foram alimentadas. **Vale trazer:** o waterfall (regra de negócio de PE, testada, independente do resto); **não vale trazer o `imob-debt`** como está — a dívida deve vir dos eventos reais do fluxo, não de um cronograma sobre premissas-molde.

### 1.7 Controle de capital (pergunta 7)

`runCapitalControl` **não controla passivo nem cotista.** Ele espelha a mecânica da planilha: o caixa da SPE nunca pode ficar negativo, então calcula quanto o investidor **precisa aportar** em cada mês (a "Necessidade de Investimento", coluna BJ) e quanto pode ser **devolvido** (o "Retorno", coluna BM). Regra de chamada: aporta exatamente o que falta para o acumulado do fluxo não ficar negativo. **Regra de devolução:** devolve o excedente sustentável, **limitado ao menor saldo projetado dali até o fim**, para não devolver hoje o caixa de que o projeto precisa amanhã. Calcula chamado total, devolvido, pico, mês do pico, primeira chamada, primeira devolução, payback e TIR do cash-on-cash.
**Como casa com o passivo e os cotistas: não casa.** Não lê `cotistas`, `fund_redemptions` nem carteira. É cálculo sobre o fluxo do projeto. E os **1.008 "aportes" gravados** são essas mesmas colunas BJ e BM da planilha, cortadas na data-base do projeto — **o que o sistema chama de aportado e distribuído é capital modelado, não movimentação de caixa**.

### 1.8 Books (pergunta 8)

Um book é um **nome e uma lista de alocações** `[{empreendimento_id, stake_pct}]` num JSON (`imob_books.allocations`), **sem chave estrangeira**, definido pelo analista. `stake_pct` vai de 0 a 100 e é a fatia do projeto que o book compra.
**Consolidação (§15): soma fluxos mês a mês, nunca valores.** `consolidarProjecao` multiplica o fluxo de cada projeto pela fatia e passa pelo **mesmo `computeProjecao`** de um projeto só. Por isso o capital exigido do book é o pior ponto da curva somada, e **não a soma dos piores meses**: no Palme Book, **R$ 52,6 mi contra R$ 79,6 mi** (com financiamento). A obra do book (`consolidarCurvasObra`) soma a obra alocada **no calendário**; a linha do tempo (`linhaDoTempoProjeto`) põe os projetos na mesma escala, com **desligamento = última amortização**.
**Métricas:** VGV alocado, unidades alocadas, capital exigido, resultado, payback, TIR, horizonte, custo do financiamento, capital poupado; por projeto, antes e após financiamento; Excel com cinco abas.
**É a mesma coisa que o "portfólio" da plataforma nova? Não.** O book **não tem valor nem caixa**: é uma simulação de alocação sobre fluxos projetados de 100% do projeto, sem aporte realizado, sem NAV e sem data de vigência. Uma alocação não é uma posição.

### 1.9 Organograma (pergunta 9)

`imob_diagramas` + `_nos` + `_arestas` (§15): **prancha livre**. A caixa guarda rótulo, subtítulo, tipo (holding, SPE, fundo, investidor, incorporador, permutante, outro), **coordenadas `x` e `y`** (encaixadas na grade de 10) e largura; a ligação guarda percentual **opcional**, rótulo e estilo. **É só visual:** nada ali altera cadastro, métrica ou quadro societário. Única conta: `participacaoEfetiva` (soma dos produtos de percentual por todos os caminhos; caminho sem percentual é contado à parte; ciclo não trava). Única ponte com o cadastro: `semearDiagramaComProjetos` **copia** projetos e sócios, uma vez, a pedido.
**Dado manual que valha trazer: nenhum.** `imob_diagramas`, `_nos` e `_arestas` estão **vazias**. A trilha mostra que o organograma foi testado em 23/09/2026 ("Estrutura HDI (teste)", cópia de 30 caixas) e apagado. **A estrutura real está na planilha** (abas "Org. HDI", "Org. P&A", "Org. CINQDI22", "Org. TGH"), e é dela que sairia o dado.

### 1.10 Dashboard e as oito abas (pergunta 10)

**Dashboard** (`fetchImobDashboard`, `loadAll`): duas respostas no topo, **TIR agregada** (`pooledIrr` sobre aportes, distribuições e NAV) e **MOIC** (= TVPI = DPI + RVPI); depois a carteira (projetos, entregues, VGV, unidades, pico de capital, payback), "leitura da carteira" (frases geradas de números que já estão na tela), curva J (aportes e distribuições acumulados, NAV como último ponto), **caixa consolidado projetado**, **track record por projeto** (entregues primeiro) e **desempenho por safra** (safra = ano do 1º aporte, senão início, senão criação).

**Oito abas do empreendimento** (`pe-imob-empreendimento.tsx`):

| #   | Aba                     | Conteúdo                                                                                                                                     | De onde sai                                                                               |
| --- | ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| 1   | **Cadastro**            | identificação, VGV, custo, unidades, permuta, início, ticket médio, premissas de terreno/obra/vendas                                         | `empreendimentos`; `ticketMedio`; **bug das unidades (6, item 1)**                        |
| 2   | **Sócios**              | quadro societário (nome, tipo, %); soma                                                                                                      | `empreendimento_socios`; hoje só "HDI"                                                    |
| 3   | **Aportes & Exposição** | aportes e distribuições, caixa acumulado, "ainda a aportar", **controle de aportes**                                                         | `empreendimento_aportes`; `computeExposure`; `runCapitalControl`; `capitalAindaExigido`   |
| 4   | **Fluxo (planilha)**    | grade de 26 rubricas com colunas calculadas (vendas líquidas, receita, gastos, antes/após financiamento, acumulados, % do custo de obra)     | `empreendimento_fluxos`; `computeFluxoSerie`; avisa divergência de parcelas               |
| 5   | **Projeção de caixa**   | curva antes e após financiamento, resumo                                                                                                     | `empreendimento_projecoes`; `computeProjecao`                                             |
| 6   | **Obra & vendas**       | curva de obra, medição física, curvas por premissa, lançar realizado                                                                         | `curvaDeObra` sobre o fluxo; `empreendimento_realizados`; `runRealEstateProjection`       |
| 7   | **Rentabilidade**       | TIR projetada, TIR realizada, resultado, payback, capital exigido, ainda a aportar, aportado líquido, valor atual; fluxo de caixa do projeto | `computeEmpMetrics`; `projected_cf`                                                       |
| 8   | **Valuation / NAV**     | NAV atual, capital líquido, valorização, realizado; **ponte de NAV**; **DCF**; marcações                                                     | `buildNavBridge` (em `pe-imob-actions.ts`); `descontarFluxo`; `empreendimento_valuations` |

### 1.11 Permissões e aprovações (pergunta 11)

- **Editar** premissa, lançar obra e venda, aporte, marcação, book, esquema: **`manage_pe_imob`**, padrão **gestor e analista** (`usuarios-types.ts:206`); admin sempre tem. Operacional e compliance **não** têm. O banco **não tem exceção** por papel ou por usuário (`permissoes.json`), e tem **1 usuário** (admin).
- **Ler:** qualquer usuário autenticado.
- **Aprovação (segundo olho): não existe em nenhuma ação.** Quem edita a premissa, lança a marcação de NAV ou salva a grade o faz sozinho.
- **Auditoria:** todas as actions de escrita registram (`pe_imob_*`), **exceto `upsertRealizado` e `deleteRealizado`** (a medição de obra e vendas) e `saveDiagramaPosicoes` (de propósito: mover caixa afogaria a trilha). **Nenhuma guarda o valor anterior** — só o texto "Editou o empreendimento X" ou "Marcou NAV em 2026-09-23 (dcf)".

### 1.12 Valor do Equity × valor da carteira (pergunta 12)

| Fonte                                                                        |             Valor | Base                                                                                              |
| ---------------------------------------------------------------------------- | ----------------: | ------------------------------------------------------------------------------------------------- |
| Carteira: **HIGH DES IMO** (participação, FII HIGH SUB, memória, 23/09/2026) | R$ 155.045.006,90 | 95,76 milhões de quotas; vai de R$ 2,5 mi (07/11/2022) a R$ 112,6 mi (30/12/2025) e a R$ 155,0 mi |
| Carteira: mesma participação, XML (27/08/2026)                               | R$ 153.055.006,00 | 83,4 milhões de quotas                                                                            |
| Equity: soma das **26 marcações** (laudos, 01/12/2023)                       | R$ 233.711.477,00 | **100% do projeto**, não da fatia                                                                 |
| Equity: as mesmas marcações × % HDI                                          |  R$ 95.615.894,76 | participação look-through                                                                         |
| Equity: o **NAV que a tela usa** (26 marcações + 3 projetos pelo modelo)     | R$ 310.972.258,09 | 100% do projeto                                                                                   |
| Equity: NAV só dos 3 projetos sem marcação                                   |  R$ 77.260.781,09 | aportado líquido + resultado projetado                                                            |

**O valor da participação do Equity vem de cálculo próprio** (marcação digitada ou modelo), e **só a carteira vem do XML ou da memória**. **Há divergência hoje**, e os números acima mostram que ela não é de arredondamento: a carteira marca a HDI em R$ 155,0 mi e o Equity soma outras três coisas. **Qual é o oficial?** O sistema não diz. A carteira é o número do fundo, entra no PL e na cota. O do Equity alimenta MOIC, DPI e TIR agregada. Quem decide é o usuário (pergunta 2 da seção 9).

### 1.13 PDFs, relatórios e exportações (pergunta 13)

- **PDF do Equity acessível por rota: nenhum.** `lib/imovel-pdf.ts` (estudo de viabilidade) só é chamado pelo painel órfão. Não há lâmina nem relatório ao cotista do Equity.
- **Excel do book:** existe e está acessível (`abasDoBook` + `export-xlsx`): Resumo (nos dois cenários), Projetos, Fluxo mensal, Curva de obra e Linha do tempo.
- **Nada mais é exportável.** O dashboard, a ponte de NAV e o track record não têm exportação.

### 1.14 Produção × rascunho (pergunta 14)

**O sistema não permite dizer o que a equipe usa.** O banco tem um usuário, e toda a trilha do módulo (23 linhas, `auditoria.json`) é do dono: exclusão de 3 empreendimentos de teste (27/08), criação e edição de books (27/08 a 30/10), **uma edição do Uniq** (28/08), uma marcação de DCF criada e removida (23/09) e o organograma testado e apagado (23/09). Em produção de verdade, só existem **a carga da planilha, o Palme Book e o dashboard**. O que é "promessa": dívida, waterfall, controle de capital como regra de negócio, organograma, marcação por DCF e o recorte por sócio.

---

## 2. Funções puras e testes

Arquivos em `codigo/`; testes em `codigo/testes/`.

| Função                                                                                      | Arquivo                                  | Teste                                                                                                                     |
| ------------------------------------------------------------------------------------------- | ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `irrMonthly`, `annualize`, `pooledIrr`                                                      | `pe-imob-helpers.ts`                     | `pe-metrics`, `pe-projecao` (via TIR)                                                                                     |
| `computeExposure`, `realizedIrr`                                                            | `pe-imob-helpers.ts`                     | `pe-consolidado`, `pe-metrics`                                                                                            |
| `computeEmpMetrics`                                                                         | `pe-imob-helpers.ts`                     | `pe-consolidado`                                                                                                          |
| `computePortfolioMetrics` (TVPI, DPI, curva J, safra)                                       | `pe-imob-helpers.ts`                     | `pe-metrics`                                                                                                              |
| `computeFluxoSerie`, `fluxo*` (fórmulas da planilha)                                        | `pe-imob-helpers.ts`, `pe-imob-types.ts` | `pe-fluxo-grade`                                                                                                          |
| `curvaDeObra`, `consolidarCurvasObra`, `linhaDoTempoProjeto`                                | `pe-imob-helpers.ts`                     | `pe-curva-obra`                                                                                                           |
| `computeProjecao`, `consolidarProjecao`, `capitalAindaExigido`, `ticketMedio`, `mesesEntre` | `pe-imob-helpers.ts`                     | `pe-projecao`, `pe-consolidado`                                                                                           |
| `descontarFluxo`, `sensibilidadeDcf`                                                        | `pe-imob-helpers.ts`                     | `pe-dcf`                                                                                                                  |
| `insightsPortfolio`                                                                         | `pe-imob-helpers.ts`                     | `pe-consolidado`                                                                                                          |
| `runCapitalControl`                                                                         | `capital-control.ts`                     | `capital-control`                                                                                                         |
| `runWaterfall` (europeu e saldo corrigido)                                                  | `waterfall.ts`                           | `waterfall`                                                                                                               |
| `participacaoEfetiva`, `arranjarEmArvore`, `caminhoAresta`, `motivoParaNaoLigar`            | `pe-imob-diagrama.ts`                    | `pe-diagrama`                                                                                                             |
| `abasDoBook`                                                                                | `pe-imob-export.ts`                      | `pe-book-export`                                                                                                          |
| **`runRealEstateProjection`, `defaultAssumptions`**                                         | `imovel-engine.ts`                       | **sem teste antes; 17 em `equity-caracterizacao`**                                                                        |
| **`runDebtSchedule`**                                                                       | `imob-debt.ts`                           | **sem teste antes; 10 em `equity-caracterizacao`**                                                                        |
| **`buildNavBridge`**                                                                        | `pe-imob-actions.ts`                     | **sem teste** — mora em arquivo `"use server"` e não é exportável; **3 testes de transcrição**                            |
| `loadAll`, `simulateBook`, `fetchImobDashboard` (a orquestração)                            | `pe-imob-actions.ts`                     | **sem teste** (leem o banco). Reproduzidos linha a linha em `exportar-equity-plataforma.ts`, que gerou o `aceitacao.json` |

**O que os 30 testes novos travam** (os DEFEITO são o comportamento atual que **não** deve ser repetido):

- Motor de premissas, desenvolvimento: padrão do "Edifício Highpar"; horizonte (66 meses no padrão); a obra gasta o custo, S pesa mais no meio; recebido soma o VGV; custo de venda sobre venda e imposto sobre recebido; lucro = recebido − custo total; exposição = pior ponto; payback; TIR e VPL pela equivalência composta; à vista; **DEFEITO** premissa vazia estoura `RangeError`; **DEFEITO** as premissas reais são um molde único.
- Renda: NOI mensal com reajuste composto, valor de saída por cap, aquisição no mês 1, sem payback.
- Dívida: desligada = fluxo original; LTC e valor fixo; carência com capitalização; varredura; bullet; taxa na 1ª liberação; **conservação** (alavancado = original + liberações − juros − amortização − taxa); covenants; fórmula do DSCR.
- Ponte de NAV (transcrição): parte de NAV zero; marcação seguinte parte da anterior; **DEFEITO** aporte lançado na data da marcação anterior cai no período dela (comparação de texto).

---

## 3. Modelo de dados

### 3.1 Contagens e o que é dado manual

| Tabela                               |    Linhas | O que é                                                                                                                          |
| ------------------------------------ | --------: | -------------------------------------------------------------------------------------------------------------------------------- |
| `empreendimentos`                    |    **29** | todos importados da planilha em 27/08/2026 (`created_by` nulo); 27 com unidades; **0 com CNPJ**; 0 com `waterfall`; 0 com `debt` |
| `empreendimento_fluxos`              | **4.667** | rubricas mensais; 29 projetos; `source = "planilha"` em todas; 2016-01 a 2045-12                                                 |
| `empreendimento_projecoes`           | **4.666** | `antes_fin` e `apos_fin`; 44 meses sem `antes_fin`; **derivável das rubricas**                                                   |
| `empreendimento_aportes`             | **1.008** | 862 aportes (R$ 367.562.624,35) e 146 distribuições (R$ 179.715.615,44), 2016-01 a 2026-07; **modelo da planilha**               |
| `empreendimento_valuations`          |    **26** | todas `laudo`, de **01/12/2023**, "Valor Ativo RSM (100% do projeto)"; uma marcação DCF de teste (23/09) foi removida            |
| `empreendimento_socios`              |    **29** | uma linha "HDI" por projeto (`kind = fundo`); soma 1.056,04%; min 0,02%, máx 100%; 13 abaixo de 1%                               |
| `empreendimento_realizados`          |    **29** | um ponto por projeto (04/2025 a 07/2026); `obra_pct` em 29, `vendas_pct` em 27, `receita_acum` em 19, `custo_acum` em 0          |
| `imob_books`                         |     **2** | "Palme Book" (Santuá, Senda, Uniq, Jd da Luz, 100% cada) e "Novo book" (vazio, 30/10/2026)                                       |
| `imob_diagramas`, `_nos`, `_arestas` |     **0** | testados e apagados em 23/09/2026                                                                                                |
| `real_estate_projects`               |         1 | molde padrão salvo sem edição (órfã)                                                                                             |
| `audit_logs` (ação `pe_imob_*`)      |        23 | teste do dono                                                                                                                    |

**Dado de exemplo ou de teste:** `real_estate_projects` (molde); "Novo book"; os 3 empreendimentos de teste excluídos em 27/08 (TESTE FLUXO ×2 e SPE Highpar). **Dado manual a vir:** nenhum, **fora a planilha**: tudo que existe veio dela. Os 29 `empreendimento_realizados` e as 26 marcações vieram dela também.
**Exportar:** `npx tsx --env-file=.env scripts/exportar-equity-plataforma.ts <pasta>`.

### 3.2 Empreendimentos, SPEs e o elo com a carteira (pergunta 1)

**Os 29 são todos reais** (a planilha), mas **12 estão em estudo**. A SPE de cada um só existe como texto em `notes` ("SPE: RP013 Cons. Inc. Ltda"), **sem CNPJ**. A tabela de ligação com a holding, extraída das notas (`exportacao/estrutura.csv`):

| Empreendimento   | Cód.    | Sócia (holding) | SPE                               | Quadro direto                                                        |   % HDI |
| ---------------- | ------- | --------------- | --------------------------------- | -------------------------------------------------------------------- | ------: |
| Acacias          | 4.7     | CINQDI22        | Acacias                           | CINQDI22 100%                                                        |      99 |
| Alto da Gloria   | 8       | Bird            | Bird SPE 01                       | HDI 100%                                                             |     100 |
| Aparecida Centro | 4.6     | CINQDI22        | SPE 19 CINQDi Emp. Imob. Ltda     | CINQDI22 100%                                                        |    59,4 |
| Baldani          | 9.2     | Somos           | SPE Baldani                       | SOMOS 50%                                                            |      50 |
| BGreat           | 10.1.10 | TGH             | Tg Bambui 001 Emp. Imob. Spe Ltda | TGH 50%                                                              |    0,04 |
| Cidade Verde     | 4.5     | CINQDI22        | SPE Aparecida Leste Ltda          | CINQDI22 100%                                                        | 67,4784 |
| Duo              | 10.1.2  | TGH             | Spe Parque Amazônia Inc. Ltda     | SOMOS 10% · PARTINI 10% · PORTO BELO 10% · NOVA 20% · TGH 50%        |    0,04 |
| Horizonte        | 10.1.5  | TGH             | Spe Emocoes 05 Emp. Imob. Ltda    | GPL 20% · EMOÇÕES INCORP. 35% · M. PIMENTEL ENGENHARIA 20% · TGH 25% |    0,02 |
| Jardã            | 5.1.4   | Palme           | RP012 Cons. Inc. Ltda             | Palme 15% · TGARP&A 85%                                              |  6,0034 |
| Jd América 3     | 0.2     | HDI             | Real Estate SPE 01                | HDI 100%                                                             |     100 |
| Jd da Luz        | 6.4     | Palme           | RP016 Cons. Inc. Ltda             | Palme 2% · PALME BOOK 01 98%                                         |   87,04 |
| Jd Gramado       | 5.1.1   | Palme           | Jardim Gramado Emp. Imob. Ltda    | Palme 2% · TGARP&A 98%                                               |  0,8039 |
| Ladeira          | 9.1     | Somos           | SPE Ladeira                       | SOMOS 50%                                                            |      50 |
| Life             | 10.1.9  | TGH             | Spe Estrela Emp. Imob. Ltda       | IN INTELIG CONSTRUTIVA 0,3% · TGH 99,8%                              |  0,0798 |
| Linea            | 5.1.2   | Palme           | RP011 Cons. Inc. Ltda             | Palme 2% · TGARP&A 48% · GAMA DIAS 50%                               |  0,8019 |
| Liv Marista      | 10.1.8  | TGH             | Spe Marista R1141 Emp. Imob. Ltda | SOMOS 20% · PARTINI 6% · ENEC 30% · TGH 44%                          |  0,0352 |
| Natto            | 10.1.1  | TGH             | Spe T-28 Bueno Emp. Imob. Ltda    | SOMOS 15% · PARTINI 5% · EMISA 40% · TGH 40%                         |   0,032 |
| Nova Suíca       | 0.1     | HDI             | Nova Suíça SPE Ltda               | 4 E EMPREEND. E PART. LTDA 50%                                       |      50 |
| Orby             | 10.1.3  | TGH             | Spe R12-A Incorporacao Ltda       | SOMOS 15% · PARTINI 5% · PORTO BELO 20% · ATLÂNTICA 10% · TGH 50%    |    0,04 |
| RP015 - Santuá 2 | 6.6     | Palme           | RP015 Cons. Inc. Ltda             | Palme 100%                                                           |      40 |
| Santuá           | 6.3     | Palme           | RP013 Cons. Inc. Ltda             | Palme 2% · PALME BOOK 01 98%                                         |   87,04 |
| Senda            | 6.2     | Palme           | RP014 Cons. Inc. Ltda             | Palme 2% · PALME BOOK 01 98%                                         |   87,04 |
| SPE Retiro       | 4.2     | CINQDI22        | Retiro Goiânia Part. Soc. Ltda    | CINQDI22 100%                                                        | 61,3305 |
| Talk Marista     | 10.1.4  | TGH             | Spe Marista R146 Emp. Imob. Ltda  | SOMOS 20% · PARTINI 10% · GPL 25% · TGH 45%                          |   0,036 |
| Tempus           | 5.1.3   | Palme           | RP008 Cons. Inc. Ltda             | Palme 2% · TGARP&A 98%                                               |  0,8039 |
| Tordilhos        | 4.4     | CINQDI22        | SPE CINQ Goiania Tordilhos Ltda   | CINQDI22 100%                                                        |    59,4 |
| Uniq             | 4.1     | CINQDI22        | SPE Casas Faiçalville             | Palme 2% · CINQDI22 50% · PALME BOOK 01 48%                          |    49,5 |
| Wish Faber       | 10.1.6  | TGH             | Brasil Inc. 118 Spe Ltda          | TGH 50%                                                              |    0,04 |
| Wish Morumbi     | 10.1.7  | TGH             | Brasil Inc. 134 Spe Ltda          | TGH 50%                                                              |    0,04 |

**Elo com a carteira: não há chave e não há nome.** `cnpj` está vazio nos 29; nenhum nome de empreendimento é igual à descrição ou ao código de uma posição (`ponte-carteira.json`: 29 sem posição de mesmo nome). A carteira só enxerga o **topo da cadeia**: a participação **HIGH DES IMO** do FII HIGH SUB (R$ 155,0 mi), mais **AFAC HDI** (de R$ 123 mil a R$ 10 mi, 09/05/2024 a 24/03/2025) e **PALME BOOK 1 DESENVOLVIMENTO LTDA** (R$ 760 mil, 11/2022 a 07/2023), que estão no cadastro mestre como `participacao`, mesa `real_estate`, sem ligação com nenhum empreendimento.
**Brookfield Towers e Aldeia do Vale não são empreendimentos do Equity.** Para o sistema antigo, são **imóveis das carteiras** de dois fundos: Brookfield Towers é o prédio do FII BTowers (R$ 101,2 mi em 30/06/2026) e o lote 11 da Aldeia do Vale foi posição do FII HIGH SUB até 11/07/2024 (R$ 1,7 mi). Nenhum dos dois está entre os 29, nem na planilha de fluxos como aba de projeto (**não verifiquei** a aba "Estoque_Lotes_Original").

### 3.3 Estrutura de participação (pergunta 2)

- **Fundo → SPE → empreendimento é, na planilha, fundo → HDI → holding → SPE → empreendimento**, com três níveis de participação e um quarto, de terceiros, no quadro direto da SPE (Palme Book, TGARP&A, Somos, Partini…). **Holdings:** TGH 10 projetos, Palme 8, CINQDI22 6, HDI 2, Somos 2, Bird 1.
- **Onde fica o percentual:** `empreendimento_socios.participation_pct`, **uma linha "HDI" por projeto**, que é a participação **look-through** da HDI (coluna "%HDI efetivo" da planilha). O quadro direto da SPE está **só em texto** (`notes`). Há mais de um nível de holding, e o sistema **achata**: `holding_empreendimento_id` existe e nunca foi preenchido (0 de 29).
- **Varia no tempo? O sistema não sabe.** Há um valor só, sem data de vigência; reimportar o substitui. A planilha tem aba de aportes por investidor ("Aportes Fernando Corrigido", "Aportes Jamil Corrigido", "Investidores Book01") que **não é importada**, então diluição por aporte não é modelada.
- **Ruído conhecido:** 13 dos 29 têm % HDI abaixo de 1% (mín. 0,02%) porque a HDI detém fração pequena da holding (TGH). A "participação efetiva da gestora" foi retirada das métricas exatamente por isso (§15); o recorte por sócio ficou como promessa.

---

## 4. Fontes

| Fonte                                                               | Onde                                                                                                                                                       | Exemplo real                                                                                                                                                                          |
| ------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **"Fluxos de Caixa HDI - 02.2026.xlsx"** (113 abas, 29 MB)          | `Downloads\` (a versão mais nova); versões antigas em `OneDrive - HIGH PARTNERS LTDA\Arquivos de Chat do Microsoft Teams\` ("Fluxos de Caixa HDI - 03.25") | aba "Resumo": uma linha por projeto (VGV, custo, unidades, datas, status); aba por projeto ("6.3" = Santuá) com os meses nas linhas                                                   |
| aba **"Resumo"**                                                    | planilha                                                                                                                                                   | código, projeto, sócia, data-base (col. F), VGV (P), unidades (Q), % vendas (R), obra % (AA) — **valores em milhares**                                                                |
| aba **"(1) Cadastro de Viabilidades"**                              | planilha                                                                                                                                                   | SPE (D), **%HDI** (H) e cap table (colunas L a AF)                                                                                                                                    |
| abas **"6.3", "4.1"…**                                              | planilha                                                                                                                                                   | colunas por rubrica; **AR** = fluxo antes do financiamento, **AZ** = saldo mensal, **BJ** = necessidade de investimento, **BM** = retorno; linhas 512 e 513 são **totais**, não meses |
| aba **"Valuation"**                                                 | planilha                                                                                                                                                   | "Valor Ativo RSM" (100% do projeto, col. N); data do laudo no cabeçalho (T1)                                                                                                          |
| abas *_"Dividas", "DGA", "Tx Obra", "Tx Gestão", "IPCA", "Org. *"*_ | planilha                                                                                                                                                   | **não importadas**                                                                                                                                                                    |
| **Dado de obra, de vendas, de fluxo, de financiamento**             | tudo da planilha                                                                                                                                           | **não há digitação nem fonte do parceiro**: o analista pode editar a grade e lançar medição, mas o dado real veio da planilha                                                         |
| **Dado de carteira** (HIGH DES IMO)                                 | memória de cálculo do FII HIGH (pacote `memoria-calculo`)                                                                                                  | R$ 155.045.006,90 em 23/09/2026                                                                                                                                                       |

**Como entra:** `import-pe-imob` → `import-pe-fluxos` → `import-pe-projecao` → `import-pe-valuations`, **nesta ordem** (cada um casa o projeto **pelo nome em minúsculas**). Todos têm simulação por padrão e só gravam com `--aplicar`. **A planilha é a fonte:** a carga de fluxos apaga o fluxo e os aportes do projeto antes de recriar, e a de sócios recria a linha "HDI". Qualquer lançamento manual no mesmo projeto se perde. **A planilha parece ter 35 projetos e o sistema, 29**: os comentários do schema e do importador falam em "35 de 35", e o importador deixa de fora `Considerar? = Não`, salvo com `--todos`. **Não abri a planilha para contar.**

---

## 5. Números de aceitação

Referência: **24/11/2026**. Reproduzir: `exportar-equity-plataforma.ts` → `aceitacao.json`; no sistema, **Operação › Monitoramento › Real Estate Equity**. Números que dependem do dia estão marcados (†).

| #   | Caso                                                | Esperado                                                                                                                                                                                                                                                                                                                |
| --- | --------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Contagem                                            | 29 projetos; 4.667 meses de fluxo; 4.666 de projeção; 1.008 movimentos (862 aportes, 146 distribuições); 26 marcações; 29 medições; 2 books; 0 organogramas                                                                                                                                                             |
| 2   | Carteira (aba Dashboard)                            | VGV R$ 3.469.490.601,05; 6.238 unidades em 27 projetos; 11 entregues; custo total R$ 1.929.721.946,10                                                                                                                                                                                                                   |
| 3   | **TIR agregada** †                                  | **13,5%**                                                                                                                                                                                                                                                                                                               |
| 4   | **MOIC / TVPI** †                                   | **1,33x**; DPI **0,49x**; RVPI **0,85x**; aportado R$ 367.562.624,35; distribuído R$ 179.715.615,44; NAV R$ 310.972.258,09                                                                                                                                                                                              |
| 5   | **Caixa consolidado projetado** (com financiamento) | resultado R$ 1.088.021.507,20; **capital exigido R$ 261.260.744,57 em 09/2029**; payback **02/2032**; TIR **15,83%**; 358 meses (01/2016 a 12/2045)                                                                                                                                                                     |
| 6   | Consolidado sem financiamento                       | resultado R$ 1.218.356.436,11; capital exigido R$ 336.331.989,10 em 12/2025; payback 02/2031; TIR 14,53%. **Custo do financiamento R$ 130.334.928,91; poupou R$ 75.071.244,53**                                                                                                                                         |
| 7   | Leitura da carteira                                 | "De R$ 367,6 mi aportados, R$ 179,7 mi já voltaram — 48,9%"; "Os três maiores (Aparecida Centro, SPE Retiro, BGreat) concentram 30,9% do capital exigido"                                                                                                                                                               |
| 8   | **Palme Book** (4 projetos a 100%)                  | VGV alocado R$ 434.446.123,94; com financiamento: resultado **R$ 33.663.762,96**, capital exigido **R$ 52.634.322,92 em 03/2028**, TIR 15,51%, payback 11/2029; sem: resultado R$ 71.914.720,09, capital R$ 102.195.067,72 em 01/2029, TIR 16,85%. **Custo do financiamento R$ 38.250.957,13; poupou R$ 49.560.744,80** |
| 9   | **Consolidado ≠ soma dos projetos**                 | soma dos piores meses de cada projeto: **R$ 79.562.217,11** (com) e R$ 217.244.087,54 (sem), contra R$ 52,6 mi e R$ 102,2 mi                                                                                                                                                                                            |
| 10  | Obra do Palme Book                                  | R$ 246.517.042,73 alocados; janela 10/2021 a 10/2029; pico R$ 7.937.233,14 em 10/2026; **36,4% executado** †                                                                                                                                                                                                            |
| 11  | **Santuá**                                          | pela planilha: resultado **R$ 4.955.377,56** com financiamento, **R$ 10.683.234,68** sem; capital exigido R$ 26.076.972,00 (07/2027) e R$ 50.121.239,23; TIR 8,63% e 12,54%; payback 06/2029. **Pelo motor de premissas: R$ 15.262.718,63**, TIR 13,81%, capital R$ 39.313.518,22                                       |
| 12  | **DCF** de Santuá, 15% a.a., data-base 24/11/2026 † | VP R$ 18.432.517,62 sobre R$ 24.431.362,08 nominais, 73 meses (11/2026 a 11/2032). Sensibilidade: 13% R$ 19.099.251; 14% R$ 18.761.619; 16% R$ 18.111.647; 17% R$ 17.798.721. **Marcação gravada: R$ 3.350.000**                                                                                                        |
| 13  | **Controle de capital** de Santuá                   | chama R$ 26.076.972,00; devolve R$ 31.032.349,56; pico R$ 26.076.972,00 em 07/2027; primeira chamada 12/2021; primeira devolução 08/2027; payback 06/2029; TIR 8,3%                                                                                                                                                     |
| 14  | **Uniq**                                            | planilha: resultado R$ 5.194.921,75, capital R$ 7.614.985,22 (01/2026), TIR 18,51%, payback 11/2026; DCF R$ 3.650.947,62; marcação R$ 5.820.000                                                                                                                                                                         |
| 15  | **Santuá 2**                                        | planilha: resultado R$ 16.340.560,90, TIR 39,39%, capital R$ 16.842.252,78; sem marcação (NAV R$ 16.418.333,05 pelo modelo)                                                                                                                                                                                             |
| 16  | Realizado × plano em Santuá                         | medição lançada **31,28%** (07/2026); curva financeira **52,52%** (11/2026)                                                                                                                                                                                                                                             |
| 17  | NAV: três números                                   | carteira R$ 155.045.006,90; laudos × %HDI R$ 95.615.894,76; NAV da tela R$ 310.972.258,09 (laudos a 100% R$ 233.711.477 + 3 projetos R$ 77.260.781,09)                                                                                                                                                                  |
| 18  | Fluxo × projeção                                    | as rubricas reproduzem `antes_fin` e `apos_fin` em **4.666 de 4.666** meses, diferença máxima R$ 0,03                                                                                                                                                                                                                   |
| 19  | Safras †                                            | 2016: 2 projetos, TVPI 4,97x, TIR 34,6%; 2019: 6 projetos, 0,73x, −11,9%; 2021: 5, 0,71x, −18,5%; **2026: 1 projeto, capital chamado R$ 144.872,50, TVPI 30,4x, TIR 16.781,8%**                                                                                                                                         |
| 20  | Testes                                              | 158 passam (128 existentes + 30 do pacote)                                                                                                                                                                                                                                                                              |

Os resultados dos casos 11 a 15 estão detalhados em `aceitacao.json` (`casos`, `books`, `projetos`).

---

## 6. Armadilhas

1. **A aba Cadastro mostra "Unidades: 0" e salvar apaga `unidades`.** `toInput` (`pe-imob-empreendimento.tsx:38`) não carrega `unidades`; o campo exibe `model.unidades ?? 0`, e `updateEmpreendimento` grava `input.unidades ?? null`. Qualquer "Salvar" zera o número, e a migration 20260923d resgatou esse dado das observações. **Ainda não perdeu dado** — o último `updated_at` dos 29 é 28/08/2026, anterior à coluna —, mas é o mesmo defeito do `un_custo` no Real Estate Assets. Conclusão pela leitura do código; não reproduzi na tela.
2. **Editar a grade não muda número nenhum.** As rubricas e a projeção são a mesma informação em duas tabelas; as métricas leem a segunda, que só o importador grava. Salvar a grade ainda troca `source` de "planilha" para "manual".
3. **Reimportar apaga.** Fluxo e aportes de cada projeto são apagados e recriados; casamento **por nome em minúsculas**. Projeto renomeado vira projeto novo, e o antigo fica órfão com seus dados.
4. **O aportado e o distribuído não são caixa.** São colunas de modelo da planilha. DPI, TVPI, MOIC e curva J medem o modelo contra o modelo.
5. **O NAV mistura três coisas:** marcação de 01/12/2023 a 100% do projeto, modelo (aportado líquido + resultado projetado), e a data de hoje. Não é a participação do fundo. Para um projeto sem marcação (Acacias: resultado projetado R$ 188 mi), o "NAV pelo modelo" explode: a soma do modelo puro nos 29 é **R$ 1,28 bi**.
6. **A marcação mais recente vence, sem validade.** `navOverride` é a última marcação, seja de 2023 ou de ontem. Santuá: laudo R$ 3,35 mi contra DCF de R$ 18,4 mi hoje.
7. **`addValuation` faz upsert por (projeto, data):** corrigir uma marcação no mesmo dia **sobrescreve**, sem rastro do valor anterior.
8. **Safra com capital minúsculo gera TIR absurda.** Safra 2026: R$ 144.872,50 de capital e TIR de 16.781,8%. A trava de 100% ao mês protege contra 409.500%, não contra isto. TVPI de 30,4x idem.
9. **Projeto "entregue" com projeção no futuro:** dos 11 entregues, **6 têm payback projetado para depois de hoje** (BGreat 09/2029, Linea 04/2029, Natto 02/2029, Duo 11/2027, Tempus 06/2027, Life 12/2026) e **2 nunca voltam ao positivo** (Liv Marista e Wish Morumbi, de TIR −0,8% e −8,0%). O "track record" mistura realizado e projetado.
10. **Cinco implementações da TIR.** A de `pe-imob-helpers` é a robusta (varredura de faixa, teto, piso). As outras quatro (`imovel-engine`, `imob-debt`, `waterfall`, `capital-control`) bisseccionam entre −0,9999 e 1 e podem dar outro número ou `NaN`.
11. **Dívida e waterfall computados e descartados.** `loadAll` os roda para cada projeto em toda abertura do módulo (e `fetchEmpreendimento(id)` carrega **todos** os projetos para devolver um). É custo sem uso (não medi o tempo).
12. **O motor de premissas roda sobre um molde.** Resultado e capital muito diferentes da planilha: Santuá 2, R$ 29,2 mi de resultado pelo motor contra R$ 16,3 mi pela planilha; capital exigido R$ 42,8 mi contra R$ 16,8 mi. Qualquer tela que caia nele sem avisar mostra palpite.
13. **Valores da planilha estão em milhares.** Sem × 1.000 o portfólio entra mil vezes menor (conferido em 29 de 29).
14. **Linhas 512 e 513 de cada aba são totais.** Somar junto com os meses triplica tudo; só vale linha com data válida na coluna B.
15. **Linha-modelo de 2004** com um centésimo de centavo na coluna de retorno ancorava o fluxo 19 anos antes do primeiro aporte real; há corte de R$ 0,01.
16. **Distribuições projetadas até 2045** inflariam DPI e distribuído; só entra movimento até a data-base do projeto.
17. **A data-base é por projeto** (coluna F). Hoje as medições estão entre 04/2025 e 07/2026.
18. **Parcelas não somam o total:** `custo_obra` e `taxa_gestao` mandam; as parcelas só detalham. A grade avisa divergência, mas não recusa.
19. **O organograma já foi desfeito uma vez** (derivar do quadro societário e realimentá-lo mudava o cap table). Hoje não altera nada.
20. **Books sem chave estrangeira:** excluir um empreendimento deixa o id órfão dentro do book, e a simulação o ignora sem avisar.
21. **Permissão só de escrita, sem aprovação nem valor anterior na trilha.** Quem altera a premissa ou marca o NAV não deixa o que havia antes.
22. **`PE imobiliário` e `Real Estate Assets` não se falam**, e nada impede que a mesma unidade apareça nos dois no futuro.

---

## 7. O que NÃO trazer

| Não trazer                                                                                                        | Por quê                                          | O que substitui                                                                                      |
| ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| **O elo por nome em minúsculas** (importadores)                                                                   | frágil; renomear cria projeto novo               | identidade do lastro (CNPJ da SPE) e do cadastro mestre                                              |
| **`empreendimento_projecoes` como tabela**                                                                        | cópia derivável das rubricas (4.666 de 4.666)    | o motor lê o fluxo; a projeção é resultado de motor versionado                                       |
| **`source` ("planilha"/"manual") na linha**                                                                       | muda ao salvar a grade e não diz nada            | lote de importação com arquivo, hash, data e autor                                                   |
| **Aporte e distribuição como cadastro**                                                                           | são colunas de modelo da planilha                | transações reais do veículo; o que a planilha calcula vira projeção, **separada**                    |
| **Marcação de NAV por upsert**                                                                                    | sobrescreve; sem vigência nem validade           | fato bitemporal (vale desde / soubemos em), por método                                               |
| **NAV a 100% do projeto como "valor da posição"**                                                                 | não é a fatia do fundo                           | participação (HDI, holding) × valor do ativo, nível a nível                                          |
| **`holding_empreendimento_id`, `is_gestora`, sócio "HDI" único**                                                  | nunca usados                                     | cadeia de participação datada: fundo → HDI → holding → SPE                                           |
| **`notes` guardando SPE, sócia e quadro**                                                                         | dado estruturado escondido em texto              | campos do lastro (SPE, CNPJ, holding) e quadro societário                                            |
| **`waterfall` e `debt` em JSON na linha**                                                                         | nunca preenchidos; sem versão                    | configuração versionada **quando** houver contrato; trazer o motor do waterfall, **não** o de dívida |
| **`imob-debt` sobre o motor de premissas**                                                                        | a dívida real está nas rubricas de financiamento | eventos de liberação, amortização e despesa financeira, lidos do fluxo                               |
| **Cinco TIRs**                                                                                                    | divergem                                         | uma só, a de `pe-imob-helpers`                                                                       |
| **Premissas-molde nos 29 projetos**                                                                               | palpite com cara de dado                         | premissas por projeto só quando alguém as definir                                                    |
| **Cálculo recalculado a cada abertura sobre `loadAll`**                                                           | lê tudo para mostrar um                          | motores puros e versionados; a tela lê o resultado                                                   |
| **Dívida e waterfall calculados para descartar**                                                                  | custo sem uso                                    | calcular só quando há configuração                                                                   |
| **Realizado único por projeto** (`empreendimento_realizados`)                                                     | um ponto, sem histórico                          | medições datadas                                                                                     |
| **`lib/imovel-actions.ts`, `imovel-pdf.ts`, `imovel-panel.tsx`, `imovel-workspace.tsx` e `real_estate_projects`** | órfãos                                           | nada                                                                                                 |

---

## 8. Divergências conhecidas com a arquitetura

| Sua regra                                                                | O sistema anterior                                                                                   | Como tratar                                                                                                                                                            |
| ------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Empreendimento é lastro ligado à participação na SPE (ativo da carteira) | **sem ligação**: 0 de 29 casam com posição; a carteira só vê a HDI no topo                           | modelar a cadeia **fundo → HDI (HIGH DES IMO) → holding → SPE → empreendimento**; usar `estrutura.csv` como carga inicial e os dados da carteira como gabarito do topo |
| Brookfield Towers e Aldeia do Vale são imóveis vindos da carteira        | para o Equity, **não são empreendimentos**                                                           | tratá-los como imóveis (lado Real Estate Assets); só o Equity cadastra incorporações                                                                                   |
| Verdade nasce de transações e eventos                                    | aportes e distribuições são colunas **de modelo**                                                    | separar **projeção** (planilha) de **realizado** (extrato do veículo); sem extrato real, o realizado fica vazio e dizendo                                              |
| Tudo bitemporal                                                          | `projection`, marcação e participação sobrescrevem; reimportar apaga                                 | cada importação é uma versão do conjunto; participação e marcação com vigência                                                                                         |
| Toda conta é motor puro e versionado                                     | os helpers são puros e testados, mas a orquestração (`loadAll`, `simulateBook`) não, e há cinco TIRs | trazer `pe-imob-helpers` e o waterfall; unificar a TIR                                                                                                                 |
| Métrica com definição única                                              | TIR da carteira ≠ TIR do projeto ≠ TIR do controle de capital; "NAV" tem três bases                  | catálogo com **uma** definição por métrica (TIR do fluxo, MOIC, capital exigido, payback, NAV) e a base explícita (100% × fatia)                                       |
| O book é um portfólio                                                    | o book é uma **simulação de alocação** sobre fluxos de 100%                                          | trazer o book como **cenário de alocação**, não como posição                                                                                                           |
| Organograma é prancha livre                                              | idêntico: já é livre, e está vazio                                                                   | trazer a **mecânica** (`pe-imob-diagrama`) e carregar a estrutura da planilha                                                                                          |
| Nada se apaga                                                            | `deleteEmpreendimento` apaga em cascata                                                              | estorno e fim de vigência                                                                                                                                              |
| Documento em armazenamento de objetos                                    | o módulo **não guarda documento**                                                                    | fora do escopo                                                                                                                                                         |
| 14 perguntas por tema                                                    | o sistema responde parte                                                                             | ver seção 9                                                                                                                                                            |

---

## 9. Perguntas em aberto

1. **Brookfield Towers e Aldeia do Vale entram no Equity?** No sistema antigo não entram. Se entrarem, precisam de cadastro, fluxo e projeção que hoje não existem.
2. **Qual é o valor oficial da participação?** Hoje: R$ 155,0 mi (carteira, HIGH DES IMO), R$ 95,6 mi (laudos × %HDI) e R$ 311,0 mi (tela). Quem manda, e com que método e periodicidade?
3. **Os "aportes" e "distribuições" são capital real ou modelo?** Existe extrato de caixa do veículo? Se sim, onde, e quem o mantém?
4. **Quem fez os laudos de 01/12/2023** ("Valor Ativo RSM") e existe laudo mais novo? A marcação a 100% do projeto é a base que o time quer?
5. **A estrutura fundo → HDI → holding → SPE** deve entrar com percentual em cada nível e **data de vigência**? As abas "Org. HDI", "Org. P&A", "Org. CINQDI22", "Org. TGH" e "Investidores Book01" da planilha são a fonte?
6. **CNPJ das 29 SPEs:** de onde vem? Hoje só há o nome.
7. **Waterfall:** existem contratos com retorno preferencial, catch-up e promote por SPE (ou por holding)? Hoje há o motor e nenhum dado. A dívida real (aba "Dividas") entra?
8. **Planilha (35 projetos, pelos comentários do código) × sistema (29):** quais ficaram de fora, e por quê (`Considerar? = Não`)?
9. **Versão da planilha:** a de 02/2026 (Downloads) é a oficial? Quem a mantém e com que periodicidade? Hoje o sistema não guarda versão nenhuma.
10. **Projetos "entregues" com projeção futura** (BGreat, Linea…): o track record deve mostrar o **realizado**? Existe resultado realizado de projeto entregue?
11. **TIR e MOIC "agregados":** continuam sendo o resultado principal, mesmo calculados sobre capital modelado?
12. **Premissas por projeto:** existe premissa real (comissão, entrada, parcelas, curva) ou o molde é o que há?
13. **Aprovação:** quem aprova uma marcação de NAV, uma mudança de premissa, a entrada de um projeto num book? Hoje ninguém.
14. **Medição física:** quem mede, com que periodicidade, e deve ser comparada à curva financeira? Hoje há 1 ponto por projeto.
15. **Os dois defeitos** (a aba Cadastro que zera `unidades` ao salvar, e o `un_custo` do Real Estate Assets): quer que eu corrija os dois no sistema anterior enquanto ele segue em produção?

---

## Implantação, etapa 1: a cadeia de participação e os empreendimentos no cadastro (24/11/2026)

**Decisões do usuário:** um cadastro por empreendimento (a SPE fica na ficha, não é cadastro à parte); o quadro societário é um fato com vigência; migration criada e aplicada. Registrado no adendo de 24/11/2026 do ADR 0005.

**O que entrou**

| O quê                                                                                                                                                                                              | Onde                                                                              | Como                                                                             |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Tabela `instrument_ownerships` (quadro societário bitemporal, lista de sócios em JSON, fonte e motivo)                                                                                             | migration `20261124130838_instrument_ownerships`                                  | uma tabela nova, sem mexer em nenhuma existente                                  |
| Regras do quadro (sócio com instrumento ou nome, sem repetido nem de si mesmo, 0 a 100%, soma até 100%, sem ciclo), participação efetiva por todos os caminhos e árvore do que o instrumento detém | `registration/instruments/utils/ownership.ts`                                     | puro, 24 testes; o caminho sem percentual é contado à parte, nunca vira zero     |
| `GET` e `PUT /registration/instruments/:id/ownership`                                                                                                                                              | `instrumentOwnershipService`, rotas do cadastro (`editar_cadastro` para escrever) | a lista substitui a que valia; a anterior fica no histórico                      |
| Ficha da participação societária (natureza, SPE, CNPJ da SPE, cidade, UF, participação efetiva informada)                                                                                          | `utils/profileFields.ts`                                                          | só o cadastral: VGV, custo, fluxo, status e valor não entram                     |
| Aba Participação (quadro, o que detém, histórico, edição)                                                                                                                                          | `InstrumentOwnershipSection` na ficha do instrumento                              | aparece só para participação societária                                          |
| Carga dos 29 empreendimentos e das 5 holdings, com ficha e quadro direto                                                                                                                           | `npm run registration:load-legacy-equity -- <exportacao> [--aplicar]`             | `utils/equityStructureLoad.ts` (puro, 15 testes); simula por padrão; idempotente |

**Resultado no banco local:** 34 cadastros criados (29 empreendimentos e Bird, CINQDI22, Palme, Somos, TGH), 34 fichas e 33 quadros; segunda carga, 0 novos e 67 já iguais. A HDI é o cadastro "HIGH DESENVOLVIMENTO IMOBILIÁRIO LTDA" (a participação do FII HIGH SUB): detém as cinco holdings, sem percentual.

**Pendências que a carga deixou, com dono (o usuário):**

1. **Life** não entrou: a planilha traz "IN INTELIG CONSTRUTIVA 0,3% · TGH 99,8%", que soma 100,1%. Corrigir o quadro na tela da Life.
2. **A fatia da HDI em cada holding** (e a de "HDI" como sócia direta) não existe nos dados. O vínculo está sem percentual, e a participação efetiva aparece "incompleta". As abas "Org. HDI", "Org. P&A", "Org. CINQDI22" e "Org. TGH" da planilha são a fonte provável (pergunta 5 da seção 9).
3. **"PALME BOOK 01"** ficou como nome de fora; o cadastro "PALME BOOK 1 DESENVOLVIMENTO LTDA" é parecido, mas o nome não identifica: confirmar e vincular na tela.
4. **Sócios de fora** (SOMOS no quadro direto é a holding Somos; PARTINI, TGARP&A, ENEC, GPL e outros ficam só com o nome) podem virar cadastro se a gestora os acompanhar.
5. **CNPJ das 29 SPEs** não existe (pergunta 6): a ficha tem o campo vazio.
6. A pendência "Sem identificador" aparece nos novos cadastros porque o código da planilha é rótulo de fonte, não código de mercado. É a regra do cadastro de instrumentos, que vale para qualquer participação sem ISIN.

**O que fica para as próximas etapas:** os motores (uma TIR só, projeção, consolidação, curva de obra, DCF, controle de capital e waterfall) com os 128 testes portados; a ingestão da planilha de fluxos (arquivo bruto com hash, sem apagar a importação anterior); e as telas de dashboard, empreendimentos, books e organograma.

---

## Implantação, etapa 2: os motores de cálculo (24/11/2026)

**O que entrou** (`backend/src/modules/investment/real-estate-equity/`, só funções puras, sem rota e sem banco; versão `1.0.0` por arquivo):

| Motor                                                                                               | Arquivo                                             | Testes                                                                                |
| --------------------------------------------------------------------------------------------------- | --------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Uma TIR só (varredura da faixa, bisseção, vetor denso, teto de reporte)                             | `utils/irr.ts`                                      | coberta pelos testes dos demais motores (meses pulados, várias trocas de sinal, teto) |
| Fórmulas das rubricas (receita, gastos, antes e após financiamento) e projeção derivada             | `utils/cashFlow.ts`                                 | 12                                                                                    |
| Curva de caixa, capital exigido, payback, consolidação do book, capital ainda exigido, ticket médio | `utils/projection.ts`                               | 22                                                                                    |
| Curva de obra, marcos, consolidado do book, linha do tempo e financiamento                          | `utils/constructionCurve.ts`                        | 19                                                                                    |
| DCF e sensibilidade                                                                                 | `utils/dcf.ts`                                      | 8                                                                                     |
| Exposição de caixa e métricas do projeto                                                            | `utils/exposure.ts`                                 | 11                                                                                    |
| MOIC, DPI, RVPI, TIR agregada, curva J e safras                                                     | `utils/portfolioMetrics.ts`                         | 12                                                                                    |
| Controle de capital                                                                                 | `utils/capitalControl.ts`                           | 12                                                                                    |
| Waterfall (europeu e saldo corrigido)                                                               | `utils/waterfall.ts`                                | 15                                                                                    |
| **Aceitação** com os dados reais (Santuá, Uniq, Santuá 2, Palme Book, DCF, rubricas × projeção)     | `tests/unit/acceptance.test.ts` + `tests/fixtures/` | 16                                                                                    |

Nove métricas novas no catálogo (`shared/domain/metrics.ts`): resultado projetado, capital exigido, TIR do projeto, payback, valor presente (DCF), evolução da obra, MOIC (TVPI), DPI e TIR agregada, todas com selo "estimado".

**Resultado:** os 16 números de aceitação do pacote fecham ao centavo, e as TIRs dentro do arredondamento do pacote, **com a TIR única** (Santuá 8,63%, Uniq 18,51%, Santuá 2 39,39%, Palme Book 15,51%, controle de capital de Santuá 8,3%). O consolidado do Palme Book dá R$ 52,6 mi de capital, e a soma dos piores meses, R$ 79,6 mi.

**Divergências em relação ao sistema anterior (decisões)**

1. **Nulo, nunca zero.** TIR sem troca de sinal, sem fluxo ou fora de escala é `null`, não 0; razão sobre capital zero (DPI, TVPI) também. Zero seria um valor de verdade.
2. **Teto de reporte da TIR: 1.000% a.a.** O sistema anterior mostrava 16.781,8% na safra de 2026 (R$ 144.872,50 de capital chamado): o teto de 100% ao mês protege contra 409.500%, não contra isto. O teto é o valor da constante `IRR_REPORT_CEILING` (armadilha 8). O múltiplo (TVPI) segue visível: é conta, não TIR. **Isto muda o caso 19 do pacote** (a TIR da safra 2026 deixa de aparecer): decisão confirmada pelo usuário em 24/11/2026.
3. **Uma só TIR.** As quatro implementações ingênuas (premissas, dívida, waterfall, controle de capital) sumiram (armadilha 10).
4. **Sem relógio.** `realizedIrr`, `curvaDeObra`, `capitalAindaExigido` e o portfólio recebem a data de referência por parâmetro.
5. **Sem motor de premissas.** `imovel-engine` não veio: roda sobre um molde único e dava respostas muito diferentes da planilha (Santuá: R$ 15,3 mi contra R$ 10,7 mi antes do financiamento). Sem projeção, `projectMetrics` devolve tudo nulo e `source: 'none'`. Os 17 testes de caracterização dele não foram portados. Se o Equity passar a avaliar empreendimento novo sem planilha, ele volta por um pacote próprio, com premissas por projeto.
6. **Sem o motor de dívida** (`imob-debt`): a dívida real está nas rubricas de liberação, amortização e despesas financeiras do fluxo, e é lida de lá (`projectTimeline`). Os 10 testes de caracterização dele também ficaram de fora.
7. **Aportes e distribuições seguem sendo capital modelado.** As funções servem a qualquer movimento; o que decide se é caixa é a origem do dado, e isso é da etapa 3 (a decisão pendente da seção 9, item 3).
8. **O waterfall e o controle de capital entram como regra testada, sem dado.** Nenhum dos 29 projetos tem contrato configurado.
9. **Insights em texto** (`insightsPortfolio`) e a **ponte de NAV** (`buildNavBridge`, em arquivo `"use server"`) ficam para o dashboard (etapa 4), porque são apresentação e orquestração.
10. **Nomes em inglês** no código (`beforeFinancing`, `peakExposure`, `breakevenMonth`); o contrato externo, em português `snake_case`, será convertido no controller.
11. **Conjunto-ouro corrigido.** A linha "Santuá, lucro" trazia os dois números trocados (R$ 15,3 mi como se fosse a planilha); a planilha dá R$ 4.955.377,56 depois do financiamento e R$ 10.683.234,68 antes, e R$ 15,3 mi é o motor de premissas.

**O que a aceitação ainda não cobre** (precisa dos fluxos por rubrica dos quatro projetos do Palme Book, que só entram na etapa 3): a obra do book (R$ 246.517.042,73 alocados, pico de R$ 7.937.233,14 em 10/2026) e os 36,4% executados; e os números do dashboard (TIR agregada de 13,5%, MOIC de 1,33x, capital consolidado de R$ 261,3 mi), que dependem dos aportes e das marcações importados.

---

## Implantação, etapa 3: a ingestão dos dados do Equity (24/11/2026)

**Decisões do usuário:** o valor da participação mostra os dois números lado a lado, cada um com o selo da origem (a carteira é o que entra no PL e na cota; o do Equity alimenta MOIC e TIR); os aportes e as distribuições entram como **capital modelado** (projeção), com o realizado vazio até haver extrato real do veículo; migration criada e aplicada.

**O que entrou**

| O quê                                                                                                                                                                                           | Onde                                                                      | Como                                                                                                      |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Seis tabelas `equity_*` (lote de importação, fluxo por rubrica, aportes e distribuições, marcações, medições, dados do projeto), só de acréscimo, com "soubemos em" (`known_from` e `known_to`) | migration `20261124134912_equity_data_ingestion`                          | o tempo de validade é a própria data da linha; reimportar fecha o conhecimento do que mudou e abre o novo |
| Planejador puro da importação, com as regras de dado como validações                                                                                                                            | `utils/legacyImport.ts`                                                   | 26 testes                                                                                                 |
| Leitura da pasta `exportacao/` do pacote, validada com Zod                                                                                                                                      | `utils/legacyExportReader.ts`                                             | usada pela carga e pelos testes                                                                           |
| Importação: bruto pelo hash, casamento pelo código da planilha, lote numa transação, diferença por projeto e tabela                                                                             | `services/equityImportService.ts`, `repositories/equityDataRepository.ts` | reimportar os mesmos arquivos não faz nada                                                                |
| Carga e conferência                                                                                                                                                                             | `npm run investment:load-legacy-equity-data -- <exportacao> [--aplicar]`  | simula por padrão                                                                                         |
| Dashboard puro (TIR agregada, MOIC, carteira, consolidado, track record, safras)                                                                                                                | `utils/dashboard.ts`, `services/equityReadService.ts`                     | 15 testes de aceitação sobre os 29 projetos reais                                                         |
| Leitura do que o banco sabe                                                                                                                                                                     | `npm run investment:show-equity-dashboard -- <data>`                      | só leitura                                                                                                |

**Regras de dado que viraram validação da ingestão** (cada uma com teste e o arquivo que a provocou):

- só mês `AAAA-MM` entra (as linhas 512 e 513 da aba são totais);
- a linha-modelo de 2004, com um centésimo de centavo, é descartada (16 projetos);
- mês repetido é pendência, e não soma;
- movimento depois da data do arquivo é projeção, não movimento (as distribuições projetadas até 2045);
- o capital entra como `modelado_planilha`;
- a marcação é a 100% do projeto, e uma marcação repetida não sobrescreve;
- ticket médio abaixo de R$ 1.000 por unidade acusa o VGV em milhares;
- as rubricas têm de reproduzir a projeção da planilha (diferença acima de R$ 0,05 é pendência).

**Resultado no banco local:** 29 projetos, 4.651 meses de fluxo, 1.008 movimentos modelados, 26 marcações, 29 medições e 29 fichas de dados do projeto. A conferência: as rubricas reproduzem a projeção da planilha nos 29 projetos, com diferença máxima de R$ 0,03. O que o banco devolve bate com o pacote: **TIR agregada 13,50%, MOIC 1,33x, DPI 0,49x, RVPI 0,85x, capital consolidado de R$ 261.260.744,53 em 09/2029, payback 02/2032, TIR 15,83%**, e as nove safras. A safra de 2026 deixa de mostrar 16.781,8% (decisão sobre o teto da TIR).

**Reimportar é bitemporal, e foi provado ao vivo:** mudar um aporte no arquivo fechou o conhecimento só das 22 linhas de movimento de Santuá e abriu as novas; voltar ao arquivo original fez o inverso; nada foi apagado (1.052 linhas de movimento, 1.008 abertas), e os mesmos arquivos de novo não fizeram nada. Só o último lote conta para dizer "já importado".

**Divergências (decisões)**

1. **A projeção não é gravada.** As rubricas são a fonte e a projeção deriva delas (4.666 de 4.666 meses, diferença máxima de R$ 0,03). Por isso os totais derivados diferem da coluna da planilha em alguns reais em bilhões (a planilha arredonda cada coluna ao centavo, e a diferença se acumula): o resultado consolidado dá R$ 1.088.021.511,80 contra R$ 1.088.021.507,20 do pacote. Aportado, distribuído, VGV e unidades batem ao centavo.
2. **16 linhas a menos no fluxo** (4.651 contra 4.667): é a linha-modelo de 2004 de cada projeto, que o sistema anterior guardava e cortava na conta.
3. **Mês em branco fica**, mas não conta como movimento no consolidado (o horizonte segue 358 meses, de 01/2016 a 12/2045).
4. **A fase do projeto** (`estudo`, `lancamento`, `obras`, `entregue`) é dado da planilha, com a data da carga, e não vira campo digitado nem estado derivado. O track record usa "entregue" como o sistema anterior; os seis entregues com payback projetado no futuro continuam sendo a pendência 10 da seção 9.
5. **Lido da exportação, não da planilha.** A carga lê os CSV e JSON que o sistema anterior gerou (`fluxos.csv`, `projecoes.csv`, `aportes.csv`, `valuations.json`, `realizados.json`, `empreendimentos.json`). Ler o `.xlsx` de 113 abas direto é uma etapa à parte e precisa do arquivo ("Fluxos de Caixa HDI - 02.2026.xlsx"): o pacote descreve as colunas (AR, AZ, BJ, BM, as linhas 512 e 513), mas não dá para testar o leitor sem ele.
6. **Fora desta etapa:** books (alocações sobre fluxos de 100%, entram com a tela), organograma, as abas "Dividas", "DGA", "Tx Obra", "Tx Gestão", "IPCA" e "Investidores Book01" da planilha, e a ponte de NAV.

**Pendências para o usuário:** a planilha `.xlsx` mais nova (qual é a oficial e quem a mantém: pergunta 9 da seção 9) e a decisão de qual valor da participação é o oficial na tela (a carteira entra no PL e na cota; o do Equity, no MOIC e na TIR agregada).

---

## Implantação, etapa 4: as telas do Real Estate Equity (24/11/2026)

**Decisões do usuário:** o organograma é **desenhado a partir do cadastro** (o quadro societário com vigência), não uma prancha livre; os **books ficam salvos no banco com vigência**; migration criada e aplicada.

**O que entrou**

| O quê                                                                                                                                                                                                                                                                                          | Onde                                                                                   | Como                                                                                                             |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Dashboard (página inicial): MOIC, DPI, RVPI e TIR agregada, **dois números para a mesma posição** (carteira do administrador e NAV do Equity, cada um com a origem), caixa consolidado, safras e track record                                                                                  | `/operacao/real-estate-equity`                                                         | `GET /investment/real-estate-equity/dashboard`                                                                   |
| Lista de empreendimentos, com filtro por fase                                                                                                                                                                                                                                                  | `/operacao/real-estate-equity/empreendimentos`                                         | o nome abre a página do empreendimento                                                                           |
| Página do empreendimento: Panorama, Carteira (quadro societário), Análise (obra, marcos, medições, financiamento, projeção nos dois cenários, fluxo por rubrica), Resultados (rentabilidade, capital modelado, controle de capital, marcações, ponte do NAV, DCF com taxa editável) e Cadastro | `.../empreendimentos/:id/:aba`                                                         | `GET .../projects/:id`; a aba sem conteúdo não aparece                                                           |
| Books: lista, book aberto (`?book=`), cenário sem e com financiamento, obra e linha do tempo, editor                                                                                                                                                                                           | `.../books`                                                                            | tabelas `equity_books` e `equity_book_versions` (migration `20261124141119`); `gerir_books_equity` para escrever |
| Organograma: a cadeia HDI, holdings e empreendimentos, com a participação direta e a efetiva de cada degrau                                                                                                                                                                                    | `.../organograma`                                                                      | `GET .../organogram`, de `shared/domain/ownership`                                                               |
| Motores novos: simulação do book, página do empreendimento (inclui a ponte do NAV) e organograma                                                                                                                                                                                               | `utils/book.ts`, `utils/projectDetail.ts`, `utils/organogram.ts`, `utils/bookRules.ts` | 33 testes, mais a aceitação do Palme Book                                                                        |

**Aceitação do Palme Book (caso 10 fechou agora, com o fluxo de todos os projetos):** obra de R$ 246.517.042,73 alocados, janela 10/2021 a 10/2029, pico de R$ 7.937.233,14 em 10/2026 e 36,43% executado; capital exigido de R$ 52.634.322,92, resultado de R$ 33.663.762,96 e TIR de 15,51% com financiamento; linha do tempo de Santuá (obra 07/2023 a 06/2028, financiamento desde 08/2026, desligamento em 05/2028). O consolidado do book também bate item a item (Santuá, Senda, Uniq e Jd da Luz). A carga do Palme Book é `npm run investment:load-legacy-equity-books`.

**Divergências (decisões)**

1. **Organograma sem prancha livre.** A mecânica de desenho de `pe-imob-diagrama` (coordenadas, arrastar e soltar, linhas livres) não veio: a estrutura real agora mora no quadro societário do Cadastro, e desenhá-la à mão duplicaria o dado. O sistema anterior já tinha desfeito uma vez a ligação entre desenho e quadro (armadilha 19).
2. **Book é cenário, não portfólio.** O mapa previa o book como portfólio de Operação; o pacote mostrou que ele não tem valor, caixa nem aporte. Fica no Equity, bitemporal, sem exclusão (o sistema anterior apagava e deixava o id órfão dentro do book); alocar empreendimento sem fluxo é recusado, e não ignorado em silêncio.
3. **Sem mesa de Real Estate (ajuste de 24/11/2026).** As telas nasceram como a mesa de Real Estate em `/operacao/mesas/real-estate`. A pedido do usuário, viraram a página **Real Estate Equity** em `/operacao/real-estate-equity`, ao lado de Imóveis no grupo Monitoramento, com as visões Empreendimentos, Books e Organograma; a Visão das Mesas e as demais páginas de mesa (rascunhos) saíram do mapa, e com elas as abas Carteira e Risco da mesa. A mesa segue como dado (taxonomia e escopo). Os imóveis (estoque e comercial) ficam em Imóveis.
4. **Zero em VGV, custo ou unidades é ausência** (SPE Retiro e Nova Suíça sem VGV): a ingestão grava nulo e a tela mostra "—". Mudou a versão do planejador (`1.1.0`), que agora faz parte da identidade do lote: a mesma planilha reimportada com regra nova é uma mudança (fechou o conhecimento só das 2 fichas afetadas).
5. **`ownership.ts` subiu para `shared/domain/`**, porque o Cadastro (quadro societário) e o Equity (organograma e participação efetiva) usam as mesmas regras.
6. **A "TIR realizada" do empreendimento** compara os aportes modelados com o NAV a 100% do projeto e pode dar um número alarmante (Santuá: −91%). Ela aparece com a etiqueta "capital modelado" e a descrição do que mede; se o usuário preferir, sai da tela até haver extrato real.

**Ainda não feito:** as abas Risco e Governança do empreendimento (sem conteúdo); a comparação do book com a posição real; ler a planilha `.xlsx` direto; os dois valores da participação reconciliados (hoje lado a lado, sem reconciliação, por decisão).

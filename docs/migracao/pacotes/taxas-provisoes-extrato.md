# Pacote de migração: Comparação D-1, taxas, provisões e histórico de movimentações

Resposta ao pedido de base "Comparação D+1, Taxas, Provisões e Histórico de
Movimentações".

- **Commit lido:** `71a611b` (`main`), mais a árvore de trabalho com mudanças
  não commitadas (extrato, taxas e a página do fundo estão nela).
- **Data da leitura e dos números:** 23/11/2026, no banco de produção, só com
  leitura. Nada foi gravado. A base cresceu desde os pacotes anteriores: há XML
  do DAMA até 03/11/2026, 502 carteiras de XML, 6.416 provisões e 5.307
  movimentações detectadas.

## Resumo honesto

**Os quatro temas existem, mas nenhum tem tela própria**, e três já foram em
parte nos pacotes anteriores. Este pacote **não repete** o que lá está: leva só o
que o seu pedido pergunta e eles não respondem. O código dos quatro temas vai
completo aqui, para o pacote ficar autocontido.

| Tema                       | Onde está de fato                                                                                                                                                | O que já tinha vindo                                                                       | O que é novo aqui                                                                                 |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------- |
| Comparação                 | Carteira › Posição do dia › aba **"Comparação D-1"** (`snapshot-view.tsx` → `fetchComparacaoCarteira` → `compararCarteiras`)                                     | `reconciliacao` (código, 8 testes, 39 pares do DAMA)                                       | A resposta sobre nome, chave, categorias, tolerância e o que **não** compara; números de 4 fundos |
| Taxas                      | Carteira › Posição do dia › aba **"Taxas"** (`fetchTaxasDoMes` → `calcularTaxasDoMes`) e Resultados › Gerencial › **Previsão de taxas** (`fetchFundFeeForecast`) | `livro-piloto-dama` e `reconciliacao` (`taxas-fundo`, 8 testes); `pagina-fundo` (previsão) | **A conferência taxa × provisão do XML**, que mostra que o cadastro está errado em 2 de 3 fundos  |
| Provisões                  | Aba "Provisões" da carteira; `portfolio_provisions`; **não existe tabela de códigos nem agregação por categoria**                                                | `reconciliacao` (provisão baixada), `ingestao-xml` (parser)                                | O comportamento de cada código **por administrador**, e o que o bloco `despesas` do XML traz      |
| Histórico de movimentações | Carteira › **Histórico de movimentações** (`fund-extrato.tsx` → `fetchExtrato` → `montarExtrato`)                                                                | `reconciliacao` (helpers e 10 testes, mas **sem a action**)                                | A action, o resumo de quatro fundos e a classificação fato × dedução                              |

**O nome certo é "Comparação D-1".** Compara a carteira escolhida com a **anterior
que existe** da mesma classe (não com a seguinte e não com D-1 do calendário).
D+1 não existe no sistema.

**Cinco achados novos:**

1. **O cadastro de taxas está errado no Xeque-Mate.** A provisão 34 do BTG implica
   **0,995% a.a. em 15 meses seguidos** (jul/2025 a set/2026) e o XML declara
   `perctaxaadm = 1`. O cadastro diz administração 0,20%, gestão 1,80% e
   custódia 0,05%. O Big Numbers usa 1,80%, então, se a gestão for de fato ~1,0%, a receita de
   gestão estimada dele está **cerca de R$ 94 mil/ano acima** (R$ 11,77 mi ×
   (1,80% − 0,995%)).
2. **O DAMA fica 5% a 9% acima do apropriado.** Provisão 34 de R$ 33.609,20 em
   25/08/2026 contra R$ 31.981,79 apropriados pelo cadastro (adm 0,20% + gestão
   1,00%); taxa implícita de 1,26% a 1,30%, contra 1,20%.
3. **O HGI ATIV fecha ao centavo.** A gestão de 1,00% apropriada até 26/06/2026 é
   **R$ 38.407,00**, igual à provisão **código 8** do administrador (Vórtx).
4. **O significado do código de provisão muda por administrador**, e o sistema
   não tem tabela. No BTG a taxa é o 34; na Vórtx a gestão do HGI é o 8.
5. **O bloco de despesas do XML quase não serve para taxa.** Só 220 das 502
   carteiras o trazem, só 77 com `txadm` diferente de zero, e **nenhuma com taxa de
   performance**. A taxa de performance **não é calculada em lugar nenhum**.

## Arquivos que acompanham o pacote (pasta `taxas-provisoes-extrato/`)

| Arquivo                                                                                                          | O que é                                                                                                                                            |
| ---------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `codigo/carteira-comparacao.ts.txt`, `carteira-comparacao.test.ts.txt`                                           | A comparação e os 16 testes (8 da comparação e 8 de taxas)                                                                                         |
| `codigo/taxas-fundo.ts.txt`                                                                                      | A apropriação de taxa (`taxaDoDia`, `calcularTaxasDoMes`)                                                                                          |
| `codigo/extrato-helpers.ts.txt`, `extrato-types.ts.txt`, `extrato-actions.ts.txt`, `extrato.test.ts.txt`         | O extrato inteiro e os 10 testes                                                                                                                   |
| `codigo/asset-trades-helpers.ts.txt`, `asset-trades-actions.ts.txt`, `asset-trades.test.ts.txt`                  | A detecção por foto que alimenta compra e venda no extrato. **Para conhecer o que não trazer**, não para portar                                    |
| `codigo/carteiras-actions-taxas-provisoes-trecho.ts.txt`                                                         | `fetchComparacaoCarteira`, `fetchTaxasDoMes`, `fetchFundFeeForecast`, apelido de provisão, gravação das provisões do XML, `applyPositionOverrides` |
| `codigo/carteiras-helpers-provisoes-trecho.ts.txt`                                                               | `validatePosition`, `provisaoLabel`, `receitaDeGestao`                                                                                             |
| `codigo/anbima-types.ts.txt`, `anbima-parser.ts.txt`                                                             | O XML: `provisoes`, `despesas`, `outrasdespesas`                                                                                                   |
| `codigo/snapshot-view.tsx.txt`, `fund-extrato.tsx.txt`, `fund-fee-forecast.tsx.txt`, `override-historico.ts.txt` | As telas                                                                                                                                           |
| `codigo/schema-trecho.prisma.txt`                                                                                | `PortfolioProvision`, `ProvisionAlias`, `AssetTrade`, `FundQuotaEvent`, `PositionOverride` e o histórico                                           |
| `codigo/exportar-taxas-provisoes-plataforma.ts.txt`                                                              | O script que gerou a exportação                                                                                                                    |
| `exportacao/taxas.json`                                                                                          | 31 linhas (fundo × classe × mês com XML): taxa apropriada, taxa implícita nas provisões por código, bloco de despesas do XML                       |
| `exportacao/provisoes.json`                                                                                      | 65 grupos (administrador × fundo × código × sentido) e o resumo do bloco de despesas                                                               |
| `exportacao/comparacao.json`                                                                                     | 5 pares (31/08 × 28/08/2026)                                                                                                                       |
| `exportacao/extrato.json`                                                                                        | 5 extratos de agosto/2026, com os primeiros 60 lançamentos de cada                                                                                 |

---

## 1. Regras de negócio

| #   | Regra                                                                                                                                                                                                                                                   | Seção    | Caso real                                                                                                            |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | -------------------------------------------------------------------------------------------------------------------- |
| 1   | **A comparação é contra a carteira anterior que existe** da mesma classe. A data comparada volta na resposta e a tela diz contra quê.                                                                                                                   | §20, §27 | Entre sexta e segunda não há nada no meio                                                                            |
| 2   | **A chave de casamento é `assetIdKey`** (ISIN real, depois código, depois emissor e descrição). Linha sem nenhum identificador cai na descrição.                                                                                                        | §18, §20 | `BR0000000000` é ISIN de preenchimento e não é identificador                                                         |
| 3   | **Quatro categorias:** entrou (só no dia), saiu (só na anterior), alterado (quantidade, PU ou financeiro diferem) e igual. **O idêntico continua na lista.** Ordem: entrou, saiu, alterado, igual; dentro de cada uma, pela maior diferença financeira. | código   | Esconder o idêntico esconderia o denominador de "quanto da carteira mexeu"                                           |
| 4   | **A tolerância é absoluta, de 0,000001**, para quantidade, PU **e financeiro**. Não há tolerância relativa.                                                                                                                                             | código   | Num fundo de crédito, todo ativo muda de valor todo dia: no FIDC HIGH BRAVE, 27 de 27 linhas são "alterado" em 31/08 |
| 5   | **A comparação roda sobre a carteira com a correção de preço aplicada nas duas datas.**                                                                                                                                                                 | §13      | A correção não tem data: ela entra em D0 **e** em D-1 e some da diferença                                            |
| 6   | **A taxa do dia é linear: PL do dia anterior × taxa anual ÷ base.** Não se usa (1 + i)^(1/base).                                                                                                                                                        | código   | Dá diferença de centavos que ninguém concilia com o extrato                                                          |
| 7   | **A base é explícita:** 252 (padrão, porque só há carteira de dia útil), 360 ou 365.                                                                                                                                                                    | código   | —                                                                                                                    |
| 8   | **O primeiro dia útil da competência se apropria sobre o fechamento do mês anterior.** Sem esse PL, o dia entra em `dias_sem_base` em vez de ser pulado.                                                                                                | código   | —                                                                                                                    |
| 9   | **Taxa não cadastrada não cobra nada**; PL zerado ou negativo não gera taxa.                                                                                                                                                                            | código   | A classe encerrada do FII HIGH                                                                                       |
| 10  | **O custo efetivo anualizado** = total ÷ PL médio × (base ÷ dias apropriados). Tem de voltar à taxa do regulamento.                                                                                                                                     | código   | Travado por teste                                                                                                    |
| 11  | **Provisão baixada = estava na véspera e não está no dia**; chave código + sentido + vencimento; linhas de mesma chave casam pelo valor mais próximo.                                                                                                   | §27      | A taxa provisionada cresce todo dia e isso não é pagamento                                                           |
| 12  | **A memória de cálculo não tem provisão**: o extrato não deduz pagamento entre dia de memória e outro dia, e conta esses dias à parte.                                                                                                                  | §20, §27 | FII HIGH em agosto: 21 dias de memória sem provisão                                                                  |
| 13  | **O passivo do dia da memória é o a pagar** (PL = ativos + a receber − a pagar).                                                                                                                                                                        | §20      | Pacote ingestao-xml e reconciliacao                                                                                  |
| 14  | **O apelido de provisão vale para o código dentro do fundo, em todas as datas.**                                                                                                                                                                        | código   | 0 cadastrados                                                                                                        |
| 15  | **O extrato é deduzido, e cada dedução tem um limite que a tela declara** (a coluna "fonte" e o selo "estimado"). Compra e venda valem quantidade × PU informado ou, sem ele, × PU do dia (estimado).                                                   | §27      | 5.307 movimentações, **nenhuma com PU informado**                                                                    |
| 16  | **Aplicação e resgate de cotistas são a variação de quantidade de cotas × cota do dia**, sem grupamento nem troca de origem.                                                                                                                            | §24, §27 | FII HIGH Senior V em agosto: 7 aplicações, R$ 4,55 mi                                                                |
| 17  | **Amortização e rendimento só entram se estiverem registrados** (`fund_quota_events`).                                                                                                                                                                  | §21      | Os rendimentos que faltam não aparecem                                                                               |
| 18  | **O sinal do extrato é o do caixa do fundo** (entra +, sai −); não há saldo, porque o caixa do fundo fica em zero e o giro mora em fundo de caixa ou compromissada.                                                                                     | §27      | —                                                                                                                    |
| 19  | **A leitura é livre; a escrita pede `edit_fund_info`** (apelido de provisão, correção de preço). Não há escrita na comparação nem no extrato.                                                                                                           | §3       | —                                                                                                                    |

---

## 2. Funções puras e testes

| Função                                                                                        | Arquivo                                     | Teste                                                           |
| --------------------------------------------------------------------------------------------- | ------------------------------------------- | --------------------------------------------------------------- |
| `compararCarteiras(d0, d1)`                                                                   | `carteira-comparacao`                       | `carteira-comparacao.test` (8)                                  |
| `taxaDoDia`, `calcularTaxasDoMes`                                                             | `taxas-fundo`                               | `carteira-comparacao.test` (8, no mesmo arquivo)                |
| `chaveDeProvisao`, `provisoesBaixadas`                                                        | `extrato-helpers`                           | `extrato.test` (5)                                              |
| `fluxoDeCotistas`                                                                             | `extrato-helpers`                           | `extrato.test` (2)                                              |
| `montarExtrato`                                                                               | `extrato-helpers`                           | `extrato.test` (3)                                              |
| `validatePosition`, `provisaoLabel`, `receitaDeGestao`                                        | `carteiras-helpers`                         | `receita-gestao.test`, pacote reconciliacao                     |
| `diffOverride`, `descreverAlteracao`                                                          | `override-historico`                        | nenhum                                                          |
| Previsão de taxas                                                                             | **dentro da action** `fetchFundFeeForecast` | **nenhum.** É uma **segunda** conta de taxa (ver a armadilha 3) |
| Agregação de provisões por categoria, taxa implícita da provisão, conferência taxa × provisão | **não existem**                             | —                                                               |
| Taxa de performance (apropriação, linha-d'água, cristalização)                                | **não existe**                              | —                                                               |

A taxa implícita que este pacote exporta (seção 5) é uma **conta nova do script**,
não existe no sistema: provisão D com vencimento no mês seguinte ÷ Σ(PL do dia
anterior ÷ 252), nos dias úteis do mês até o último dia de XML. Serve de gabarito
para a conferência que a plataforma nova vai construir.

---

## 3. Modelo de dados

| Tabela                                                                                                                                  | O que guarda                                                                                                                            | Linhas (23/11/2026)                                                                                           | Dado manual?                                  |
| --------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| `portfolio_provisions`                                                                                                                  | Provisão do XML por carteira: código, crédito ou débito, vencimento, valor                                                              | **6.416** (todas de XML; a memória não tem)                                                                   | Não: derivada do arquivo                      |
| `portfolio_snapshots.despesas`                                                                                                          | O bloco de despesas do XML (`txadm`, `tributos`, `perctaxaadm`, `txperf`, `vltxperf`, `perctxperf`, `percindex`, `outtax`, `indexador`) | 220 de 502 carteiras de XML o trazem                                                                          | Não                                           |
| `provision_aliases`                                                                                                                     | Apelido por fundo × código                                                                                                              | **0**                                                                                                         | Sim                                           |
| `asset_trades`                                                                                                                          | Compra e venda **deduzidas** da variação de quantidade entre carteiras vizinhas                                                         | **5.307**, todas `source = detectado`, de 05/06/2017 a 03/11/2026, **nenhuma com PU informado**               | Não: é dedução                                |
| `fund_quota_events`                                                                                                                     | Amortização e rendimento registrados                                                                                                    | 87                                                                                                            | Sim (pacotes performance e livro-piloto-dama) |
| `fund_infos` (`taxa_adm`, `taxa_gestao`, `taxa_custodia`, `taxa_performance`, `taxa_max`, `taxa_saida`, `benchmark`, `high_water_mark`) | Taxas digitadas                                                                                                                         | 7 fundos: adm em 2, gestão em 3, custódia em 1; **performance, máxima, saída, benchmark e marca d'água em 0** | Sim                                           |
| `fund_class_infos` (`taxa_adm`, `taxa_gestao`, `taxa_performance`, `benchmark`)                                                         | Taxas da classe, que "sobrepõem" as do fundo                                                                                            | 2 classes, **nenhuma com taxa**                                                                               | Sim                                           |
| `position_overrides` e histórico                                                                                                        | Correção de preço sem data                                                                                                              | 4 e 5                                                                                                         | Sim (pacote atividades)                       |

Não existem: tabela de **código de provisão** com categoria, tabela de **taxa
apropriada** (tudo é recalculado a cada leitura), tabela de **conferência**,
resultado de taxa de performance.

**Como exportar:** `scripts/exportar-taxas-provisoes-plataforma.ts` (só leitura,
aceita o mês do extrato e da comparação). As provisões brutas já saíram nos
pacotes anteriores (`livro-piloto-dama/exportacao/provisoes.csv` e
`carteiras-reconstrucao`).

---

## 4. Fontes

| Dado                     | Fonte                                                                                                          | Exemplo real                                                                                                                        |
| ------------------------ | -------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Provisões                | `<provisoes>` do XML ANBIMA (`codprov`, `credeb`, `dt`, `valor`)                                               | DAMA 25/08/2026: código 34, débito, vencimento 08/09, R$ 33.609,20                                                                  |
| Bloco de despesas        | `<despesas>` do XML                                                                                            | Xeque-Mate 03/08/2026: `txadm = 9.267,13`, `perctaxaadm = 1`, `txperf = N`, `perctxperf = 30`, `indexador = CDI`, `percindex = 100` |
| Taxas                    | **Digitação** na aba Cadastro. Nada vem do regulamento                                                         | Xeque-Mate: 0,20% / 1,80% / 0,05%                                                                                                   |
| Movimentações de ativo   | **Dedução** pela variação de quantidade entre carteiras (`detectAssetTrades`), inclusive entre dias de memória | DAMA em agosto: 63                                                                                                                  |
| Movimentações de cotista | **Dedução** pela variação da quantidade de cotas                                                               | FII HIGH Senior V: 7 aplicações                                                                                                     |
| Pagamento e recebimento  | **Dedução** pela provisão que sumiu entre dois XMLs                                                            | DAMA em agosto: 5 pagamentos, R$ 50.188,49                                                                                          |
| Amortização e rendimento | **Registro** (digitado, colado ou confirmado da memória)                                                       | 79 manuais e 8 da memória                                                                                                           |

**Não há:** calendário de feriados no sistema (a apropriação usa só dias de
semana), boleta, nota de corretagem, extrato bancário nem arquivo de movimentação
do administrador.

---

## 5. Números de aceitação

Tudo está em `exportacao/*.json`. Convenção da taxa implícita: provisão ÷ Σ(PL do
dia anterior ÷ 252), dias úteis do mês até o último dia de XML.

### 5.1 Taxas contra a provisão do XML

| Fundo                | Mês                          | Cadastro (adm / gestão / cust.) | Apropriado até o dia (adm + gestão)                   | Provisão do XML                             | Taxa implícita                                     |
| -------------------- | ---------------------------- | ------------------------------- | ----------------------------------------------------- | ------------------------------------------- | -------------------------------------------------- |
| **HGI ATIV** (Vórtx) | 06/2026, até 26/06 (19 dias) | — / 1,00% / —                   | **R$ 38.407,00** (só gestão)                          | **cód. 8: R$ 38.407,00**                    | **1,000%**                                         |
| HGI ATIV             | idem                         | —                               | —                                                     | cód. 34: R$ 16.022,32; cód. 2: R$ 12.325,20 | 0,417%; 0,321% (sem taxa cadastrada para comparar) |
| **DAMA** (BTG)       | 05/2026, até 29/05 (20 dias) | 0,20% / 1,00% / —               | R$ 39.571,90                                          | cód. 34: R$ 42.986,67                       | **1,304%** (cadastro 1,20%)                        |
| DAMA                 | 08/2026, até 25/08 (17 dias) | idem                            | R$ 31.981,79 (adm 5.330,30 + gestão 26.651,49)        | cód. 34: **R$ 33.609,20**                   | **1,261%**                                         |
| **Xeque-Mate** (BTG) | 08/2026, até 31/08 (21 dias) | 0,20% / 1,80% / 0,05%           | R$ 17.834,64 (+ custódia R$ 445,87)                   | cód. 34: **R$ 8.873,09**                    | **0,995%**                                         |
| Xeque-Mate           | 15 meses, 07/2025 a 09/2026  | idem                            | R$ 16.817,27 a R$ 18.626,58 por mês (de 05 a 09/2026) | R$ 8.366,93 a R$ 12.876,56                  | **0,995% em todos**                                |

Para conferir no sistema anterior: aba **Taxas** da carteira (base 252) dá o
"apropriado", e a aba **Provisões** do dia dá o valor da provisão.

### 5.2 O bloco de despesas do XML

| Medida                               | Valor                                |
| ------------------------------------ | ------------------------------------ |
| Carteiras de XML                     | 502                                  |
| Com o bloco `despesas`               | 220                                  |
| Com `txadm` diferente de zero        | **77** (75 no Xeque-Mate, 2 no DAMA) |
| Com taxa de performance (`vltxperf`) | **0**                                |

No Xeque-Mate, o `txadm` do primeiro dia útil (R$ 9.267,13 em 03/08/2026) é
exatamente a **provisão 34 que fechou julho** (R$ 9.267,13 em 31/07): o campo é a
taxa paga no dia, não a apropriada.

### 5.3 Comparação D-1 (último dia de agosto/2026 × anterior)

| Fundo e classe                 | D0 × D-1 (origem)                | Entraram      | Saíram | Alterados | Iguais           | Δ das linhas   | Δ do PL        |
| ------------------------------ | -------------------------------- | ------------- | ------ | --------- | ---------------- | -------------- | -------------- |
| FII HIGH Subordinada           | 31/08 × 28/08 (memória, memória) | 0             | 0      | 2         | 1 (de 3)         | −R$ 13.316,81  | −R$ 81.652,26  |
| FII HIGH Senior V              | idem                             | 0             | 0      | 0         | 0 (**0 linhas**) | 0              | +R$ 45.168,67  |
| DAMA                           | idem                             | 0             | 0      | 15        | 1 (de 16)        | +R$ 258.201,30 | +R$ 229.193,61 |
| B2C Warehouse                  | idem                             | **1** (Caixa) | 0      | 10        | 6 (de 17)        | +R$ 13.608,05  | +R$ 10.030,12  |
| FIDC HIGH BRAVE `BR0SKGCTF003` | 31/08 × 28/08 (**XML, XML**)     | 0             | 0      | **27**    | **0** (de 27)    | +R$ 17.886,12  | +R$ 5.303,80   |

Linhas de destaque (`comparacao.json`):

- **DAMA:** Tesouro Selic com +43.356,5 cotas (+R$ 246.929,88); TRXY11 com
  −30.849 cotas (−R$ 232.601,46); RECM11 com PU +1,915%.
- **B2C:** "Caixa" **entra** em 31/08 porque a memória não tinha a linha em 28/08.

**A variação das linhas não é a variação do PL.** Num FIDC com passivo, a
diferença é grande (BRAVE: linhas +R$ 17,9 mil, PL +R$ 5,3 mil). A comparação não
explica a diferença, porque compara só linhas.

Para a comparação com XML dos dois lados nos fundos do BTG, há 39 pares do DAMA
em `reconciliacao/exportacao/dias.json`.

### 5.4 Histórico de movimentações, agosto/2026

| Fundo e classe       | Dias com lançamento | Compra / venda (valor deduzido)                               | Pagamento / recebimento                                      | Cotistas                                                    | Dias de memória sem provisão |
| -------------------- | ------------------- | ------------------------------------------------------------- | ------------------------------------------------------------ | ----------------------------------------------------------- | ---------------------------- |
| FII HIGH Subordinada | 18                  | 18 compras (−R$ 8.365.013,35); 15 vendas (+R$ 19.823.502,35)  | 2 pagamentos (−R$ 201.915,13); 1 recebimento (+R$ 1.423,11)  | —                                                           | 21                           |
| FII HIGH Senior V    | 8                   | —                                                             | —                                                            | **7 aplicações (+R$ 4.550.000,26); 1 resgate (−R$ 432,85)** | 21                           |
| DAMA                 | 18                  | 15 compras (−R$ 5.311.054,46); 48 vendas (+R$ 6.974.686,03)   | 5 pagamentos (−R$ 50.188,49); 2 recebimentos (+R$ 51.738,87) | —                                                           | 4                            |
| B2C Warehouse        | 11                  | 3 compras (−R$ 280.306,62); 8 vendas (+R$ 310.279,84)         | — (memória: 0)                                               | 2 resgates (−R$ 300.000,00)                                 | 21                           |
| FIDC HIGH BRAVE      | 20                  | 28 compras (−R$ 36.213.884,80); 16 vendas (+R$ 18.589.117,29) | 4 pagamentos (−R$ 76.478,62); 2 recebimentos (+R$ 58,50)     | 1 aplicação (+R$ 1.646.443,70)                              | 0                            |

**Nenhum desses valores tem gabarito:** não há boleta nem nota de corretagem, e as
5.307 movimentações são todas deduzidas, sem PU informado.

Os números são **claramente suspeitos** em três casos:

- **FII HIGH Subordinada:** R$ 19,8 mi de "vendas" num fundo cuja carteira tem
  três linhas. Provável giro de compromissada (a esteira isenta compromissada
  pelo mesmo motivo, §28); não verifiquei linha a linha.
- **FIDC HIGH BRAVE:** R$ 36 mi de "compras" num fundo de R$ 7 mi de PL e R$ 24 mi
  de ativos. A classe tem a duplicidade `BR0000000000` × `BR0SKGCTF003`.
- **DAMA:** as vendas e compras dos dias de XML repetem os falsos casos do pacote
  reconciliacao (RECD11 e `BR0000000000`).

---

## 6. Armadilhas

1. **A comparação perde lote.** Dois lotes do mesmo papel viram um só item no
   `Map` (vale o último), e o financeiro do primeiro some. A chave `assetIdKey`
   tem de ser a do instrumento do cadastro, e os lotes somam antes de comparar
   (pacote reconciliacao, armadilha 1).
2. **A tolerância em valor financeiro é absoluta e mínima**, então toda carteira
   de crédito aparece 100% "alterada". Quem usa a tabela não distingue o que
   mexeu de verdade.
3. **Há duas contas de taxa do mês:** `calcularTaxasDoMes` (aba Taxas: adm e
   gestão, base à escolha, sem custódia) e `fetchFundFeeForecast` (previsão:
   adm, gestão e custódia, base 252, projeta o restante do mês). Nenhuma lê a
   taxa da **classe**, embora a ficha da classe "se sobreponha" na tela e o Big
   Numbers a use. **Três lugares, três precedências.**
4. **A taxa cadastrada está errada em dois de três fundos** (seção 5.1) e o
   sistema nunca avisou, porque não confere com a provisão.
5. **O código de provisão tem outro sentido em cada administrador** e o rótulo
   do sistema só conhece o 999 ("Provisão a liquidar"). Apelido por código é por
   fundo, então não resolve.
6. **O 999 junta coisas opostas:** a cota do FII HIGH MZ que o BTG manda como
   provisão (R$ 5,5 a 7,1 mi no DAMA) e linhas de a pagar de R$ 29,16 a R$ 367.500,29.
7. **A provisão baixada confunde taxa com pagamento** e não distingue pagamento
   de estorno (pacote reconciliacao, armadilhas 4 e 5).
8. **Cada tela conta os dias de um jeito.** A aba Taxas apropria só os dias que
   **têm carteira** (dia útil sem carteira não apropria nada e o acumulado fica
   menor); a previsão conta os dias de semana, **sem feriado**. O HGI fechou ao
   centavo, mas o Xeque-Mate tem 0,995% constante, o que sugere uma diferença de
   calendário ou de PL de base, não de taxa. Não está explicada.
9. **Não existe taxa de performance:** `taxa_performance`, `benchmark` e
   `high_water_mark` são gravados e nunca lidos, e o `vltxperf` do XML é 0. O
   Xeque-Mate declara no XML `perctxperf = 30` sobre o CDI com `txperf = N`.
   O simulador de produtos (pacote oportunidades) calcula performance
   **mensalmente, sobre a margem antes das despesas e sem marca d'água**.
10. **O XML do BTG e da Vórtx declaram a taxa de formas diferentes**, e o
    `txadm` do bloco de despesas é a taxa **paga** no dia (zero na maioria dos
    dias), não a apropriada.
11. **A memória de cálculo não tem provisão**, e o PL dela fecha por diferença.
    Qualquer conferência de taxa só vale nos dias de XML (o FII HIGH, em agosto,
    tem 21 dias de memória).
12. **A correção de preço sem data** vale nas duas pontas da comparação e some da
    diferença.

---

## 7. O que não trazer

| Não trazer                                                                                                                         | Por que existia                | Trazer no lugar                                                                                                                                                                                              |
| ---------------------------------------------------------------------------------------------------------------------------------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Compra e venda deduzidas da variação de quantidade** (`detectAssetTrades`, 5.307 linhas, e a linha de compra e venda do extrato) | Não havia livro                | O livro de transações. O extrato **é** o livro; a diferença entre fotos vira **quebra** na reconciliação                                                                                                     |
| **Aplicação e resgate de cotista deduzidos** de variação de quantidade × cota do dia                                               | Não havia passivo              | Movimento de cotistas do escriturador, no Backoffice › Passivo (pacote cotistas)                                                                                                                             |
| **Pagamento e recebimento deduzidos de provisão que sumiu**                                                                        | O arquivo não traz o pagamento | Pagamento e recebimento como lançamento do livro (e a provisão do XML como conferência do saldo pendente)                                                                                                    |
| **A chave da provisão (código + sentido + vencimento) e o casamento pelo valor mais próximo**                                      | O XML não tem identificador    | Provisão do livro com identidade própria; a conferência é o **saldo por código contra o XML**                                                                                                                |
| **A comparação D-1 como ferramenta de revisão**                                                                                    | Era o único instrumento        | O livro × a carteira do administrador no mesmo dia. A comparação entre dias fica como ferramenta de investigação **dentro** da quebra, com a chave do cadastro mestre, lotes somados e a tolerância relativa |
| **Duas contas de taxa e três precedências**                                                                                        | Cada tela fez a sua            | Um motor de taxa versionado, lendo a taxa **vigente da classe**, com calendário de dias úteis                                                                                                                |
| **As taxas digitadas como verdade**                                                                                                | Não havia contrato             | Taxa com vigência, fonte (regulamento ou contrato) e a **conferência contra a provisão do administrador** como pendência com dono                                                                            |
| **O rótulo de provisão por código fixo**                                                                                           | Primeira versão                | Tabela de código **por administrador** com categoria (taxa de administração, gestão, custódia, resgate a pagar, venda a liquidar…), com vigência                                                             |
| **A previsão de taxas calculada dentro da action**                                                                                 | —                              | O motor de taxa, e a previsão como projeção dele                                                                                                                                                             |
| **A apropriação só em dias de semana**                                                                                             | Não havia calendário           | O calendário de dias úteis da plataforma nova                                                                                                                                                                |
| Dados                                                                                                                              | —                              | **Nada a migrar** deste tema: provisões, movimentações e taxas são derivadas ou serão relidas. O cadastro de taxas precisa ser **refeito** a partir dos contratos                                            |

**É regra e deve vir:**

- a taxa linear sobre o PL do dia anterior, com base explícita;
- o primeiro dia útil sobre o fechamento do mês anterior;
- o dia sem base reportado e não pulado;
- o custo efetivo anualizado que volta à taxa do regulamento;
- a comparação contra a anterior que existe;
- o idêntico que fica na lista;
- a memória de cálculo sem provisão tratada à parte;
- o sinal do caixa do fundo;
- "estimado" marcado onde o valor sai do PU do dia.

---

## 8. Divergências conhecidas com a arquitetura descrita

| Arquitetura da plataforma nova                   | O que o Sistema Asset faz                                                                            |
| ------------------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| A verdade nasce de transações e eventos          | O extrato, compra e venda, pagamento, recebimento e movimento de cotista são **deduzidos**           |
| Nunca se deduz operação da diferença entre fotos | `detectAssetTrades` faz exatamente isso, e o extrato é montado sobre ela                             |
| Duas datas por fato (vigência e conhecimento)    | A taxa cadastrada não tem vigência; a correção de preço não tem data; a provisão tem só o vencimento |
| Toda conta é motor puro e versionado             | A previsão de taxas e o resultado contábil estão dentro de actions, sem teste                        |
| A tela lê resultado e nunca refaz conta          | A aba Taxas e a previsão refazem a conta a cada leitura                                              |
| Taxa de performance versionada                   | Não existe                                                                                           |
| O XML é fonte de reconciliação                   | É também a fonte da dedução de pagamento e de negociação                                             |
| Provisão com identidade                          | Sem identificador; casamento por valor mais próximo                                                  |

---

## Respostas às perguntas específicas

### 1. Comparação D+1

- **Nome e sentido:** é **"Comparação D-1"** (o nome na aba e no código). Compara
  o dia com o **anterior** que existe na mesma classe. Não existe comparação
  com o seguinte.
- **O que compara:** **carteira × carteira** da mesma classe, linha a linha, com
  a correção de preço aplicada nos dois lados. **Não** compara memória × XML
  explicitamente (compara qualquer par vizinho, de qualquer origem), nem livro × administrador, nem XML × carteira paralela. Aparece só na aba
  "Comparação D-1" da posição do dia, para o analista e o backoffice.
- **Chave:** `assetIdKey`. Sem identificador, a descrição. Lotes **não** somam.
- **Categorias:** só quatro (entrou, saiu, alterado, igual), e "alterado" diz
  apenas que quantidade, PU ou financeiro difere; a tela mostra o delta de cada.
  **Não há** categoria para taxa, vencimento, valor separado de PU nem
  amortização: um CRI que amortiza aparece como "alterado" por PU.
- **Tolerância:** 0,000001 absoluta em quantidade, PU e financeiro. Por quê: só
  para ponto flutuante não virar diferença. Não há razão de negócio.
- **O que depende de dedução:** **nenhuma categoria da comparação deduz
  operação.** Quem lê "entrou" como compra está fazendo a dedução, que no
  sistema é feita por `detectAssetTrades`. A comparação é pura e vale.
- **Caixa, provisões, eventos e amortização:** caixa é uma linha como outra (por
  isso "Caixa entrou" no B2C quando a memória não a tem num dia). Provisões, a
  receber, a pagar, cotas, PL e eventos de cota **não** entram.
- **Tela e exportação:** tabela com filtro "só mudanças" e troca da base de
  comparação. O Excel da posição exporta ativos e provisões, **não** a
  comparação.

### 2. Taxas

- **Fórmulas** (código em `taxas-fundo.ts`):
  - **Administração e gestão:** PL do **dia anterior** × taxa a.a. ÷ base, por
    dia de carteira, **linear**, acumulada no mês. A base é 252 (padrão), 360 ou
    365, à escolha na tela. Os "dias" são os dias com carteira, não um
    calendário. Sem arredondamento: a conta é em ponto flutuante e a tela formata.
  - **Custódia:** só na previsão (252, PL do dia anterior), **fora** da aba
    Taxas.
  - **Performance:** **não existe.**
  - **Taxa máxima e taxa de saída:** são campos de cadastro, **não entram em
    conta nenhuma.**
  - **Ordem de aplicação:** não há. Cada taxa incide sobre o mesmo PL, sem
    cascata.
- **Precedência classe × fundo:** o Big Numbers e a receita de gestão usam a da
  **classe** e, na falta, a do **fundo** (`receitaDeGestao`). A aba Taxas e a
  previsão usam **só a do fundo**. Taxa ausente: não cobra nada (aba) ou a
  previsão fica "sem taxas"; a receita de gestão mostra o PL sem taxa à parte.
  Caso real: o Xeque-Mate tem taxas digitadas que **não batem** com o XML.
- **Comparada com a provisão do XML:** **não é.** Não existe essa conferência no
  sistema; a que este pacote mostra (seção 5.1) foi feita à parte.
- **Receita de gestão:** `receitaDeGestao` = PL × taxa de gestão a.a. da classe,
  ou do fundo, somada por gestora (pacote dashboard-geral). Não acumula dia a
  dia, não considera performance e não divide entre gestoras.
- **Performance:** nenhum benchmark, linha-d'água, periodicidade ou
  cristalização é calculado. O XML do Xeque-Mate declara 30% sobre o CDI com
  `txperf = N`.

### 3. Provisões

- **Origem:** `<provisoes>` do XML (`codprov`, `credeb`, `dt`, `valor`), gravadas
  em `portfolio_provisions` na importação (6.416 linhas).
- **Tabela de códigos com categoria: não existe.** O sistema conhece só o
  rótulo do 999 ("Provisão a liquidar"). O que se observa nos dados (nenhum é
  confirmado pelo administrador, tudo é hipótese a validar):

  | Administrador | Código                     | Comportamento observado                                                                                   | Leitura provável                                            |
  | ------------- | -------------------------- | --------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
  | BTG           | 34 (D, com vencimento)     | Cresce todo dia; implica 0,995% no Xeque-Mate e 1,26–1,30% no DAMA                                        | **Taxa de administração e/ou gestão**                       |
  | BTG           | 21 (C e D, sem vencimento) | Valores de R$ 0,8 a R$ 1,3 mi (mediana); o 21 C de R$ 817.815,12 do DAMA bateu com a venda a liquidar D+2 | **Compra e venda a liquidar** (pacote livro-piloto-dama)    |
  | BTG           | 28 (C)                     | R$ 130 mil (mediana) no DAMA; sem vencimento                                                              | Rendimento a receber (hipótese do pacote livro-piloto-dama) |
  | BTG           | 999 (C e D)                | Mistura: C de R$ 5,5 a 7,1 mi (cota do FII HIGH MZ) e D de R$ 29,16 a R$ 367.500,29                       | Diversos                                                    |
  | BTG           | 2, 12, 13, 16, 27, 31, 35  | Só no Xeque-Mate, valores e sentidos variados                                                             | Sem leitura                                                 |
  | BTG           | 14 (C e D, com vencimento) | Xeque-Mate (C, R$ 4,4 mil de mediana) e DAMA (D em maio, C de agosto em diante, R$ 1.054,10 de mediana)   | Sem leitura                                                 |
  | Vórtx         | 8 (D, com vencimento)      | HGI: **1,000% implícito, igual à gestão cadastrada, ao centavo**                                          | **Gestão** (no HGI)                                         |
  | Vórtx         | 34 (D, com vencimento)     | HGI 0,417%; FIDC HIGH 1,9% a 3,8%                                                                         | Outra taxa (administração?), sem confirmar                  |
  | Vórtx         | 2 (D, com vencimento)      | Cresce em passo fixo: no FIDC HIGH, **R$ 32 por dia** (R$ 32 a R$ 1.984 em 62 dias)                       | Valor fixo diário                                           |
  | Vórtx         | 25 (D, sem vencimento)     | R$ 71,6 mi na Subordinada do FII HIGH; R$ 3 a R$ 17,9 mi no FIDC HIGH                                     | Passivo de outras classes (hipótese ligada ao §22)          |
  | Vórtx         | 12, 13, 14 (C)             | Valores pequenos, sem vencimento                                                                          | A receber de fundos investidos (hipótese)                   |
  | Vórtx         | 15, 36, 47                 | Pontuais                                                                                                  | Sem leitura                                                 |

- **Agregação por categoria e por data:** **não existe.** A aba lista as linhas
  do dia, destaca as "novas" em relação ao dia anterior e permite apelido.
- **Relação com a carteira:** a soma dos C é o "a receber" e a dos D é o "a pagar"
  do PL (`validatePosition`). Na memória, o "a pagar" entra por diferença e não
  vem de provisão (regra 13).
- **Resgate cotizado, amortização, rendimento a pagar:** não há provisão
  própria. Aparecem, quando aparecem, num código genérico (o 21 e o 999 no
  BTG, o 25 na Vórtx) e **não são reconhecidos**.
- **Conferência provisão × taxa:** não existe (ver 2).

### 4. Histórico de movimentações

- **Arquivos reais:** `lib/extrato-types.ts`, `lib/extrato-helpers.ts`,
  `lib/extrato-actions.ts`, `tests/extrato.test.ts`, `components/fund-extrato.tsx`
  e, por baixo, `lib/asset-trades-*` e `tests/asset-trades.test.ts`.
- **O que é:** o fundo **como extrato**, um mês por vez, dia a dia, com o sinal
  do caixa do fundo. Mostra **tudo isso junto**: movimentações de **ativos**
  (compra e venda), de **cotistas** (aplicação e resgate, amortização e
  rendimento pagos) e **provisões pagas e recebidas**. Vencimento de ativo
  **não** aparece como lançamento (a amortização do ativo é "alterado" na
  comparação). Não há saldo corrido. Aba "Histórico de movimentações", em
  Carteira.
- **Fato registrado × deduzido:**

  | Lançamento                      | Origem                                             | Fato?                                                                           |
  | ------------------------------- | -------------------------------------------------- | ------------------------------------------------------------------------------- |
  | Compra e venda                  | `asset_trades`, deduzida da variação de quantidade | **Dedução**                                                                     |
  | Pagamento e recebimento         | Provisão que sumiu entre dois XMLs                 | **Dedução**                                                                     |
  | Aplicação e resgate de cotistas | Variação de quantidade de cotas × cota do dia      | **Dedução**                                                                     |
  | Amortização e rendimento        | `fund_quota_events`                                | **Fato registrado**, mas com quantidade de cotas e valor por cota vindos do dia |

  Só o último é fato. A plataforma nova só deve trazer a **linha de
  amortização e rendimento**.

- **Colunas e filtros:** data, tipo, descrição, detalhe (quantidade × PU, código
  da provisão, "evento de cota registrado"), valor, selo "estimado" e a fonte.
  Navegação por mês, anterior e próximo. Sem filtro por tipo nem agrupamento.
  Exporta **CSV** do mês.
- **Estorno, correção e datas diferentes:** o sistema **não tem estorno**:
  refazer a detecção apaga e recria as movimentações (recusa se alguma tiver PU
  ou observação do operador, §27). **Não há** cotização × liquidação: a data é a
  da carteira em que a variação apareceu.

---

## Decisões pendentes (suas)

1. **A taxa do Xeque-Mate:** a verdadeira é ~1,00% (como o XML declara) ou
   0,20% + 1,80% + 0,05%? Isso corrige a receita de gestão do Big Numbers.
2. **O DAMA a 1,26–1,30%:** existe uma taxa de custódia ou outra que explique os
   5% a 9% acima de 1,20%?
3. **A tabela de códigos de provisão do BTG e da Vórtx:** peça aos administradores
   (a tabela oficial da ANBIMA não está no sistema). Sem ela, a categoria é
   hipótese.
4. **O calendário de feriados** para a apropriação, e se a base é 252 para todo
   fundo.
5. **A taxa de performance** de cada fundo: benchmark, linha-d'água, periodicidade
   e cristalização, a partir do regulamento. Hoje não há dado nem cálculo.
6. **Os fundos sem taxa cadastrada** (FII HIGH, B2C, Real Estate Related FIDC,
   BRAVE, HGAG11, BTowers): trazer do contrato ou deixar vazio na carga.

---

## Divergências registradas na implantação (23/11/2026)

O que foi levado para a plataforma nova, e o que ficou de fora, em relação a este pacote.

| Tema                        | O que entrou                                                                                                                                     | Onde                                                                                        | O que mudou em relação ao pacote                                                                                                                                                                                  |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Comparação                  | `comparePortfolios` (puro, 10 testes): chave do cadastro, lotes somados, categorias entrou/saiu/alterado/igual, o idêntico continua na lista     | Fundo › Carteira › Comparação; `GET /investment/funds/:id/positions/:carteiraId/comparison` | A tolerância é **relativa** (1e-6 da maior das duas grandezas), e "alterado" diz o que mudou (quantidade, preço, valor). A chave nunca usa o identificador de preenchimento. A tela filtra por padrão o que mudou |
| Taxas                       | O motor `feeEngine` (já portado nos pacotes anteriores) foi **promovido para `shared/domain`** e ligado à tela; `monthFees` com testes do pacote | Fundo › Carteira › Taxas; `GET /investment/funds/:id/classes/:classId/fees`                 | **Uma conta só**, lendo a taxa vigente da **classe** e, na falta, a do fundo. A previsão de taxas do sistema anterior não foi trazida: será projeção do mesmo motor                                               |
| Conferência taxa × provisão | `impliedAnnualPct` e `conferFees` (puros, 5 testes)                                                                                              | Mesma tela, tabela "Provisões de débito do XML"                                             | O pacote mostrou o gabarito (HGI 1,000%, Xeque-Mate 0,995%). A plataforma mostra a taxa implícita **por código**, ao lado da cadastrada, sem dizer a que taxa o código corresponde                                |
| Provisões                   | `groupProvisions` (puro, 3 testes): por código e sentido, com a soma e as novas                                                                  | Fundo › Carteira › Provisões; `provisoes_por_codigo` na carteira do dia                     | **Não há tabela de código por administrador** (decisão pendente 3 do pacote: a categoria é hipótese até o administrador confirmar). Foi mantido o agrupamento pelo código, sem nomear. **Superado em 10/12/2026** (abaixo) |
| Movimentações               | `ClassStatement` lê o **livro de transações** da classe, por mês                                                                                 | Fundo › Carteira › Movimentações; usa `GET /investment/ledger/classes/:classId/entries`     | **Nenhuma movimentação é deduzida**: sem compra e venda por foto, sem aplicação e resgate por variação de cotas, sem pagamento por provisão que sumiu. Só o que o livro registrou. O sinal é o do caixa do fundo  |

### Provisões: identificação do código (o "apelido" do sistema anterior) e variação contra a anterior (10/12/2026)

O sistema anterior deixava o analista **renomear o código da provisão** (`provision_aliases`, regra 14) e mostrava a provisão contra a carteira anterior. Entrou:

| O que entrou                                                                                                                                                                                                                  | Onde                                                                                                                                                 | O que mudou em relação ao pacote                                                                                                                                                                                                                                        |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `compareProvisions` (puro, 11 testes): por código e sentido e linha a linha, com situação (entrou, saiu, alterado, igual), variação em R$ e em %, e o total a pagar e a receber. Substitui `groupProvisions` e a marca "nova" | Fundo › Carteira › Provisões; `GET /investment/funds/:id/positions/:carteiraId/provisions`; a carteira do dia deixa de trazer `provisoes_por_codigo` | A linha casa pela chave código + sentido + vencimento e, na mesma chave, pelo valor mais próximo (regra 11). A tolerância é absoluta, de 0,000001 (regra 4). O que sumiu é "saiu": **não se deduz pagamento** (o arquivo não traz a causa), como no resto da plataforma |
| `fund_provision_aliases`: identificação por **fundo** (id do cadastro, e não o CNPJ) × código                                                                                                                                 | `PUT /investment/funds/:id/provision-aliases/:codigo`, com `editar_cadastro`                                                                         | Trocar fecha a identificação de agora (`ended_at`, `ended_by`) e abre outra, na mesma transação; limpar só fecha. O sistema anterior sobrescrevia e apagava ao limpar. Vale em todas as datas, então não tem vigência (regra 14)                                        |

Não mudou: a identificação **não é categoria**. Na tela o nome é "Identificação"; o campo da API segue `apelido`. A tabela de código por administrador, com categoria e vigência, continua pendente da confirmação do BTG e da Vórtx.

### O que não foi feito, e por quê

- **Tabela de código de provisão por administrador, com categoria e vigência.** Exige migration (a decisão de aplicar é do usuário) e a validação dos códigos com o BTG e a Vórtx.
- **Gravar a execução da conferência de taxas** (entradas, versão, saída, ADR 0008). A tela hoje recalcula na leitura e devolve a versão do método; gravar exige tabela nova.
- **Taxa de performance.** Não existe no sistema anterior nem dado para ela (benchmark, linha-d'água, periodicidade, cristalização).
- **Calendário de feriados na apropriação.** A base 252 apropria os dias que têm carteira; as bases 360 e 365 apropriam dias corridos (feeEngine 1.1.0). A diferença de 0,995% constante no Xeque-Mate segue sem explicação.
- **Taxas dos fundos sem taxa cadastrada** (decisão pendente 6): o cadastro precisa ser refeito a partir dos contratos.
- **Dado a migrar:** nenhum. Provisões, movimentações e taxas são derivadas ou serão relidas.

### Previsão de Taxas: só a simulação (10/12/2026)

Divergências desta entrega, a pedido do usuário:

- **A aba "Taxas" passou a "Previsão de Taxas" e ficou só com a simulação** (taxa cadastrada × PL do dia anterior ÷ base). A **conferência da taxa implícita por código de provisão** (regra do pacote, que mostrava o cadastro errado em 2 de 3 fundos) **saiu da tela e da API**, junto com `feeConference`: o analista compara com a aba Provisões, onde for pertinente. Ela só volta com a tabela de código por administrador, com categoria.
- **Acumulados por taxa:** a tabela diária mostra a administração acumulada ao lado da administração, a gestão acumulada ao lado da gestão e o total acumulado (o motor `feeEngine` já os calculava).
- **Histórico mensal editável: experimentado e retirado.** Chegou a existir (12 meses com correção manual do valor), mas o usuário o removeu: nem a memória de cálculo nem o XML trazem a taxa de administração apurada de forma comparável (a memória guarda só "Despesas Ac.", sem separar a administração, e vazia nas 11.422 carteiras importadas; o `txadm` do XML existe em 77 de 502 carteiras e tem definição não confirmada). A tabela `fund_class_fee_adjustments` e a migration foram descartadas antes de qualquer commit.
- **Correção no motor (1.1.1):** nas bases 360 e 365, o mês com PL só até o dia 3 (FII HGI ATIV, 07/2026) lançava os 28 dias corridos restantes no dia 3 (R$ 39.862,56 num dia, contra R$ 1.373,79). O fim do mês só entra agora se há PL a até 4 dias corridos dele.

# Pacote de migração: Dashboard Geral

> Recebido em 09/11/2026, em resposta a `docs/migracao/pedidos/dashboard-geral.md`.

Big Numbers da gestora, mercado, dia da operação e o que existe (ou não) de catálogo de
métricas no sistema anterior.

- **Origem:** Sistema Asset em 09/11/2026, branch `main` sobre o commit `71a611b`.
  Números conferidos no banco de produção com scripts só de leitura. Nada foi gravado.
- **Resumo:**
  - o **Big Numbers existe**: AUM, fundos, tipo, administrador, gestora, receita de
    gestão estimada e captação líquida de 12 meses;
  - o **mercado é guardado só em parte**: 30 séries diárias e mensais, sincronizadas à
    mão; Focus buscado na hora; **nenhuma curva brasileira**;
  - o **dia da operação** é o fechamento por classe, sem noção de arquivo esperado;
  - **não há painel configurável nem catálogo de métricas**.

Arquivos (pasta `dashboard-geral/`):

| Arquivo                                                       | O que é                                                                                                                                           |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `exportacao/big-numbers-2026-09-28.json`                      | Os Big Numbers na data padrão da tela (a última com carteira), com a entrada carteira a carteira                                                  |
| `exportacao/big-numbers-2026-09-25.json`                      | O mesmo em 25/09/2026, data em que quase todos os fundos têm carteira                                                                             |
| `exportacao/mercado-series.json`                              | As 30 séries guardadas: pontos, período, último valor, cadastro e as últimas sincronizações                                                       |
| `codigo/carteiras-helpers-trecho.ts.txt`                      | `bucketize`, `receitaDeGestao`, `gestorasDosFundos`, `opcoesDeGestora`, `captacaoLiquidaMensal`                                                   |
| `codigo/fetch-consolidation-trecho.ts.txt`                    | `fetchConsolidation`: a action do Big Numbers                                                                                                     |
| `codigo/market-*.ts.txt`                                      | Catálogo, fontes, sincronização, Focus, curva dos EUA e cálculo de retorno de índice                                                              |
| `codigo/governanca-helpers.ts.txt`, `fechamento-types.ts.txt` | Contratos a vencer (`statusVigencia`) e fechamento do dia                                                                                         |
| `codigo/*.test.ts.txt`                                        | 63 testes: receita (12), gestoras (11), consolidado (14), fechamento (13), governança (13). **O cálculo de índice (`indexReturn`) não tem teste** |
| `codigo/exportar-big-numbers-plataforma.ts.txt`               | O script, que aceita outra data                                                                                                                   |

---

## 1. Regras

| #   | Regra                                                                                                                                                                                                                                                                          | Seção                | Caso real                                                                                                                              |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **AUM = soma do PL da carteira mais recente de cada fundo × classe, em ou antes da data de referência**, de qualquer origem (XML, memória ou manual).                                                                                                                          | §18, §24             | Pegar a mais recente por CNPJ sumia com a classe irmã: R$ 369,2 mi contra R$ 467,8 mi                                                  |
| 2   | **A tela declara a janela de datas** que o consolidado somou, porque soma carteiras de dias diferentes.                                                                                                                                                                        | §18                  | Em 28/09/2026 a janela vai de 07/02/2025 a 28/09/2026                                                                                  |
| 3   | **Data padrão = a última data com carteira na base inteira**; data pedida fora da base é presa nos limites.                                                                                                                                                                    | `fetchConsolidation` | —                                                                                                                                      |
| 4   | **Variação do AUM contra 30 dias, fim do ano anterior e 12 meses**, pela mesma regra 1 aplicada àquela data; antes da primeira carteira não há variação.                                                                                                                       | `fetchConsolidation` | Antes da base, "variação" seria só a entrada de dados                                                                                  |
| 5   | **Receita de gestão = Σ PL × taxa de gestão anual**, por classe (a da classe vale sobre a do fundo). PL sem taxa **não vira zero**: fica em `aum_sem_taxa` e a tela diz quanto do AUM ficou de fora.                                                                           | §24                  | Em 28/09, R$ 378,7 mi dos R$ 478,7 mi estão sem taxa                                                                                   |
| 6   | **Captação líquida = variação da quantidade de cotas × cota do dia**, por classe, compensada por fundo e dia.                                                                                                                                                                  | §24                  | —                                                                                                                                      |
| 7   | **Migração entre classes não é captação**: o fluxo é compensado por fundo e dia. Classe nova num fundo existente é emissão.                                                                                                                                                    | §24                  | Em 10/07/2026 a Mezanino I do FII HIGH passou R$ 64,7 mi para a Senior V, que nasceu nesse dia                                         |
| 8   | **Ficam fora da captação**: grupamento e desdobramento, troca de origem memória ↔ XML, primeira carteira do fundo, variação abaixo de 1 milionésimo. Amortização não aparece (quantidade parada). Resgate total usa a cota da véspera.                                         | §24                  | 218 cotas a mais na subordinada do FII HIGH na troca de origem virariam captação                                                       |
| 9   | **Gestora pelo CNPJ.** A ficha do fundo vale primeiro; depois a carteira mais recente que traz o CNPJ; o rótulo é o nome mais longo visto. Sem CNPJ, o nome só decide se casar com **uma** gestora, palavra a palavra, e fica marcado; senão vai para "Gestora não informada". | §24                  | "HIGH GESTAO" e "HIGH GESTAO E INVESTIMENTOS LTDA", mesmo CNPJ; o HIGH Multi entra por nome ("High Asset Management" com "HIGH ASSET") |
| 10  | **O fundo inteiro vai para a gestora de hoje**, histórico incluído.                                                                                                                                                                                                            | §24                  | —                                                                                                                                      |
| 11  | **Tipo do fundo: a ficha, depois a carteira do dia, depois qualquer carteira do fundo.**                                                                                                                                                                                       | §24                  | A memória vem sem `tipofundo`; o tipo do BTowers (1353) foi gravado na ficha em 27/10/2026                                             |
| 12  | **Contrato "a vencer" é até 60 dias do fim**; o dia do vencimento ainda é vigente.                                                                                                                                                                                             | §25                  | —                                                                                                                                      |
| 13  | **Fechamento por classe já vista**: ausente, divergente, a validar, validada.                                                                                                                                                                                                  | `fechamento`         | —                                                                                                                                      |
| 14  | **Índice de taxa diária acumula o produto dos dias; inflação mensal entra pro rata die no mês corrente**; índice de nível é razão entre cotações.                                                                                                                              | `market-helpers`     | As séries do BCB carimbam o mês no dia 1º; acumular só nas datas carimbadas daria um degrau                                            |
| 15  | **O benchmark é comparado só onde a série dele existe** (`janelaComparavel`).                                                                                                                                                                                                  | §23                  | O CDI do sistema começa em 07/07/2021; o BTowers (desde 2017) aparecia com 39,5% contra um "CDI no período" de 83,0% de cinco anos     |

---

## 2. Funções puras e testes

| Função                                                              | Arquivo              | Testes                                     |
| ------------------------------------------------------------------- | -------------------- | ------------------------------------------ |
| `receitaDeGestao`                                                   | `carteiras-helpers`  | `receita-gestao.test` (12, com a captação) |
| `captacaoLiquidaMensal`                                             | `carteiras-helpers`  | `receita-gestao.test`                      |
| `gestorasDosFundos`, `opcoesDeGestora`                              | `carteiras-helpers`  | `gestoras.test` (11)                       |
| `bucketize`, `vigentesPorClasse`, `consolidarAtivos`                | `carteiras-helpers`  | `ativos-consolidados.test` (14)            |
| `montarFechamento`                                                  | `fechamento-types`   | `fechamento.test` (13)                     |
| `statusVigencia`                                                    | `governanca-helpers` | `governanca.test` (13)                     |
| `indexReturn`, `accumulatedSeries`, `benchmarkAtDates`, `buildTile` | `market-helpers`     | **nenhum**                                 |

**O que portar:**

- `receitaDeGestao`, `captacaoLiquidaMensal`, `gestorasDosFundos` e `statusVigencia`,
  com os testes, viram motores e métricas do catálogo.
- `indexReturn` (pro rata die da inflação, produto da taxa diária) vale como está,
  **mas precisa de teste antes**.
- A seleção da carteira vigente (regra 1) muda: ver "Não trazer".

---

## 3. Modelo de dados atual e dado manual

| Model                      | Tabela             | Registros                                                                        |
| -------------------------- | ------------------ | -------------------------------------------------------------------------------- |
| `MarketIndex`              | `market_indices`   | O catálogo de 30 séries (código, nome, tipo, fonte, unidade, código SGS)         |
| `MarketQuote`              | `market_quotes`    | 30 séries; os pontos por série estão em `mercado-series.json`                    |
| `FundInfo`                 | `fund_infos`       | 7 fichas; taxa de gestão em 3, administração em 2, performance em 0              |
| `FundClassInfo`            | `fund_class_infos` | 2 fichas de classe, nenhuma com taxa                                             |
| `FundDocument`             | `fund_documents`   | **0**: não há contrato cadastrado, então "contratos a vencer" está vazio         |
| `FundEvent`                | `fund_events`      | 1 obrigação (Auditoria Anual do DAMA, 10/07/2026, pendente)                      |
| `AuditLog` (`market_sync`) | `audit_logs`       | As sincronizações de mercado; a última em 09/10/2026 (276 cotações de 30 séries) |

**Séries guardadas:**

| Série                                                                                                      | Fonte                   | Pontos     | De           | Até        | Último valor    |
| ---------------------------------------------------------------------------------------------------------- | ----------------------- | ---------- | ------------ | ---------- | --------------- |
| CDI                                                                                                        | BCB SGS 12              | 1.322      | 07/07/2021   | 08/10/2026 | 0,050788 % a.d. |
| Selic                                                                                                      | BCB SGS 11              | 1.322      | 07/07/2021   | 08/10/2026 | 0,050788 % a.d. |
| IPCA                                                                                                       | BCB SGS 433             | 63         | 07/2021      | 09/2026    | 0,82 % no mês   |
| IGP-M                                                                                                      | BCB SGS 189             | 63         | 07/2021      | 09/2026    | 1,57 %          |
| INCC                                                                                                       | BCB SGS 192             | 63         | 07/2021      | 09/2026    | 0,22 %          |
| Dólar PTAX venda                                                                                           | BCB SGS 1               | 1.323      | 07/07/2021   | 09/10/2026 | 4,9892          |
| EUR/BRL, EUR/USD, GBP/USD, USD/CNY, USD/JPY                                                                | Frankfurter (BCE)       | 1.348 cada | 08/07/2021   | 09/10/2026 | —               |
| Treasury 2, 5, 10 e 30 anos                                                                                | US Treasury (CSV)       | 444 cada   | 02/01/2025   | 09/10/2026 | —               |
| DXY, VIX, spreads HY, IG e emergentes, Fed Funds, CPI EUA, WTI, Brent, minério, S&P 500, Nasdaq, Dow Jones | FRED (com chave)        | 61 a 1.919 | 2021 ou 2023 | 10/2026    | —               |
| Ouro, Bitcoin                                                                                              | Twelve Data (com chave) | ≈ 1.590    | 2021–2022    | 10/2026    | —               |

**Não há** curva DI, curva pré, curva IPCA (ANBIMA ou B3), Ibovespa nem IMA.

**Dado manual que precisa vir:**

- as taxas de gestão e administração das fichas (3 e 2), que são a base da receita, a
  confirmar no regulamento;
- o tipo e a gestora informados na ficha (`fund_infos.fund_type_code`,
  `manager_*`);
- o nome de cadastro dos fundos (`fund_infos.fund_name`).

Cotações de mercado não precisam vir: se recarregam da fonte.

---

## 4. Fontes de mercado

| Série                                                                          | URL                                                                                                | Quando                                                                    | Guardada?                                              |
| ------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- | ------------------------------------------------------ |
| CDI, Selic, IPCA, IGP-M, INCC, PTAX                                            | `https://api.bcb.gov.br/dados/serie/bcdata.sgs.{código}/dados?formato=json&dataInicial=dd/mm/aaaa` | **À mão**, pelo botão "Sincronizar" (`sync_market_data`). Sem agendamento | Sim, `market_quotes`, sem sobrescrever o que já existe |
| Câmbio internacional                                                           | `https://api.frankfurter.app/{de}..?from=X&to=Y`                                                   | Idem                                                                      | Sim                                                    |
| Treasury                                                                       | `https://home.treasury.gov/.../daily-treasury-rates.csv/{ano}/all?...`                             | Idem (ano corrente e anterior)                                            | Sim                                                    |
| FRED                                                                           | `https://api.stlouisfed.org/fred/series/observations?series_id=…&api_key=…`                        | Idem; exige `FRED_API_KEY`                                                | Sim                                                    |
| Twelve Data                                                                    | `https://api.twelvedata.com/time_series?symbol=…&apikey=…`                                         | Idem; exige `TWELVEDATA_API_KEY`                                          | Sim                                                    |
| **Focus** (IPCA, Selic, PIB, câmbio, IGP-M; mediana anual, `baseCalculo eq 0`) | `https://olinda.bcb.gov.br/olinda/servico/Expectativas/versao/v1/odata/ExpectativasMercadoAnuais`  | **Na hora**, com cache de 1 h                                             | **Não**                                                |
| Snapshot global (PIB e inflação por país)                                      | `https://api.worldbank.org/v2/country/{país}/indicator/{indicador}`                                | Na hora, cache de 24 h                                                    | Não                                                    |
| Valor manual                                                                   | `addManualQuote` (fonte "manual")                                                                  | À mão                                                                     | Sim                                                    |

**Quando a fonte falha:**

- **na sincronização**, cada série falha sozinha: o resultado lista `ok: false` com
  o erro, e as outras continuam; sem chave do FRED ou da Twelve Data, a série vira
  "chave ausente";
- **no Focus**, a falha devolve o indicador **vazio, sem aviso de erro** (o
  `catch` engole).

**Atraso:**

- sem rotina, a série só anda quando alguém sincroniza;
- as últimas sincronizações foram em 22/09, 25/09 e 09/10/2026;
- hoje (09/11) a última cotação do CDI é de 08/10/2026, **um mês de atraso**.

**Calendário macro:** não existe.

**Quem usa as séries hoje:**

| Uso                                                             | Série                                                                                           |
| --------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Benchmark de performance, relatório mensal, comparação do fundo | CDI (padrão); IPCA, IGP-M e qualquer série pelo seletor                                         |
| Correção de projeções de PE imobiliário                         | IPCA, INCC, IGP-M                                                                               |
| Taxa de cada papel (indexador)                                  | Só o **rótulo** (DI1 = CDI, IAP = IPCA): o carrego e a correção de títulos **não** usam a série |
| Simulador de produto                                            | CDI e IPCA **anuais digitados** como premissa                                                   |

---

## 5. Números de aceitação

**Big Numbers em 28/09/2026** (data padrão: a última com carteira). A entrada,
carteira a carteira, está no JSON.

| Número                           | Valor                                                                                                                                             |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| AUM                              | **R$ 478.702.933,29**                                                                                                                             |
| Fundos / carteiras de classe     | 10 / 17                                                                                                                                           |
| Janela de datas somada           | 07/02/2025 a 28/09/2026                                                                                                                           |
| AUM 30 dias antes (29/08)        | R$ 481.977.263,62                                                                                                                                 |
| AUM no fim de 2025               | R$ 442.721.924,31                                                                                                                                 |
| AUM 12 meses antes               | R$ 414.614.860,50                                                                                                                                 |
| Receita de gestão anual estimada | R$ 1.094.151,71, sobre R$ 99.996.490,23 com taxa (média 1,094% a.a.); **R$ 378.706.443,06 sem taxa**                                              |
| Por gestora                      | HIGH ASSET: 6 fundos, R$ 275.736.933,25 (HIGH Multi por nome). HIGH GESTAO E INVESTIMENTOS LTDA: 4 fundos, R$ 202.966.000,04                      |
| Por tipo                         | FII (1353) 53,8%; sem tipo 16,1% (HIGH Multi); FII/FIAGRO (374) 11,6%; tipo 431 (DAMA, sem rótulo) 7,9%; multimercado (331) 6,0%; FIDC (348) 4,6% |

**Captação líquida, 12 meses até setembro/2026** (R$):

| Mês     | Entradas      | Saídas        | Líquida       |
| ------- | ------------- | ------------- | ------------- |
| 10/2025 | 9.241.552,91  | −4.694.954,19 | 4.546.598,71  |
| 11/2025 | 10.630.460,28 | −6.671.221,37 | 3.959.238,90  |
| 12/2025 | 9.509.872,15  | −2.192.974,28 | 7.316.897,88  |
| 01/2026 | 6.235.651,54  | −1.321.606,85 | 4.914.044,69  |
| 02/2026 | 3.825.664,32  | −2.715.813,43 | 1.109.850,89  |
| 03/2026 | 4.669.855,65  | −2.624.996,99 | 2.044.858,66  |
| 04/2026 | 11.235.677,57 | −9.909.271,84 | 1.326.405,74  |
| 05/2026 | 4.590.025,02  | −4.484.544,34 | 105.480,68    |
| 06/2026 | 3.622.632,69  | −608.466,46   | 3.014.166,23  |
| 07/2026 | 13.734.429,17 | −684.249,08   | 13.050.180,09 |
| 08/2026 | 9.018.271,62  | −869.600,26   | 8.148.671,36  |
| 09/2026 | 3.299.595,46  | −6.204.435,44 | −2.904.839,98 |

**Em 25/09/2026:** AUM R$ 478.772.127,51, também com 17 carteiras.

---

## 6. Armadilhas

1. **O AUM conta duas vezes o dinheiro que um fundo da casa põe em outro.**
   - Em 28/09, as carteiras vigentes da casa têm **R$ 118,3 mi em cotas de fundos da
     casa**, quase 25% do AUM:

     | Fundo detentor | Investimento             | Valor (R$) |
     | -------------- | ------------------------ | ---------- |
     | HIGH Multi     | Senior V do FII HIGH     | 68,17 mi   |
     | HGI ATIV       | Mezanino do FII HIGH     | 19,42 mi   |
     | HGI ATIV       | Real Estate Related FIDC | 10,08 mi   |
     | DAMA           | Mezanino do FII HIGH     | 7,45 mi    |
     | DAMA           | Senior V do FII HIGH     | 6,45 mi    |
     | HGAG11         | Mezanino do FII HIGH     | 5,84 mi    |
     | BTowers        | Mezanino do FII HIGH     | 0,88 mi    |

   - O sistema anterior não desconta. **Definição para o catálogo:**
     - "AUM bruto" é a soma dos PLs;
     - "AUM líquido de fundos da casa" desconta o PL investido em outro fundo da casa.
2. **A mesma classe do BRAVE entra duas vezes.** A classe `BR0000000000`, cuja última
   carteira é de 08/07/2026 (R$ 4,57 mi), é a mesma `BR0SKGCTF003` que o XML passou a
   identificar em 09/07. A regra 1 a trata como classe viva e soma o PL de julho por
   cima do de setembro.
3. **Carteira velha entra como se fosse de hoje.**
   - O HGI ATIV entra com a carteira de 03/07/2026 (a memória parou lá).
   - As Seniores I a IV entram com PL zero de 07/02/2025: não somam, mas esticam a
     janela.
   - Não há corte de idade: uma classe que deixou de mandar arquivo continua no AUM com
     o último PL.
4. **Receita de gestão cobre 21% do AUM.** Só HGI ATIV (1%), Xeque-Mate (1,8%) e DAMA
   (1%) têm taxa de gestão cadastrada. O número de R$ 1,09 mi não é a receita da casa;
   é a receita desses três. Não entra performance, não há período (é anualizada sobre o
   PL de hoje), e é a taxa do fundo, não a parte da gestora.
5. **A captação do FII HIGH inclui o dinheiro dos outros fundos da casa.** Quando o DAMA
   subscreve a Senior V, o FII HIGH registra captação e o DAMA não registra nada (a
   cota dele não muda): no consolidado da casa, o fluxo aparece como dinheiro novo.
6. **"Gestora não informada" e "sem tipo"** são fatias reais da tela: o HIGH Multi não
   tem tipo em carteira nenhuma (16% do AUM) e entra na gestora por nome.
7. **Tipo 431 sem rótulo.** `FUND_TYPE_LABELS` só conhece 331, 348, 374 e 1353; o DAMA
   aparece como "Tipo 431".
8. **CDI e Selic iguais.** As duas séries guardam 0,050788% a.d. no último dia; o SGS 11
   é a Selic diária, que coincide com o CDI na maior parte dos dias, mas são duas séries
   e não podem ser trocadas uma pela outra sem dizer.
9. **O mercado parado não avisa.** A tela mostra a última cotação sem dizer que tem um
   mês. O Focus que falha some sem aviso.
10. **IPCA carimbado no dia 1º.** A série do BCB guarda a variação de setembro em
    01/09. Quem ler a série sem a regra 14 vê o mês inteiro no primeiro dia.

---

## 7. O que NÃO trazer

| No sistema anterior                                                                                | Por que existe                                        | Na plataforma nova                                                                                                                                                   |
| -------------------------------------------------------------------------------------------------- | ----------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AUM somando a carteira mais recente de cada classe, sem idade máxima nem desconto de fundo da casa | A carteira vinha de fora e chegava em dias diferentes | AUM numa data, com a cota oficial ou gerencial daquela data; classe sem dado na data aparece como pendência; "bruto" e "líquido de fundos da casa" são duas métricas |
| `classKey` como identidade da classe                                                               | Não havia cadastro                                    | Classe do cadastro (o BRAVE é uma classe só)                                                                                                                         |
| Captação deduzida da variação de cotas                                                             | Não havia passivo                                     | Captação do passivo (aplicações e resgates do escriturador ou do administrador); a variação de cotas vira conferência                                                |
| Receita de gestão = PL de hoje × taxa                                                              | Não havia apropriação                                 | Receita apropriada dia a dia pelo motor de taxas (pacote livro-piloto-dama), com a performance e a divisão por gestora                                               |
| Gestora deduzida da carteira e casada por nome                                                     | A carteira era a única fonte                          | Gestora no cadastro do fundo (ADR 0005); o nome da carteira só confere                                                                                               |
| Sincronização de mercado por botão                                                                 | Não havia agendador                                   | Coleta agendada, com data da última cotação e alerta de atraso                                                                                                       |
| Focus buscado na hora e não guardado                                                               | —                                                     | Guardado, com data de coleta (o Focus muda toda semana e a série histórica é o que vale)                                                                             |
| Fontes estrangeiras sem uso na carteira (FRED, Twelve Data, World Bank)                            | Painel macro global                                   | Trazer só se a página Mercado as pedir                                                                                                                               |

---

## Respostas às perguntas específicas

### AUM

- **Definição:** soma do PL (`netWorth`, o `patliq` do XML ou o PL líquido da memória) da
  carteira mais recente de cada fundo × classe, em ou antes da data de referência
  (regra 1).
- **Fundos e classes:** todos os que já tiveram carteira, inclusive classe zerada (PL 0)
  e classe que parou de mandar arquivo.
- **Fundo da casa dentro de fundo da casa:** **não trata**. Conta duas vezes, R$ 118,3
  mi em 28/09 (armadilha 1).
- **Datas diferentes:** usa a última de cada classe até a data e declara a janela.
- **XML ou memória:** o que houver. No mesmo dia, o XML prevalece porque substitui a
  memória na gravação; em dias diferentes, vale o mais recente, de qualquer origem.
- **Quebras:**
  - por gestora: regra 9;
  - por tipo: regra 11, com o `tipofundo` do XML ANBIMA ou da ficha;
  - por administrador: o nome do header (BTG aparece com dois nomes);
  - **por mesa: não existe no Big Numbers**. A mesa existe só no cadastro de ativos
    (§29), por posição, e não é somada no dashboard.

### Receita de gestão

- **Fórmula:** Σ PL × taxa de gestão anual (% do cadastro), por classe. Não tem período:
  é a receita de um ano se o PL ficasse parado. Ver o código em
  `carteiras-helpers-trecho.ts.txt`.
- **Performance:** não entra (nenhum fundo tem a taxa cadastrada).
- **Gestora ou fundo:** é a taxa que o fundo paga, sem dividir entre gestoras do grupo
  nem descontar distribuidor.

### Captação líquida

- **Origem:** variação da quantidade de cotas × cota do dia, carteira a carteira (regras
  6 a 8). Não usa o passivo (`fund_redemptions`) nem a movimentação do XML.
- **Amortização e rendimento:** não aparecem, porque a quantidade fica parada.
- **Grupamento:** reconhecido e excluído.

### Gestoras

- Regra 9.
- **Fundo com mais de uma gestora:** não existe no modelo. Cada fundo tem uma gestora, a
  de hoje.

### Maiores variações do dia

**Não existem.** O Big Numbers compara o AUM com 30 dias, fim do ano e 12 meses (regra 4).
A comparação D0 × D-1 existe só **por fundo**, na carteira (`compararCarteiras`, posição a
posição: entrou, saiu, mudou PU ou quantidade); está no pacote livro-piloto-dama.

### Mercado

Seções 3 e 4:

- **Curvas:** não há DI, pré nem IPCA, nem interpolação, nem base 252 de vértices. A
  única curva é a do Tesouro americano, por vértice, sem interpolação.
- **Calendário macro:** não existe.

### Dia da operação

- **Arquivo esperado:** não existe. O fechamento sabe só que uma classe "já foi vista" e
  não tem carteira na data. Não há administrador por fundo, horário nem prazo.
- **Arquivo atrasado:** ninguém é cobrado. A linha fica "Não recebida", com os dias sem
  carteira.
- **Eventos, liquidações e resgates do dia:**
  - o painel operacional mostra as **obrigações** do fundo (`fund_events`, 12 próximas;
    hoje 1 cadastrada);
  - mostra as **filas de atividades** e a **esteira** (operações em andamento e
    movimentos fora da esteira);
  - mostra os **desenquadramentos** do compliance.
  - Liquidação e resgate do dia não aparecem no painel; resgates programados estão na
    tela de passivo do fundo, e nenhum fundo tem resgate cadastrado.
- **Contratos a vencer:** documentos do fundo de tipo `contrato_…` (grupo "gestao") com
  data de fim (`fund_documents.vigencia_fim`), vencidos ou a vencer em até 60 dias, de
  todos os fundos (regra 12). **Há 0 documentos cadastrados**,
  então o quadro está sempre vazio.

### Painéis salvos e catálogo

**Não existe** painel configurável nem lista de métricas com definição. O que existe é a
seção 3 do AGENTS.md de cada módulo, em texto.

**Números que o sistema mostra em mais de um lugar com definições diferentes** (para o
catálogo nascer com uma por número):

| Número             | Onde e como                                                                                                                                                                 | Diferença                                                                                           |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| **AUM / total**    | Big Numbers: soma de PL das classes vigentes. Ativos (§18): soma das **posições** das carteiras vigentes (R$ 467,8 mi no caso do §18). Lista de fundos: PL por fundo        | PL × soma de posições; a de posições inclui o look-through da MZ (§18) e exclui a receber e a pagar |
| **Caixa**          | Big Numbers: posições do segmento "caixa". Liquidez: nível D0 (caixa + compromissada + zeragem). Resgates: o D0 da liquidez ou um valor manual. Extrato (§27): não há saldo | Três "caixas de hoje"                                                                               |
| **Captação**       | Big Numbers: variação de cotas × cota, compensada por fundo. Extrato (§27): aplicação e resgate pela mesma variação, **por classe**                                         | A migração entre classes se anula num e aparece no outro                                            |
| **Retorno**        | Performance, panorama, risco, lista e relatório: cota ajustada por grupamento e eventos. Gráfico da cota: cota divulgada                                                    | Intencional, mas precisa estar no nome ("cota patrimonial ajustada")                                |
| **Taxa de gestão** | Big Numbers: PL × taxa anual. Taxas do fundo: apropriação diária sobre o PL anterior, base 252                                                                              | Estimativa anual × apropriação do mês                                                               |
| **Fundos**         | Big Numbers e lista: CNPJ. Ativos: "carteiras" (classes)                                                                                                                    | §18                                                                                                 |
| **Cota**           | Sempre patrimonial (PL ÷ quantidade), §23                                                                                                                                   | Num FII listado, a cotação em bolsa é outro número                                                  |

---

## Decisões pendentes

1. **AUM bruto ou líquido de fundos da casa** como o número da capa. A diferença em
   28/09 é R$ 118,3 mi.
2. **Classe parada:** até quantos dias sem carteira uma classe ainda entra no AUM.
3. **Taxas:** cadastrar a taxa de gestão dos 7 fundos sem ela, para a receita deixar
   de cobrir só 21% do AUM.
4. **Curvas brasileiras:** de onde vêm (ANBIMA ETTJ ou B3), já que o sistema anterior
   não tem nenhuma.

---

## Decisões do usuário (09/11/2026)

1. **AUM na capa:** só o bruto, sem o líquido de fundos da casa. A tela diz que ele conta duas
   vezes a cota de um fundo da casa dentro de outro.
2. **Classe parada:** sem corte. Ela entra no AUM e a tela marca a idade de cada classe;
   acima de 5 dias úteis, a idade aparece em terracota.
3. **Curvas brasileiras:** ANBIMA ETTJ (pré, IPCA e inflação implícita), com coleta agendada.
   Entra na fase B.
4. **Construção em fases:**
   - **A:** catálogo de métricas, Visão da gestora e Dia da operação;
   - **B:** Mercado;
   - **C:** Painéis salvos.
5. **Taxas de gestão:** pendente com o usuário. O cadastro novo tem a taxa do HGI ATIV e do
   DAMA; falta a do Xeque-Mate (1,8% no sistema anterior) e a dos outros fundos.

## Números de aceitação conferidos (fase A, 28/09/2026)

| Número                            | Sistema anterior            | Plataforma nova   | Por quê                                                                                      |
| --------------------------------- | --------------------------- | ----------------- | -------------------------------------------------------------------------------------------- |
| AUM bruto                         | R$ 478.702.933,29           | R$ 474.133.489,04 | −R$ 4.569.444,25: a classe do BRAVE contada duas vezes lá é uma só no cadastro (armadilha 2) |
| AUM 30 dias antes                 | R$ 481.977.263,62           | R$ 477.407.819,37 | A mesma classe do BRAVE                                                                      |
| AUM no fim de 2025                | R$ 442.721.924,31           | R$ 442.721.924,31 | Igual                                                                                        |
| AUM 12 meses antes                | R$ 414.614.860,50           | R$ 414.614.860,50 | Igual                                                                                        |
| HIGH GESTAO E INVESTIMENTOS       | R$ 202.966.000,04, 4 fundos | O mesmo           | Igual                                                                                        |
| HIGH ASSET                        | R$ 275.736.933,25           | R$ 271.167.489,00 | A classe do BRAVE                                                                            |
| Receita de gestão estimada        | R$ 1.094.151,71             | R$ 882.231,39     | Falta a taxa do Xeque-Mate (1,8%) no cadastro novo                                           |
| Captação líquida, 11 dos 12 meses | Ver seção 5                 | Iguais ao centavo | —                                                                                            |
| Captação de 07/2026               | entradas R$ 13.734.429,17   | R$ 9.163.217,89   | A classe nova do BRAVE virava emissão lá                                                     |

## Divergências

| Sistema anterior                                     | Plataforma nova                                                                                          | Por quê                                   |
| ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| A classe é o `classKey` (o BRAVE contava duas vezes) | A classe é a do cadastro                                                                                 | "Não trazer"                              |
| A classe zerada e encerrada entra e estica a janela  | A classe encerrada no cadastro até a data sai da lista, da janela e do fechamento                        | Armadilha 3                               |
| Gestora pela ficha e pela carteira                   | Gestora pelo cadastro do fundo e depois pela carteira, com a mesma regra de CNPJ e nome                  | O cadastro é a ficha                      |
| Administrador pelo nome (o BTG aparece com dois)     | Administrador pelo CNPJ, com o nome mais longo como rótulo                                               | Mesmo problema da gestora                 |
| Receita sobre o AUM, sem cobertura                   | Receita com o % do AUM coberto, selo "estimado"                                                          | Armadilha 4                               |
| Captação deduzida das carteiras                      | Igual, com selo "estimado", até haver passivo                                                            | Sem passivo não há fonte melhor           |
| "Fechamento validado" = conferido pelo analista      | Com livro: a cota gerencial confere com a oficial; sem livro: a carteira conciliou                       | Pacote livro-e-cota-gerencial             |
| Não há maiores variações do dia                      | Variação da cota contra a carteira anterior da mesma fonte, as 5 maiores                                 | Pedido da página; métrica `variacao_cota` |
| Não há AUM por mesa                                  | Exposição própria por mesa (soma de posições, não de PL)                                                 | ADR 0012; métrica `exposicao_por_mesa`    |
| `eventosDeCota`, sem código no pacote                | Reescrita a partir da regra e dos testes (fator ≥ 1,5 com a cota compensando, PL parado com 2% de folga) | Função sem código não se porta            |

## Testes portados

- `receita-gestao.test.ts`: os 12.
- `gestoras.test.ts`: os 11; o do filtro está em `houseSchemas.test.ts`.
- `fechamento.test.ts`: os 13.
- `eventos-de-cota.test.ts` (pacote carteiras-reconstrucao): 6 dos 7. O do ajuste de cota não
  se aplica.
- Novos:
  - carteira vigente e AUM bruto;
  - variação do AUM;
  - rótulo do tipo;
  - quebras;
  - exposição por mesa;
  - catálogo de métricas;
  - dias úteis entre datas.
- Ficam para a fase B: `governanca.test.ts` (contratos a vencer, que vão para Atividades ›
  Agenda) e `indexReturn`, que não tem teste e precisa de um antes.

## Fase B: Mercado (09/11/2026)

Decisões do usuário:

- só as séries brasileiras, sem chave de API;
- coleta por script e botão, sem agendador interno;
- migration `market_data` aprovada.

Fica assim:

- **Séries do BCB:** CDI (SGS 12), Selic diária (11), Selic meta (432), IPCA (433), IGP-M (189),
  INCC (192), dólar (1) e euro PTAX (21619), desde 2021.
- **Focus:** IPCA, Selic, PIB Total, Câmbio e IGP-M, desde 2025, guardado pela data da pesquisa.
- **Curva:** a ETTJ da ANBIMA, com prefixada, real e inflação implícita.
- **Primeira coleta (09/11/2026):** 8 séries, cerca de 11,6 mil pesquisas do Focus e 6 dias de
  ETTJ (03/11 a 06/11/2026 e os dois anteriores). A segunda coleta não duplicou nada.
- **Conferência contra a seção 5 do pacote:** o CDI de 0,050788% a.d. bate com o sistema
  anterior.

Divergências da fase B:

| Sistema anterior                                                           | Plataforma nova                                                                              | Por quê                                                                           |
| -------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Fontes estrangeiras (Frankfurter, Treasury, FRED, Twelve Data, World Bank) | Fora                                                                                         | Decisão do usuário: a página Mercado pede as brasileiras                          |
| Focus buscado na hora, falha silenciosa                                    | Focus guardado com a data da pesquisa; a falha aparece na coleta                             | "Não trazer" e armadilha 9                                                        |
| Sincronização sem rotina e sem aviso de atraso                             | Coleta por script ou botão; a série atrasada aparece em terracota                            | "Não trazer" e armadilha 9                                                        |
| `insert` que ignora o ponto existente em silêncio                          | O ponto existente com outro valor é revisão da fonte: não sobrescreve e vira aviso na coleta | Regra de dado 5 (corrigir não apaga)                                              |
| Sem curva brasileira                                                       | ETTJ da ANBIMA (decisão do usuário), com histórico só a partir da primeira coleta            | A ANBIMA guarda poucos dias                                                       |
| Variação em % de toda série de nível                                       | A taxa em nível (Selic meta) varia em pontos percentuais                                     | Razão entre duas taxas não diz nada (`buildTile` já usava pontos-base para juros) |
| `indexReturn` sem teste                                                    | Portado com testes da regra 14 (pro rata die) e da regra 15 (janela comparável)              | Pacote, seção 2                                                                   |

Ainda não feito:

- calendário macro, sem fonte definida.

Feito em 11/11/2026 (ADR 0005, adendo "Índices, curvas e calendários"): a tela Cadastro ›
Índices, curvas e calendários, com nova série do SGS, correção de ponto por aprovação e
feriados por praça.

## Fase C: Painéis salvos (09/11/2026)

O sistema anterior não tinha painel configurável nem catálogo (seção "Painéis salvos e
catálogo"): não há regra a portar. Decisões do usuário: migration `management_panels`
aprovada e o painel compartilhado abre para qualquer pessoa logada que tenha o link, só para
leitura.

- **Cartões:** cada um é uma métrica do catálogo. São 12 tipos: os números da Visão da
  gestora, do Dia da operação e do Mercado.
- **Números:** a tela busca cada cartão no contrato público do módulo dono. O painel não
  recalcula nada.
- **Teste no navegador:**
  - um painel com AUM bruto, variação do AUM de uma gestora, IPCA de 12 meses e Focus do IPCA
    foi criado, salvo, compartilhado e arquivado;
  - não foi possível testar a visão de outra pessoa (só há um usuário no ambiente local); as
    regras estão nos testes.

---

## Ajustes da Visão da gestora (16/11/2026)

Pedidos do usuário de 16/11/2026:

- **Tipo de fundo:** passa a ser o perfil do fundo, o mesmo do Enquadramento, e não mais o código
  ANBIMA cru. Vale o perfil configurado ou, sem configuração, o sugerido pelo código. Com isso:
  - FII (1353 e 374) somam juntos;
  - o FIAGRO, que divide o 374 com o FII, fica separado pela configuração;
  - o gráfico se chama "Por tipo de fundo (Anbima)".

  Configurações gravadas:
  - DAMA como FII: o tipo 431 da carteira não está na tabela;
  - HIGH FIAGRO como FIAGRO.

- **Administrador:** vale o do cadastro do fundo e, sem ele, o da carteira. A memória de cálculo
  vem sem administrador. Correções no Cadastro › Fundos (fonte `manual`):
  - FII BTOWERS: administrador Vórtx (22.610.500/0001-88). Não havia administrador no cadastro
    nem nas carteiras;
  - HIGH MULTIESTRATÉGIA FIF: administrador e custodiante só com o nome "Vórtx", agora com o
    CNPJ;
  - HIGH MULTIESTRATÉGIA FIF: tipo ANBIMA 331 (Multimercado), que faltava no cadastro e na
    carteira.
- **Topo:** a pergunta da página deu lugar a um resumo em frase com:
  - o AUM, o Year to Date e a data da carteira mais recente;
  - as carteiras do dia (Dia da operação);
  - os rompimentos de enquadramento e os fundos sob pressão de liquidez.
- **Textos:**
  - "Desde o fim do ano" virou "Year to Date";
  - saiu o aviso de composição do AUM;
  - "Carteiras que entraram no AUM" virou "Fundos e Carteiras", com a coluna "Última Carteira" e
    sem a fonte e os dias úteis;
  - "Exposição por mesa" virou "Exposição por mesa (Ativos)", sem a descrição;
  - a descrição de "Filas por área" foi encurtada.
- **Removido:** o rótulo pelo código ANBIMA (`fundTypeLabel`), que ficou sem uso.

### Abas e datas do Dashboard Geral (16/11/2026)

- "Visão da gestora" passa a "Asset" e "Dia da operação" passa a "Operações".
- A aba "Painéis salvos" saiu da navegação, e as rotas `/inicio/paineis` saíram junto. O módulo
  `management/panels` (API e componentes) e os painéis gravados ficam, sem tela.
- A data das abas Asset e Operações se escolhe por um calendário na própria página e abre no dia
  de hoje, mesmo com carteiras atrasadas. Cada classe entra com a carteira mais recente até o
  dia, e a página mostra a data da última carteira. Antes, a Asset parava na última carteira do
  sistema e Operações oferecia um link para o dia dela.

### Operações, Mercado e barra lateral (16/11/2026)

- **Barra lateral:** o topo traz o logotipo Highpar (`public/brand/highpar-logo.png`, branco).
  Recolhida, a barra continua com o "H".
- **Mercado:** saem o aviso de série atrasada e a pergunta da página.
- **Operações, o que saiu:**
  - o quadro "PL recebido";
  - o cartão "Controles do dia" (componente removido);
  - o cartão "Cota oficial contra gerencial".
- **Operações, enquadramento:** "Carteiras do dia" ganha a coluna "Enquadramento". Ela mostra o
  resultado da última avaliação do fundo, sobre a carteira mais recente, com a data lida:
  - "Enquadrado";
  - "Com alerta" (só rompimento de alerta);
  - "Desenquadrado" (rompimento bloqueante);
  - "Não avaliado".
- **Operações, eventos próximos:** dois quadros novos, lidos de `/investment/closing/upcoming`,
  com horizonte de 7, 30 ou 90 dias:
  - "Eventos Próximos Fundos": as ocorrências pendentes da agenda do fundo, inclusive as
    vencidas, como "Atrasado";
  - "Eventos Próximos Ativos": os vencimentos das carteiras mais recentes e os pagamentos por
    vir dos eventos de ativos aprovados.
- **Operações, equipe:** filas e esteira viram um painel que se atualiza a cada minuto, no
  lugar dos dois cartões de lista:
  - totais da equipe;
  - barra por área (na fila, com alguém e atrasados);
  - carga por pessoa por faixa de prazo;
  - esteira em colunas por etapa.

## Captação registrada, e não deduzida (26/11/2026)

O usuário apontou que a plataforma tratava o crescimento do AUM como captação, o que não procede. As regras 6 a 8 (captação = variação da quantidade de cotas × cota do dia) e a função `monthlyNetFlows` **saíram**: captação é o dinheiro que entrou e saiu de fato, e só vale o que foi lançado.

- **Onde se lança:** Fundos › Carteira › Movimentações (`/investment/capital-flows`). Aporte e resgate por classe, com data e valor; só de acréscimo, o erro se anula com motivo. Pede `gerir_passivo`.
- **O condomínio decide:** o fundo **fechado** capta só em nova oferta (aporte com a oferta identificada; não há resgate); o **aberto**, em aplicação e resgate. Sem condomínio no Cadastro, nada se lança. Os 9 fundos que estavam sem condomínio receberam uma sugestão pelo perfil (FII, FIAGRO, FIDC e FIP, fechado; multimercado, aberto), a conferir em Cadastro › Fundos.
- **No dashboard:** a captação líquida de 12 meses e a tabela mensal somam os lançamentos (o selo **manual** vale no catálogo, mas saiu dos cards do dashboard, ver o ajuste de 26/11/2026 abaixo). Sem nenhum lançamento aparece "—" (sem registro), e não captação zero; o card diz quantos fundos têm lançamento.
- **Catálogo:** a métrica `captacao_liquida_estimada` virou "Captação líquida registrada" (o id ficou, porque painéis salvos o usam).
- **Primeiros cards:** saíram os selos de estado do AUM e das variações, entrou o card com o número de fundos, e saiu o texto "Última carteira" do topo.

### Ajustes de texto e de fundo por linha (26/11/2026)

- **Cards de receita, taxa média e captação:** sem selo (Estimado/Manual) e sem as descrições de cobertura do AUM, "sobre o AUM com taxa" e "Nenhum aporte ou resgate lançado nos fundos". Sem lançamento, o valor continua "—".
- **Descrições:** "Captação líquida por mês" ficou sem descrição; "Maiores variações de cota" passou a "Contra a carteira anterior."
- **Quebras (BarList):** o valor não quebra mais; com um nome longo (por exemplo, o administrador BTG), o valor desce para a linha de baixo.
- **Fundos e Carteiras:** uma linha por **fundo**, com as classes juntas (o PL é a soma delas; "N classes" aparece ao lado do nome). Ganhou a coluna "% do AUM". A soma e o % vêm da API (`fundos_no_aum`, motor `byFund`); `carteiras`, por classe, segue na API e no CSV exportado. A "Última Carteira" do fundo é a mais antiga entre as classes, e o fundo fica marcado como parado se alguma classe estiver parada.
- **Fundos, maiúsculas:** o nome do fundo aparece em caixa alta nessa tabela, como na lista de fundos.

### Mercado: comparação de datas sai e entram os gráficos de juros e inflação (26/11/2026)

- **Saiu:** a comparação com outra data (campo, botão, valor nos cards e curva tracejada). A API perdeu o parâmetro `comparar` e os campos `comparado` e `curva_comparada`.
- **Entrou:** a seção "Juros e inflação no tempo" (`GET /registration/market/history`), com o período em 12 meses, 3 anos ou tudo (desde 2021):
  - **Juros:** a Selic meta em degraus, o CDI acumulado em 12 meses e a Selic de fim de ano projetada pelo Focus.
  - **Inflação:** o IPCA acumulado em 12 meses, com a projeção do Focus para o ano; IGP-M e INCC se ligam por botão. O IGP-M também leva a projeção do Focus.
- **Onde mora a conta:** `utils/history.ts` (puro, com testes): `changePoints`, `rollingDaily12m`, `rollingMonthly12m`, `focusYearEnd`. A tela só desenha. O acumulado é o mesmo do resumo de séries (produto de (1 + taxa) na janela), conferido contra `indexReturn` no teste, e o IPCA de 12 meses do último ponto bate com o card.
- **O que não vira ponto:** o CDI em 12 meses só aparece a partir de 04/01/2022 (a série guardada começa em 04/01/2021, então antes disso a janela estaria pela metade), e um mês faltando na janela da inflação não gera acumulado de menos de 12 meses.
- **Projeção do Focus:** a pesquisa mais recente até a data, um ponto por ano de fim de ano, até o ano seguinte (a inflação em 1º de dezembro, que é a data de referência dela; a Selic em 31 de dezembro). Aparece tracejada e na dica só perto do ponto.
- **Componente:** `MultiLineChart` em `shared/components/ui` (várias séries no mesmo eixo, degrau, projeção, dica por série), com story e geometria testada em `chartScale`.

### Mercado: câmbio e juro real (26/11/2026)

A seção passou a se chamar "Séries no tempo" e ganhou dois cartões, mais um número no topo.

- **Câmbio:** o dólar (PTAX venda) em linha, com o câmbio de fim de ano projetado pelo Focus tracejado; o euro liga por botão. Os pontos são os do SGS, sem conta.
- **Juro real:** duas medidas, as duas no catálogo (ADR 0008):
  - **Esperado** (`juro_real_esperado`, selo estimado): a cada pesquisa do Focus, ((1 + Selic meta) ÷ (1 + IPCA esperado) − 1). O Focus projeta anos de calendário, então o IPCA dos 12 meses à frente compõe a mediana do ano corrente e a do seguinte pela fração do ano já decorrida: (1 + ano)^(1 − f) × (1 + ano seguinte)^f − 1. A Selic é a meta vigente no dia da pesquisa.
  - **Realizado** (`juro_real_realizado`, selo oficial): a cada mês, o CDI em 12 meses (no último dia com CDI do mês) contra o IPCA em 12 meses do mesmo mês. Começa em 01/2022, pelo mesmo motivo do CDI em 12 meses.
- **Topo da aba:** cartão "Juro real esperado" com o selo Estimado, pela mesma função da série (`expectedRealRateAt`): o número do cartão e o último ponto do gráfico são o mesmo. Em 26/11/2026: 8,20% a.a., com Selic meta de 13,75% e IPCA esperado de 5,12% (pesquisa de 19/11).
- **O que o juro real esperado não é:** não é a taxa real de mercado (NTN-B, IPCA +), que sai da curva ETTJ real; e usa a Selic meta, e não o CDI, para ter um número por decisão do Copom. A subtração simples (Selic − IPCA) não serve: o teste trava a conta composta.
- **Mudanças na API:** `GET /registration/market/history` traz `juro_real` (`esperado`, `realizado`) e `cambio` (`dolar`, `euro`, `dolar_focus`); `GET /registration/market/overview` traz `juro_real_esperado` e as duas métricas novas em `metricas`.
- **Dica do gráfico:** o valor de cada série vale por alguns dias depois do último ponto (4 nas séries diárias, para o fim de semana; 31 nas mensais, para o mês seguinte), e o juro real realizado, que é mensal num gráfico de datas diárias, define o seu.

### Mercado: quadro de variação mensal (26/11/2026)

Pedido do usuário: um quadro visualizador mensal para CDI, INCC, IPCA e IGP-M, no fim das séries no tempo.

- **O quadro:** um índice por vez (botões CDI, INCC, IPCA e IGP-M, nessa ordem), com um ano por linha (o mais recente primeiro), um mês por coluna e a coluna "No ano". Todo o histórico guardado (desde 2021). O menos tipográfico marca a variação negativa, sem cor (o retorno negativo é sinal, e não cor).
- **A conta** (`utils/monthly.ts`, pura, com testes; rota `GET /registration/market/monthly`):
  - **Inflação:** a variação do mês publicada pelo BCB, sem conta.
  - **CDI:** o produto de (1 + taxa) dos dias do mês, − 1.
  - **No ano:** o produto dos meses que existem, − 1; no ano corrente, o ano até agora.
- **Mês em andamento:** só o último mês do CDI pode ser parcial (faltam dias úteis até o fim do mês). Ele sai com asterisco e uma nota ("CDI de 11/2026, até 25/11/2026: mês em andamento"), e o acumulado do ano também leva o asterisco. Os meses anteriores valem como completos, porque o calendário da plataforma e o da fonte podem divergir num feriado antigo e marcar mês fechado como aberto.
- **Mês sem ponto:** a inflação do mês ainda não publicada, e os meses futuros do ano, ficam vazios ("—"), e não zero.
- **Conferência:** os acumulados de CDI batem com os oficiais (2021, 4,42%; 2022, 12,39%; 2023, 13,04%; 2024, 10,88%), o IPCA de 2021 dá 10,06%, e os 12 últimos meses do IPCA compostos dão 4,628%, o mesmo número do card de séries.
- **Catálogo:** nova métrica `variacao_mensal_indice` (selo oficial; dono Controller). A lista "Definições dos números" saiu da tela (ver o ajuste abaixo); as definições seguem no catálogo e na resposta do overview (`metricas`).

### Mercado: ajustes finais da aba (26/11/2026)

- **Título e botão na mesma linha:** o "Coletar agora" subiu para o cabeçalho da página (`PageHeader`, na ação), ao lado do título "Mercado", e a linha em branco acima dos cartões acabou. O cabeçalho vive no `MarketOverview`, então o botão e o título aparecem mesmo enquanto os números carregam.
- **Sem selos nos cartões do topo:** saíram o Oficial dos cartões de série e o Estimado do juro real esperado. O selo continua no catálogo de métricas.
- **Última coleta num menu suspenso discreto:** o cartão "Coleta" virou uma linha miúda no pé da página ("Última coleta 26/11/2026, 15:54"), que abre com o gatilho, o resultado das fontes, as revisões e o aviso de que não há agendador. Se a última coleta teve fonte com falha ou revisão, a linha fica em terracota e diz quantas fontes falharam, para não passar despercebida fechada.
- **Definições dos números:** a lista saiu da aba.

### Operações e Asset: data no título, sem duplicar e filas em tabela (26/11/2026)

- **Operações, a data:** o seletor subiu para a linha do título, com o rótulo "Data" ao lado do campo, como o botão da aba Mercado. O texto "Última carteira no sistema: dd/mm" saiu. O cabeçalho vive no `DayOverview`, então título e data aparecem mesmo enquanto os números carregam.
- **Asset sem duplicar:** saíram os cards "Filas por área" e "Esteira de operações", que já existem em Operações. Os componentes `QueueCounters` e `OpenOperationsCard` ficaram sem uso e foram apagados.
- **Exposição por mesa (Ativos) numa grade 2 × 2:** com a saída dos dois cards ela ficaria sozinha numa linha. As quatro composições do AUM (gestora, tipo de fundo, administrador e exposição por mesa) agora formam uma grade de duas colunas. A exposição vem do módulo dos ativos e entra pelo `composition` do `HouseOverview`, para o módulo dos fundos não importar o dos ativos (ADR 0006).
- **Filas por área (Operações) em tabela:** colunas nomeadas "Na fila", "Com alguém", "Atrasados" e "Espera média" (com a máxima embaixo). Sob o nome da área, uma barra fina compara o tamanho das filas. O atrasado é número em terracota, e não uma segunda barra; zero atrasado vira "—". Substitui as duas linhas de texto corrido ("108 abertos · 108 na fila · 0 com alguém · espera média…").
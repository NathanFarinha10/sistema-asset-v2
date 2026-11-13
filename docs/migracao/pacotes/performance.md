# Pacote de migração: performance e benchmark

Resposta ao pedido de base "Performance e benchmark". Cobre:

- o retorno da cota e as estatísticas (`computeReturnStats`, `carteiras-helpers`);
- a cota ajustada por eventos (`ajustarCotaPorEventos`, §20 e §21);
- a comparação com o benchmark (`lib/performance-*`, §23);
- o retorno de índice (`indexReturn`, `market-helpers`);
- a atribuição (`computeAttribution`);
- as quatro telas que leem tudo isso, cada uma com a sua janela.

- **Origem:** Sistema Asset em 12/11/2026, branch `main` sobre o commit `71a611b`.
  Os eventos de cota e a janela do benchmark estão na árvore de trabalho e não
  foram commitados.
- **Números conferidos no banco de produção** com um script só de leitura, que
  usa as mesmas funções puras da tela. Nada foi gravado. Os quatro números que
  vocês já conferiram saem iguais:

  | Fundo    | Ajustado | Sem ajuste |
  | -------- | -------- | ---------- |
  | HGI ATIV | +83,5%   | +8,4%      |
  | DAMA     | −7,4%    | −18,0%     |
  | B2C      | +20,2%   | −25,7%     |
  | HGAG11   | −14,5%   | −79,2%     |

**Resumo honesto:**

- **Motor:** existe um só, `computeReturnStats` sobre a cota ajustada, e está
  certo no essencial.
- **Janelas:** não existe uma definição de janela. São **quatro**, uma por tela,
  e duas delas moram dentro de componente ou de action, sem teste.
- **Benchmark por fundo:** **não existe**. O campo de texto está vazio nos 7
  cadastros. A tela usa o CDI, ou o índice que o usuário escolher.
- **Benchmark composto:** não existe (nem IPCA + x%, nem % do CDI).
- **Consolidado da casa:** não existe retorno da gestora nem de portfólio.
- **Atribuição:** existe só de um dia para o outro, sem teste.

Arquivos que acompanham o pacote (pasta `performance/`):

| Arquivo                                                                      | O que é                                                                                                                                                                                                                 |
| ---------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `codigo/carteiras-helpers-retorno-trecho.ts.txt`                             | **O corpo** de `eventosDeCota`, `fatoresDePagamento`, `ajustarCotaPorEventos` e `computeReturnStats`, com os tipos (`ReturnPoint`, `ReturnStats`, `PagamentoDeCota`, `EventoDeCota`)                                    |
| `codigo/eventos-de-cota.test.ts.txt`                                         | 15 testes: grupamento, desdobramento, emissão, reavaliação, pagamento ao cotista, composição dos eventos, estatísticas                                                                                                  |
| `codigo/performance-helpers.ts.txt`, `performance-types.ts.txt`              | Tudo o que `lib/performance-*` exporta: `benchmarkSeries`, `benchmarkBetween`, `compareToBenchmark`, `cobreInicio`, `janelaComparavel`, `retornoEntre`, `retornoPU`, `anualizar`, `dataMaisProxima`, `resumoComparacao` |
| `codigo/performance.test.ts.txt`, `performance-janela-benchmark.test.ts.txt` | 17 + 6 testes                                                                                                                                                                                                           |
| `codigo/performance-actions.ts.txt`                                          | Performance por ativo (PU), opções e cobertura do benchmark                                                                                                                                                             |
| `codigo/indice-benchmark-trecho.ts.txt`                                      | `indexReturn` (taxa diária, inflação mensal pro rata, índice de nível), `benchmarkAtDates`, `fetchBenchmarkForDates`. **Sem teste**                                                                                     |
| `codigo/aba-performance-trecho.tsx.txt`                                      | A janela e a comparação da aba Resultados › Performance. **O cálculo está no componente**                                                                                                                               |
| `codigo/lista-e-demonstracoes-trecho.ts.txt`                                 | `cotaReturns` (dia, mês e ano da lista de fundos; privada, sem teste) e a rentabilidade mensal das Demonstrações (**sem ajuste de eventos**)                                                                            |
| `codigo/relatorio-mensal-trecho.ts.txt`                                      | As quatro janelas do relatório mensal                                                                                                                                                                                   |
| `codigo/atribuicao-trecho.ts.txt`                                            | `computeAttribution` e `fetchFundAttribution`. **Sem teste**                                                                                                                                                            |
| `codigo/lacunas-trecho.ts.txt`                                               | `lacunasNaSerie`, a defesa contra lacuna na importação da memória (testada em `memoria-calculo.test`)                                                                                                                   |
| `codigo/exportar-performance-plataforma.ts.txt`                              | O script que gerou a exportação                                                                                                                                                                                         |
| `exportacao/performance.json`                                                | As 17 classes. Para cada uma: estatísticas da série inteira, ajustadas e sem ajuste; comparação com o CDI no trecho comparável; as sete janelas com a data-base de cada uma; lacunas; benchmark cadastrado; eventos     |
| `exportacao/mensal.csv`                                                      | 583 meses: retorno ajustado, retorno sem ajuste (o das Demonstrações) e CDI, com o mês parcial marcado                                                                                                                  |

---

## 1. Regras de negócio

| #   | Regra                                                                                                                                                                                                                                                                                                                                                                                                                                                    | Seção    | Caso real                                                                                                                            |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | **Toda cota é patrimonial** (PL ÷ quantidade, como o administrador ou a memória divulgam), e a tela diz "Cota patrimonial". Não há cota a mercado.                                                                                                                                                                                                                                                                                                       | §23      | Num FII listado, a cotação em bolsa é outro número.                                                                                  |
| 2   | **O retorno é sempre sobre a cota ajustada.** A cota gravada é a divulgada; quem calcula retorno chama `ajustarCotaPorEventos`, que leva o passado à escala de hoje. Valem a mesma série o panorama, a aba Performance, o risco, a lista de fundos e o relatório mensal (janelas de ano, 12 meses e início). **Exceções:** as Demonstrações, a atribuição e o "no mês" do relatório mensal (armadilha 2).                                                | §20, §21 | —                                                                                                                                    |
| 3   | **Grupamento e desdobramento são reconhecidos na própria série.** A cota muda mais de 1,5× (ou menos de 1/1,5) e pelo mesmo fator que a quantidade muda ao contrário, com tolerância de 2%. Emissão (quantidade sobe, cota parada) e reavaliação (cota sobe, quantidade parada) não confundem. Sem quantidade, não há evento.                                                                                                                            | §20      | BTowers, 30/12/2020: grupamento 20:1. Lido como retorno, era um dia de +1.900% e 624% de volatilidade. Ajustado, o período dá 39,5%. |
| 4   | **Amortização e rendimento são registrados, nunca deduzidos**, e entram como pagamento ao cotista. O fator é cota ÷ (cota + pagamento por cota), e o dia do pagamento rende (cota + pagamento) ÷ cota anterior. O pagamento por cota vem informado ou sai do total ÷ quantidade do dia. Sem nenhum dos dois, o evento fica de fora. Um evento em dia sem carteira cai na carteira seguinte.                                                              | §21      | B2C: amortização de 21/10/2022 e provisão do Gramado de 20/02/2026 têm a mesma cara nos números.                                     |
| 5   | **O benchmark só é comparado onde a série dele existe** (`janelaComparavel`). O trecho em comum começa na primeira data do fundo coberta pela série, com folga de 5 dias corridos para o fim de semana, e termina na última data do fundo até a última cotação. A comparação usa o retorno do fundo **nesse trecho** (`retornoEntre`). Retorno, volatilidade e drawdown da tela continuam sobre a janela inteira, e a tela avisa o recorte com as datas. | §23      | BTowers: 39,5% contra um "CDI no período" de 83,0% que era só dos últimos cinco anos. No trecho comum, o fundo rendeu 17,6%.         |
| 6   | **O CDI chega com atraso**, e a comparação para na última cotação (`recortada_fim`).                                                                                                                                                                                                                                                                                                                                                                     | §23      | —                                                                                                                                    |
| 7   | **"% do benchmark" só existe com os dois lados positivos.** Com o benchmark zero ou negativo, ou o retorno negativo, a tela mostra a distância em pontos percentuais (`compareToBenchmark`, `resumoComparacao`).                                                                                                                                                                                                                                         | §23      | −0,26% contra CDI de 0,96% daria "−27% do CDI"; um ativo que caiu 19% daria "−2023% do CDI".                                         |
| 8   | **O retorno do benchmark entre duas datas é encadeado** ((1 + acum_fim) ÷ (1 + acum_ini) − 1), nunca a subtração dos acumulados.                                                                                                                                                                                                                                                                                                                         | §23      | Teste: de fevereiro a abril, 2,01%. Subtrair daria 2,0301%.                                                                          |
| 9   | **Cada ponta é comparada na sua janela.** O ativo que entrou em março é medido de março em diante (`janela_parcial`). O ativo que já estava antes da série do benchmark fica **sem** comparação (`benchmark_fora_da_serie`), em vez de ganhar um CDI encurtado.                                                                                                                                                                                          | §23      | —                                                                                                                                    |
| 10  | **Uma lacuna não se atravessa em silêncio.** Na importação da memória, mais de 30 dias corridos sem cota válida (`lacunasNaSerie`) aparecem com a variação que viraria o retorno de um "dia", e a tela oferece começar depois dela.                                                                                                                                                                                                                      | §20      | BTowers: cota negativa de 11/2014 a 06/2017 (fórmula quebrada). A emenda daria +471% num dia. A importação começou em 05/06/2017.    |
| 11  | **Uma classe encerrada termina no dia do resgate total**, com PL e quantidade a zero. Sem esse dia, a última carteira manteria o PL de antes.                                                                                                                                                                                                                                                                                                            | §22      | Seniores I a IV do FII HIGH, em 07/02/2025.                                                                                          |
| 12  | **A classe provisória** (`MEMORIA-SENIOR-V`) é série própria até o primeiro XML a reconhecer e mover o histórico.                                                                                                                                                                                                                                                                                                                                        | §22      | A Senior V ainda é provisória.                                                                                                       |

---

## 2. Funções puras com teste

| Função                                                     | Onde                          | O que faz                                                                                                                                                                 | Teste                                                               |
| ---------------------------------------------------------- | ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| `eventosDeCota(series)`                                    | `carteiras-helpers`           | Grupamentos e desdobramentos (fator)                                                                                                                                      | `eventos-de-cota.test` (7)                                          |
| `fatoresDePagamento(series, pagamentos)`                   | `carteiras-helpers`           | Fator de cada amortização ou rendimento                                                                                                                                   | `eventos-de-cota.test` (6)                                          |
| `ajustarCotaPorEventos(series, pagamentos)`                | `carteiras-helpers`           | Série ajustada: cada data anterior a um evento × produto dos fatores dos eventos posteriores. **A cota mais recente nunca muda**                                          | `eventos-de-cota.test` (2)                                          |
| `computeReturnStats(series)`                               | `carteiras-helpers`           | Pontos (retorno diário, acumulado, drawdown), retorno do período, anualizado, volatilidade, melhor e pior dia, dias positivos e negativos, drawdown máximo                | Coberto nos testes de eventos. **Não tem teste próprio de fórmula** |
| `benchmarkSeries`, `benchmarkBetween`                      | `performance-helpers`         | Acumulado do índice por data; retorno encadeado entre duas datas. Data fora da série dá `null`                                                                            | `performance.test` (4)                                              |
| `compareToBenchmark`, `resumoComparacao`                   | `performance-helpers`         | Excesso em pp e % do benchmark, este só com os dois lados positivos                                                                                                       | `performance.test` (7)                                              |
| `retornoPU`, `anualizar`, `dataMaisProxima`                | `performance-helpers`         | Retorno do ativo pelo PU; anualização em **365 corridos**; data do índice em ou antes do alvo                                                                             | `performance.test` (6)                                              |
| `cobreInicio`, `janelaComparavel`, `retornoEntre`          | `performance-helpers`         | Folga de 5 dias; trecho em comum; retorno do fundo no trecho                                                                                                              | `performance-janela-benchmark.test` (6)                             |
| `indexReturn(kind, quotes, de, ate)`                       | `market-helpers`              | Retorno do índice: taxa diária = ∏(1 + taxa/100) nas datas em (de, ate]; inflação mensal = nível pro rata die; índice de nível = última cotação em ou antes de cada ponta | **nenhum**                                                          |
| `computeAttribution(prev, cur, plAnt, cotaAnt, cotaAtual)` | `carteiras-helpers`           | Contribuição = peso em t−1 × retorno do PU; resíduo = retorno do fundo − explicado                                                                                        | **nenhum**                                                          |
| `lacunasNaSerie(dias, 30)`                                 | `memoria-calculo-helpers`     | Lacunas de mais de 30 dias na importação da memória                                                                                                                       | `memoria-calculo.test` (2)                                          |
| `cotaReturns`                                              | `carteiras-actions` (privada) | Dia, mês e ano da lista de fundos                                                                                                                                         | **nenhum**                                                          |

Fórmulas exatas de `computeReturnStats`, na ordem do código:

- A série é filtrada para cotas > 0 e ordenada por data. **Não exige dias úteis
  nem consecutivos.**
- `daily[i] = cota[i] / cota[i−1] − 1`, simples, não logarítmico.
- `cumulative[i] = cota[i] / cota[0] − 1`.
- `drawdown[i] = cota[i] / pico até i − 1`. O drawdown máximo é o mínimo disso,
  **sem as datas de início, vale e recuperação**.
- `period_return = cota[último] / cota[primeiro] − 1`.
- `annualized = (cota[último] / cota[primeiro])^(252 / obs) − 1`, em que **`obs`
  é o número de retornos da série, não o de dias úteis**.
- `volatility = desvio-padrão amostral (n − 1) dos retornos diários × √252`.
- Melhor e pior dia: o maior e o menor retorno diário. Dias positivos e
  negativos: retornos > 0 e < 0; o zero não conta em nenhum.

---

## 3. Modelo de dados envolvido

| Tabela                            | O que guarda para a performance                                                                            | Linhas em 12/11/2026           |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------- | ------------------------------ |
| `portfolio_snapshots`             | `quota_value`, `quota_quantity`, `net_worth`, `origin` por fundo × classe × dia. **É a série de cota**     | 11.923, em 17 classes          |
| `fund_quota_events`               | Amortização e rendimento (fundo, classe, dia, espécie, total, por cota, origem)                            | 87 (79 manuais, 8 da memória)  |
| `market_quotes`, `market_indexes` | As séries de índice, por código e dia. CDI de 07/07/2021 a 08/10/2026, 1.322 cotações                      | ver o pacote `dashboard-geral` |
| `fund_infos.benchmark`            | Texto livre na ficha do fundo. **Nenhum cálculo o lê**: o relatório mensal só o imprime no quadro de taxas | 0 de 7 preenchidos             |
| `fund_class_infos.benchmark`      | Texto livre na ficha da classe. Nenhum cálculo o lê                                                        | 0 de 2                         |
| `invested_fund_tags.benchmark`    | Texto livre na ficha do fundo investido                                                                    | 0 de 2                         |
| `fund_infos.taxa_performance`     | Taxa de performance. Nenhum cálculo de performance a lê                                                    | 0 de 7                         |

Não há tabela de benchmark por fundo, de meta, de spread, de metodologia, nem
de resultado calculado. Tudo é recalculado a cada leitura.

---

## 4. Dados lançados à mão

| Dado                              | Onde                                                  | Quantos     | Observação                                                                                                                                                         |
| --------------------------------- | ----------------------------------------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Benchmark de cada fundo ou classe | `fund_infos.benchmark`, `fund_class_infos.benchmark`  | **0**       | Não há o que migrar. A lista do benchmark de cada fundo precisa vir de vocês (regulamento ou lâmina)                                                               |
| Metas, spreads, hurdle            | —                                                     | não existem | —                                                                                                                                                                  |
| Início de cada série              | Implícito: a primeira carteira gravada de cada classe | 17          | BTowers começa em 05/06/2017 **por decisão de importação** (lacuna antes). As outras começam na primeira linha válida da memória ou no primeiro XML. Ver a seção 6 |
| Eventos de cota                   | `fund_quota_events`                                   | 87          | Já no pacote de eventos e no `livro-piloto-dama`                                                                                                                   |
| Benchmark da tela                 | Seletor na aba Performance, padrão **CDI**            | —           | Escolha da sessão, não fica gravada                                                                                                                                |

---

## 5. Dados derivados (não se importam, recalculam-se)

- A cota ajustada e os fatores de evento.
- Todas as estatísticas e janelas.
- O acumulado dos índices.
- A captação líquida (pacote `dashboard-geral`).
- A rentabilidade mensal das Demonstrações.
- A atribuição.

Nada disso está gravado; o sistema anterior recalcula em toda leitura. Os
números da seção 6 são o gabarito para conferir o motor novo, não dado de carga.

---

## 6. Números de aceitação

**Data de referência:** a última carteira de cada classe. Não há uma data única;
ver a armadilha 7.

**Série:** cota ajustada, todas as origens.

**Benchmark:** CDI do banco (07/07/2021 a 08/10/2026).

O JSON tem também dia, mês corrente, 24 e 36 meses, com a data-base de cada
janela, e o `mensal.csv` tem os 583 meses.

### Série inteira (= aba Performance com "Máx.")

| Fundo                    | Classe             | Série (carteiras)               | Retorno ajustado | Sem ajuste | Vol. a.a.    | DD máx.    |
| ------------------------ | ------------------ | ------------------------------- | ---------------- | ---------- | ------------ | ---------- |
| FII BTowers              | `BRBTWRCTF004`     | 05/06/2017 a 24/09/2026 (2.337) | 39,5%            | 2.690,9%   | 7,7%         | −9,7%      |
| HIGH Multi               | (sem classe)       | 01/04/2019 a 23/09/2026 (1.881) | 196,7%           | 196,7%     | 2,9%         | −2,5%      |
| HGI ATIV                 | `BRHGICCTF009`     | 18/12/2020 a 03/07/2026 (1.390) | 83,5%            | 8,4%       | 11,6%        | −14,6%     |
| HGAG11                   | `BRHGAGCTF007`     | 02/05/2022 a 03/09/2026 (1.093) | −14,5%           | −79,2%     | 9,6%         | −17,1%     |
| FII HIGH Senior I        | `BR0E33CTF000`     | 04/11/2022 a 07/02/2025 (569)   | 35,6%            | −46,4%     | 0,1%         | −0,1%      |
| FII HIGH Subordinada     | `BR0E33CTF018`     | 04/11/2022 a 23/09/2026 (976)   | **527,7%**       | 527,7%     | **3.548,0%** | **−97,8%** |
| FII HIGH Senior II       | `BR0E33CTF026`     | 29/06/2023 a 07/02/2025 (407)   | 23,9%            | 23,9%      | 2,6%         | −0,7%      |
| FII HIGH Senior III      | `BR0E33CTF034`     | 08/12/2023 a 07/02/2025 (295)   | 15,9%            | 0,9%       | 0,2%         | 0,0%       |
| FII HIGH Senior IV       | `BR0E33CTF042`     | 05/06/2024 a 07/02/2025 (174)   | 9,2%             | 9,2%       | 0,1%         | 0,0%       |
| FII HIGH Mezanino I      | `BR0E33CTF067`     | 07/02/2025 a 23/09/2026 (408)   | 31,4%            | 23,4%      | 1,2%         | −0,8%      |
| FII HIGH Senior V        | `MEMORIA-SENIOR-V` | 10/07/2026 a 23/09/2026 (53)    | 3,3%             | 3,3%       | 0,0%         | 0,0%       |
| Xeque-Mate FIMM          | `BR0AB2CTF003`     | 23/06/2025 a 28/09/2026 (321)   | 1,4%             | 1,4%       | 22,9%        | −27,7%     |
| B2C Warehouse            | `BR0AGFCTF001`     | 23/02/2022 a 24/09/2026 (1.151) | 20,2%            | −25,7%     | 22,5%        | −39,0%     |
| DAMA FII                 | `BRDAMACTF007`     | 24/06/2025 a 24/09/2026 (318)   | −7,4%            | −18,0%     | 12,2%        | −16,1%     |
| Real Estate Related FIDC | `BR0P5JCTF002`     | 13/11/2024 a 25/09/2026 (468)   | 32,8%            | 5,6%       | 14,4%        | −11,9%     |
| FIDC HIGH (BRAVE)        | `BR0000000000`     | 29/05/2026 a 08/07/2026 (26)    | 2,3%             | 2,3%       | 18,6%        | −5,8%      |
| FIDC HIGH (BRAVE)        | `BR0SKGCTF003`     | 09/07/2026 a 25/09/2026 (56)    | 14,5%            | 14,5%      | 50,0%        | −8,3%      |

### Contra o CDI

Trecho comparável, ano corrente e 12 meses. O ano e os 12 meses contam a partir
da data de referência da classe.

| Fundo                    | Classe             | Trecho comparável                   | Fundo no trecho | CDI no trecho | Leitura      | Ano (CDI)       | 12 meses (CDI) |
| ------------------------ | ------------------ | ----------------------------------- | --------------- | ------------- | ------------ | --------------- | -------------- |
| FII BTowers              | `BRBTWRCTF004`     | 02/07/2021 a 24/09/2026 (recortado) | 17,6%           | 83,0%         | 21% do CDI   | 7,5% (10,3%)    | 6,6% (14,5%)   |
| HIGH Multi               | (sem classe)       | 02/07/2021 a 23/09/2026 (recortado) | 105,1%          | 82,9%         | 127% do CDI  | 11,5% (10,2%)   | 16,3% (14,5%)  |
| HGI ATIV                 | `BRHGICCTF009`     | 02/07/2021 a 03/07/2026 (recortado) | 68,6%           | 77,6%         | 88% do CDI   | 0,7% (7,0%)     | 5,0% (14,8%)   |
| HGAG11                   | `BRHGAGCTF007`     | 02/05/2022 a 03/09/2026             | −14,5%          | 70,6%         | −85,1 pp     | −11,7% (9,5%)   | −11,7% (14,6%) |
| FII HIGH Senior I        | `BR0E33CTF000`     | 04/11/2022 a 07/02/2025             | 35,6%           | 29,5%         | 121% do CDI  | 1,7% (1,3%)¹    | 13,6% (11,0%)  |
| FII HIGH Subordinada     | `BR0E33CTF018`     | 04/11/2022 a 23/09/2026             | 527,7%          | 61,1%         | 864% do CDI² | −26,0% (10,2%)  | −12,9% (14,5%) |
| FII HIGH Senior II       | `BR0E33CTF026`     | 29/06/2023 a 07/02/2025             | 23,9%           | 19,2%         | 124% do CDI  | 1,6% (1,3%)¹    | 13,2% (11,0%)  |
| FII HIGH Senior III      | `BR0E33CTF034`     | 08/12/2023 a 07/02/2025             | 15,9%           | 13,0%         | 122% do CDI  | 1,7% (1,3%)¹    | 13,5% (11,0%)  |
| FII HIGH Senior IV       | `BR0E33CTF042`     | 05/06/2024 a 07/02/2025             | 9,2%            | 7,4%          | 124% do CDI  | 1,7% (1,3%)¹    | 9,2% (7,4%)³   |
| FII HIGH Mezanino I      | `BR0E33CTF067`     | 07/02/2025 a 23/09/2026             | 31,4%           | 24,4%         | 129% do CDI  | 12,4% (10,2%)   | 18,0% (14,5%)  |
| FII HIGH Senior V        | `MEMORIA-SENIOR-V` | 10/07/2026 a 23/09/2026             | 3,3%            | 2,7%          | 119% do CDI  | 3,3% (2,7%)³    | 3,3% (2,7%)³   |
| Xeque-Mate FIMM          | `BR0AB2CTF003`     | 23/06/2025 a 28/09/2026             | 1,4%            | 18,9%         | 7% do CDI    | −10,2% (10,4%)  | −10,0% (14,5%) |
| B2C Warehouse            | `BR0AGFCTF001`     | 23/02/2022 a 24/09/2026             | 20,2%           | 75,1%         | 27% do CDI   | 0,6% (10,3%)    | 0,0% (14,5%)   |
| DAMA FII                 | `BRDAMACTF007`     | 24/06/2025 a 24/09/2026             | −7,4%           | 18,7%         | −26,2 pp     | −14,1% (10,3%)⁴ | −9,1% (14,5%)⁴ |
| Real Estate Related FIDC | `BR0P5JCTF002`     | 13/11/2024 a 25/09/2026             | 32,8%           | 27,9%         | 118% do CDI  | 11,4% (10,3%)   | 15,0% (14,5%)  |
| FIDC HIGH (BRAVE)        | `BR0000000000`     | 29/05/2026 a 08/07/2026             | 2,3%            | 1,4%          | 160% do CDI  | 2,3% (1,4%)³    | 2,3% (1,4%)³   |
| FIDC HIGH (BRAVE)        | `BR0SKGCTF003`     | 09/07/2026 a 25/09/2026             | 14,5%           | 2,9%          | 503% do CDI  | 14,5% (2,9%)³   | 14,5% (2,9%)³  |

Notas:

1. Classe encerrada em 07/02/2025: o "ano" é 2025, até o encerramento.
2. Reavaliação lançada e estornada pela planilha (armadilha 9). O número está
   certo como conta e errado como leitura.
3. Série mais curta que a janela: a base é a primeira cota (parcial no JSON).
4. Sem os rendimentos de julho a setembro de 2026 (pacote `livro-piloto-dama`):
   o DAMA está subestimado nesses meses.

**Lacunas:** nenhuma classe tem hoje intervalo de mais de 31 dias entre duas
carteiras. A do BTowers ficou fora da importação.

### Tabela mensal: casos para conferir no `mensal.csv`

| Classe   | Mês     | Ajustado | Sem ajuste (Demonstrações) | CDI   | O que mostra                                                      |
| -------- | ------- | -------- | -------------------------- | ----- | ----------------------------------------------------------------- |
| BTowers  | 12/2020 | 0,13%    | **1.902,6%**               | —     | O grupamento 20:1 nas Demonstrações                               |
| B2C      | 10/2022 | 0,14%    | **−31,0%**                 | 1,02% | Amortização de R$ 2,4 mi                                          |
| B2C      | 02/2026 | −33,1%   | −33,1%                     | 1,00% | Provisão do Gramado: perda real, sem evento                       |
| B2C      | 03/2026 | +34,3%   | +34,3%                     | 1,21% | Reversão parcial (PL +R$ 3,9 mi, quantidade parada)               |
| HGI ATIV | 05/2026 | 0,07%    | −0,47%                     | 1,07% | Rendimento registrado                                             |
| HGI ATIV | 06/2026 | −2,46%   | −2,46%                     | 1,12% | **Sem** rendimento registrado (a lista colada vai até 29/05/2026) |
| DAMA     | 06/2025 | 2,16%    | 1,10%                      | 0,22% | Primeiro mês, parcial (desde 24/06), com rendimento               |
| DAMA     | 09/2026 | −0,48%   | −0,48%                     | 0,88% | Mês corrente, incompleto (até 24/09)                              |

---

## 7. O que não trazer, e por quê

| Não trazer                                                                                        | Por que existia                           | Trazer no lugar                                                                                                                                                                         |
| ------------------------------------------------------------------------------------------------- | ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Quatro definições de janela (seção "Janelas", abaixo), cada uma numa tela                         | Cada tela nasceu sozinha                  | **Uma** função pura de janela, com a regra da data-base escrita (proposta: a última cota em ou antes do início; sem cota antes, a janela é parcial e diz isso)                          |
| A rentabilidade das Demonstrações e a da atribuição sobre a **cota sem ajuste**                   | As Demonstrações vieram antes dos eventos | Toda rentabilidade sobre a cota ajustada, com o mesmo motor                                                                                                                             |
| O "no mês" do relatório mensal vindo das Demonstrações e os outros prazos vindos da cota ajustada | Reuso apressado                           | Uma tabela, um motor                                                                                                                                                                    |
| O benchmark escolhido na tela, com o CDI implícito no relatório                                   | Não havia cadastro                        | Benchmark **cadastrado por classe**, com vigência e versão de metodologia (CDI, % do CDI, índice + spread). A tela pode oferecer comparação extra, mas o número oficial é o do cadastro |
| `anualizar` em 365 corridos para ativo e `annualized` em 252 por número de observações para fundo | Duas pessoas, duas convenções             | Uma convenção no catálogo, com base em dias úteis contados no calendário (não no número de linhas da série)                                                                             |
| A atribuição de um dia, pelo PU, com chave própria (`attribKey`)                                  | Primeira versão, nunca revisitada         | Atribuição sobre o livro de transações (o resíduo some quando os fluxos são conhecidos), com a chave do cadastro mestre                                                                 |
| `cotaReturns` privado na action e o cálculo da aba Performance dentro do componente               | —                                         | O motor devolve o resultado e a tela só lê, como diz a regra da plataforma                                                                                                              |
| `fund_infos.benchmark` como texto livre                                                           | —                                         | Nada a migrar: está vazio                                                                                                                                                               |

**É regra e deve vir:**

- a cota ajustada por eventos, com as fórmulas e os testes;
- o encadeamento do benchmark;
- a janela comparável com a folga e o aviso;
- "% do benchmark" só com os dois lados positivos;
- a comparação de cada ponta na sua janela;
- a lacuna que não se atravessa;
- a classe encerrada terminando em zero.

---

## Respostas às perguntas específicas

### 1. Definição de retorno

- **Fórmula:** cota final ÷ cota inicial − 1, sobre a cota ajustada por eventos
  (regras 2 a 4). É retorno simples; não há retorno logarítmico no sistema.
- **Cota inicial:** depende da tela (seção "Janelas", abaixo).
  - Relatório mensal e lista de fundos: a **última cota antes** do início.
  - Aba Performance: a **primeira cota dentro** da janela.
- **Sem carteira no dia exato:** nunca interpola.
  - A cota é a última em ou antes da data (relatório), ou o primeiro dia da série
    dentro do filtro (aba).
  - Para o índice, a taxa diária soma as datas em (início, fim]; o índice de
    nível usa a última cotação em ou antes de cada ponta.
  - Pagamento em dia sem carteira cai na carteira seguinte.

### 2. Janelas existentes

| Tela                                               | Janelas                                        | Início                                                                          | Data-base da cota                                                              | Fim                                                 |
| -------------------------------------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ | --------------------------------------------------- |
| **Aba Resultados › Performance** (`fund-page.tsx`) | 1, 3, 6 e 12 meses; ano; máximo; personalizada | Fim menos N meses, no calendário (`setUTCMonth`); ano = 01/01                   | **Primeira cota com data ≥ início** (o retorno do dia de entrada fica de fora) | Última cota, ou a data escolhida                    |
| **Lista de fundos** (`cotaReturns`)                | Dia, mês corrente, ano corrente                | 1º do mês ou 01/01 da data da última carteira                                   | **Última cota com data < início**; sem ela, a primeira dentro                  | Última cota. Só da classe de maior PL               |
| **Relatório mensal**                               | No mês, no ano, 12 meses, desde o início       | Mês: fim do mês anterior (Demonstrações). Ano: 01/01. 12 meses: data − 12 meses | **Última cota com data ≤ início** (`quotaAt`)                                  | Última carteira da classe                           |
| **Demonstrações** (mensal)                         | Cada mês                                       | Último dia do mês anterior; no primeiro mês, o primeiro dia dele                | Idem                                                                           | Último dia com carteira no mês. **Cota sem ajuste** |

- **Dias:** sempre corridos no calendário, nunca úteis. "12 meses" é a mesma
  data no ano anterior.
- **Mês:** sempre o **corrente**, incompleto, até a última carteira. Não existe
  "mês fechado".
- **Não existem:** 24 e 36 meses, nem período fechado (ano civil anterior,
  trimestre). O JSON traz 24 e 36 meses calculados pela regra do relatório,
  para servir de gabarito.

### 3. Benchmark de cada fundo

**Não está cadastrado em lugar nenhum que o cálculo leia.**

| Onde                         | O que existe                                                                                                     |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `fund_infos.benchmark`       | Texto livre, 0 de 7 preenchidos                                                                                  |
| `fund_class_infos.benchmark` | Texto livre, 0 de 2                                                                                              |
| Aba Performance              | O CDI por padrão, ou qualquer índice com mais de uma cotação escolhido no seletor (inclusive IPCA, IGP-M, dólar) |
| Relatório mensal             | **Sempre CDI**                                                                                                   |

**Todos os fundos estão sem benchmark.** A lista fundo a fundo e classe a classe
precisa vir do regulamento ou da lâmina; o sistema não sabe.

### 4. Benchmark composto

Não existe: nem "IPCA + x%", nem "% do CDI", nem spread. O que o motor de índice
faz hoje, e que serviria de peça:

| Tipo                                                      | Como calcula                                                                                                                                    |
| --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| CDI e Selic (taxa diária, % a.d. do BCB)                  | ∏(1 + taxa/100) nas datas em (início, fim]. Capitalização diária pela própria taxa publicada, sem base 252 explícita. Dia sem cotação não rende |
| IPCA, IGP-M e INCC (inflação mensal, carimbada no dia 1º) | Nível = produto dos meses fechados × (1 + taxa do mês)^(dia ÷ dias do mês) no mês da data. Pro rata **por dia corrido**, não por dia útil       |
| Índice de nível (dólar etc.)                              | Última cotação em ou antes de cada ponta                                                                                                        |

Pontos de atenção para o IPCA:

- **Não há defasagem nem projeção.** No mês ainda não publicado, ele simplesmente
  não rende, e a janela que termina nele subestima a inflação sem avisar.
- **Não há "IPCA do mês anterior"** como convenção de fundo imobiliário.

### 5. Janela comparável

A comparação usa **a interseção**: o fundo e o benchmark no mesmo trecho.

- **Benchmark começa depois do fundo:** o trecho começa na primeira data do fundo
  coberta, com folga de 5 dias.
- **Benchmark termina antes:** o trecho para na última cotação.
- **O que a tela mostra:**
  - o retorno do fundo na janela inteira, com volatilidade e drawdown;
  - o benchmark, o excesso e o % **só no trecho comum**, com as datas;
  - um aviso quando houve recorte;
  - a linha do benchmark no gráfico, que nasce no início do trecho, no mesmo
    ponto do fundo.
- **Fundo que começa depois do benchmark:** não precisa de nada; a janela é a do
  fundo.
- **O relatório mensal não aplica a janela comparável.** No "desde o início" do
  BTowers, ele compara nove anos de fundo com cinco de CDI (armadilha 3).

### 6. Estatísticas

- **São calculadas:** retorno do período, anualizado, volatilidade, drawdown
  máximo, melhor e pior dia, dias positivos e negativos. A tela mostra também os
  cinco melhores e os cinco piores dias.
- **Não existem:** Sharpe, Sortino, índice de acerto contra o benchmark, meses
  positivos, período do drawdown.
- **Fórmulas:** seção 2.
  - O retorno diário é **simples**.
  - A volatilidade é o desvio-padrão amostral × √252.
  - O anualizado usa 252 **por número de observações**: se a série pula dias, o
    tempo encolhe e o anualizado sobe.
  - O drawdown é do pico corrente, sem datas.
- O risco (`fetchFundRisk`) usa os mesmos retornos diários da série inteira.

### 7. Lacunas

O cálculo **atravessa qualquer buraco como um retorno só.** Não corta e não avisa.

A defesa está **na entrada**: a importação da memória mostra a lacuna de mais
de 30 dias e deixa começar depois dela. No BTowers (11/2014 a 06/2017) foi isso
que se fez, e a série começa em 05/06/2017.

Hoje nenhuma classe tem intervalo de mais de 31 dias. Uma carteira manual ou um
XML isolado que crie um buraco não passa por essa defesa.

### 8. Classes

O retorno é sempre **por classe** (a série é por fundo × classe).

- **Página do fundo:** tem seletor de classe, e cada classe tem a sua aba
  Performance.
- **Lista de fundos:** mostra só a classe de **maior PL na última carteira** (no
  FII HIGH, hoje a Senior V, com R$ 77,2 mi; a escolhida muda quando o PL das
  classes muda).
- **Relatório mensal:** usa a classe pedida ou a de maior PL.
- **Classe encerrada:** a série termina no dia do resgate total, com o PL a zero.
  As janelas dela contam da própria data final (o "ano" das seniores I a IV é
  2025).
- **Não existe** visão "fundo inteiro" de retorno nem tabela lado a lado das
  classes.

### 9. Atribuição

Existe **só de um dia para o outro** (`computeAttribution`, Análise › Atribuição).

- **Método:** contribuição de cada ativo = peso em t−1 (valor ÷ PL de t−1) ×
  retorno do PU entre t−1 e t. O resíduo = retorno da cota − soma das
  contribuições; é ali que caem os fluxos, o caixa, as taxas e os ativos sem PU.
- **Agrega:** por segmento (classe de ativo da carteira).
- **Não tem:** efeito quantidade, efeito preço, atribuição por mesa, atribuição
  em janela (mês, ano), nem teste.
- **Usa:** a cota sem ajuste, e chave própria (tipo + código, ISIN ou descrição),
  diferente do `assetIdKey`.
- **Performance por ativo:** a aba Performance tem ainda a **performance por
  ativo** (PU no início e no fim, contra o benchmark na janela do ativo). É
  retorno, não contribuição.

### 10. Retorno da casa ou de portfólio

**Não existe.** O Big Numbers mostra AUM, receita e captação, sem retorno.

A frase do mapa ("o consolidado soma fluxos mês a mês, não métricas") é do
**PE imobiliário** (§15, `consolidarProjecoes`/`computeProjecao`): o book soma o
fluxo de caixa dos projetos mês a mês e tira TIR, pico e payback do fluxo somado.
Não há equivalente para fundos. Se a plataforma quiser retorno da casa, a regra
análoga seria encadear o retorno ponderado pelo PL de abertura de cada dia
(time-weighted), mas isso não existe para conferir.

### 11. Rentabilidade em tabela (lâmina)

**Não existe** a tabela mês a mês por ano, com acumulado e % do benchmark. O que
chega perto:

| Onde                   | O que mostra                                                                                                                                                               |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Demonstrações › mensal | Um mês por coluna, com "rentabilidade" **sem ajuste de eventos**. O primeiro mês é parcial (desde o primeiro dia dele) e marcado; o mês corrente vai até a última carteira |
| Relatório mensal       | Quatro janelas (mês, ano, 12 meses, início) contra o CDI                                                                                                                   |

O `mensal.csv` deste pacote é a tabela que a lâmina teria, com a regra das
Demonstrações aplicada à cota ajustada e as duas marcas (primeiro mês parcial,
mês corrente incompleto). Serve de gabarito para a lâmina nova.

### 12. Armadilhas conhecidas

1. **Quatro janelas, quatro respostas.** A aba usa a primeira cota dentro da
   janela; a lista e o relatório usam a última antes. O "1 mês" da aba perde o
   retorno do primeiro dia; o "mês" da lista não perde.
2. **As Demonstrações e a atribuição usam a cota sem ajuste.** No mês de um
   grupamento ou de uma amortização, a Demonstração mostra +1.902,6% (BTowers,
   12/2020) ou −31,0% (B2C, 10/2022). O "no mês" do relatório mensal vem dela,
   enquanto o ano e os 12 meses do mesmo relatório vêm da cota ajustada.
3. **O relatório mensal compara sem a janela comparável.** No "desde o início" do
   BTowers e do HIGH Multi, o CDI conta só desde 07/07/2021.
4. **Um evento faltando vira prejuízo.**
   - HGI ATIV: sem os rendimentos, o período cai de +83,5% para +8,4%; junho de
     2026 já está sem.
   - DAMA: julho a setembro de 2026 estão sem.
   - HGAG11: cai 11,3% em 02/09/2026, com a quantidade parada (R$ 661 mil a
     menos de PL). Pode ser amortização ou rendimento não registrado, ou perda;
     **o sistema não sabe**.
   - BTowers e HGAG11 não têm o rendimento mensal registrado (§21).
5. **A mesma cara para amortização e perda.** A provisão do Gramado no B2C
   (−33,9% em 20/02/2026) e a reversão parcial (+29,0% em 18/03/2026) são perda
   e ganho reais. A amortização de 21/10/2022 não é. Só o registro distingue.
6. **A cota não fecha com PL ÷ quantidade em parte da memória.** Mais de 1% de
   diferença em:
   - 249 de 467 dias do Real Estate Related FIDC (04/2025 a 04/2026);
   - 193 de 2.337 do BTowers;
   - 161 de 1.073 do HGAG11;
   - 50 de 956 da Subordinada do FII HIGH.

   O retorno usa a cota divulgada. No Real Estate Related FIDC, a cota cai 11,9%
   em 28/08/2025 com o PL parado e sobe 13,7% em 11/09/2025: é a cota que se
   corrige, não o fundo que rende. Os XMLs fecham em todos os dias.

7. **A data de referência é por classe.** Cada classe termina na sua última
   carteira (03/07 no HGI, 03/09 no HGAG11, 28/09 no Xeque-Mate). Um ranking "no
   ano" compara fundos em datas diferentes sem dizer.
8. **A troca de fonte no meio da série** (memória ↔ XML) acontece várias vezes,
   em ilhas de XML. Retorno no dia da troca:
   - quase sempre abaixo de 0,25%;
   - no DAMA, −1,27% em 04/05/2026 e −0,91% em 01/06/2026.

   Esses dois são suspeitos de diferença entre as fontes, não de mercado.

9. **A planilha lança e estorna a reavaliação.** Na Subordinada do FII HIGH, de
   12/2023 a 03/2024 a reavaliação da HIGH Desenvolvimento entra no último dia do
   mês e sai no seguinte (§22). Isso dá um dia de +4.633%, volatilidade de
   3.548% e drawdown de −97,8%. O retorno do período não muda; a volatilidade e o
   drawdown são da planilha. O HGI ATIV tem um caso parecido: −14,6% em
   17/02/2023 e +17,2% em 22/02/2023, com a quantidade parada.
10. **A cota de classe trocada.** A classe `BR0000000000` do FIDC HIGH (BRAVE) é a
    mesma `BR0SKGCTF003` antes de 08/07/2026 (pacote `ingestao-xml`). São duas
    séries curtas com 50% de volatilidade, em vez de uma.
11. **A classe sem quantidade não reconhece grupamento.** Sem `quota_quantity`, o
    evento não é detectado e o salto vira retorno.
12. **O PL zerado** termina a classe. O dia do resgate total tem a cota mantida
    e o PL a zero; se a cota viesse zero, a cota > 0 do filtro a descartaria em
    silêncio.
13. **O CDI está um mês atrasado** no banco (última cotação em 08/10/2026), e
    tudo depois disso sai sem comparação ou recortado.

---

## Decisões pendentes (suas)

1. **O benchmark de cada fundo e classe.** O sistema não tem. É preciso a lista,
   do regulamento ou da lâmina, com a data desde quando vale.
2. **A regra única da data-base da janela.** A proposta é a última cota em ou
   antes do início. Confirmar.
3. **Composto:** base 252 ou dia corrido, e defasagem do IPCA (mês anterior,
   projeção ou nada).
4. **HGAG11 em 02/09/2026 (−11,3%):** evento a registrar, ou perda?
5. **Os rendimentos que faltam:** HGI ATIV a partir de 06/2026, DAMA de 07 a
   09/2026, e BTowers e HGAG11 inteiros.
6. **A memória cuja cota não fecha com o PL** (Real Estate Related FIDC
   principalmente): a cota da memória continua sendo a referência do passado, ou
   PL ÷ quantidade?

---

## Construção (12/11/2026)

Decisões do usuário:

1. **Data-base da janela:** a última cota em ou antes do fim do período anterior (a proposta
   do pacote). Sem cota antes, a janela é parcial.
2. **Benchmark:** cadastro por classe, com vigência. A classe sem cadastro é comparada com o
   CDI, marcado como provisório.
3. **Composto:** o spread capitaliza por dia útil, em base 252; o % do CDI aplica o percentual
   sobre a taxa de cada dia; o IPCA é o do próprio mês, pro rata, sem defasagem.

O que foi construído (`investment/performance`, versão `1.0.0`; tela Operação › Controle ›
Performance):

- **Uma janela** (`windowReturn`): dia, mês, ano, 12, 24 e 36 meses e desde o início.
- **Estatísticas** (`stats`): `computeReturnStats` portada, com os testes de fórmula que ela
  não tinha.
- **Benchmark** (`benchmarkReturn`, `compareWindow`): índice puro, % de taxa diária e índice +
  spread; `janelaComparavel`, `cobreInicio` e `compareToBenchmark` portadas com os testes.
- **Tabela mensal** (`monthlyTable`), sobre a cota ajustada.
- **Lacunas** (`gaps`): a série avisa o buraco de mais de 30 dias, que o cálculo antigo
  atravessava em silêncio.

Aceitação contra `performance.json` e `mensal.csv` (banco local, 12/11/2026), com a data de
referência de cada classe: **415 conferências batem** (carteiras, retorno, volatilidade,
drawdown, base e retorno das sete janelas, CDI das janelas sem recorte e os meses de 15
classes). As 24 que divergem têm duas causas, as duas esperadas:

| Classe            | O que diverge                                             | Por quê                                                                                                                                |
| ----------------- | --------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| FII BTowers       | Retorno 2.690,9% no lugar de 39,5%; volatilidade; 12/2020 | O grupamento de 30/12/2020 deixou de ser reconhecido sozinho: é evento a lançar e aprovar (pacote carteiras-reconstrucao, divergência) |
| FIDC HIGH (BRAVE) | Uma série de 82 carteiras no lugar de duas (26 e 56)      | O cadastro novo uniu `BR0000000000` e `BR0SKGCTF003` numa classe só (armadilha 10)                                                     |

### Divergências

- **O anualizado conta dias úteis do calendário,** e não o número de linhas da série (seção
  7). Não se compara com `anualizado_252` do gabarito. Com menos de 21 dias úteis, não se
  calcula.
- **O drawdown ganhou as datas** do pico, do vale e da recuperação.
- **O mês com uma carteira só, sem cota antes, não aparece** na tabela mensal (o gabarito o
  traz com retorno zero).
- **O CDI da plataforma começa em 04/01/2021** (o do sistema anterior, em 07/07/2021): o trecho
  comparável dos fundos antigos é mais longo aqui, e o CDI desses trechos é maior.
- **O benchmark vale o da data de referência para a janela inteira.** A janela que atravessa
  uma troca de benchmark ainda não encadeia os dois.
- **Não construídos:** atribuição (o pacote recomenda fazê-la sobre o livro, e só o DAMA tem
  livro), performance por ativo, retorno da casa ou de portfólio, e a aba Resultados da página
  do fundo.
- **O resultado não é gravado:** é recalculado a cada leitura, com a versão na resposta.

### Depois da construção (12/11/2026)

O grupamento 20:1 do FII BTowers, de 30/12/2020, foi lançado e aprovado em Backoffice › Eventos
(pedido por um usuário de desenvolvimento, aprovado pelo outro). A série inteira passou a dar
**39,54%**, volatilidade de **7,74%** e drawdown de **−9,66%**, como no gabarito (39,5%, 7,7%,
−9,7%). Esse evento está só no banco local: em outro ambiente, é preciso lançá-lo de novo.

### Página do fundo (13/11/2026)

A página do fundo ganhou a aba **Resultados › Performance**, com o detalhe da classe (com várias
classes, um seletor); o cadastro do benchmark continua em Controle › Performance. As sub-abas
Contábil e Gerencial não aparecem: ainda não foram construídas.

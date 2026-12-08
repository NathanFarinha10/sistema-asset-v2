# Pacote de migração: livro de transações e cota gerencial (piloto DAMA FII)

O que o sistema anterior sabe sobre o DAMA FII (53.866.872/0001-01) para o livro
reproduzir: taxas, carteira manual, passivo, fechamento, a boleta da esteira e
uma janela real com partida, operações e chegada.

- **Origem:** Sistema Asset em 05/11/2026, branch `main` sobre o commit `71a611b`.
  Os números foram conferidos no banco de produção com scripts só de leitura.
  Nada foi gravado.
- **A resposta curta: o sistema anterior não tem boleta nenhuma do DAMA.** Não há
  operação na esteira, resgate programado, nota de corretagem nem lançamento de
  movimentação manual. O que existe:
  - as carteiras (XML de maio e agosto, memória no resto);
  - a **dedução por foto** da diferença entre elas;
  - uma ata de comitê;
  - os 13 rendimentos distribuídos.

  O livro vai precisar das boletas de fora (seção 4).

Arquivos (pasta `livro-e-cota-gerencial/`):

| Arquivo                                                   | O que é                                                                                                                                                                                                 |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `exportacao/janela.json`                                  | DAMA de 31/07 a 24/09/2026: a série diária (39 carteiras), as carteiras completas nas pontas de cada origem, provisões, eventos de cota, cadastro de taxas, ata de comitê, correções e o que não existe |
| `exportacao/movimentos.csv`                               | 116 variações de quantidade entre carteiras vizinhas, com o PU do dia e a marca de troca de origem. **Gabarito do que o livro tem de explicar**, não boleta                                             |
| `exportacao/provisoes.csv`                                | Todas as provisões da janela (só o XML tem)                                                                                                                                                             |
| `codigo/taxas-fundo.ts.txt`                               | Apropriação de taxa de administração e gestão                                                                                                                                                           |
| `codigo/carteira-manual-*.ts.txt`, `carteira-sync.ts.txt` | Carteira manual (§13) e recálculo com o sinal da operação                                                                                                                                               |
| `codigo/resgates-*.ts.txt`                                | Passivo programado e projeção de caixa (§12)                                                                                                                                                            |
| `codigo/fechamento-types.ts.txt`                          | O fechamento do dia (`montarFechamento`)                                                                                                                                                                |
| `codigo/carteira-comparacao.ts.txt`                       | Comparação D0 × D-1                                                                                                                                                                                     |
| `codigo/esteira-boleta-trecho.ts.txt`                     | As etapas e o que a esteira guarda como boleta (etapa "ordem")                                                                                                                                          |
| `codigo/*.test.ts.txt`                                    | 85 testes: carteira manual (20), resgates (24), fechamento (13), comparação e taxas (16), recálculo (12)                                                                                                |
| `codigo/exportar-livro-piloto.ts.txt`                     | O script (aceita outro fundo e outra janela)                                                                                                                                                            |

---

## 1. Regras

| #   | Regra                                                                                                                                                                                     | Seção                 | Caso real                                                                                                    |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- | ------------------------------------------------------------------------------------------------------------ |
| 1   | **Taxa apropriada = PL do dia anterior × taxa anual ÷ base, linear** (`taxaDoDia`). Não é exponencial.                                                                                    | §5 do módulo de taxas | É como administrador e auditoria calculam; `(1+i)^(1/base)` dá centavos que não se concilia contra o extrato |
| 2   | **O PL base é o da última carteira antes do dia**, e o primeiro dia do mês se apropria sobre o fechamento do mês anterior. Dia sem PL anterior é reportado (`dias_sem_base`), não pulado. | taxas                 | —                                                                                                            |
| 3   | **Base explícita: 252, 360 ou 365** (padrão 252, porque só há carteira em dia útil). Sem taxa mínima mensal; taxa nula não cobra.                                                         | taxas                 | —                                                                                                            |
| 4   | **Custo efetivo anualizado na mesma base da apropriação**, para comparar com o regulamento sem conversão.                                                                                 | taxas                 | —                                                                                                            |
| 5   | **Sinal da operação: comprada positiva, vendida negativa, aluguel fora dos ativos**, na carteira manual e no recálculo, igual ao XML.                                                     | §13                   | —                                                                                                            |
| 6   | **Linha manual: quantidade × PU manda quando os dois existem**; sem eles, vale o financeiro digitado (cota de fundo sem PU).                                                              | §13                   | —                                                                                                            |
| 7   | **Carteira manual: PL = ativos + a receber − a pagar é erro e trava** (R$ 0,01). Cota × quantidade é alerta.                                                                              | §13                   | Classe, cota de fechamento e arredondamento fazem a cota não fechar em carteira legítima                     |
| 8   | **A carteira manual nasce da última anterior à data**, não da mais recente.                                                                                                               | §13                   | Lançar 15/09 com base em 20/09 traria ativo que ainda não existia                                            |
| 9   | **Carteira manual não sobrescreve carteira existente.**                                                                                                                                   | §13                   | —                                                                                                            |
| 10  | **No passivo, a data que move o caixa é a de liquidação**; só entra o que está previsto; liquidação vencida e ainda prevista continua pesando, marcada.                                   | §12                   | —                                                                                                            |
| 11  | **O caixa de hoje vem do nível D0 da liquidez** (caixa, compromissadas, zeragem), com sobreposição manual.                                                                                | §12                   | Duas definições de "caixa de hoje" divergiriam                                                               |
| 12  | **O fechamento olha cada classe já vista**: ausente, divergente (não conciliou), a validar, validada. **Fechado = validada** (conciliada e conferida pelo analista).                      | fechamento            | Fundo que nunca teve carteira não aparece: não há como saber que falta                                       |
| 13  | **Rendimento distribuído é evento registrado, nunca deduzido**; total e valor por cota; o valor por cota sai da quantidade da carteira do dia.                                            | §21                   | DAMA: −18,0% para −7,4% no período com os 13 rendimentos                                                     |
| 14  | **A boleta da esteira é a etapa "ordem":** data, quantidade, preço e contraparte. A conferência liga a boleta às movimentações da carteira (fundo, classe, ativo, data).                  | §28                   | Nenhuma operação do DAMA passou pela esteira                                                                 |

---

## 2. Funções puras e testes

| Função                                                                                                             | Arquivo                   | Testes                                                                  |
| ------------------------------------------------------------------------------------------------------------------ | ------------------------- | ----------------------------------------------------------------------- |
| `taxaDoDia`, `calcularTaxasDoMes`                                                                                  | `taxas-fundo`             | `carteira-comparacao.test` (bloco "taxas de administração e gestão", 8) |
| `valorDaLinha`, `recalcularLinha`, `totalAtivos`, `patrimonioImplicito`, `conferir`, `cotaImplicita`, `diffDaBase` | `carteira-manual-helpers` | `carteira-manual.test` (20)                                             |
| `valorComSinal`, `calcularSync`                                                                                    | `carteira-sync`           | `carteira-sync.test` (12)                                               |
| `suggestDates`, `estimateFromQuotas`, `projectCash`                                                                | `resgates-helpers`        | `resgates.test` (24)                                                    |
| `montarFechamento`, `diasEntre`                                                                                    | `fechamento-types`        | `fechamento.test` (13)                                                  |
| `compararCarteiras`                                                                                                | `carteira-comparacao`     | `carteira-comparacao.test` (8)                                          |

**O que portar:** `taxaDoDia` e `calcularTaxasDoMes` são o motor de provisão de
taxa do livro, como estão. A conferência da carteira manual (`conferir`) e a
convenção de sinal (`valorComSinal`) também. `projectCash` vale para o passivo de
fundo aberto, que não é o caso do DAMA. `montarFechamento` muda de sentido (ver
"Não trazer").

---

## 3. Modelo de dados atual e dado manual

| Model                                                      | O que tem do DAMA                                                                                                                |
| ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `PortfolioSnapshot` / `Position` / `Provision`             | 318 carteiras: 281 de memória (24/06/2025 a 24/09/2026) e 37 de XML (20 em maio, 17 em agosto de 2026)                           |
| `FundInfo`                                                 | Taxa de administração 0,2% a.a., gestão 1,0% a.a.; performance, custódia, taxa máxima e saída vazias. Editado em 28 e 31/08/2026 |
| `FundQuotaEvent`                                           | 13 rendimentos (jun/2025 a jun/2026), R$ 5.467.835,31                                                                            |
| `CommitteeMinute` (`committee_minutes`)                    | 1 ata: 06/07/2026, "Compra FII HIGH (R$ 2.000.000,00)", aprovada (editada pela última vez em 21/09)                              |
| `PositionOverride` + histórico                             | 1 correção: PU do Tesouro Selic FI = 5,20, depois de quatro edições em 28/08 (5,54, 2,00, 5,647, 5,20)                           |
| `FundEvent`                                                | 1 obrigação: "Auditoria Anual", 10/07/2026, pendente                                                                             |
| `FundRedemption`, `TradeOperation`, `asset_trades` manuais | **0**                                                                                                                            |
| `asset_trades` detectados                                  | 463 (06/2025 a 09/2026); dedução por foto                                                                                        |
| `FundClassInfo`                                            | Nenhuma ficha de classe                                                                                                          |

**Dado manual que precisa vir:**

| O quê                           | Registros                      | Como                                                                                                                   |
| ------------------------------- | ------------------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| Taxas do regulamento            | 2 (adm 0,2%, gestão 1,0%)      | Cadastro da classe, **a confirmar no regulamento**: foram digitadas por um usuário em 28 e 31/08, sem documento ligado |
| Rendimentos distribuídos        | 13                             | Evento de cota. Faltam jul, ago e set/2026 (julho veio zerado da planilha e ficou de fora)                             |
| Ata de comitê                   | 1                              | Evidência da compra de FII HIGH de julho                                                                               |
| Validação do analista           | 1 carteira (XML de 24/08/2026) | Junto da reconstrução                                                                                                  |
| Correção do PU do Tesouro Selic | 1                              | **Não trazer**: tem cara de teste (2,00 no meio) e o PU real é a cota do fundo, que o XML traz                         |

---

## 4. Fontes

| Fonte                                                 | O que dá                        | Onde                                                                                                                       | Exemplo real                                    |
| ----------------------------------------------------- | ------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| XML ANBIMA do BTG                                     | Carteira, provisões, PU         | Portal ou e-mail do BTG; os 37 arquivos foram renomeados à mão ("DAMA FII - 25 08 2026.xml")                               | 25/08/2026: PL R$ 37.975.526,52, cota 6,8584638 |
| Memória de cálculo                                    | Carteira diária do backoffice   | HGI CAPITAL › DAMA FII › 01. Operações › "Memória de Cálculo DAMA.xlsm" (41 MB, editada em 04/11/2026)                     | 24/09/2026: PL R$ 38.050.621,75                 |
| Aba "Dados RGv1" da memória                           | Rendimento distribuído por cota | Na mesma planilha                                                                                                          | De onde vieram os 13 eventos                    |
| Notas de corretagem, boletins de subscrição, extratos | As boletas                      | **Fora do sistema.** Pelo XML, as vendas são em bolsa com liquidação D+2 e as subscrições são em fundos da casa (FII HIGH) | —                                               |
| Informe diário da CVM                                 | Cota oficial                    | Não é lido pelo sistema anterior                                                                                           | —                                               |

**Precisa vir de fora para o livro existir:** as notas de corretagem do período
(corretora do DAMA), os boletins de subscrição da Senior V e da Mezanino I do FII
HIGH, e os extratos do Tesouro Selic FI. A memória do DAMA pode ter uma aba de
movimentações: o leitor do sistema anterior só abre "Cota", "Ativos" e "Dados RGv1".

---

## 5. Números de aceitação: agosto/2026

É a única janela com XML do administrador todo dia útil: 17 arquivos, de 03/08 a
25/08/2026. A cota de cotistas não mudou (5.537.031 cotas), então toda variação
de PL é carteira, provisão ou taxa.

**Partida e chegada:**

| Data       | Origem | PL            | Cota       | Ativos        | A receber    | A pagar   |
| ---------- | ------ | ------------- | ---------- | ------------- | ------------ | --------- |
| 03/08/2026 | XML    | 40.553.120,71 | 7,32398300 | 34.914.025,31 | 5.710.469,35 | 71.373,95 |
| 25/08/2026 | XML    | 37.975.526,52 | 6,85846380 | 30.726.513,82 | 7.310.773,69 | 61.760,99 |

As carteiras completas estão em `janela.json` › `carteiras_nas_pontas`.

**Operações que o livro tem de explicar** (`movimentos.csv`, dedução por foto;
PU é o da carteira do dia, não o de execução):

| Data           | Operação                                                                                                                                                                               | Quantidade                                                 |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| 04/08          | Direito de preferência QTZD12 baixado (R$ 1.645,14)                                                                                                                                    | −164.514                                                   |
| 04/08          | Resgate Tesouro Selic FI (≈ R$ 600,7 mil) e aporte na Mezanino I do FII HIGH (a receber 999 sobe R$ 600.051,65)                                                                        | −107.196,10                                                |
| 10/08          | Resgate Tesouro Selic FI (≈ R$ 1,0 mi) e aporte na Mezanino I (999 sobe R$ 1.000.016,99)                                                                                               | −178.347,85                                                |
| 17 a 25/08     | Vendas em bolsa: RECD11 −57.818, RECM11 −32.232, TRXY11 −14.941, VVCR11 −239.373 (zerado), SNFF11 −21.281 (zerado), ALZC11 −5.984 (zerado), VVRI11 −2.031, ZAGH11 −21.395, HABT11 −300 | por dia em `movimentos.csv`                                |
| 20, 21 e 25/08 | Subscrição da Senior V do FII HIGH                                                                                                                                                     | +5.896,68, +6.871,01, +8.343,37 (19.875,76 para 40.986,82) |
| Vários         | Aplicações e resgates do Tesouro Selic FI (caixa)                                                                                                                                      | 422.646,83 para 500.565,80                                 |

**Liquidação D+2, conferida:**

- a quantidade cai **no dia do negócio**;
- o valor entra como provisão **21 (C)** e sai dois dias úteis depois.

Exemplo: R$ 817.815,12 em 17/08; R$ 2.194.598,40 em 18/08 (17 + 18); R$ 1.456.120,86 em 19/08 (a de 17/08 já liquidou).

**Conferências que o livro deve reproduzir:**

1. PL de 25/08 a partir do PL de 03/08, com as operações acima, os preços do XML
   de cada dia, a apropriação de taxa e as provisões.
2. **Taxa de julho/2026:** `calcularTaxasDoMes` com adm 0,2% + gestão 1,0%, base
   252, sobre os PLs de julho, contra as duas provisões **34 (D)** com vencimento
   em 07/08 do XML de 03/08 (R$ 21.319,13 + R$ 20.198,11 = R$ 41.517,24). Pela
   ordem de grandeza (≈ R$ 40 mi × 1,2% ÷ 252 × 22 dias ≈ R$ 42 mil) devem ser
   adm e gestão. **Hipótese a confirmar**, não regra: o sistema anterior nunca
   fez essa conferência.
3. **Cota de cotistas parada:** 5.537.031 em todas as 318 carteiras.

**Setembro (25/08 a 24/09)** não tem XML; a chegada é a memória de 24/09. Lá
aparecem:

- RECD11 de 222.652 para 181.912;
- TRXY11 de 112.288 para 63.584;
- Senior V até 62.456,78 cotas (subscrições de 02, 11 e 18/09);
- Mezanino I com 60.370 cotas (+1.353 em 01/09);
- uma **compra** de 388 VVRI11 em 18/09;
- o Tesouro Selic FI caindo para 251.051,67.

Serve como segunda janela, com a ressalva da armadilha 4.

---

## 6. Armadilhas

1. **No XML do BTG, a Mezanino I do FII HIGH não é posição: é "a receber".**
   - A memória tem 45.760 cotas da MZ (R$ 5,5 mi) em 31/07; o XML de 03/08 não
     tem a linha e traz uma provisão **999 (C)** de R$ 5.502.478,94.
   - Ela cresce com cada aporte (R$ 6,10 mi em 04/08, R$ 7,10 mi em 10/08), e os
     saltos casam com os resgates do Tesouro Selic do mesmo dia.
   - **O ativo do XML do DAMA fica R$ 7 mi abaixo do da memória** no mesmo período
     (30,7 contra 38,1). Quem comparar exposição pelas duas fontes vê um buraco
     que é só classificação.
2. **O PU da Senior V no XML de 03/08 é o da Mezanino I.** O XML a traz como
   `BR0000000000` do emissor FII HIGH, com 19.875,76 cotas (a quantidade exata da
   Senior V na memória) a **R$ 120,41**, que é a cota da MZ; a memória usa
   R$ 100,94. Em 25/08 o XML já usa R$ 101,88. Na partida, isso é R$ 387 mil de
   PL que não é da Senior V.
3. **Cota de oferta é marcada por valor patrimonial até listar.**
   - RECD11 em 03/08: bloco "cotas", ISIN de preenchimento, PU 6,688063. Em
     25/08: bloco "acoes", ticker, PU 5,40 de bolsa.
   - VVRI11: PU fixo de 9,0288102 até 18/08 e 7,50 a partir de 24/08.
   - A queda de cota de agosto (7,32 para 6,86) tem parte nisso: troca de
     critério, não negócio.
   - ZAGH11 continua no bloco "cotas" com PU de cota patrimonial (8,62…).
4. **A troca de origem inventa movimento.** Na borda memória → XML (03/08) e XML →
   memória (26/08), a detecção vê RECD11 sumir e reaparecer e a MZ sair e voltar.
   A SRV vem com 14,47 cotas a menos na memória (40.972,35 contra 40.986,82), e o
   Tesouro Selic com 29.401 a mais. A memória ainda grava quantidade fracionada
   em FII (RECD11 181.912,0000097). `movimentos.csv` marca `troca_de_origem`;
   **esses movimentos não são operações**.
5. **O a pagar da memória é diferença, não lançamento.**
   - Os R$ 301.965,08 de 24/09 são PL − ativos: crescem de zero em 01/09 até lá,
     ≈ R$ 13 mil por dia útil.
   - Taxa de adm + gestão dá ≈ R$ 1,9 mil por dia, então o resto é outra coisa.
   - A hipótese mais provável é o rendimento de setembro provisionado na
     planilha (o último registrado foi R$ 311 mil, em 06/2026). Só a planilha
     diz.
6. **Os códigos de provisão do BTG não estão mapeados.** No DAMA (inferido pelo
   comportamento, não documentado):
   - **21** é venda a liquidar (D+2);
   - **28 (C)** parece rendimento a receber dos FIIs investidos (R$ 186.092,80 em
     03/08, baixando ao longo do mês);
   - **34 (D)** parece taxa de adm e gestão, paga no dia 7;
   - **999** é tudo o mais: a MZ, valores mensais de R$ 2.022,67 desde 12/2025
     sem baixa, créditos de R$ 583,10 e R$ 1.054,10.
7. **Rendimento recebido dos FIIs investidos não é registrado em lugar nenhum**,
   salvo como provisão 28 no XML. A memória não o separa.
8. **Taxas do cadastro sem documento.** Adm 0,2% e gestão 1,0% foram digitadas no
   sistema; o regulamento não está ligado. Performance e custódia estão vazias.
9. **O rendimento distribuído tem uma data só** (o último dia do mês, usado como
   data-base), sem data-com e sem data de pagamento.
   - Jun/2025 tem o mesmo valor por cota que jul/2025 (0,0886642598): pode ser
     cópia.
   - Jul a set/2026 faltam.
10. **A correção de PU do Tesouro Selic tentou mexer numa carteira do XML.** Em
    31/08, o log registra "Sincronizou 1 posição — PL de 30.726.513,79 para
    30.508.314,06". Hoje a linha de 25/08 está com o PU do XML (5,647), mas a
    correção (5,20) continua ativa e entra em todo cálculo que a lê.

---

## 7. O que NÃO trazer

| No sistema anterior                                                 | Por que existe                                                         | No livro                                                                                                            |
| ------------------------------------------------------------------- | ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `asset_trades` detectados (463 no DAMA)                             | Não havia boleta; a operação era deduzida da diferença entre carteiras | A boleta é a fonte; a diferença entre a carteira calculada e a do administrador é **quebra**                        |
| `position_overrides` mudando PU e recalculando a carteira importada | O PU do arquivo era ruim e não havia preço                             | Preço é dado de mercado com fonte (B3, cota CVM, cota da casa), e a carteira do administrador fica como veio        |
| A receber e a pagar da memória por diferença                        | A planilha não abre o passivo                                          | Provisão lançada (taxa, despesa, rendimento a distribuir), com origem                                               |
| `montarFechamento` = "a carteira chegou e conciliou"                | A carteira vinha de fora                                               | Fechamento = a cota gerencial do dia foi calculada e **confere** com a do administrador; o que não confere é quebra |
| Taxa só conferida (calculada e mostrada)                            | Não havia livro                                                        | Taxa **lançada** como provisão diária, com o motor de `taxas-fundo`                                                 |
| Rendimento distribuído colado em lista, com uma data só             | Não havia evento estruturado                                           | Evento com data-com, data de pagamento, valor por cota e aprovação                                                  |
| Carteira manual como substituta do XML                              | O arquivo atrasava                                                     | No livro, a carteira é calculada; "manual" vira lançamento manual com motivo                                        |

**Vem como regra:** taxa linear sobre o PL anterior (1 a 4), sinal da operação
(5), conferência PL × ativos (7), liquidação como data do caixa (10), evento
registrado (13), boleta com data, quantidade, preço e contraparte (14).

---

## Respostas às perguntas específicas

### Operações do DAMA

- **O que o DAMA faz, pelo que as carteiras mostram:**
  - compra e venda de FII em bolsa: em agosto, vendas concentradas de 17 a 25/08;
    a única compra recente é 388 VVRI11 em 18/09;
  - subscrição de fundos da casa: Senior V e Mezanino I do FII HIGH, com aportes
    em 04/08, 10/08, 20, 21 e 25/08, 01, 02, 11 e 18/09;
  - aplicação e resgate quase diário no Tesouro Selic FI, como caixa;
  - exercício ou baixa de direito de preferência (QTZD12, 04/08);
  - ofertas de FII recebidas como cota não listada (RECD11, VVRI11);
  - **nenhuma compromissada.**
- **Documentos:** o sistema anterior não tem. As vendas em bolsa geram nota de
  corretagem; as subscrições, boletim de subscrição. A única evidência interna é a
  ata de 06/07/2026 ("Compra FII HIGH", R$ 2,0 mi, aprovada).
- **Mudanças de 25/08 a 24/09:** não há registro no sistema além das duas
  carteiras e da dedução (`movimentos.csv`, com data, quantidade e PU do dia). Sem
  preço de execução e sem corretagem.
- **Liquidação:**
  - em bolsa, D+2: quantidade sai no dia do negócio, valor em provisão 21;
  - no XML, o "ajuste de liquidação" é essa provisão;
  - na memória, o bloco "AJUSTES" fica fora das linhas e vai para o a receber ou
    a pagar por diferença (pacote carteiras-reconstrucao, regra 4).
  - Hoje nenhuma linha de ajuste do DAMA está gravada: o −R$ 242 mil do §20 foi
    trocado na importação seguinte.

### Taxas e provisões

- **`taxas-fundo.ts`:**
  - PL do dia anterior, linear, base 252 (360 ou 365 se escolhida), sem taxa
    mínima;
  - só administração e gestão; custódia e performance não são calculadas.
  - É conferência mostrada na tela, não lançamento.
- **Do DAMA:** 0,2% e 1,0% a.a. no cadastro. O que o administrador cobra está nas
  provisões 34 (D) do XML (hipótese, seção 5).
- **Outras despesas:** o sistema não as conhece. Auditoria existe só como
  obrigação na agenda (10/07/2026). CVM, ANBIMA, B3 e escriturador, se estiverem
  no XML, estão dentro da 999.
- **Os R$ 301.965,08 de 24/09:** diferença da memória (armadilha 5).

### Eventos e passivo

- **Rendimento recebido:** não registrado; só a provisão 28 do XML.
- **Rendimento distribuído:**
  - estão os 13, de jun/2025 a jun/2026: data (último dia útil do mês), total e
    valor por cota;
  - **não há** data-com nem data de pagamento;
  - jul a set/2026 faltam.
- **Emissões, amortizações e resgates:** nenhum desde 24/06/2025. A quantidade é
  5.537.031 em todas as carteiras, e não há resgate programado. O DAMA se comporta
  como **fundo fechado**; o cadastro não diz (condomínio vazio). O passivo hoje é
  só a quantidade de cotas da carteira.

### Carteira manual e fechamento

- **§13:**
  - lança quem tem `import_portfolio`;
  - obrigatórios: data, CNPJ, ao menos uma posição, descrição e operação;
  - PL = ativos + a receber − a pagar trava (R$ 0,01), cota × quantidade é alerta;
  - nasce da última carteira anterior à data e não sobrescreve.
  - **Nenhuma carteira manual real**, em fundo nenhum.
- **Fechamento:**
  - para cada classe já vista, em ordem de urgência: ausente, divergente, a
    validar, validada;
  - "fechado" é validada.
  - O DAMA tem 1 carteira validada (XML de 24/08).

### Preços

O sistema anterior **não marca nada**: usa o PU da fonte (XML ou memória).

| Ativo                                                | No XML do BTG                                                                             | Na memória                                                         |
| ---------------------------------------------------- | ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| FII listado                                          | Fechamento em bolsa (PU de duas casas: 4,65; 7,38)                                        | O mesmo                                                            |
| Cota de oferta ainda não listada                     | Valor patrimonial ou de emissão (RECD11 6,688063; VVRI11 9,0288102)                       | O mesmo                                                            |
| Cota de fundo não listado (Tesouro Selic FI, ZAGH11) | Cota do administrador do fundo investido (5,647…; 8,628…)                                 | O mesmo                                                            |
| Fundo da casa (Senior V, Mezanino I)                 | Senior V com PU errado em 03/08 (armadilha 2); Mezanino I fora das posições (armadilha 1) | Cota da memória do FII HIGH (Senior V 103,32 e MZ 123,44 em 24/09) |
| Preço digitado                                       | 1 correção (Tesouro Selic, 5,20): não trazer                                              | —                                                                  |

---

## Decisões pendentes

1. **Boletas:** de onde vêm as notas de corretagem e os boletins de subscrição
   do DAMA, e quem os lança.
2. **Taxas:** confirmar 0,2% e 1,0% no regulamento, e se há taxa mínima,
   custódia ou escrituração.
3. **Rendimentos de jul a set/2026** e as datas-com e de pagamento dos 13
   registrados.
4. **A MZ "a receber" no XML do BTG:** perguntar ao administrador se é
   classificação definitiva. Isso define se a conferência da cota gerencial com a
   oficial compara posição com posição ou posição com provisão.

---

## Construção (05/11/2026)

**Livro aberto para o DAMA** (decisão do usuário: corte em 24/09/2026, na memória de
cálculo, a última carteira da reconstrução que concilia). Comando:

```bash
npm run ledger:open-cutoff -- 53866872000101 2026-09-24 memoria_de_calculo "<motivo>"
```

- **Saldo inicial:** 18 pernas.
  - 16 ativos, todos casados com o cadastro, incluindo a Mezanino I e a Senior V do FII
    HIGH como posição, como estão na memória.
  - O a pagar de R$ 301.965,08.
  - 5.537.031 cotas.
  - PL R$ 38.050.621,76 (R$ 0,01 de arredondamento).
- **O a pagar fica marcado**, na perna, como diferença da memória a investigar
  (armadilha 5).
- **Conferência na abertura:** o livro do dia contra a carteira de origem dá 0 quebras. Abrir
  de novo é recusado (`LIVRO_JA_ABERTO`; o corte é único por classe).
- **A carteira do XML de 25/08 não serve de corte.** A linha da Senior V vem como
  `BR0000000000`, sem instrumento (armadilha 2), e o saldo inicial não abre com buraco.

**Motor de taxa** (`ledger/utils/feeEngine.ts`): `taxaDoDia` e `calcularTaxasDoMes` foram
portados como estão, com os 8 testes.

**Conferência da taxa de julho/2026** (hipótese da seção 5):

| Cálculo                                                                    | Valor                                                    |
| -------------------------------------------------------------------------- | -------------------------------------------------------- |
| Motor com 0,2% + 1,0% a.a., base 252, os 23 dias de julho (PLs da memória) | adm R$ 7.327,48 + gestão R$ 36.637,40 = **R$ 43.964,88** |
| Provisões 34 (D) do XML de 03/08                                           | R$ 21.319,13 + R$ 20.198,11 = **R$ 41.517,24**           |

**Não fecha.** Em dias corridos (base 365, 31 dias, PL médio de ≈ R$ 40,1 mi), o total dá
≈ 1,22% a.a., perto do 1,2% somado. Mas a divisão quase meio a meio das duas provisões
não é a de 0,2% para 1,0%. Isso reforça a decisão pendente 2: confirmar no regulamento as
taxas e a base (dias úteis ou corridos).

**Dias corridos no motor (versão 1.1.0):**

- Nas bases 360 e 365, cada dia corrido apropria sobre o último PL anterior a ele.
- A segunda-feira leva o fim de semana, e o dia seguinte a um feriado leva o feriado.
- O fim de semana que fecha o mês fica no último dia útil do mês.
- A base 252 continua como no sistema anterior. São 5 testes novos.
- Com 0,2% + 1,0% em base 365, julho dá **R$ 40.897,64** contra os R$ 41.517,24
  provisionados (diferença de 1,5%, ante 5,9% na base 252).

O que ler no regulamento, a pergunta ao BTG e os documentos que faltam estão em
[`pedidos-externos.md`](livro-e-cota-gerencial/pedidos-externos.md).

**Não há carteira do DAMA depois de 24/09/2026** no sistema (nem XML, nem memória). Para
lançar e conciliar desde o corte faltam os XMLs do BTG e as notas desse período.

**Lançar boleta** (Operação › Backoffice › Livro de transações, ação primária "Lançar"):

- Tipos: compra e venda de ativo, aplicação e resgate de cotista
  (`ledger/utils/boleta.ts`, 6 testes).
- Quantidade na data da operação; caixa na liquidação. Até liquidar, o valor fica em a pagar
  ou a receber, e a liquidação é um lançamento próprio na data de liquidação. A tela sugere
  D+2 em dias úteis; o backoffice confirma pela nota.
- A venda baixa pelo custo médio.
- Toda boleta leva o documento: nota de corretagem, boletim de subscrição, extrato, ordem
  ou outro, com número e observação.
- **Recusas:**
  - operação antes do corte (`ANTES_DO_CORTE`) ou no futuro (`DATA_FUTURA`);
  - ativo fora do cadastro (`ATIVO_INEXISTENTE`);
  - venda ou resgate acima da posição, com a quantidade disponível na mensagem;
  - boleta retroativa que deixaria negativa uma posição de data posterior
    (`POSICAO_NEGATIVA`).
- **Estorno:**
  - anula a boleta inteira (operação e liquidação), com motivo;
  - não estorna o saldo inicial nem um estorno;
  - não estorna o que já foi estornado;
  - não estorna o que deixaria posição negativa depois.
- **Ensaio na tela (05/11/2026):**
  - uma compra de teste de 100 RECD11 a 5,40 em 01/10/2026 entrou com a liquidação em
    05/10;
  - foi estornada em seguida.
  - As quatro entradas ficam no histórico do banco local, marcadas como teste.
- **Quem lança e de onde vêm as notas** continua sendo a decisão pendente 1.
- A rota ainda não restringe por área (permissão de escrita a fazer).

**Preços e cota gerencial** (`ledger/utils/pricing.ts`, 11 testes; tabela `ledger_valuations`):

- **Hierarquia:**
  - vale o preço mais recente até o dia;
  - no mesmo dia, o XML do administrador vence a memória;
  - para cota de fundo da casa (o emissor ligado ao fundo no cadastro), a memória vence o
    XML (armadilha 2).
- **Preço antigo:** um preço com mais de 4 dias corridos ainda vale, mas deixa a cota
  "estimada". Falta de preço nunca vira zero: a cota sai "incompleta".
- **Selo:**
  - `oficial` quando a cota confere com a do XML do administrador dentro de **1 pb**
    (decisão do usuário, 05/11/2026);
  - `quebra` acima disso;
  - `gerencial` ou `estimado` sem cota oficial no dia.
- **Execuções:** cada cálculo é gravado com os preços usados (fonte, data e carteira), as
  versões e a política (ADR 0008). A tela lê o mais recente do dia e avisa quando um
  lançamento ou uma carteira de fonte entrou depois dele.
- **Aceitação no corte (24/09/2026):**
  - o livro avaliado dá PL R$ 38.050.621,75, igual à memória;
  - a cota é 6,872026137 contra 6,87202617 da memória, ou 0,05 pb de arredondamento;
  - a Senior V e a Mezanino I saem como fundo da casa, a 103,32 e 123,44.
- **Depois do corte:** em 05/11, os 16 preços têm 42 dias e a cota sai "estimada", porque
  não há carteira do DAMA depois de 24/09 no sistema.

**Divergências e limites desta versão:**

- **Fontes de preço:** os preços vêm só das carteiras de fonte do próprio fundo. B3, cota
  CVM e a cota do próprio FII HIGH ("cota da casa" por look-through) entram como fontes novas
  na mesma precedência.
- **Política no código:** a precedência, o prazo de preço antigo e a tolerância são uma
  constante versionada (`PRICING_POLICY`), gravada em cada execução. Ainda não são
  metodologia aprovada na tela de a aba Metodologia (Operação › CCIs).
- **Sem catálogo de métricas:** PL e cota gerencial ainda não estão no catálogo, que não
  existe.
- **Quebra sem pendência:** a quebra da cota ainda não abre pendência na fila do Backoffice.
- **Só sob demanda:** o cálculo roda quando alguém pede, não a cada boleta nem a cada
  carteira que chega.

**Ainda não construído** (espera as decisões pendentes 1 a 4):

- provisão automática de taxa;
- eventos;
- conferência com o informe da CVM.

---

## Backoffice › Preços: construção (16/11/2026)

A seção "Preços" deste pacote já dizia o que o sistema anterior fazia: usava o PU da fonte, sem
marcar nada, e a única correção digitada (Tesouro Selic, 5,20) não vem. É construção nova sobre
a hierarquia que a cota gerencial já usava, sem pedido de base.

Decisões do usuário (16/11/2026):

- **A página confere todos os ativos das carteiras,** não só os dos livros abertos.
- **O preço manual vence as fontes no dia,** com aprovação.
- **"Fora do padrão" é variação acima de 5% contra o preço anterior.** É uma proposta, a
  confirmar.

O que foi construído:

- **O motor de preços foi para `shared/domain/pricing.ts`:** o livro e a página leem a mesma
  hierarquia (motor e política `1.1.0`). A fonte `manual` vem à frente da precedência, também
  para fundo da casa. A política ganhou `jumpPct` (5%). A função nova `checkPrice` dá, para cada
  ativo:
  - o preço escolhido e o anterior;
  - a variação;
  - as marcas `sem_preco`, `antigo`, `fora_do_padrao` e `manual`.
- **O preço manual** (tabela `manual_prices`, migration `20261116133518_investment_manual_prices`):
  - vale para o ativo em todo fundo, a partir da aprovação;
  - pedir e anular passam por segundo olho (`preco_manual`, `anulacao_de_preco_manual`,
    capacidade `informar_preco`, proposta a confirmar);
  - a carteira do administrador não é reescrita;
  - a cota gerencial passa a ler o preço manual "como sabíamos em".
- **A página** (`investment/prices`, rotas `/investment/prices`, `/instruments/:id`, `/manual`,
  `/manual/:id/annul`) mostra:
  - cada ativo da carteira mais recente de cada classe até a data da faixa;
  - os fundos que o têm;
  - as observações dos últimos 120 dias.

Conferência no banco local, em 24/09/2026, com 16 carteiras:

| Medida              | Resultado                                               |
| ------------------- | ------------------------------------------------------- |
| Ativos              | 139, todos com preço                                    |
| Preço antigo        | 32 (as carteiras paradas em 03/07)                      |
| Fora do padrão      | 2                                                       |
| Linhas sem cadastro | 10 linhas, R$ 1,9 mi, fora da conferência               |
| TGAR11              | 43,70 da memória, contra 44,05 do dia anterior (−0,79%) |

O fluxo do preço manual também foi conferido no banco local, com o TGAR11:

- o manual de 44,00, aprovado, venceu a memória no dia;
- o pedido repetido foi recusado;
- a anulação devolveu o preço a 43,70.

O preço de teste ficou no banco local como anulado, com a nota "TESTE (desenvolvimento)".

### Divergências e pendências

- **Janela de 120 dias:** um ativo sem nenhuma observação nessa janela aparece como "sem preço",
  mesmo que tenha um preço mais antigo.
- **O preço da página é o da casa:** junta as carteiras de todos os fundos. A cota gerencial de
  uma classe continua lendo só as carteiras da própria classe (mais o manual).
- **"Trocar fonte"** (da arquitetura de páginas) não foi feito. Mudar a precedência é mudar a
  política, que é metodologia (hoje a aba Metodologia de Operação › CCIs).
- **B3, cota CVM e cota da casa** continuam como fontes a acrescentar.
- **O preço faltante ainda não abre pendência** em Atividades › Pendências de dados.

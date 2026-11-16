# Pacote de migração: Controle (Enquadramento, Liquidez e Risco)

Resposta ao pedido de base "Controle: Enquadramento, Liquidez e Risco". Cobre:

- o enquadramento (`lib/compliance-*`, §11);
- a liquidez (`lib/liquidez-*`) e os resgates programados (`lib/resgates-*`, §12);
- o motor de risco da aba Risco do fundo (`computeRiskReport`, dentro de
  `carteiras-helpers`) e o relatório de risco em PDF (`lib/relatorio-risco-*`);
- os covenants do FIDC (`lib/fidc-*`).

- **Origem:** Sistema Asset em 13/11/2026, branch `main` sobre o commit `71a611b`.
- **Números conferidos no banco de produção** com um script só de leitura que
  roda as mesmas funções puras das telas sobre a carteira vigente de cada
  classe. Nada foi gravado.

## Resumo honesto

**Enquadramento**

- Três regras-modelo no código e **nenhuma regra cadastrada** (`compliance_rules`
  continua com 0 linhas).
- **São três motores que se sobrepõem:**
  - `evaluateRules`, o mesmo do pré-trade;
  - os limites do `computeRiskReport` (emissor 20%, que aparece duas vezes;
    top 5 em 60%; mínimo de crédito no FIDC);
  - os covenants do FIDC.

  Cada um tem a sua tolerância, e nenhum grava resultado.

- **Não há look-through.** A cota do FII HIGH conta como um emissor só: é o
  "maior emissor" de quatro fundos da casa.
- **Ativo sem emissor fica fora da regra de emissor**, sem aviso.

**Liquidez:** há **duas escadas diferentes.**

| Escada                | Onde                                                              | Como trata o ativo                    |
| --------------------- | ----------------------------------------------------------------- | ------------------------------------- |
| Do risco              | Por classe de ativo, degraus D0, D1, D5, D30 e ilíquido           | O ativo entra inteiro no degrau       |
| Do módulo de liquidez | Níveis configuráveis por fontes e uma curva de desmonte dia a dia | Fatia só a cota que tem giro na ficha |

**Nenhum fundo é tratado como aberto.** Não há configuração gravada, e o padrão
do código é "fechado". Por isso a cobertura de resgate **nunca foi calculada**
para fundo nenhum.

**Passivo:** a fila de resgates está vazia (0 linhas). Há 1 política de caixa
(FIDC HIGH, 5%).

**Risco**

- O que existe é calculado **sobre a série da cota**: volatilidade, VaR
  histórico e paramétrico de 1 dia, CVaR e pior dia. Por posição, há
  concentração (HHI, top 5, top 10), escada de liquidez, resgate em stress e um
  "score" heurístico.
- **Não existem:** VaR por posição, fatores, correlações, stress de mercado,
  duration, sensibilidade, perda esperada nem contribuição ao risco. Tudo isso é
  **construção nova**.

## Arquivos que acompanham o pacote (pasta `controle/`)

| Arquivo                                                                                                      | O que é                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `codigo/compliance-types.ts.txt`, `compliance-helpers.ts.txt`, `compliance-actions.ts.txt`                   | O módulo inteiro. Os helpers são os mesmos do pacote da esteira; a novidade são as actions (`fetchEnquadramento`, `fetchComplianceSummary`, cadastro de regra)                                                                                                                                                                                                                                                                                                                          |
| `codigo/liquidez-types.ts.txt`, `liquidez-helpers.ts.txt`, `liquidez-actions.ts.txt`                         | O módulo de liquidez inteiro: níveis por fontes, curva de desmonte, zeragem. **Sem teste**                                                                                                                                                                                                                                                                                                                                                                                              |
| `codigo/resgates-types.ts.txt`, `resgates-helpers.ts.txt`, `resgates-actions.ts.txt`, `resgates.test.ts.txt` | O passivo inteiro e os 24 testes                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `codigo/carteiras-helpers-risco-trecho.ts.txt`                                                               | **O motor de risco e as funções que o pré-trade chama:** `fundProfile`, `DEFAULT_LIQUIDITY_TIERS`, `defaultRiskConfig`, `mergeRiskConfig`, `computeConcentration`, `liquidableWithin`, `computeLiquidity` (a versão do risco), `computeRedemption`, `computeMarket`, `computeRegulatory`, `computeFundTypeLimits`, `computeRiskReport`, `carregoEPrazo`, `taxaPlausivel`, `preTradeMetrics`. **Sem teste próprio** (o pré-trade cobre parte: liquidez D+1/D+30, concentração e resgate) |
| `codigo/carteiras-types-risco-trecho.ts.txt`                                                                 | `RiskConfig`, `LiquidityTier`, `FundTypeLimit`, `RiskBreach`, `FundRiskReport` e os blocos                                                                                                                                                                                                                                                                                                                                                                                              |
| `codigo/carteiras-actions-risco-trecho.ts.txt`                                                               | `fetchFundRisk`, `fetchFundRiskConfig`, `saveFundRiskConfig`, `profileForFund`                                                                                                                                                                                                                                                                                                                                                                                                          |
| `codigo/relatorio-risco-types.ts.txt`, `relatorio-risco-pdf.ts.txt`                                          | O relatório de risco em PDF: só desenha o `FundRiskReport` e a curva; não calcula nada                                                                                                                                                                                                                                                                                                                                                                                                  |
| `codigo/fidc-helpers.ts.txt`, `fidc-types.ts.txt`                                                            | Indicadores e covenants do FIDC (subordinação, inadimplência, PDD)                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `codigo/risk-methodology-dialog.tsx.txt`                                                                     | A metodologia como a tela a explica ao usuário                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `codigo/fund-enquadramento-tab.tsx.txt`                                                                      | A aba de enquadramento do fundo                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `codigo/exportar-controle-plataforma.ts.txt`                                                                 | O script que gerou a exportação                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `exportacao/controle.json`                                                                                   | As 17 classes, carteira vigente de cada uma. Para cada classe: regras e resultado; o relatório de risco inteiro; os níveis e a curva de liquidez; o passivo; as "caixas de hoje" lado a lado                                                                                                                                                                                                                                                                                            |
| `exportacao/dados-manuais.json`                                                                              | Tudo o que foi digitado: regras, configurações de risco e de liquidez, zeragem, política de caixa, resgates, covenants, fichas de fundo investido, prazos de resgate por fundo e por classe                                                                                                                                                                                                                                                                                             |

O pré-trade inteiro (`pretrade-*`, `pretrade.test`) já foi no pacote
`esteira-operacoes` e não se repete aqui.

---

## 1. Regras de negócio

| #   | Regra                                                                                                                                                                                                                                                                                                                                                             | Seção  | Caso real                                                                                               |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------- |
| 1   | **A simulação roda as mesmas regras de enquadramento antes de a operação existir.** O pré-trade chama `evaluateRules` sobre a carteira projetada; a aba de enquadramento chama a mesma função sobre a carteira do dia.                                                                                                                                            | §11    | —                                                                                                       |
| 2   | **A carteira projetada tem uma única linha de caixa.** Duas linhas que se anulam inflam a exposição bruta, e é sobre ela que a cobertura do carrego é medida.                                                                                                                                                                                                     | §11    | Travado em `pretrade.test`.                                                                             |
| 3   | **A liquidez que paga o resgate não desconta o próprio resgate.** A cobertura é medida na carteira projetada **antes** da saída do resgate; compras e captações entram, porque acontecem antes.                                                                                                                                                                   | §11    | Ver a pergunta 17.                                                                                      |
| 4   | **O resgate exigido é o maior entre o pedido e o stress** (padrão 20% do PL). Pedir um resgate menor que o stress não pode fazer o fundo parecer mais seguro. O prazo é o menor entre o pedido e o do regulamento.                                                                                                                                                | §11    | —                                                                                                       |
| 5   | **O `coupom` do XML não é taxa confiável.** Só entra no carrego médio o que passa em `taxaPlausivel` (0% a 60% a.a.), e a cobertura (% da exposição bruta com taxa) viaja junto.                                                                                                                                                                                  | §11    | Na mesma carteira vinham 11,24 e 3.960,19 para papéis equivalentes; o carrego médio saía em 1.329% a.a. |
| 6   | **Concentração mede tamanho, não direção.** As posições são compensadas dentro do emissor ou segmento e depois tomadas em módulo; um vendido não cancela o comprado de outro emissor.                                                                                                                                                                             | código | —                                                                                                       |
| 7   | **A data que move o caixa do passivo é a de liquidação.** Cotização define o valor; solicitação é rastro.                                                                                                                                                                                                                                                         | §12    | Ordenar pela data errada mudava a resposta.                                                             |
| 8   | **Só entra o que está `previsto`.** Liquidado já saiu do caixa de hoje, e cancelado nunca vai sair.                                                                                                                                                                                                                                                               | §12    | Somar os dois contaria a mesma saída duas vezes.                                                        |
| 9   | **Liquidação vencida e ainda prevista continua pesando**, marcada como vencida.                                                                                                                                                                                                                                                                                   | §12    | É assim que a planilha de controle do passivo trata.                                                    |
| 10  | **O caixa de hoje do passivo é o nível D0 do módulo de liquidez** (caixa, compromissadas e zeragem), ou um valor manual da política. Não há conta própria.                                                                                                                                                                                                        | §12    | Duas definições de "caixa de hoje" divergiriam (e divergem: ver a pergunta 12).                         |
| 11  | **O mínimo da escada inclui a abertura.** Um fundo que já está abaixo da política hoje não pode parecer folgado só por não ter resgate. O resumo mensal repete o saldo nos meses sem movimento.                                                                                                                                                                   | §12    | —                                                                                                       |
| 12  | **As datas sugeridas são sugestão.** O regulamento conta dias úteis e feriado de praça, que o sistema não conhece; vale o que o analista grava.                                                                                                                                                                                                                   | §12    | —                                                                                                       |
| 13  | **"% do PL" da curva de desmonte é sobre o total dos ativos, não sobre o PL.** Há administrador que manda a carteira inteira do fundo no arquivo de uma classe.                                                                                                                                                                                                   | código | FII HIGH Subordinada: R$ 155 mi de ativos sobre R$ 36,9 mi de PL.                                       |
| 14  | **O que não liquida dentro do horizonte** (360 dias) fica registrado como residual ilíquido, em vez de ser empurrado para o último dia.                                                                                                                                                                                                                           | código | —                                                                                                       |
| 15  | **Cota de fundo sem giro nem prazo na ficha entra pelo prazo padrão (30 dias)**, e o cartão conta quantas usaram o padrão.                                                                                                                                                                                                                                        | código | No DAMA, 16 cotas usaram o padrão.                                                                      |
| 16  | **Covenant de FIDC tem tolerância de 0,05 p.p.**; o enquadramento tem 0,1 p.p.                                                                                                                                                                                                                                                                                    | código | —                                                                                                       |
| 17  | **Quem pode alterar:** <ul><li>regra de enquadramento: `manage_compliance` (gestor, compliance);</li><li>configuração de risco: `edit_risk_config` (gestor, compliance, analista);</li><li>níveis de liquidez e zeragem: `edit_fund_info` (gestor, operacional);</li><li>fila de resgates e política de caixa: `manage_cotistas` (gestor, operacional).</li></ul> | §3     | —                                                                                                       |

---

## 2. Funções puras com teste

| Função                                                                                                         | Onde                           | O que faz                                                                                                                                                 | Teste                               |
| -------------------------------------------------------------------------------------------------------------- | ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| `ruleTemplates(perfil)`, `evaluateRules(regras, posições, pl)`                                                 | `compliance-helpers`           | Modelos por perfil; avaliação com tolerância de 0,1 p.p.                                                                                                  | `pretrade.test` (pacote da esteira) |
| `fundProfile(tipo)`                                                                                            | `carteiras-helpers`            | 348 → FIDC; 374 e 1353 → FII; 331 → MULTIMERCADO; o resto → OUTRO                                                                                         | nenhum                              |
| `defaultRiskConfig`, `mergeRiskConfig`                                                                         | `carteiras-helpers`            | Fechado; cotização 30 + liquidação 1; stress 20%; emissor 20%; top 5 em 60%; crédito mínimo 50% no FIDC; emissor "regulatório" 20%                        | nenhum                              |
| `computeConcentration`                                                                                         | `carteiras-helpers` (privada)  | HHI por emissor, segmento e indexador; maior emissor; top 5 e top 10; emissores efetivos (1/HHI); limites de emissor e top 5 com os ativos que os compõem | parcial em `pretrade.test`          |
| `liquidableWithin(posições, cfg, dias)`, `computeLiquidity` (risco)                                            | `carteiras-helpers`            | Degrau por classe de ativo; D+1, D+5 e D+30; ilíquido                                                                                                     | parcial em `pretrade.test`          |
| `computeRedemption`                                                                                            | `carteiras-helpers` (privada)  | Stress de resgate × liquidável em D+(cotização + liquidação), só para fundo aberto                                                                        | nenhum                              |
| `computeMarket(retornos, pl)`                                                                                  | `carteiras-helpers` (privada)  | Volatilidade, VaR histórico e paramétrico, CVaR, pior dia                                                                                                 | nenhum                              |
| `computeRegulatory`, `computeFundTypeLimits`                                                                   | `carteiras-helpers` (privadas) | Emissor "regulatório", crédito mínimo, limite por tipo de fundo investido                                                                                 | nenhum                              |
| `computeRiskReport`                                                                                            | `carteiras-helpers`            | Orquestra tudo e calcula o score                                                                                                                          | nenhum                              |
| `preTradeMetrics`, `carregoEPrazo`, `taxaPlausivel`                                                            | `carteiras-helpers`            | Métricas antes e depois do pré-trade                                                                                                                      | `pretrade.test`                     |
| `liquidityDays`, `liquidationCurve`, `computeLiquidity` (liquidez)                                             | `liquidez-helpers`             | Dias de desmonte pelo giro; curva diária; níveis por fontes; cobertura                                                                                    | **nenhum**                          |
| `projectCash`, `suggestDates`, `estimateFromQuotas`, `proximosDias`, `somaFinanceiro`, `monthLabel`, `addDays` | `resgates-helpers`             | Escada de caixa do passivo                                                                                                                                | `resgates.test` (24)                |
| `computeFidcMetrics`, `evaluateCovenants`                                                                      | `fidc-helpers`                 | Subordinação, inadimplência, PDD e aging; covenant com 0,05 p.p.                                                                                          | nenhum                              |

Duas funções têm **o mesmo nome e fazem coisas diferentes**: `computeLiquidity`
de `carteiras-helpers` (degraus por classe de ativo, usada pelo risco e pelo
pré-trade) e `computeLiquidity` de `liquidez-helpers` (níveis por fontes, usada
pela aba Liquidez e pelo passivo). Ver a seção 7.

---

## 3. Modelo de dados

Contagem em 13/11/2026.

| Tabela                                                | O que guarda                                                                                                                                      | Linhas                                                       |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| `compliance_rules`                                    | Regra por fundo: tipo (`segment_min`, `segment_max`, `issuer_max`, `indexador_max`, `asset_max`), alvo, limite, direção, severidade, fonte, ativa | **0**                                                        |
| `fund_risk_configs`                                   | `RiskConfig` em JSON por fundo: aberto, prazos, stress, degraus por classe de ativo, limites, limites por tipo de fundo                           | **0**                                                        |
| `fund_liquidity_configs`                              | Níveis de liquidez (rótulo, horizonte, fontes), % de participação no giro, prazo padrão de cota                                                   | **0**                                                        |
| `position_liquidity_tags`                             | Marca "zeragem" por fundo × ativo (chave `isin ‖ código ‖ descrição`)                                                                             | **0**                                                        |
| `fund_cash_policies`                                  | Caixa mínimo (% do PL), caixa manual, "considerar plano de ação"                                                                                  | **1** (FIDC HIGH: 5%, sem caixa manual)                      |
| `fund_redemptions`                                    | Fila do passivo: resgate ou entrada, cliente, PCO, três datas, cotas, total, valor, situação                                                      | **0**                                                        |
| `invested_fund_tags`                                  | Ficha do fundo investido: tipo, liquidez diária média, cotização e liquidação de resgate                                                          | **2** (FYTO11 com giro de R$ 111 mil/dia; FII HIGH sem nada) |
| `fund_infos.cotizacao_resgate` / `liquidacao_resgate` | Prazos de resgate do fundo                                                                                                                        | **0** de 7 preenchidos                                       |
| `fund_class_infos`                                    | Tipo da classe (sênior, subordinada…)                                                                                                             | 2. **Invertidas**: ver a armadilha 12                        |
| `fidc_covenants`                                      | Covenant: métrica, direção, limite                                                                                                                | **1** (FIDC HIGH: subordinação mínima de 20%)                |
| `fidc_reports`                                        | Relatório mensal do FIDC (carteira, vencidos, PDD, classes)                                                                                       | **0**                                                        |
| `fidc_watch_items`                                    | Lista de observação (cedente, sacado)                                                                                                             | 0                                                            |
| `position_overrides`                                  | Correção de PU sincronizada: entra no risco (`applyPositionOverrides`)                                                                            | 4 (pacote `atividades`)                                      |

**Não existem:** tabela de exceção de enquadramento, histórico de enquadramento,
cenário de stress, limite de VaR, parâmetro de liquidez por ativo (só por classe
de ativo, no JSON da configuração), nem resultado gravado de nada.

---

## 4. Dados lançados à mão

Tudo está em `exportacao/dados-manuais.json`. Em resumo:

- **Regras de regulamento:** 0.
- **Limites internos:** só os padrões do código; nenhuma configuração gravada.
- **Prazo de liquidez por ativo:** não existe. Há o degrau por classe de ativo
  (código), o giro diário de uma cota (FYTO11) e nenhum prazo de resgate de
  fundo investido.
- **Resgates programados:** 0.
- **Prazos de cotização e pagamento por fundo:** 0 preenchidos. O cálculo usa o
  padrão D+30 + D+1 da configuração de risco.
- **Cenários:** não existem.
- **Covenants:** 1, que **nunca foi avaliado** porque não há relatório de FIDC.
  Sem relatório, `evaluateCovenants` devolve `ok: true` (armadilha 13).
- **Política de caixa:** 1.

## 5. Dados derivados (não se importam)

São recalculados a cada leitura e nada está gravado:

- o resultado de cada regra;
- o relatório de risco inteiro;
- os níveis e a curva de liquidez;
- a escada do passivo;
- a cobertura do resgate.

A única exceção é o **impacto congelado na ata do comitê e na etapa de pré-trade
da esteira** (`impact_json`), que é o retrato do dia da decisão (pacote
`esteira-operacoes`).

---

## 6. Números de aceitação

**Carteira vigente de cada classe** (a data está na tabela), com a correção de
PU sincronizada aplicada como na tela. Os números completos estão em
`controle.json`.

As 4 classes encerradas do FII HIGH (seniores I a IV, PL zero desde 07/02/2025)
passam em tudo com zero e ficam fora das tabelas.

### Enquadramento

As regras avaliadas são os modelos do código; nenhum fundo tem regra cadastrada.

| Fundo                    | Classe             | Data       | Perfil aplicado | Emissor ≤ 20% (alerta)        | Ativo ≤ 20% (alerta)        | Crédito ≥ 50% (bloqueante) |
| ------------------------ | ------------------ | ---------- | --------------- | ----------------------------- | --------------------------- | -------------------------- |
| FII BTowers              | `BRBTWRCTF004`     | 24/09/2026 | OUTRO¹          | 0,9% ✓                        | **98,3%** ✗ (imóvel)        | —                          |
| HIGH Multi               | (sem classe)       | 23/09/2026 | OUTRO¹          | **88,6%** ✗ (FII HIGH)        | **88,6%** ✗                 | —                          |
| HGI ATIV                 | `BRHGICCTF009`     | 03/07/2026 | FII             | **38,7%** ✗ (FII HIGH)        | **38,7%** ✗                 | —                          |
| HGAG11                   | `BRHGAGCTF007`     | 03/09/2026 | FII             | **113,4%** ✗ (FII HIGH)       | **113,4%** ✗                | —                          |
| FII HIGH Subordinada     | `BR0E33CTF018`     | 23/09/2026 | FII             | 0%² ✓                         | **419,6%** ✗ (HIGH DES IMO) | —                          |
| FII HIGH Mezanino I      | `BR0E33CTF067`     | 23/09/2026 | FII             | 0%³ ✓                         | 0%³ ✓                       | —                          |
| FII HIGH Senior V        | `MEMORIA-SENIOR-V` | 23/09/2026 | FII             | 0%³ ✓                         | 0%³ ✓                       | —                          |
| Xeque-Mate FIMM          | `BR0AB2CTF003`     | 28/09/2026 | MULTIMERCADO    | 7,7% ✓                        | **31,6%** ✗                 | —                          |
| B2C Warehouse            | `BR0AGFCTF001`     | 24/09/2026 | MULTIMERCADO    | 0%² ✓                         | **40,1%** ✗                 | —                          |
| DAMA FII                 | `BRDAMACTF007`     | 24/09/2026 | OUTRO¹          | **36,5%** ✗ (FII HIGH)        | 19,6% ✓                     | —                          |
| Real Estate Related FIDC | `BR0P5JCTF002`     | 25/09/2026 | FIDC            | 0%² ✓                         | **23,8%** ✗                 | 86,6% ✓                    |
| FIDC HIGH (BRAVE)        | `BR0000000000`     | 08/07/2026 | FIDC            | **148,9%** ✗                  | **44,2%** ✗                 | 148,9% ✓                   |
| FIDC HIGH (BRAVE)        | `BR0SKGCTF003`     | 25/09/2026 | FIDC            | **204,7%** ✗ (securitizadora) | **63,6%** ✗                 | 300,4% ✓                   |

Notas:

1. Perfil errado: lido do tipo gravado na carteira, não da ficha. Na memória, o
   tipo vem vazio (BTowers, HIGH Multi) ou é 431, que não está no mapa (DAMA).
2. Os ativos não têm emissor e ficam fora da regra: 16 linhas e R$ 16,7 mi no
   B2C; 9 linhas e R$ 9,5 mi no Real Estate Related FIDC; a participação de
   R$ 155 mi no FII HIGH.
3. Classe sem posição: o PL dela está em "a receber" (§22).

**Resultado:** **13 de 13 classes "enquadradas"**, porque nenhuma regra
bloqueante falha e todos os rompimentos são "alerta". O resumo de enquadramento
(`fetchComplianceSummary`) avalia só a carteira mais recente de cada fundo, de
qualquer classe.

### Risco (`computeRiskReport`)

| Classe                   | Vol. a.a.  | VaR hist. 95% 1d | Maior emissor | Top 5  | D+30 (degraus) | Ilíquido | Score      |
| ------------------------ | ---------- | ---------------- | ------------- | ------ | -------------- | -------- | ---------- |
| FII BTowers              | 7,7%       | 0,15%            | 0,9%          | 0,9%   | 1,4%           | 98,3%    | 33 (médio) |
| HIGH Multi               | 2,9%       | 0,09%            | 88,6%         | 88,6%  | 100,1%         | 0%       | 48 (médio) |
| HGI ATIV                 | 11,6%      | 0,38%            | 38,7%         | 68,9%  | 67,5%          | 28,9%    | 63 (médio) |
| HGAG11                   | 9,6%       | 0,75%            | 113,4%        | 113,4% | 115,5%         | 0%       | 55 (médio) |
| FII HIGH Subordinada     | **3.548%** | 1,54%            | 0%            | 0%     | **419,7%**     | 0%       | 25 (baixo) |
| FII HIGH Mezanino I      | 1,2%       | 0%               | 0%            | 0%     | 0%             | 0%       | 1 (baixo)  |
| FII HIGH Senior V        | 0,0%       | 0%               | 0%            | 0%     | 0%             | 0%       | 0 (baixo)  |
| Xeque-Mate               | 22,9%      | 2,32%            | 7,7%          | 7,7%   | 126,8%         | 0%       | 29 (baixo) |
| B2C Warehouse            | 22,5%      | 0,41%            | 0%            | 0%     | 4,2%           | 95,2%    | 46 (médio) |
| DAMA                     | 12,2%      | 1,43%            | 36,5%         | 39,1%  | 103,9%         | 0%       | 50 (médio) |
| Real Estate Related FIDC | 14,4%      | 0,19%            | 0%            | 0%     | 3,2%           | 86,6%    | 36 (médio) |
| FIDC HIGH `BR0000000000` | 18,6%      | 1,58%            | 148,9%        | 148,9% | 18,5%          | 148,9%   | 89 (alto)  |
| FIDC HIGH `BR0SKGCTF003` | 50,0%      | 1,39%            | 204,7%        | 300,4% | 56,5%          | 300,4%   | 95 (alto)  |

### Liquidez (módulo de liquidez, níveis padrão) e caixa de hoje

| Classe                   | D0 (% PL) | D+30  | D+90   | Curva: % dos ativos em caixa até D+30 | Ilíquido na curva | Cotas no prazo padrão | Caixa (segmento) | Caixa D0 (liquidez) |
| ------------------------ | --------- | ----- | ------ | ------------------------------------- | ----------------- | --------------------- | ---------------- | ------------------- |
| FII BTowers              | 0,5%      | 0,5%  | 1,4%   | 1,4%                                  | 98,6%             | 1                     | R$ 1.427         | R$ 513.769          |
| HIGH Multi               | 0%        | 0%    | 100,1% | 100%                                  | 0%                | 4                     | 0                | 0                   |
| HGI ATIV                 | 2,6%      | 2,6%  | 65,5%  | 70,0%                                 | 30,0%             | 4                     | R$ 942           | R$ 1.280.855        |
| HGAG11                   | 1,3%      | 1,3%  | 114,7% | 100%                                  | 0%                | 2                     | R$ 2.030         | R$ 68.363           |
| FII HIGH Subordinada     | 0,1%      | 0,1%  | 0,1%   | 100% (já em D+5)⁴                     | 0%                | 0                     | R$ 15.558        | R$ 35.487           |
| Xeque-Mate               | 0%        | 10,9% | 18,6%  | 100%                                  | 0%                | 8                     | 0                | 0                   |
| B2C Warehouse            | 0%        | 0%    | 0,4%   | 4,2%                                  | 95,8%             | 4                     | 0                | 0                   |
| DAMA                     | 0%        | 0%    | 48,6%  | 100%                                  | 0%                | 16                    | 0                | 0                   |
| Real Estate Related FIDC | 0%        | 0%    | 3,2%   | 3,6%                                  | 96,4%             | 1                     | 0                | 0                   |
| FIDC HIGH `BR0000000000` | 18,5%     | 18,5% | 18,5%  | 11,0%                                 | 89,0%             | 0                     | R$ 1.836         | R$ 844.426          |
| FIDC HIGH `BR0SKGCTF003` | 56,5%     | 57,9% | 58,6%  | 16,2%                                 | 80,7%             | 0                     | R$ 905           | R$ 3.859.750        |

⁴ A participação HIGH DES IMO é "ação" no XML, e a curva a liquida em D+2 como
se fosse papel de bolsa.

**Cobertura de resgate:** "não aplicável" em todas as classes. Nenhum fundo tem
configuração, e o padrão é fechado.

**Passivo:**

- fila vazia em todos os fundos;
- o "limite de caixa" (mínimo menos a política de 5% do PL) é negativo em todas
  as classes com PL, menos as duas do FIDC HIGH, porque o D0 é pequeno perto de
  5% do PL;
- não há data de ruptura (sem fila, o saldo não cai).

---

## 7. O que não trazer, e por quê

| Não trazer                                                                                                                                                                  | Por que existia                                                                                                | Trazer no lugar                                                                                                                                                             |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Três motores de limite** (`evaluateRules`, os limites do `computeRiskReport` e os covenants), com o emissor de 20% verificado três vezes e tolerâncias de 0,1 e 0,05 p.p. | O risco nasceu antes do pré-trade, e o FIDC nasceu sozinho                                                     | **Um** motor de regra (o `evaluateRules` estendido), com as regras de risco e os covenants como regras do mesmo cadastro, uma tolerância e uma severidade                   |
| **Duas escadas de liquidez** com o mesmo nome de função                                                                                                                     | O risco classifica por classe de ativo; a liquidez veio depois, por fontes                                     | **Uma** escada: prazo por instrumento (cadastro mestre) e regra por tipo como padrão, fatiada pelo giro quando ele existe. O risco, o pré-trade e o passivo leem dela       |
| **Duas definições de caixa de hoje** (pergunta 12)                                                                                                                          | Big Numbers e pré-trade somam o segmento "caixa"; a liquidez e o passivo usam o D0 com compromissada e zeragem | **A do D0 da liquidez é a certa** (§12): compromissada de um dia e fundo de zeragem são caixa para pagar resgate. No FIDC HIGH, o segmento diz R$ 905 e o D0 diz R$ 3,86 mi |
| Fundo "fechado" como padrão silencioso                                                                                                                                      | O FII e o FIDC do começo eram fechados                                                                         | Aberto ou fechado é **cadastro obrigatório** da classe, com os prazos do regulamento em dias úteis                                                                          |
| Perfil do fundo lido do tipo gravado na carteira                                                                                                                            | —                                                                                                              | Perfil da ficha (cadastro), com FIAGRO e FIP como perfis próprios                                                                                                           |
| Regra por linha de posição (`asset_max` pega a maior linha)                                                                                                                 | —                                                                                                              | Regra por instrumento do cadastro mestre (lotes somados) e por emissor do cadastro, com look-through declarado                                                              |
| O "score" de risco (0,3·concentração + 0,25·ilíquido + 0,25·volatilidade + 0,2·rompimentos)                                                                                 | Um número para o cartão                                                                                        | Nada: é heurística sem metodologia. Se a casa quiser um nível, ele vem com nome, fórmula e dono no catálogo                                                                 |
| A chave de zeragem `isin ‖ código ‖ descrição`                                                                                                                              | —                                                                                                              | Instrumento do cadastro mestre                                                                                                                                              |
| Dados                                                                                                                                                                       | —                                                                                                              | **Nada** a migrar, exceto a política de caixa do FIDC HIGH, o covenant de subordinação e o giro do FYTO11. Todo o resto é padrão do código                                  |

**É regra e deve vir:**

- as regras 1 a 15;
- a separação entre o pedido e o stress no resgate;
- o carrego com cobertura;
- a escada do passivo pela liquidação, só com o previsto;
- o mínimo com a abertura;
- o residual ilíquido declarado;
- "% dos ativos" na curva.

---

## Respostas às perguntas específicas

### Enquadramento

**1. Quais regras existem de fato.** No código:

| Regra                                                     | Limite | Severidade | Fonte declarada | Perfil |
| --------------------------------------------------------- | ------ | ---------- | --------------- | ------ |
| Concentração máxima por emissor                           | 20%    | alerta     | "anbima"        | todos  |
| Concentração máxima por ativo                             | 20%    | alerta     | "interno"       | todos  |
| Mínimo em direitos creditórios (segmento crédito privado) | 50%    | bloqueante | "cvm175"        | FIDC   |

O motor de risco repete limites, sem severidade:

- maior emissor, 20%;
- top 5 emissores, 60%;
- emissor "regulatório", 20%;
- crédito mínimo no FIDC, 50%;
- limite por tipo de fundo investido (nenhum configurado).

O FIDC tem os covenants de subordinação, inadimplência e PDD (1 cadastrado).

**Não existem:** grupo econômico, partes relacionadas, fundo investido
específico, crédito privado fora do FIDC, exterior, derivativos, alavancagem.
Não há perfil FIP nem FIAGRO: o FIAGRO (tipo 374) cai em FII.

**A "fonte" é um rótulo escrito por nós, sem artigo nem código.** Não está
verificado que os 20% de emissor sejam "ANBIMA" nem que os 50% sejam o artigo da 175. A lista com a origem tem de vir do compliance; não a invente a partir
daqui.

**2. Denominador.** É sempre o **PL da classe** da carteira (`net_worth`).

- **Fundo com várias classes:** a regra vale **por classe**, nunca no fundo.
- **Aba sem classe:** a aba de enquadramento sem classe escolhida avalia a
  carteira mais recente do fundo, de qualquer classe; o resumo faz o mesmo.
- **Risco e liquidez:** usam a classe de maior PL.
- **Classe com a carteira do fundo:** quando a classe traz a carteira do fundo
  inteiro (FII HIGH Subordinada, FIDC HIGH), o numerador é o fundo e o
  denominador é a classe. Daí 419,6% e 204,7%.

**3. Classificação.**

| Dimensão  | Origem                                                        | Ativo sem classificação                           |
| --------- | ------------------------------------------------------------- | ------------------------------------------------- |
| Segmento  | Classe de ativo do XML na importação (`segmentForAssetClass`) | —                                                 |
| Emissor   | Campo do XML (CNPJ, sem cadastro)                             | **Fica fora da regra**, sem violação e sem alerta |
| Indexador | Campo do XML                                                  | **Fica fora da regra**                            |

A regra por ativo usa **a maior linha**; lotes do mesmo papel não somam.

**4. Look-through.** Não existe no enquadramento.

- A cota de fundo investido é um ativo cujo emissor é o CNPJ do fundo.
- As classes do FII HIGH (Subordinada, Mezanino, Senior V) têm o mesmo CNPJ e
  contam como **um** emissor.
- A cota de fundo da casa não tem tratamento especial: o FII HIGH é o maior
  emissor do HIGH Multi (88,6%), do HGAG11 (113,4%), do HGI ATIV (38,7%) e do
  DAMA (36,5%).

**5. Severidade e estados.** A severidade só existe no `evaluateRules` (alerta ou
bloqueante).

- "Enquadrado" = nenhum bloqueante rompido.
- Tolerância de 0,1 p.p.
- **Não existe "em aproximação"**.
- Os limites do risco não têm severidade, só `ok`.

**6. Passivo × ativo.** Não há distinção.

- Só o pré-trade separa o rompimento novo (`new_breaches`, causado pela
  operação) do que já existia e do que a operação cura.
- Não há prazo de reenquadramento, contagem de dias fora nem comunicação ao
  administrador.

**7. Exceção justificada.** **Não existe exceção de enquadramento.** A lista
`EXCECOES` é da esteira e justifica **movimento de carteira fora da esteira**,
não regra rompida:

- evento corporativo;
- migração entre classes;
- ordem urgente fora do rito;
- erro de dado;
- outro.

Quem justifica tem `manage_compliance` (gestor, compliance). A exceção não tem
validade, vale para o movimento (fundo, classe, ativo, data), e por isso não cai
quando o número muda.

**8. Histórico.** É recalculado a cada leitura e nada é gravado por dia. **Não
dá para saber desde quando um fundo está fora**; só recalculando carteira a
carteira. O único retrato gravado é o impacto do pré-trade na ata e na esteira.

**9. Regras do regulamento.** `compliance_rules` tem 0 linhas, e os destaques do
regulamento (`fund_regulation_items`, pacote `atividades`) também. **Não conheço
no sistema planilha, PDF ou anotação com os limites do regulamento de cada
fundo.** A pendência é do compliance: o regulamento de cada fundo, com os
limites e a cláusula.

### Liquidez

**10. Prazo de liquidez de cada ativo.** Não há prazo por ativo. Há duas tabelas:

| Tipo                | Escada do risco (degrau por classe de ativo, editável no JSON da configuração) | Curva do módulo de liquidez (por natureza)                                                          |
| ------------------- | ------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------- |
| Caixa               | D0                                                                             | D0                                                                                                  |
| Título público      | D1                                                                             | D1 (compromissada também)                                                                           |
| Ação                | D5                                                                             | D+2                                                                                                 |
| Opção               | D5                                                                             | D+1                                                                                                 |
| Swap, termo, futuro | D5                                                                             | no vencimento                                                                                       |
| Cota de fundo       | D30                                                                            | Giro diário × participação; sem giro, o prazo de resgate da ficha; sem nada, 30 dias (zeragem: D+1) |
| Título privado      | **ilíquido**                                                                   | **no vencimento**                                                                                   |
| Imóvel              | ilíquido                                                                       | ilíquido                                                                                            |

- **"Ilíquido" no risco:** é o degrau.
- **"Ilíquido" na curva:** é o que não vira caixa em 360 dias ou não tem prazo
  estimável.
- **Volume negociado:** só a ficha do fundo investido (1 preenchida: FYTO11).

**11. A escada.**

| Escada                       | Degraus                                                                                                                                                                    | Como o ativo entra                                                      |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Do risco                     | D0, D1, D5, D30, ilíquido                                                                                                                                                  | **Inteiro** no degrau                                                   |
| Níveis do módulo de liquidez | Imediata (D0: caixa, compromissadas, zeragem); Curta (D+30: + títulos públicos e vencimentos); Média (D+90: + cotas de fundo). Configuráveis por fundo; nenhum configurado | Inteiro, por fonte                                                      |
| Curva de desmonte            | Dia a dia até 360                                                                                                                                                          | Fatia **só a cota com giro na ficha**; o resto entra inteiro no seu dia |

**12. Caixa de hoje.**

| Definição               | Fórmula                                                                                                                                                             | Onde                                                                           |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| A. Segmento caixa       | Soma das posições com segmento `caixa` (disponibilidades). Sem compromissada, sem zeragem, sem a receber, a pagar ou provisões                                      | Big Numbers; `cash_pct` do pré-trade; degrau D0 do risco                       |
| B. Nível D0 da liquidez | Caixa + compromissadas (título público com `compromisso` no XML ou "compromissada" na descrição) + cotas marcadas como zeragem. Sem a receber, a pagar ou provisões | Aba Liquidez; **caixa de abertura do passivo** (ou o valor manual da política) |

**A certa é a B** (§12). A diferença é a compromissada: R$ 3,86 mi no FIDC HIGH,
R$ 1,28 mi no HGI ATIV e R$ 512 mil no BTowers aparecem como caixa zero na
definição A. **Nenhuma das duas** olha provisões (o D+2 a liquidar e as taxas a
pagar do XML estão em `portfolio_provisions`, pacote `livro-piloto-dama`).

**13. O passivo.** Só entra `fund_redemptions`: o resgate (saída) e a "entrada do
plano de ação" (desligável).

- **Não entram:** amortização aprovada, rendimento a distribuir, taxas a pagar,
  provisões e chamada de capital.
- **Prazos:**
  - a configuração de risco (cotização 30 + liquidação 1, dias corridos) dá o
    horizonte da cobertura;
  - a ficha do fundo dá a sugestão das datas, e quando ela está vazia cai na
    configuração;
  - a data que o analista grava é a que vale.

**14. Fundo fechado.** A liquidez mostra os níveis como "apenas informativos" e
a cobertura como "não aplicável". O passivo continua projetando a fila, se houver
(hoje não há).

**Não há obrigação conhecida** (amortização programada, distribuição) na
projeção. **Todos os 7 fundos estão como fechados por falta de configuração**,
inclusive os três multimercados (HIGH Multi, Xeque-Mate, B2C), que podem ser
abertos.

**15. Fundo sob pressão.** **Não há critério.** O que existe e pode compor um:

- cobertura abaixo de 1 (risco e pré-trade);
- limite de caixa abaixo de zero (mínimo da escada menos a política);
- data de ruptura;
- nível D0 abaixo da política.

A concentração de cotistas existe no módulo de cotistas (0 cotistas
cadastrados) e não entra em conta nenhuma.

**16. Cenário de resgate.** Um só: o **resgate de x% do PL** (padrão 20%,
configurável) contra o liquidável em D+(cotização + liquidação), e só para fundo
aberto. No pré-trade, o exigido é o maior entre o pedido e esse stress. **Não
existe** o resgate do maior cotista.

**17. A regra travada por teste.** "A liquidez que paga o resgate não desconta o
próprio resgate" (§11).

- **O problema:** a simulação projetava a carteira **já sem** o caixa do resgate
  e media a cobertura sobre ela. A saída contava duas vezes, e o pré-trade
  reprovava operação que cabia.
- **O teste que trava:** `pretrade.test`, "resgate coberto pelo caixa passa", ao
  lado de "a compra que consome o caixa é o que quebra o resgate".
- **O caso real:** **não está registrado** com fundo e data. A seção do AGENTS.md
  descreve o defeito, não o caso.

### Risco

**18. O que o relatório de risco calcula** (`computeRiskReport`; o PDF só o
desenha).

_Mercado_ (sobre os retornos diários da cota ajustada, **série inteira**, mínimo
de 5 observações):

| Indicador                      | Fórmula                                          |
| ------------------------------ | ------------------------------------------------ |
| Volatilidade                   | σ amostral × √252                                |
| VaR histórico 95% e 99%, 1 dia | −quantil 5% e 1% com interpolação linear, piso 0 |
| VaR paramétrico                | 1,645·σ e 2,326·σ, sem média                     |
| CVaR 95%                       | −média dos retornos ≤ quantil 5%                 |
| VaR em R$                      | VaR histórico 95% × PL                           |
| Pior dia                       | O menor retorno diário                           |

_Concentração:_

- HHI = Σ (valor/total)² por emissor, segmento e indexador;
- emissores efetivos = 1/HHI;
- maior emissor, top 5 e top 10 em % do PL.

_Liquidez:_ degraus D0, D1, D5, D30, ilíquido em % do PL.

_Resgate:_ stress de x% do PL contra o liquidável no prazo (só fundo aberto).

_Limites:_ maior emissor, top 5, emissor "regulatório", crédito mínimo, tipo de
fundo investido.

_Score:_ 0,3·min(100, maior emissor × 2,5) + 0,25·ilíquido + 0,25·min(100, vol × 400) + 0,2·min(100, rompimentos × 25). Sem volatilidade, os três termos restantes
são renormalizados. Faixas: < 33 baixo, < 66 médio, ≥ 66 alto.

**Não existem:**

- duration e sensibilidade a juros e a inflação;
- exposição por mesa e por rating no risco. O rating e a PDD estão na aba
  Análise (`computeFundAnalysis`) e no módulo de CCIs;
- exposição por vencimento no risco. O prazo médio ponderado está na aba
  Vencimentos (`computeRateSummary`) e no carrego do pré-trade.

**19. Série.** O risco é medido sobre a **cota ajustada por eventos**, a série
inteira desde a primeira carteira. Não há janela, nem VaR por posição, nem
volatilidades e correlações de fatores. Herda os saltos da planilha: a
Subordinada do FII HIGH mostra 3.548% de volatilidade (pacote `performance`).

**20. Cenários de stress.** Não existem: nem de juros, inflação, câmbio, spread,
preço de imóvel ou inadimplência. O único "stress" é o percentual de resgate.

**21. Crédito.** O rating e a PDD não entram no risco do fundo.

| Onde aparecem  | O quê                                                                                            |
| -------------- | ------------------------------------------------------------------------------------------------ |
| Aba Análise    | PDD média e provisionado do crédito, a partir da carteira                                        |
| Módulo de CCIs | Rating, PDD e inadimplência da carteira de CCIs (§14), sem ligação com a carteira do fundo (§19) |
| Módulo FIDC    | Inadimplência e PDD do relatório mensal digitado (0 relatórios)                                  |

**Não há perda esperada por fundo.**

**22. Limites de risco.** Os da configuração de risco: emissor 20%, top 5 em 60%,
emissor "regulatório" 20%, crédito mínimo no FIDC e por tipo de fundo investido.
**Não existe limite de VaR, de volatilidade nem de alavancagem**, da casa ou do
fundo.

**23. Maiores contribuições.** **Não existe contribuição ao risco.** Os
"contributors" de um limite são só a lista dos ativos que compõem a exposição
rompida, por valor. A atribuição de **retorno** de um dia está no pacote
`performance`.

**24. Construção nova, não migração:**

- VaR por posição ou por fator;
- stress de mercado e de crédito;
- duration, DV01 e sensibilidade;
- perda esperada;
- contribuição ao risco;
- limite de VaR;
- histórico de enquadramento com "desde quando";
- reenquadramento com prazo;
- exceção de enquadramento;
- look-through;
- fundo sob pressão;
- resgate do maior cotista;
- risco por mesa.

### 25. Armadilhas

1. **A cota da casa vira o maior emissor.** Sem look-through e com todas as
   classes do FII HIGH num CNPJ, quatro fundos rompem o limite de emissor pela
   mesma razão. Uma Senior V (renda fixa de crédito) e a Subordinada (a
   participação imobiliária) pesam igual.
2. **Ativo sem emissor some da regra.** B2C, Real Estate Related FIDC e a
   participação do FII HIGH passam em "emissor ≤ 20%" com 0%. Juntas, são
   R$ 181 mi sem emissor.
3. **Numerador do fundo sobre denominador da classe.** Quando o arquivo de uma
   classe traz a carteira inteira, a regra passa de 100%: Subordinada do FII
   HIGH 419,6% por ativo; FIDC HIGH 204,7% por emissor e 300,4% ilíquido. As
   classes Mezanino e Senior V ficam com 0% em tudo e aparecem como risco
   "baixo".
4. **O emissor do CRI é a securitizadora.** No FIDC HIGH, os CRIs de
   22.610.500/0001-88 somam 204,7% do PL: a regra mede a securitizadora, não o
   devedor.
5. **Perfil errado:** o tipo é lido da carteira, não da ficha. BTowers e HIGH
   Multi (tipo vazio na memória) e DAMA (431) caem em OUTRO. O FIAGRO cai em FII.
6. **Lotes não somam** na regra por ativo, que pega a maior linha. O CRI
   22G0893940 do HGI ATIV vem em dois lotes (§20).
7. **Classe defasada e classe trocada.** As duas classes do FIDC HIGH
   (`BR0000000000` de 08/07 e `BR0SKGCTF003`) são a mesma (pacote
   `ingestao-xml`). O HGI ATIV está com a carteira de 03/07. O resumo de
   enquadramento mostra só a classe mais recente de cada fundo.
8. **PL zerado.** As classes encerradas passam em tudo com 0%. Com PL zero, o
   percentual vira 0 em vez de "não se aplica".
9. **Duas caixas de hoje.** Ver a pergunta 12.
10. **Cota sem ficha.** Nos níveis, a cota sem giro e sem prazo entra em
    **qualquer** horizonte que aceite fundos ("sem nada, entra sempre"); na
    curva, entra em 30 dias. O HIGH Multi aparece com 0% em D+30 e 100,1% em
    D+90 pela mesma carteira.
11. **Participação societária como ação.** HIGH DES IMO (R$ 155 mi) vem como
    "ação" no XML: o risco a põe em D5, e a curva a liquida em D+2.
12. **As classes do FII HIGH estão cadastradas ao contrário** em
    `fund_class_infos`: a `BR0E33CTF067` (Mezanino I) como "subordinada" e a
    `BR0E33CTF018` (Subordinada) como "sênior".
13. **Covenant sem relatório passa.** `evaluateCovenants` devolve `ok: true`
    quando não há métrica. O covenant de subordinação do FIDC HIGH nunca foi
    avaliado e aparece como cumprido.
14. **A correção de PU sem data entra no risco** (`applyPositionOverrides`): o
    BRCSH4CTF005 do DAMA com PU 5,20 (pacote `atividades`).
15. **"Hoje" e prazos em dias corridos.** O regulamento conta dias úteis; a
    cobertura e a sugestão de datas, não.

---

## Decisões pendentes (suas)

1. **Os limites do regulamento de cada fundo**, com a cláusula: dono no
   compliance. Sem eles, o enquadramento só tem os modelos.
2. **A origem regulatória dos modelos** (os 20% por emissor e os 50% do FIDC):
   confirmar o artigo antes de migrar o rótulo.
3. **Look-through e fundo da casa:** a regra abre a carteira do fundo investido,
   ou trata a cota como emissor por **classe** (não por CNPJ)?
4. **Denominador** quando a classe traz a carteira do fundo inteiro (FII HIGH,
   FIDC HIGH): PL da classe, PL do fundo, ou carteira só da classe?
5. **Emissor do CRI:** securitizadora ou devedor?
6. **Aberto ou fechado e prazos de resgate** de cada fundo e classe, a começar
   pelos três multimercados.
7. **As classes do FII HIGH invertidas no cadastro:** corrigir no sistema
   anterior ou só na carga nova?

---

## Construção — Enquadramento (13/11/2026)

Primeira das três entregas do pacote. Liquidez e Risco ainda não foram construídos.

Decisões do usuário (13/11/2026):

1. **Cota de fundo investido:** emissor por **classe** investida, não por CNPJ. Sem
   look-through por ora.
2. **Classe cujo arquivo traz a carteira do fundo inteiro:** a regra é medida **no fundo
   inteiro** (a carteira de todas as classes sobre a soma do PL delas). O fundo é marcado para
   isso na configuração do enquadramento.
3. **Emissor de CRI e CRA:** a **securitizadora**, com a marca na tela. O devedor entra quando
   o cadastro tiver o campo.

O que foi construído (`investment/compliance`; tela Operação › Controle › Enquadramento):

- **Um motor de regras só** (`shared/domain/complianceRules`, versão `1.1.0`), o do pré-trade,
  promovido a `shared/`. A esteira e o enquadramento chamam a mesma `evaluateRules` (regra 1).
  Os três motores do sistema anterior não vieram.
- **As posições** (`utils/positions.ts`): segmento e emissor do cadastro (o do arquivo só vale
  sem cadastro); lotes do mesmo instrumento somados; caixa numa linha só.
- **A avaliação** (`utils/assessment.ts`): o número de cada regra, quem o compõe e o que ficou
  de fora.
- **Regras do fundo** (`compliance_rules`): com vigência, fonte e cláusula. A cadastrada do
  mesmo tipo e alvo substitui o modelo. Nenhuma foi cadastrada: os limites do regulamento
  continuam pendentes (decisão 1 das pendências).
- **Base e perfil do fundo** (`compliance_settings`): cada classe ou fundo inteiro; o perfil é
  o configurado ou o sugerido pelo tipo ANBIMA da **ficha**.
- **Execução gravada** (`compliance_runs`): as carteiras lidas, as regras como valiam, a versão
  do motor e o resultado.
- **Rompimento** (`compliance_breaches`): com "desde quando", histórico e pendência na fila de
  risco e compliance (1 dia útil se bloqueante, 5 se alerta). Fecha sozinho quando a regra
  volta ao limite.
- **Exceção:** pede a aprovação de outra pessoa (`excecao_de_enquadramento`) e tem validade.
  A regra continua medida e mostrada como fora do limite; vencida a exceção, a pendência volta.

Aceitação contra a tabela da seção 6 (banco local, 13/11/2026, mesmas carteiras):

| Base                     | Emissor   | Ativo      | Crédito | Confere com o pacote?                                                         |
| ------------------------ | --------- | ---------- | ------- | ----------------------------------------------------------------------------- |
| FII BTowers              | 0,9%      | 98,3%      | —       | Sim                                                                           |
| HIGH Multi               | 88,6%     | 88,6%      | —       | Sim                                                                           |
| HGI ATIV                 | 38,7%     | 38,7%      | —       | Sim                                                                           |
| HGAG11                   | 113,4%    | 113,4%     | —       | Sim                                                                           |
| FIDC HIGH (BRAVE)        | 204,7%    | 63,6%      | 300,4%  | Sim                                                                           |
| FII HIGH, fundo inteiro  | 0%        | **100,2%** | —       | Mudou pela decisão 2 (era 419,6% na Subordinada e 0% nas outras duas)         |
| DAMA                     | **19,6%** | 19,6%      | —       | Emissor mudou pela decisão 1 (era 36,5%, com as classes do FII HIGH somadas)  |
| Xeque-Mate               | **31,6%** | 31,6%      | —       | Emissor mudou pela decisão 1 (era 7,7%: a cota de 31,6% não tinha emissor)    |
| B2C Warehouse            | **2,6%**  | 40,1%      | —       | Emissor mudou pela decisão 1 (era 0%)                                         |
| Real Estate Related FIDC | **73,8%** | 23,8%      | 86,6%   | Emissor mudou porque o cadastro tem o emissor que o arquivo não traz (era 0%) |

Avisos que a execução passou a dar: ativos sem emissor (B2C, R$ 16,0 mi; Xeque-Mate, R$ 8,7 mi;
a participação do FII HIGH, R$ 155,0 mi) e carteira maior que o PL da base (FIDC HIGH, 357%;
HGAG11, 115%; Xeque-Mate, 148%).

### Divergências

- **Uma tolerância só,** de 0,1 p.p. A de 0,05 p.p. dos covenants (regra 16) não veio, porque
  os covenants não vieram.
- **Concentração em módulo** também no motor de regras (regra 6, que no sistema anterior valia
  só para o relatório de risco).
- **A regra por ativo não conta o caixa** e soma os lotes (armadilha 6). No pré-trade, que não
  informa o instrumento, cada linha continua sendo um ativo.
- **PL zero:** a regra "não se aplica", em vez de passar com 0% (armadilha 8).
- **Perfil:** vem da ficha, não da carteira (armadilha 5). O tipo 374 não separa FIAGRO de FII
  (o HGI ATIV e o HGAG11 têm o mesmo código); FIAGRO e FIP só entram por configuração. Como os
  modelos só diferem no FIDC, o perfil ainda não muda nenhum resultado.
- **Os cinco maiores emissores** viraram um tipo de regra (`top_issuers_max`), mas o limite de
  60% do relatório de risco **não** virou modelo: é um padrão do código antigo, sem dono.
- **As regras-modelo aparecem marcadas** como modelo, com a origem a confirmar (pendência 2).
- **A exceção vale até a data,** e não cai quando o número muda. O sistema anterior não tinha
  exceção de enquadramento; esta regra é proposta, a confirmar.
- **O resultado por regra fica dentro da execução** (JSON), e não numa tabela própria.
- **O pré-trade da esteira continua com os modelos do perfil "outro"** e ainda não lê as regras
  cadastradas do fundo. _Resolvido em 16/11/2026: o pré-trade 1.1.0 lê as regras cadastradas,
  a liquidez e o risco (pacote esteira-e-comite, "Simulador e pré-trade 1.1.0")._
- **Não construídos:** look-through, devedor do CRI, grupo econômico, covenants do FIDC,
  "em aproximação", prazo de reenquadramento, sub-aba Enquadramento da página do fundo e a
  avaliação automática depois da ingestão (hoje é pelo botão "Avaliar agora").

### Pendências do usuário

- Os limites do regulamento de cada fundo, com a cláusula (ninguém os tem no sistema).
- A origem regulatória dos modelos (os 20% por emissor e os 50% do FIDC).
- A capacidade `gerir_enquadramento` (Administrador, Diretor e Analista de risco e compliance,
  Diretor de gestão): proposta, a confirmar.
- O FIDC HIGH soma 357% do PL da base: a carteira é do fundo inteiro e o PL é de uma classe só.
  Falta o PL das demais cotas para a base "fundo inteiro" resolver, como resolveu no FII HIGH.
- No banco local, o FII HIGH foi configurado como "fundo inteiro" em 13/11/2026.
- No banco local ficou uma exceção de teste no rompimento "ativo" do FIDC HIGH (BRAVE), pedida
  por um usuário de desenvolvimento e aprovada pelo outro, válida até 14/11/2026. Na primeira
  avaliação depois dessa data ela vence e a pendência volta.

---

## Construção — Liquidez (13/11/2026)

Segunda das três entregas. Risco ainda não foi construído.

Decisões do usuário (13/11/2026):

1. **Uma escada só:** a curva de desmonte por ativo. Os degraus, o caixa de hoje e a cobertura
   de resgate são lidos dela; as duas escadas do sistema anterior não vieram.
2. **A fila de resgates entra** nesta entrega, com a projeção do caixa e a política de caixa.
3. **O fundo sem condomínio ou sem prazos no cadastro** não é tratado como fechado: a cobertura
   fica "não avaliada" e abre uma pendência no backoffice.

O que foi construído (`investment/liquidity`, versão `1.0.0`; tela Operação › Controle ›
Liquidez):

- **A curva** (`utils/liquidity.ts`): caixa e compromissada em D0; título público e opção em
  D+1; ação em D+2; renda fixa e derivativo no vencimento; cota pelo giro diário (aos poucos),
  pelo prazo de resgate ou, sem nada, em 30 dias, com aviso; participação, imóvel e o que não
  tem classificação, ilíquidos. Horizonte de 360 dias; o resto é ilíquido declarado.
- **Os degraus** D0, D+1, D+5, D+30, D+90 e D+360, em % do PL e em % dos ativos.
- **A cobertura de resgate:** o liquidável até o prazo do regulamento contra o maior entre o
  stress de 20% do PL e a fila prevista no mesmo prazo (regra 4). O prazo em dias úteis é
  convertido pelo calendário de feriados.
- **A projeção do caixa** (`utils/cashProjection.ts`): `projectCash` portada com os testes de
  `resgates.test` e os mesmos números.
- **Perfil de liquidez do instrumento** (`instrument_liquidity_profiles`): giro diário e prazo de
  resgate, com vigência. Substitui a ficha do fundo investido e a marca de zeragem.
- **Resgates programados** (`fund_redemptions`) e **política de caixa** (`fund_cash_policies`,
  com vigência). O resgate não se edita: liquida-se ou cancela-se, com quem e por quê.
- **Execução gravada por fundo** (`liquidity_runs`) e pendência "condomínio e prazos de resgate
  a preencher" na fila do backoffice, que fecha quando o cadastro é preenchido.
- **Importados** (`npm run liquidity:load-legacy`): a política do FIDC HIGH (5% do PL) e o giro
  do FYTO11 (R$ 111 mil por dia), com `origem = sistema_anterior`.

Aceitação contra a tabela de liquidez da seção 6 (banco local, 13/11/2026, mesmas carteiras):

| Fundo                    | Caixa de hoje | Curva até D+30 | Ilíquido | Cotas no prazo padrão | Confere?                                                                                              |
| ------------------------ | ------------- | -------------- | -------- | --------------------- | ----------------------------------------------------------------------------------------------------- |
| FII BTowers              | R$ 513.769    | 1,4%           | 98,6%    | 1                     | Sim                                                                                                   |
| HIGH Multi               | 0             | 100%           | 0%       | 4                     | Sim                                                                                                   |
| HGI ATIV                 | R$ 1.280.855  | 70,0%          | 30,0%    | 4                     | Sim                                                                                                   |
| HGAG11                   | R$ 68.363     | 100%           | 0%       | 2                     | Sim                                                                                                   |
| Xeque-Mate               | 0             | 100%           | 0%       | 8                     | Sim                                                                                                   |
| B2C Warehouse            | 0             | 4,2%           | 95,8%    | 4                     | Sim                                                                                                   |
| DAMA                     | 0             | 100%           | 0%       | 16                    | Sim                                                                                                   |
| Real Estate Related FIDC | 0             | 3,6%           | 96,4%    | 1                     | Sim                                                                                                   |
| FIDC HIGH (BRAVE)        | R$ 3.859.750  | 16,2%          | 80,7%    | 0                     | Sim                                                                                                   |
| FII HIGH (fundo inteiro) | R$ 35.487     | **0%**         | **100%** | 0                     | Mudou: a participação HIGH DES IMO é ilíquida pelo cadastro, e não ação vendida em D+2 (armadilha 11) |

### Divergências

- **A compromissada é caixa de hoje também na curva** (no sistema anterior, a curva a punha em
  D+1 e o nível D0 a contava como caixa). Agora o caixa de hoje é o D0 da mesma curva.
- **Zeragem virou prazo de resgate 0** no perfil do instrumento: a cota de fundo de zeragem é
  caixa de hoje porque resgata em D0, não por uma marca por fundo.
- **A natureza vem do cadastro** (categoria), e o bloco do arquivo só vale sem cadastro.
- **Liquidez por fundo, não pela classe de maior PL:** a carteira de todas as classes, sem as
  cotas de classes do próprio fundo, sobre a soma do PL delas. O passivo é do fundo.
- **Prazos em dias úteis** quando o cadastro diz; sem a contagem, corridos, com aviso.
- **O exigido na cobertura considera a fila no prazo,** além do stress (no sistema anterior, a
  fila só entrava no pré-trade).
- **"Fundo sob pressão"** é critério proposto, a confirmar: cobertura que não paga o exigido,
  ruptura do caixa ou pior saldo abaixo da política.
- **Níveis configuráveis por fundo e % de participação no giro** não vieram (0 configurados no
  sistema anterior): os degraus são fixos e a participação é 100%.
- **Não construídos:** resgate do maior cotista (falta o passivo por cotista), obrigações
  conhecidas na projeção (amortização aprovada, rendimento, taxas, chamada de capital), a
  página Backoffice › Passivo (a fila mora na Liquidez por ora) e a sub-aba Liquidez da página
  do fundo. O risco e o pré-trade ainda não leem a curva.

### Pendências do usuário

- Condomínio e prazos de resgate de 9 dos 10 fundos (só o HGI ATIV está como fechado). Sem
  isso, nenhuma cobertura de resgate é avaliada; as pendências estão na fila do backoffice.
- O giro ou o prazo de resgate das cotas investidas (as cotas do FII HIGH nos fundos da casa
  entram em 30 dias).
- O critério de "fundo sob pressão" e o stress de 20% do PL.
- A capacidade `gerir_liquidez` (Administrador, Operações, Diretor e Analista de risco e
  compliance): proposta, a confirmar.
- No banco local ficaram dois resgates de teste do FIDC HIGH, "TESTE (desenvolvimento) A e B",
  cancelados. Com eles, a projeção levou o caixa a −R$ 640 mil em 05/12/2026 e o fundo ficou
  sob pressão (ruptura e abaixo da política); cancelados, saíram da projeção.

---

## Construção — Risco (13/11/2026)

Terceira e última entrega do pacote.

Decisões do usuário (13/11/2026):

1. **Janela:** as estatísticas da cota são dos últimos 252 dias úteis até a carteira de cada
   classe, com no mínimo 60 retornos. O retorno que atravessa uma lacuna de mais de 5 dias
   úteis fica de fora.
2. **Stress:** entra, por cenários cadastrados (um choque em % do valor por categoria do
   cadastro, com dono e vigência). Nenhum cenário vem de fábrica.

O que foi construído (`investment/risk`, versão `1.0.0`; tela Operação › Controle › Risco):

- **Mercado por classe** (`utils/risk.ts`): `computeMarket` portada com os testes de fórmula que
  ela não tinha (volatilidade amostral × √252, VaR histórico com interpolação, paramétrico,
  CVaR 95%, VaR em R$, pior dia), mais o drawdown na janela, sobre a cota ajustada por eventos.
- **Concentração:** `computeConcentration` portada (HHI por emissor, segmento e indexador,
  emissores efetivos, maior emissor, 5 e 10 maiores), sobre as mesmas posições do
  Enquadramento, promovidas a `shared/domain/portfolioPositions`.
- **Exposição** bruta, por segmento e por mesa (construção nova; a mesa vem do cadastro).
- **Stress por cenário** (`stress_scenarios`; construção nova): o resultado por fundo, por
  categoria, por mesa e as maiores perdas, com o que ficou sem choque declarado; o total da casa
  por cenário e por mesa.
- **O resumo da última Liquidez** é lido da execução gravada dela, não recalculado.
- **Execução gravada por fundo** (`risk_runs`).

Aceitação (banco local, carteiras vigentes em 13/11/2026):

| Fundo                               | VaR 95% 1d (pacote, série inteira) | VaR 95% 1d (janela de 252) | Observação                                                            |
| ----------------------------------- | ---------------------------------- | -------------------------- | --------------------------------------------------------------------- |
| FII BTowers                         | 0,15%                              | 0,16%                      | Perto: a série recente pesa igual                                     |
| Xeque-Mate                          | 2,32%                              | 2,32%                      | Igual                                                                 |
| DAMA                                | 1,43%                              | 1,51%                      | Janela                                                                |
| HGI ATIV                            | 0,38%                              | 0,63%                      | Janela                                                                |
| FII HIGH Subordinada (volatilidade) | 3.548%                             | 103%                       | Os saltos antigos da planilha saíram da janela; os recentes continuam |

A concentração bate com a do Enquadramento novo (DAMA 19,6%, Xeque-Mate 31,6%, Real Estate
Related FIDC 73,8%, FIDC HIGH 204,7%; top 5 do HGI ATIV 68,9% e do FIDC HIGH 300,4%, como no
pacote).

### Divergências

- **Janela de 252 dias úteis** no lugar da série inteira, e mínimo de 60 retornos no lugar de 5.
- **O "score" não veio** (heurística sem metodologia nem dono, seção 7).
- **Os limites do relatório de risco não vieram aqui:** maior emissor, top 5, emissor
  "regulatório" e crédito mínimo são regras do Enquadramento (um motor só).
- **Concentração por classe investida** (decisão do Enquadramento), não por CNPJ.
- **Risco por fundo,** com a carteira de todas as classes sem as cotas de classes do próprio
  fundo; as estatísticas de mercado continuam por classe.
- **Não construídos:** VaR por posição ou por fator, correlações, duration, DV01, sensibilidade a
  juros e inflação, perda esperada de crédito, contribuição marginal ao VaR, limite de VaR, o
  relatório de risco em PDF e a sub-aba Indicadores da página do fundo. Os covenants do FIDC
  ficam para a aba Risco do FIDC.

### Pendências do usuário

- Os cenários de stress, com os choques e o dono.
- A capacidade `gerir_risco` (Administrador, Diretor e Analista de risco e compliance): proposta,
  a confirmar.
- No banco local ficou o cenário "TESTE (desenvolvimento)", vigente só de 01/09 a 30/09/2026,
  usado numa avaliação com data de 30/09; a avaliação de hoje roda sem cenário.

---

## Depois das três entregas (13/11/2026)

A página do fundo ganhou a aba **Risco**, com as sub-abas Indicadores (o detalhe do Risco),
Liquidez (a curva, a cobertura, o caixa do passivo e a política, com o link para a fila de
resgates) e Enquadramento (as bases do fundo e os rompimentos, com o pedido de exceção). Cada
módulo expõe o painel do fundo pelo próprio `index.ts`; a página só os compõe. A sub-aba
"Subordinação e covenants (FIDC)" não aparece: os covenants ainda não foram construídos.

### Avaliação automática (13/11/2026)

Enquadramento, Liquidez e Risco rodam sozinhos quando a carteira de um fundo chega: cada
controle escuta o fim da execução da ingestão (`ingestao.execucao_concluida`) e, em segundo
plano, reavalia só os fundos cujas carteiras ela publicou, com a data de hoje
(`shared/events/controlTriggers`). Quem envia o arquivo não espera; as avaliações rodam uma de
cada vez; a falha vai para o log e o botão "Avaliar agora" continua existindo. A execução gravada
leva o disparo (`carteira_publicada` ou `manual`).

O Dashboard › Dia da operação (o mesmo do Backoffice › Fechamento do dia) ganhou os **Controles
do dia**: para cada fundo, se cada controle leu a carteira mais recente dele até a data (em dia,
defasado ou nunca avaliado), quando e como rodou, os rompimentos abertos e a pressão de
liquidez.

Limites: a carga do sistema anterior e o script `investment:ingest-xml` rodam fora da API e não
disparam a avaliação (avalie pelo botão depois); "em dia" compara a data da carteira lida, e uma
carteira do mesmo dia reprocessada depois da avaliação continua contando como em dia.

### Liquidez e Passivo (15/11/2026)

A cobertura de resgate passou a considerar também o resgate total do maior cotista conhecido, do
Passivo (pacote cotistas): o exigido é o maior entre o stress, a fila e o maior cotista, e a
execução diz qual define. A fila de resgates é editada em Operação › Backoffice › Passivo; a
Liquidez a lê.

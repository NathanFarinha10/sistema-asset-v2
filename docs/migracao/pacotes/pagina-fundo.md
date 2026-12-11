# Pacote de migração: página do fundo (inventário e o que falta)

Resposta ao pedido de base "Página do fundo". A Parte A é o inventário completo
do que a página mostra ou faz hoje (`components/fund-page.tsx` e o que ela
monta). A Parte B é o pacote de migração só do que o inventário marca como
**não veio** em nenhum pacote anterior.

- **Origem:** Sistema Asset em 17/11/2026, branch `main` sobre o commit
  `71a611b`, com a árvore de trabalho (a página e vários módulos não estão
  commitados).
- **Números conferidos no banco de produção** com um script só de leitura. Nada
  foi gravado.

**Os pacotes anteriores** citados na coluna "Pacote", com o nome da pasta em
`docs/plataforma/pacotes/` e o nome que vocês usam:

| Pasta                    | Nome de vocês          |
| ------------------------ | ---------------------- |
| `cadastro-mestre`        | cadastro-mestre        |
| `ingestao-xml`           | ingestao-xml-anbima    |
| `carteiras-reconstrucao` | carteiras-reconstrucao |
| `livro-piloto-dama`      | livro-e-cota-gerencial |
| `reconciliacao`          | reconciliacao          |
| `performance`            | performance            |
| `controle`               | controle               |
| `cotistas`               | cotistas               |
| `esteira-operacoes`      | esteira-e-comite       |
| `filas-por-area`         | filas-de-atividades    |
| `atividades`             | atividades             |
| `dashboard-geral`        | dashboard-geral        |
| `oportunidades`          | oportunidades          |

## Resumo honesto

**O que ainda não tinha vindo:**

- a estrutura de classes e a subordinação;
- a ficha do fundo inteira (campos, ficha por classe, contas);
- a tela da carteira do dia: exportação para Excel, apelido de provisão,
  correção de preço e taxa, validação;
- Análise › Composição e Vencimentos;
- Resultados › Contábil (demonstrações oficiais);
- Resultados › Gerencial: previsão de taxas e resultado de marcação × custo;
- o quadro de eventos de cota (as actions);
- a aba de FIDC.

Quase tudo isso é **cálculo sobre a carteira**, sem teste. Este pacote traz **12
testes novos**, todos passando.

**O dado manual é pouco:**

- 7 fichas de fundo (a mais completa tem 5 campos);
- 2 fichas de classe, **com o tipo das classes do FII HIGH invertido**;
- 1 conta;
- 4 apurações contábeis (1 fechada, a do DAMA de maio/2026);
- 0 apelidos de provisão;
- 0 relatórios de FIDC.

**A aba de FIDC (`fund-fidc-tab.tsx`) existe desde o estado inicial do
repositório e nunca foi montada na página.** Ninguém a usou, e não há dado.

**Três números da página saem errados hoje com o dado real:**

1. **Subordinação do FII HIGH:** a tela mostra 26,27%; com as classes certas,
   são 50,14%.
2. **Taxa média do HGI ATIV:** a tela mostra "146,44%", por um cupom do XML que
   não é taxa.
3. **Classe que abre por padrão no FII HIGH:** a página abre na Senior V, que
   não tem posição, e Composição e Vencimentos aparecem vazios.

---

# Parte A — Inventário da página do fundo

Legenda da coluna "Pacote": **—** = não veio (está na Parte B); _parcial_ = a
regra veio, mas a tela, a action ou o dado deste item não.

## Cabeçalho e barra de classes (todas as abas)

| Aba ou seção     | Elemento                                                | O que mostra ou faz                                                                                                                              | Componente e helper                                                         | Dado que lê                                        | Pacote                                          |
| ---------------- | ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------- | -------------------------------------------------- | ----------------------------------------------- |
| Cabeçalho        | Nome, CNPJ, tipo, ISIN, nº de posições, data da última  | Nome do cadastro (§20), tipo da ficha sobre o arquivo (§24)                                                                                      | `fund-page.tsx` › `fetchFundOverview`                                       | `portfolio_snapshots`, `fund_infos`                | performance, dashboard-geral                    |
| Cabeçalho        | Selo "Conciliado" ou "Divergente"                       | Conciliação da última carteira                                                                                                                   | idem                                                                        | `portfolio_snapshots.reconciled`                   | ingestao-xml, reconciliacao                     |
| Cabeçalho        | Selos "Carteira manual" e "Memória de cálculo"          | Origem da última carteira                                                                                                                        | idem                                                                        | `portfolio_snapshots.origin`                       | carteiras-reconstrucao                          |
| Cabeçalho        | Alerta de conciliação                                   | Faixa vermelha quando a última carteira não fechou                                                                                               | idem                                                                        | idem                                               | ingestao-xml                                    |
| Cabeçalho        | Botão **Relatório mensal** (primário)                   | Gera o PDF do relatório mensal da classe escolhida                                                                                               | `relatorio-mensal-*`                                                        | carteira, demonstrações, liquidez, cotistas, ficha | oportunidades                                   |
| Cabeçalho        | Botão **Carteira manual** (só com `import_portfolio`)   | Abre o diálogo para digitar a carteira de um dia; grava `portfolio_snapshots` com `origin = manual`                                              | `manual-snapshot-dialog.tsx` › `carteira-manual-*` (`createManualSnapshot`) | `portfolio_snapshots`, `portfolio_positions`       | reconciliacao (regra §13); a **tela** é parcial |
| Cabeçalho        | Botão **Nova tarefa**                                   | Abre o diálogo de atividade com o fundo preenchido; grava `tasks`                                                                                | `task-dialog.tsx` › `tarefas-*`                                             | `tasks`                                            | filas-por-area                                  |
| Barra de classes | Um botão por classe com o PL (só se houver mais de uma) | Troca a classe de **toda** a página. Ordem: maior PL na última carteira primeiro, e a primeira é a padrão. **Classe encerrada aparece com R$ 0** | `fetchFundClasses`                                                          | `portfolio_snapshots`                              | — (Parte B, regra 1)                            |

## Panorama

| Elemento                                | O que mostra ou faz                                                                                                                                                                          | Componente e helper                                                                      | Dado que lê                                                      | Pacote                                                                        |
| --------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- | ---------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Quatro cartões                          | PL, cota patrimonial ("não é a cotação em bolsa"), quantidade de cotas, **retorno acumulado** da série inteira (chamado "retorno total" quando há pagamentos)                                | `fund-page.tsx` › `computeReturnStats`                                                   | `portfolio_snapshots`, `fund_quota_events`                       | performance                                                                   |
| **Estrutura de classes e subordinação** | Tabela das classes (tipo, senioridade, PL, % do PL, cota, data), índice de subordinação, razão sênior, sobrecolateralização, colchão; **editar o tipo** da classe, a senioridade e o apelido | `fund-structure-card.tsx` › `fetchFundStructure`, `saveFundClassInfo` (`inferClassKind`) | `portfolio_snapshots`, `fund_class_infos.kind/seniority/apelido` | **—**                                                                         |
| Gráfico de PL                           | Área do PL por data                                                                                                                                                                          | `fund-page.tsx`                                                                          | `portfolio_snapshots.net_worth`                                  | performance                                                                   |
| Gráfico da cota                         | Linha da cota **divulgada**, com a nota dos grupamentos e dos pagamentos                                                                                                                     | idem › `eventosDeCota`                                                                   | `portfolio_snapshots`, `fund_quota_events`                       | performance                                                                   |
| **Ficha do fundo**                      | Dados gerais, prestadores, taxas e condições; a ficha da classe se sobrepõe à do fundo quando preenchida                                                                                     | `fund-ficha-card.tsx` › `fetchFundInfo`, `fetchFundClassFicha`, `fetchFundBankAccounts`  | `fund_infos`, `fund_class_infos`, `fund_bank_accounts`           | **—** (só os campos de taxa e prazo apareceram em controle e dashboard-geral) |

**Não existem no Panorama:** retorno do mês, do ano ou de 12 meses (eles ficam
na lista de fundos e em Performance), "o que mudou desde ontem", composição
resumida e próximos eventos. O único alerta é o de conciliação, no cabeçalho.

## Carteira

| Sub-aba                         | Elemento                                                                                      | O que mostra ou faz                                                                                                                                                             | Componente e helper                                                                     | Dado que lê                                                      | Pacote                                            |
| ------------------------------- | --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- | ---------------------------------------------------------------- | ------------------------------------------------- |
| Posição do dia                  | Seletor de data                                                                               | Todas as carteiras da classe, com ✓/⚠ de conciliação, "validada", "manual" ou "memória"                                                                                         | `fund-page.tsx` › `CarteiraTab`                                                         | `portfolio_snapshots`                                            | — (tela)                                          |
| Posição do dia                  | Botão **Remover posição**                                                                     | Apaga a carteira do dia e as movimentações detectadas dela (§13), com `confirm`                                                                                                 | `deleteSnapshot`                                                                        | `portfolio_snapshots`, `asset_trades`                            | carteiras-reconstrucao                            |
| Posição do dia                  | Seis cartões                                                                                  | PL, cota, quantidade, total de ativos, a receber, a pagar                                                                                                                       | `snapshot-view.tsx` › `fetchSnapshotDetail`                                             | `portfolio_snapshots`                                            | — (tela)                                          |
| Posição do dia                  | "Composição do patrimônio líquido"                                                            | Ativos + a receber − a pagar = PL, com a nota do passivo da memória (§20) e da classe que carrega a carteira (§22)                                                              | idem › `validatePosition`                                                               | idem                                                             | ingestao-xml, reconciliacao (regra)               |
| Posição do dia                  | **Conciliação × validação**                                                                   | Selo da conciliação ("desatualizada" quando há correção sincronizada); botão **Validar carteira** ou **Remover validação** (`validate_portfolio`)                               | `setSnapshotValidated`                                                                  | `portfolio_snapshots.validated*`                                 | atividades (o caso); **a action, não**            |
| Posição do dia                  | Aviso de provisões novas                                                                      | "N nova(s) provisão(ões) em relação ao dia anterior"                                                                                                                            | `fetchSnapshotDetail`                                                                   | `portfolio_provisions`                                           | —                                                 |
| Posição do dia › Ativos         | Tabela das linhas da carteira                                                                 | Descrição e apelido da ficha, tipo, indexador e taxa, vencimento, quantidade, PU, valor, % do PL, PDD; linha marcada quando corrigida e quando sincronizada; custo de aquisição | `snapshot-view.tsx`                                                                     | `portfolio_positions`, `position_overrides`, `credit_asset_tags` | — (tela)                                          |
| Posição do dia › Ativos         | **Corrigir taxa ou PU** (por linha, `edit_fund_info`; o botão aparece com `import_portfolio`) | Grava cupom, % do indexador, PU, quantidade e custo de aquisição por fundo × ativo, **sem data**, com histórico de antes e depois                                               | `savePositionOverride`, `fetchOverrideHistorico` (`diffOverride`, `descreverAlteracao`) | `position_overrides`, `position_override_history`                | atividades (o caso); **o código, não**            |
| Posição do dia › Ativos         | **Sincronizar** e **Desfazer sincronização**                                                  | Recalcula o valor das linhas corrigidas e grava no override (muda o valor exibido em **todas** as datas)                                                                        | `syncPositionOverrides` (`calcularSync`), `resetPositionSync`                           | `position_overrides.market_value`                                | ingestao-xml, livro-piloto-dama (`carteira-sync`) |
| Posição do dia                  | Botão **Exportar Excel**                                                                      | Planilha com aba "Ativos" e aba "Provisões", com cabeçalho de contexto (fundo, data, conciliação, validação)                                                                    | `exportarCarteira` › `export-xlsx` (`montarWorkbook`)                                   | o que está na tela                                               | **—**                                             |
| Posição do dia › Comparação D-1 | Tabela de diferenças                                                                          | Contra a carteira anterior que existe; filtro "só mudanças"; troca da base                                                                                                      | `fetchComparacaoCarteira` (`compararCarteiras`)                                         | `portfolio_positions`                                            | reconciliacao                                     |
| Posição do dia › Taxas          | Cartões                                                                                       | Administração e gestão apropriadas no mês, total e custo efetivo, base 252 ou 365                                                                                               | `fetchTaxasDoMes` (`calcularTaxasDoMes`)                                                | `fund_infos.taxa_*`, `portfolio_snapshots`                       | reconciliacao, livro-piloto-dama                  |
| Posição do dia › Provisões      | Tabela                                                                                        | Código, rótulo, crédito ou débito, data, valor, selo "Nova"; **apelido** editável por código (`edit_fund_info`)                                                                 | `saveProvisionAlias`, `fetchProvisionAliases`                                           | `portfolio_provisions`, `provision_aliases`                      | — (apelido)                                       |
| Histórico de movimentações      | Extrato do mês                                                                                | Lançamentos com sinal de caixa, navegação por mês, botão **CSV**                                                                                                                | `fund-extrato.tsx` › `fetchExtrato` (`extrato-*`)                                       | `asset_trades`, `portfolio_provisions`, `fund_quota_events`      | reconciliacao                                     |

**Não existem:**

- agrupamento por emissor, indexador ou vencimento dentro da Carteira (ficam em
  Análise);
- comparação entre XML e memória (a emenda é automática; ver
  carteiras-reconstrucao);
- **look-through** de fundos investidos (pacote controle).

## Análise

| Sub-aba              | Elemento                                                    | O que mostra ou faz                                                                                     | Componente e helper                                                   | Dado que lê                                                                       | Pacote                               |
| -------------------- | ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- | --------------------------------------------------------------------------------- | ------------------------------------ |
| Composição           | Selo do perfil e nota                                       | FIDC, FII, multimercado ou outro, com a frase de foco do perfil                                         | `fund-analysis-tab.tsx` › `computeFundAnalysis`                       | `portfolio_snapshots.fund_type_code`                                              | **—**                                |
| Composição           | Cartões de crédito                                          | Exposição a crédito (% do PL), **PDD estimada (marcação)**, % do crédito provisionado, nº de emissores  | idem                                                                  | `portfolio_positions.provision_pct`, `issuer`                                     | **—**                                |
| Composição           | "Relatório de PDD"                                          | As 10 posições com maior PDD (valor, %, indexador, vencimento)                                          | idem                                                                  | idem                                                                              | **—**                                |
| Composição           | Concentração por emissor                                    | Os 10 maiores emissores, % do PL                                                                        | idem                                                                  | `issuer`                                                                          | controle (o número); **a tela, não** |
| Composição           | Exposição por indexador; composição por classe de ativo     | Barras por indexador e por segmento                                                                     | idem (`bucketize`)                                                    | `indexador`, `segment`                                                            | **—**                                |
| Composição           | Blocos por classe                                           | Imóveis, fundos, renda variável, caixa (% do PL e nº)                                                   | idem                                                                  | `segment`                                                                         | **—**                                |
| Composição           | **Multimercado** (só com derivativo, vendido ou aluguel)    | Exposição bruta e líquida, posições vendidas, aluguel de ações, tabela de opções e de aluguel           | idem › `computeDerivatives`                                           | `operation`, `notional`, `raw.ativobase`, `precoexercicio`, `txalug`…             | **—**                                |
| Liquidez             | Níveis, curva de desmonte, zeragem, **Configurar liquidez** | —                                                                                                       | `fund-liquidity-tab.tsx` › `liquidez-*`                               | —                                                                                 | controle                             |
| Vencimentos          | Cartões                                                     | Prazo médio (dias, ponderado, só não vencidos), **taxa média** (manchete), vencido, a receber e a pagar | `fund-maturities-tab.tsx` › `computeMaturities`, `computeRateSummary` | `portfolio_positions.due_date`, `raw.coupom`, `percindex`, `portfolio_provisions` | **—**                                |
| Vencimentos          | Taxa média por indexador                                    | Família (pré, IPCA, IGP-M, Selic, TR, % do CDI, CDI +), média ponderada, % da renda fixa                | idem                                                                  | idem                                                                              | **—**                                |
| Vencimentos          | Cronograma                                                  | Faixas: vencido, até 6 meses, 6–12, 1–2 anos, 2–5, 5+                                                   | idem                                                                  | idem                                                                              | **—**                                |
| Vencimentos          | Próximos vencimentos                                        | Os 20 próximos                                                                                          | idem                                                                  | idem                                                                              | **—**                                |
| Vencimentos          | Fluxo de caixa: provisões datadas                           | Provisões com data, crédito ou débito                                                                   | idem                                                                  | `portfolio_provisions`                                                            | **—**                                |
| Resgates programados | Escada de caixa, política, novo resgate, entrada prevista   | —                                                                                                       | `fund-redemptions-tab.tsx` › `resgates-*`                             | —                                                                                 | controle                             |

## Resultados

| Sub-aba            | Elemento                                                                                               | O que mostra ou faz                                                                                                                                                                                                                                                                                                        | Componente e helper                                              | Dado que lê                                                  | Pacote                                                                           |
| ------------------ | ------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- | ------------------------------------------------------------ | -------------------------------------------------------------------------------- |
| Performance        | Atribuição de um dia                                                                                   | Retorno do fundo, explicado por ativos, resíduo, maiores contribuições e detratores, por segmento                                                                                                                                                                                                                          | `fund-attribution.tsx` › `computeAttribution`                    | `portfolio_positions`                                        | performance                                                                      |
| Performance        | Benchmark, janelas, cartões, gráfico, melhores e piores dias, alocação no tempo, performance por ativo | —                                                                                                                                                                                                                                                                                                                          | `fund-page.tsx` › `PerformanceTab`, `fund-asset-performance.tsx` | —                                                            | performance                                                                      |
| Performance        | **Amortizações e rendimentos**                                                                         | Lista dos eventos de cota; **Registrar** um; **Lista de eventos** (colar data e valor por cota); **Remover**; **Remover rendimentos lançados à mão** (`import_portfolio`)                                                                                                                                                  | `eventos-cota-card.tsx` › `eventos-cota-actions`                 | `fund_quota_events`                                          | carteiras-reconstrucao e livro-piloto-dama (helpers e dado); **as actions, não** |
| Contábil (oficial) | **Demonstrações contábeis**                                                                            | Modelo atribuído à classe; competência; **Iniciar apuração** (rascunho com sugestões automáticas); editar valores; **Recalcular auto**; **Salvar valores**; **Fechar mês** e **Reabrir**; consolidação mensal, trimestral, semestral e anual; diálogo **Modelos** (criar, copiar, editar linhas). Pede `manage_statements` | `fund-statements-contabil.tsx` › `demonstracoes-*`               | `statement_*`                                                | **—**                                                                            |
| Gerencial          | **Previsão de taxas**                                                                                  | Taxa do mês: provisionado até a data (PL do dia anterior × taxa ÷ 252 por dia útil) e projeção do resto do mês com o último PL                                                                                                                                                                                             | `fund-fee-forecast.tsx` › `fetchFundFeeForecast`                 | `fund_infos.taxa_adm/gestao/custodia`, `portfolio_snapshots` | **—**                                                                            |
| Gerencial          | **Resultado contábil (marcação × custo)**                                                              | Para cada ativo com custo de aquisição: valor de mercado − custo; total e % do PL; ganhos e perdas                                                                                                                                                                                                                         | `fund-accounting-card.tsx` › `fetchFundAccountingResult`         | `position_overrides.acquisition_cost`                        | **—**                                                                            |
| Gerencial          | Demonstrações gerenciais (automáticas)                                                                 | DRE, fluxo de caixa e balanço por mês, dia ou período, das carteiras; rentabilidade **sem ajuste de eventos**                                                                                                                                                                                                              | `fund-statements-tab.tsx` › `fetchFundStatements`                | `portfolio_snapshots`, `despesas`                            | performance (o defeito); **a tela, não**                                         |

## Risco

| Sub-aba               | Elemento                                                                                                                                                                               | O que mostra ou faz                                              | Componente e helper | Pacote |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- | ------------------- | ------ |
| Indicadores e limites | Nível e score, concentração, liquidez, resgate, VaR, limites com os ativos que os compõem; **Metodologia**; **Configurar limites** (`edit_risk_config`); **PDF do relatório de risco** | `fund-risk-tab.tsx` › `computeRiskReport`, `relatorio-risco-pdf` | controle            |
| Enquadramento         | Regras e resultado; **Adicionar** regra do regulamento (`manage_compliance`)                                                                                                           | `fund-enquadramento-tab.tsx` › `compliance-*`                    | controle            |

## Governança

| Seção                    | O que mostra ou faz                                                                                                                     | Componente e helper                     | Pacote     |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- | ---------- |
| Destaques do regulamento | Por seção, com cláusula e versão; temas sugeridos pelo tipo; **Novo destaque**; baixar o regulamento vigente (`manage_fund_governance`) | `fund-regulamento.tsx` › `governanca-*` | atividades |
| Comunicados e Documentos | Lista, **anexar**, **baixar**, editar, excluir; vigência de contrato                                                                    | `fund-documentos.tsx`                   | atividades |
| Agenda                   | Obrigações com recorrência e evidência (`manage_events`); atividades do fundo, **Nova atividade** (`manage_tasks`)                      | `fund-agenda.tsx`                       | atividades |

## Cadastro

| Sub-aba            | Elemento                                                      | O que mostra ou faz                                                                                                                              | Componente e helper                                                     | Dado que lê          | Pacote                                             |
| ------------------ | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------- | -------------------- | -------------------------------------------------- |
| Ficha              | **Ficha operacional do fundo** (formulário, `edit_fund_info`) | Identificação (nome no sistema, gestora e CNPJ, tipo ANBIMA), taxas, condições e prazos, prestadores, observações; **Salvar** grava `fund_infos` | `fund-cadastro-tab.tsx` › `fetchFundInfo`, `saveFundInfo`               | `fund_infos`         | **—** (só nome, gestora e tipo em dashboard-geral) |
| Ficha              | **Ficha por classe**                                          | Taxas, benchmark, prazos de resgate, público-alvo, tributação e observações da classe; **Salvar** grava `fund_class_infos`                       | `fetchFundClassFicha`, `saveFundClassFicha`                             | `fund_class_infos`   | **—**                                              |
| Ficha              | **Contas do fundo**                                           | Lista; **Adicionar**, editar e excluir conta (rótulo, tipo, banco, agência, conta, dígito, moeda, identificador, principal)                      | `fetchFundBankAccounts`, `saveFundBankAccount`, `deleteFundBankAccount` | `fund_bank_accounts` | **—**                                              |
| Cotistas e passivo | Cotistas cadastrados, maior cotista, top 5, cobertura, lista  | `fund-cotistas-tab.tsx` › `fetchFundPassivo`                                                                                                     | `cotista_movimentacoes`                                                 | cotistas             |

## O que depende de tipo de fundo

| Onde                     | FII                                                      | FIDC                                       | Multimercado                                         | Várias classes                                                                         |
| ------------------------ | -------------------------------------------------------- | ------------------------------------------ | ---------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Composição               | Nota "imóveis e CRI"                                     | Nota "PDD e concentração"                  | Bloco de derivativos, vendidos e aluguel (se houver) | Por classe; a classe que carrega a carteira (§22) mostra tudo e as outras ficam vazias |
| Estrutura de classes     | —                                                        | —                                          | —                                                    | Subordinação, razão sênior e sobrecolateralização (com uma classe, "única")            |
| Regulamento e agenda     | Temas e obrigações de FII (rendimentos, informes, laudo) | Subordinação, eventos de avaliação, rating | Liquidez e resgate, lâmina                           | —                                                                                      |
| Demonstrações            | Modelo "Fundo imobiliário (FII)"                         | "Crédito privado"                          | "Multimercado"                                       | Uma apuração por classe                                                                |
| Relatório mensal e risco | Perfil vindo de `fundProfile`                            | Covenant de crédito mínimo                 | —                                                    | Classe escolhida                                                                       |

Não há nada específico de imóvel na página: vacância, aluguel e unidades estão
no módulo de imóveis, fora do fundo. A aba de FIDC não está montada.

## Permissões

| Ação                                                                                                 | Capacidade                                |
| ---------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| Carteira manual, eventos de cota                                                                     | `import_portfolio` (gestor, operacional)  |
| Validar carteira                                                                                     | `validate_portfolio`                      |
| Remover posição                                                                                      | `delete_portfolio`                        |
| Ficha, ficha de classe, contas, tipo de classe, apelido de provisão, corrigir taxa e PU, sincronizar | `edit_fund_info`                          |
| Demonstrações contábeis e modelos                                                                    | `manage_statements` (gestor, operacional) |
| Liquidez (níveis, zeragem)                                                                           | `edit_fund_info`                          |
| Limites de risco                                                                                     | `edit_risk_config`                        |
| Regras de enquadramento                                                                              | `manage_compliance`                       |
| Resgates e política de caixa                                                                         | `manage_cotistas`                         |
| Regulamento e documentos                                                                             | `manage_fund_governance`                  |
| Obrigações                                                                                           | `manage_events`                           |
| Atividades                                                                                           | `manage_tasks`                            |
| FIDC (aba não montada)                                                                               | `manage_fidc`                             |

Atenção: a **tela** de vários cartões (estrutura, liquidez, carteira e
demonstrações) decide se mostra o botão por
`can(papel, "import_portfolio")`, mas a **action** exige outra capacidade
(`edit_fund_info` ou `manage_statements`). Quem tem uma e não a outra vê o botão
e recebe "sem permissão". Ver a armadilha 8.

## Arquivos que a página gera

| Arquivo                  | Onde                      | Conteúdo                                                                                                                                                                                                       | Pacote        |
| ------------------------ | ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- |
| Relatório mensal (PDF)   | Cabeçalho                 | Resumo, rentabilidade × CDI, alocação, posições, crédito, demonstrações do mês, liquidez, passivo, taxas                                                                                                       | oportunidades |
| Relatório de risco (PDF) | Risco › Indicadores       | O `FundRiskReport` e a curva de desmonte                                                                                                                                                                       | controle      |
| Carteira do dia (Excel)  | Carteira › Posição do dia | Aba "Ativos" (identificação, quantidade, PU, valor, % do PL, indexador, taxa, vencimento, PDD) e aba "Provisões" (código, descrição, crédito ou débito, data, valor, "nova no dia"), com cabeçalho de contexto | **—**         |
| Extrato (CSV)            | Carteira › Histórico      | Os lançamentos do mês                                                                                                                                                                                          | reconciliacao |

Não há outra exportação na página. A lâmina e o extrato do cotista saem de
outras telas (pacotes oportunidades e cotistas).

---

# Parte B — Pacote de migração do que não veio

## Arquivos que acompanham o pacote (pasta `pagina-fundo/`)

| Arquivo                                                                                                                                                                                                                                                                                                                                   | O que é                                                                                                                                                                                                      |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `codigo/carteiras-helpers-pagina-trecho.ts.txt`                                                                                                                                                                                                                                                                                           | `fundProfile`, `computeFundAnalysis`, `computeDerivatives`, a taxa por família (`formatRate`, `computeRateSummary`), `inferClassKind`, `CLASS_SENIORITY_ORDER`, `computeMaturities`                          |
| `codigo/carteiras-actions-pagina-trecho.ts.txt`                                                                                                                                                                                                                                                                                           | 19 actions: classes, detalhe da carteira, estrutura, ficha de classe, apelidos, composição, vencimentos, ficha do fundo, previsão de taxas, contas, correção de preço e o histórico dela, resultado contábil |
| `codigo/schema-pagina-fundo-trecho.prisma.txt`                                                                                                                                                                                                                                                                                            | Os 12 modelos envolvidos                                                                                                                                                                                     |
| `codigo/demonstracoes-types.ts.txt`, `demonstracoes-helpers.ts.txt`, `demonstracoes-actions.ts.txt`                                                                                                                                                                                                                                       | As demonstrações contábeis oficiais inteiras, com os três modelos do sistema                                                                                                                                 |
| `codigo/export-xlsx.ts.txt`, `export-xlsx.test.ts.txt`                                                                                                                                                                                                                                                                                    | A exportação para Excel e os seus 14 testes                                                                                                                                                                  |
| `codigo/override-historico.ts.txt`                                                                                                                                                                                                                                                                                                        | Antes e depois da correção de preço                                                                                                                                                                          |
| `codigo/eventos-cota-actions.ts.txt`, `eventos-cota-card.tsx.txt`                                                                                                                                                                                                                                                                         | As actions e o quadro de amortizações e rendimentos                                                                                                                                                          |
| `codigo/fidc-actions.ts.txt`, `fidc-types.ts.txt`, `fund-fidc-tab.tsx.txt`, `fidc-report-dialog.tsx.txt`                                                                                                                                                                                                                                  | A aba de FIDC que não foi montada                                                                                                                                                                            |
| `codigo/fund-page.tsx.txt`, `snapshot-view.tsx.txt`, `fund-structure-card.tsx.txt`, `fund-ficha-card.tsx.txt`, `fund-cadastro-tab.tsx.txt`, `fund-analysis-tab.tsx.txt`, `fund-maturities-tab.tsx.txt`, `fund-statements-contabil.tsx.txt`, `fund-fee-forecast.tsx.txt`, `fund-accounting-card.tsx.txt`, `manual-snapshot-dialog.tsx.txt` | As telas, para conferir o inventário                                                                                                                                                                         |
| `codigo/pagina-fundo-caracterizacao.test.ts.txt`                                                                                                                                                                                                                                                                                          | **Novo:** 12 testes (tipo da classe, perfil, Composição, derivativos, Vencimentos, taxa média, demonstrações), todos passando contra o código atual. Dois marcam defeitos                                    |
| `codigo/exportar-pagina-fundo-plataforma.ts.txt`                                                                                                                                                                                                                                                                                          | O script que gerou a exportação                                                                                                                                                                              |
| `exportacao/pagina-fundo.json`                                                                                                                                                                                                                                                                                                            | Seis fundos: estrutura, Composição, Vencimentos (com as taxas implausíveis), previsão de taxas e resultado contábil da classe principal                                                                      |
| `exportacao/dados-manuais.json`                                                                                                                                                                                                                                                                                                           | Fichas de fundo e de classe, contas (agência, conta e identificador mascarados), apelidos, modelos e apurações contábeis linha a linha, FIDC, trilha de auditoria                                            |

## 1. Regras de negócio

| #   | Regra                                                                                                                                                                                                                                                                                                                                    | Seção    | Caso real                                                                                    |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | -------------------------------------------------------------------------------------------- |
| 1   | **A página é de uma classe por vez.** A barra de classes troca a classe de todas as abas. A padrão é a de **maior PL na última carteira**.                                                                                                                                                                                               | §18, §22 | FII HIGH: abre na Senior V (R$ 77,2 mi), que não tem posição; a carteira está na Subordinada |
| 2   | **O tipo da classe é cadastrado; sem cadastro, é deduzido do nome** ("SUB", "MZ", "SENIOR"), e a tela marca "inferido". Classe única é "única". A senioridade padrão é sênior 1, mezanino 2, subordinada 3.                                                                                                                              | código   | "FIDC HIGH BRAVE" não tem pista no nome; o cadastro é o único jeito                          |
| 3   | **Subordinação = (mezanino + subordinada) ÷ PL total das classes**, na última carteira de cada uma. Sobrecolateralização = PL total ÷ sênior.                                                                                                                                                                                            | código   | FII HIGH: 26,27% com o cadastro atual (invertido); 50,14% com as classes certas              |
| 4   | **A ficha da classe se sobrepõe à do fundo** campo a campo quando preenchida (taxas, benchmark, prazos, público-alvo, tributação).                                                                                                                                                                                                       | código   | Nenhuma classe tem ficha preenchida além do tipo                                             |
| 5   | **A ficha vale sobre o arquivo** para nome, gestora e tipo; o nome que o sistema mostra é o da ficha.                                                                                                                                                                                                                                    | §20, §24 | BTowers: gestora e tipo gravados em 27/10/2026                                               |
| 6   | **Só uma conta principal por fundo.** Marcar uma desmarca a outra.                                                                                                                                                                                                                                                                       | código   | —                                                                                            |
| 7   | **O apelido de provisão vale para o código dentro do fundo, em todas as datas.**                                                                                                                                                                                                                                                         | código   | 0 cadastrados                                                                                |
| 8   | **Provisão "nova" é a que não existia na carteira anterior da mesma classe** (por código e crédito ou débito).                                                                                                                                                                                                                           | código   | —                                                                                            |
| 9   | **A correção de preço guarda antes e depois por campo, com quem e quando**, na mesma transação. Corrigir PU ou quantidade **desfaz a sincronização** anterior, porque o valor gravado foi calculado com os números antigos.                                                                                                              | código   | DAMA BRCSH4CTF005 (pacote atividades)                                                        |
| 10  | **Com correção sincronizada, a conciliação da tela é "desatualizada"**: a da importação não reflete o ajuste.                                                                                                                                                                                                                            | código   | DAMA                                                                                         |
| 11  | **Exportar dado, não texto:** número vai como número e data como data, com o formato pt-BR na célula; cabeçalho de contexto; primeira linha congelada e filtro.                                                                                                                                                                          | código   | Travado por 14 testes                                                                        |
| 12  | **PDD estimada = valor × % de provisão do XML.** A média é sobre a exposição a crédito, não sobre o PL.                                                                                                                                                                                                                                  | código   | FIDC HIGH: R$ 516 mil, 2,52% do crédito, 30,3% do crédito com provisão                       |
| 13  | **Exposição bruta do multimercado** = soma do módulo das posições de mercado, sem caixa e sem aluguel. O vendido entra pelo nocional.                                                                                                                                                                                                    | código   | Xeque-Mate: 148,5% do PL bruto, aluguel 27,6%                                                |
| 14  | **Vencimento por dias corridos** até a data da carteira. O prazo médio é ponderado pelo valor e só entre os não vencidos.                                                                                                                                                                                                                | código   | FIDC HIGH: 1.640 dias                                                                        |
| 15  | **A taxa média é por família de indexador**, e o CDI se divide em "% do CDI" (quando o % do índice ≠ 100 e não há cupom) e "CDI + spread".                                                                                                                                                                                               | código   | —                                                                                            |
| 16  | **Demonstração oficial:** cada linha soma valor × sinal; o subtotal é a seção; o total é a soma dos subtotais. O balanço é conferido (ativo − passivo − PL). Na consolidação, DRE e fluxo somam os meses e **o balanço fica com o último mês**. Só a apuração **fechada** entra na consolidação. Fechada, não se edita nem se recalcula. | código   | DAMA 05/2026 fechada; o balanço fecha no centavo                                             |
| 17  | **A apuração nasce com sugestões automáticas** (PL de abertura e de fechamento, despesas do XML, captação, resultado econômico, ativos, a receber, a pagar, caixa); a linha editada à mão fica marcada e guarda o automático ao lado.                                                                                                    | código   | BTowers 05/2026: "Tributos" digitado R$ 10.000 sobre o automático 0                          |
| 18  | **Previsão de taxas:** cada taxa provisiona por dia útil sobre o PL do dia anterior (a.a. ÷ 252); o resto do mês é projetado com o último PL.                                                                                                                                                                                            | código   | DAMA 09/2026: gestão R$ 33.288,27 e administração R$ 6.657,65                                |
| 19  | **Resultado contábil** = valor de mercado − custo de aquisição, só nos ativos com custo cadastrado; os sem custo ficam de fora e a tela diz quantos.                                                                                                                                                                                     | código   | Nenhum ativo com custo hoje                                                                  |

## 2. Funções puras e testes

| Função                                                               | Arquivo                                          | Teste                                                                                       |
| -------------------------------------------------------------------- | ------------------------------------------------ | ------------------------------------------------------------------------------------------- |
| `inferClassKind`, `fundProfile`                                      | `carteiras-helpers`                              | `pagina-fundo-caracterizacao` (2, **novo**)                                                 |
| `computeFundAnalysis`, `computeDerivatives`                          | `carteiras-helpers`                              | idem (3, **novo**)                                                                          |
| `computeMaturities`, `computeRateSummary`, `formatRate`              | `carteiras-helpers`                              | idem (4, **novo**; 1 marca defeito)                                                         |
| `computeStatements`, `balanceDiff`, `sumEntries`, `consolidateLines` | `demonstracoes-helpers`                          | idem (3, **novo**)                                                                          |
| `montarWorkbook`, `baixarXlsx`, `nomeDeArquivo`                      | `export-xlsx`                                    | `export-xlsx.test` (14)                                                                     |
| `diffOverride`, `descreverAlteracao`                                 | `override-historico`                             | nenhum                                                                                      |
| `computeFidcMetrics`, `evaluateCovenants`                            | `fidc-helpers`                                   | nenhum (código no pacote controle)                                                          |
| Estrutura de classes                                                 | **dentro da action** `fetchFundStructure`        | nenhum. A conta está descrita na regra 3                                                    |
| Previsão de taxas                                                    | **dentro da action** `fetchFundFeeForecast`      | nenhum (regra 18). Há uma **segunda** conta de taxa em `taxas-fundo` (pacote reconciliacao) |
| Resultado contábil                                                   | **dentro da action** `fetchFundAccountingResult` | nenhum (regra 19)                                                                           |

## 3. Modelo de dados e o que é dado manual

| Tabela                             | O que guarda                                                                                                                                                                                                     | Linhas                                         | Dado manual a trazer                      |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- | ----------------------------------------- |
| `fund_infos`                       | Ficha do fundo: 30 campos (abaixo)                                                                                                                                                                               | **7**                                          | Sim: o pouco preenchido                   |
| `fund_class_infos`                 | Tipo, senioridade e apelido da classe, mais a ficha da classe                                                                                                                                                    | **2** (FII HIGH)                               | Sim, **corrigindo o tipo**                |
| `fund_bank_accounts`               | Contas: rótulo, tipo (bancária, liquidação, margem, custódia, exterior, outra), banco, código COMPE, agência, conta, dígito, tipo de conta, moeda, identificador (IBAN, SWIFT, ISPB, conta B3), principal, notas | **1** (DAMA: "CETIP", liquidação, só o número) | Sim                                       |
| `provision_aliases`                | Apelido por fundo × código de provisão                                                                                                                                                                           | **0**                                          | —                                         |
| `statement_templates` / `_lines`   | Modelos de DRE, fluxo de caixa e balanço (3 do sistema, 2 cópias)                                                                                                                                                | **5 / 158**                                    | Os 3 do sistema; as 2 cópias são de teste |
| `statement_assignments`            | Modelo de cada classe                                                                                                                                                                                            | **3**                                          | Sim                                       |
| `statement_entries` / `_lines`     | Apuração mensal                                                                                                                                                                                                  | **4 / 124**                                    | Sim, a **fechada**: DAMA 05/2026          |
| `fidc_reports`, `fidc_watch_items` | Estratificação mensal do FIDC; lista de observação                                                                                                                                                               | **0 / 0**                                      | —                                         |
| `fidc_covenants`                   | Covenant                                                                                                                                                                                                         | 1 (pacote controle)                            | —                                         |
| `position_overrides` / `_history`  | Correção de preço sem data                                                                                                                                                                                       | 4 / 5 (pacote atividades)                      | **Não**: ver a seção 7                    |
| `fund_quota_events`                | Eventos de cota                                                                                                                                                                                                  | 87 (pacotes performance e livro-piloto-dama)   | Já mapeado                                |

**A ficha do fundo, campo a campo** (7 fichas):

| Campo                                                      | Preenchido em                                                   | Formato                                                                                                        |
| ---------------------------------------------------------- | --------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Taxa de administração                                      | 2 (DAMA 0,20%, Xeque-Mate 0,20%)                                | % a.a.                                                                                                         |
| Taxa de gestão                                             | 3 (HGI ATIV 1,00%, DAMA 1,00%, Xeque-Mate 1,80%)                | % a.a.                                                                                                         |
| Taxa de custódia                                           | 1 (Xeque-Mate 0,05%)                                            | % a.a.                                                                                                         |
| **Taxa de performance**                                    | **0**                                                           | Um % só, mais o "benchmark" em texto e um booleano de marca d'água. **Sem periodicidade nem forma de cálculo** |
| Benchmark                                                  | 0                                                               | Texto livre                                                                                                    |
| **Taxa máxima, taxa de saída**                             | **0**                                                           | %                                                                                                              |
| Listado e ticker                                           | 2: HGI ATIV (HGIC11) e **Xeque-Mate "TEST11" (valor de teste)** | Booleano e texto                                                                                               |
| Condomínio                                                 | 1 (HGI ATIV, fechado)                                           | aberto ou fechado                                                                                              |
| **Público-alvo, classe ANBIMA, tributação**                | **0**                                                           | Texto livre                                                                                                    |
| Cotização de aplicação e de resgate, liquidação de resgate | 0                                                               | Dias (D+), sem dizer se úteis ou corridos                                                                      |
| Aplicação, movimentação e saldo mínimos                    | 0                                                               | R$                                                                                                             |
| Data de início                                             | 0                                                               | Data                                                                                                           |
| Auditor, escriturador, distribuidor                        | 0                                                               | Texto (nome, sem CNPJ)                                                                                         |
| **Agência de rating**                                      | **0**                                                           | Texto                                                                                                          |
| Política de investimento, observações                      | 0                                                               | Texto (a política virou destaque do regulamento, pacote atividades)                                            |
| Gestora (nome e CNPJ), tipo ANBIMA                         | 1 (BTowers)                                                     | Pacote dashboard-geral                                                                                         |

**Nenhum** dos campos que o pedido pergunta foi preenchido alguma vez:
performance, taxa máxima, taxa de saída, classe ANBIMA, público-alvo,
tributação e rating. As contas têm 1 linha, sem banco nem agência.

## 4. Fontes

| Dado                       | Fonte                                                                                                                                                         | Exemplo                                                                   |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Ficha do fundo e da classe | **Digitação** na aba Cadastro. Nada vem do regulamento, da CVM nem do administrador                                                                           | DAMA: taxas 0,20% e 1,00%, digitadas em 31/08/2026                        |
| Contas                     | Digitação                                                                                                                                                     | DAMA "CETIP"                                                              |
| Tipo da classe             | Digitação no cartão de estrutura; sem ela, o nome da carteira                                                                                                 | FII HIGH, 13/08/2026                                                      |
| Composição e Vencimentos   | Carteira importada: XML (indexador, `coupom`, `percindex`, vencimento, % de provisão) ou memória de cálculo (que **não traz** vencimento, indexador nem taxa) | FIDC HIGH (XML) tem tudo; Real Estate Related FIDC (memória) não tem nada |
| Demonstrações oficiais     | Sugestão automática das carteiras + digitação; o modelo é do sistema ou copiado                                                                               | DAMA 05/2026                                                              |
| Previsão de taxas          | Taxas da **ficha do fundo** (não da classe) e PLs das carteiras                                                                                               | DAMA 09/2026                                                              |
| Resultado contábil         | Custo de aquisição digitado na correção de preço                                                                                                              | nenhum                                                                    |
| FIDC                       | Estratificação digitada à mão no diálogo (carteira, vencidos por faixa, PDD, classes, cedentes, sacados)                                                      | nenhum                                                                    |

## 5. Números de aceitação

**Data de referência:** a última carteira da classe principal. Tudo está em
`exportacao/pagina-fundo.json`.

### FII com uma classe: DAMA (53.866.872/0001-01), classe `BRDAMACTF007`, 24/09/2026

| Número                                                   | Valor                                                                                                                                                                                                                       |
| -------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PL                                                       | R$ 38.050.621,75 (16 linhas, sem provisão)                                                                                                                                                                                  |
| Perfil                                                   | **OUTRO** (tipo 431 não está no mapa)                                                                                                                                                                                       |
| Segmentos                                                | Renda variável 50,25%, fundos 49,75% (das linhas)                                                                                                                                                                           |
| Emissores                                                | 2; maior 36,54% do PL (FII HIGH)                                                                                                                                                                                            |
| Vencimentos                                              | Nada a vencer: tudo é cota                                                                                                                                                                                                  |
| Previsão de taxas 09/2026 (22 dias úteis, 18 decorridos) | Administração 0,20%: R$ 5.449,70 provisionados + R$ 1.207,96 projetados = **R$ 6.657,65**. Gestão 1,00%: R$ 27.248,49 + R$ 6.039,78 = **R$ 33.288,27**                                                                      |
| Demonstração oficial **fechada 05/2026**                 | Balanço: ativos R$ 41.277.977,36 + a receber R$ 13.789,57 − a pagar R$ 102.378,60 = PL **R$ 41.189.388,33** (fecha). DRE: só "Taxa de administração" R$ 49.117,80. Fluxo de caixa: resultado econômico **−R$ 1.596.936,22** |

### FIDC: Real Estate Related FIDC (57.620.020/0001-82), `BR0P5JCTF002`, 25/09/2026 (memória)

| Número          | Valor                                                               |
| --------------- | ------------------------------------------------------------------- |
| PL              | R$ 10.609.941,71 (9 linhas)                                         |
| Crédito privado | R$ 9.187.571,56 = **86,59% do PL**                                  |
| PDD estimada    | **0** (a memória não traz % de provisão)                            |
| Emissores       | **0** (nenhuma linha com emissor)                                   |
| Vencimentos     | Prazo médio **vazio**; R$ 9.531.652,21 sem vencimento; nenhuma taxa |

### FIDC com XML: FIDC HIGH (66.940.344/0001-99), `BR0SKGCTF003`, 25/09/2026

| Número                | Valor                                                                                                          |
| --------------------- | -------------------------------------------------------------------------------------------------------------- |
| PL                    | R$ 6.832.945,65                                                                                                |
| Crédito               | 300,36% do PL (a classe carrega a carteira do fundo)                                                           |
| PDD estimada          | **R$ 516.195,44**, 2,52% do crédito; 30,28% do crédito provisionado                                            |
| Prazo médio           | **1.640 dias**                                                                                                 |
| Faixas                | até 6 meses 2,52%; 6–12 meses 0,97%; 1–2 anos 15,83%; 2–5 anos 46,30%; 5+ anos 34,38%                          |
| Taxa média (manchete) | **"IPCA + 7,09%"** (24 linhas, R$ 20,06 mi); "Pré 0,00%" (a compromissada); IGP-M + 1,15%                      |
| Linha implausível     | **1**: 24G02236654, `coupom` 80,86, que entra na média                                                         |
| Estrutura             | Duas "classes únicas" (`BR0000000000` e `BR0SKGCTF003`): é a mesma classe com dois ISINs (pacote ingestao-xml) |

### Várias classes: FII HIGH (41.778.415/0001-78), 23/09/2026

**Estrutura como a tela mostra hoje** (cadastro invertido):

| Classe                        | Tipo na tela               | PL                                  | %      |
| ----------------------------- | -------------------------- | ----------------------------------- | ------ |
| `MEMORIA-SENIOR-V`            | sênior (pelo nome)         | R$ 77.186.011,54                    | 49,86% |
| `BR0E33CTF018` "FII HIGH SUB" | **sênior** (cadastro)      | R$ 36.947.116,37                    | 23,87% |
| `BR0E33CTF067` "FII HIGH MZ"  | **subordinada** (cadastro) | R$ 40.670.843,55                    | 26,27% |
| Seniores I a IV               | sênior                     | **R$ 0** (encerradas em 07/02/2025) | 0%     |

- **Na tela:** subordinação **26,27%**, razão sênior 73,73%, sobrecolateralização
  1,3563.
- **Com as classes certas** (SUB subordinada, MZ mezanino): subordinação
  **50,14%**, razão sênior 49,86%, sobrecolateralização 2,0056.

A classe que abre por padrão é a Senior V: 0 linhas, Composição e Vencimentos
vazios.

### Multimercado: Xeque-Mate (43.049.803/0001-43), 28/09/2026

| Número                    | Valor                                                                     |
| ------------------------- | ------------------------------------------------------------------------- |
| PL                        | R$ 11.773.351,50 (50 linhas, 13 provisões)                                |
| Exposição bruta           | R$ 17.479.209,04 = **148,46% do PL**                                      |
| Exposição líquida         | R$ 14.923.938,06                                                          |
| Vendido                   | R$ 1.277.635,49                                                           |
| Aluguel                   | 10 contratos, **27,55%** do PL                                            |
| Renda variável            | 119,02% do PL                                                             |
| Taxa média                | "Selic + 1,87%"                                                           |
| Previsão de taxas 09/2026 | Gestão 1,80%: R$ 17.961,52; administração R$ 1.995,72; custódia R$ 498,93 |

### HGI ATIV (38.456.508/0001-71), 03/07/2026 (memória)

A **taxa média é "146,44%"**: dois CRIs com o `coupom` do XML fora do plausível
(CRI 23E2052806 com 107,40; CRI 22J1206765 com 167,75) são as únicas linhas de
renda fixa com taxa, e a média sai deles. É o defeito que o §11 já travou no
pré-trade e que a Composição, os Vencimentos e o relatório mensal **não**
travaram.

## 6. Armadilhas

1. **O tipo das classes do FII HIGH está invertido no cadastro**, e o cadastro
   vale sobre o nome. A subordinação da tela é 26,27% contra 50,14%.
2. **A classe padrão é a de maior PL**, que no FII HIGH é a Senior V, sem
   carteira. A página abre com Composição e Vencimentos vazios. As classes
   encerradas aparecem na barra com R$ 0.
3. **A taxa média não filtra a taxa implausível** (`taxaPlausivel` só está no
   pré-trade): HGI ATIV "146,44%"; uma linha no FIDC HIGH. A mesma manchete vai
   para o relatório mensal.
4. **A carteira da memória não tem vencimento, indexador, taxa nem PDD.** Para
   os fundos de memória, Vencimentos e PDD ficam vazios, sem a tela dizer por
   quê.
5. **Duas contas de taxa do mês:**
   - `fetchFundFeeForecast` (Gerencial): 252, dias de semana sem feriado, ficha
     do **fundo**;
   - `fetchTaxasDoMes` (Carteira › Taxas; pacote reconciliacao): base
     escolhida.

   Nenhuma lê a ficha da **classe**, embora a ficha da classe "se sobreponha"
   na tela e o Big Numbers leia a taxa da classe (pacote dashboard-geral).

6. **A sugestão automática da demonstração mistura datas:** o "resultado de
   marcação × custo" sugerido para **qualquer** competência é o da **carteira
   atual** (`fetchFundAccountingResult` sem data). O "resultado econômico" vem
   das Demonstrações gerenciais, sobre a cota **sem ajuste** de eventos (pacote
   performance).
7. **O modelo FII não tem fonte automática de receita:** a DRE da apuração do
   DAMA tem só a taxa de administração (−R$ 49.117,80), enquanto o resultado
   econômico do mês foi −R$ 1.596.936,22. A DRE "fechada" não explica o
   resultado.
8. **Botão e permissão não batem.** Estrutura, liquidez, carteira e
   demonstrações mostram o botão por `can(papel, "import_portfolio")`,
   mas a action pede `edit_fund_info` ou `manage_statements`.
9. **Contas sem trava de fundo:** `saveFundBankAccount` (edição) e
   `deleteFundBankAccount` agem pelo `id` sem conferir que a conta é do fundo
   informado, e desmarcar a principal e gravar a nova não estão numa transação
   (§6).
10. **O apelido de provisão é por código**, e o código muda de sentido entre
    administradores (o 999 do BTG é a cota do FII HIGH MZ a liquidar; pacote
    livro-piloto-dama).
11. **Valor de teste na ficha:** Xeque-Mate "listado, TEST11".
12. **A aba de FIDC nunca foi montada.** O código existe e compila, mas não há
    tela, dado nem teste do fluxo. O covenant sem relatório passa como "ok"
    (pacote controle).
13. **A correção de preço sem data** muda o valor exibido em todas as datas, e a
    conciliação vira "desatualizada" (pacote atividades).

## 7. O que NÃO trazer

| Não trazer                                                                                                           | Por que existia                            | Trazer no lugar                                                                                                                                                          |
| -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| A classe padrão "maior PL"                                                                                           | Atalho                                     | A classe que carrega a carteira (ou o fundo inteiro), escolhida por regra declarada; classe encerrada fora da barra                                                      |
| O tipo da classe deduzido do nome                                                                                    | Não havia cadastro de classe               | Tipo de classe no cadastro de Fundos e Classes, obrigatório quando há mais de uma classe                                                                                 |
| A correção de preço por fundo × ativo **sem data**, e a "sincronização"                                              | Remendo para quando o arquivo vinha errado | Preço manual datado, com aprovação (pacote atividades)                                                                                                                   |
| Duas contas de taxa do mês                                                                                           | Cada tela fez a sua                        | Uma, no motor de taxas, lendo a taxa vigente da **classe**                                                                                                               |
| A sugestão "marcação × custo" da posição atual em qualquer mês                                                       | —                                          | Sugestão calculada na data da competência, a partir do livro                                                                                                             |
| A demonstração oficial montada de sugestões das carteiras                                                            | Não havia contabilidade                    | A demonstração oficial é a do **administrador** (documento recebido); a gerencial sai do livro. A "apuração" digitada é dado manual a migrar como está, marcada como tal |
| A aba de FIDC com estratificação digitada                                                                            | Protótipo                                  | Estratificação vinda do relatório do administrador ou da servicer; covenant como regra do enquadramento (pacote controle)                                                |
| Os campos de texto livre da ficha (benchmark, público-alvo, tributação, auditor, escriturador, distribuidor, rating) | Formulário genérico                        | Benchmark com vigência (pacote performance); prestadores como **papéis de Pessoas** (com CNPJ); público-alvo, tributação e classe ANBIMA como listas fechadas            |
| `can(papel, …)` na tela com outra capacidade na action                                                               | —                                          | A tela pergunta a mesma capacidade que a action exige                                                                                                                    |
| As contas sem conferência do fundo                                                                                   | —                                          | Conta como dado de Pessoas (titular = classe), com a trava de que o fundo é o dono                                                                                       |

**É regra e deve vir:**

- a classe como unidade da página;
- a subordinação, a razão sênior e a sobrecolateralização (com o tipo
  cadastrado);
- a ficha da classe sobre a do fundo;
- uma conta principal;
- a provisão "nova";
- antes e depois em toda correção;
- "exportar dado, não texto";
- a PDD estimada e a média sobre o crédito;
- a exposição bruta sem caixa e sem aluguel;
- as faixas de vencimento e o prazo médio só dos não vencidos;
- a taxa média por família, **com** o filtro de plausibilidade;
- a demonstração com subtotal por seção, balanço conferido e consolidação em
  que o balanço é o do último mês;
- a apuração fechada que não se edita.

---

## Respostas às perguntas específicas

**Ficha do fundo.** Os campos existem em `fund_infos` e são **digitados** na aba
Cadastro; nada vem de fonte externa. **Nenhum foi preenchido:** taxa de
performance, taxa máxima, taxa de saída, classe ANBIMA, público-alvo,
tributação, agência de rating. Formatos:

- **Taxa de performance:** um percentual, mais o "benchmark" em texto e a "marca
  d'água" (booleano). Não há periodicidade nem método.
- **Conta:** rótulo e tipo (bancária, liquidação, margem, custódia, exterior,
  outra), banco, COMPE, agência, conta e dígito, tipo de conta, moeda,
  identificador livre (IBAN, SWIFT, ISPB, conta B3), principal, notas. A
  "finalidade" é o rótulo.
- **Uma conta cadastrada:** DAMA "CETIP", de liquidação, só com o número.

**Panorama.** Além dos dois gráficos e da ficha, há o cartão de **retorno
acumulado** da série inteira (cota ajustada) e o cartão de **estrutura de
classes e subordinação**. **Não havia** retorno do mês, do ano ou de 12 meses
(ficam na lista de fundos e em Performance), "o que mudou desde ontem",
composição resumida nem próximos eventos. O único alerta é o de conciliação.

**Carteira.**

- **Totais:** os seis cartões e a composição do PL.
- **Comparação:** com o dia anterior que existe (D-1), com filtro "só
  mudanças".
- **Agrupamento:** a tabela de ativos não agrupa; os agrupamentos (por emissor,
  indexador, segmento, vencimento) estão em Análise.
- **Não existem:** comparação entre XML e memória e look-through.

**Análise e Resultados.**

| Tela                                                                           | Existe? | Pacote             |
| ------------------------------------------------------------------------------ | ------- | ------------------ |
| Composição (crédito, PDD, emissores, indexador, segmento, blocos, derivativos) | Sim     | este               |
| Vencimentos (prazo, taxa média, faixas, próximos, provisões datadas)           | Sim     | este               |
| Concentração                                                                   | Sim     | Composição e risco |
| Demonstrações contábeis oficiais                                               | Sim     | este               |
| Demonstrações gerenciais automáticas                                           | Sim     | performance        |
| Resultado de marcação × custo                                                  | Sim     | este               |
| Previsão de taxas                                                              | Sim     | este               |
| Atribuição de um dia                                                           | Sim     | performance        |

**Dado manual:** os valores editados da apuração contábil, o custo de aquisição
e a ficha.

**Governança.** Tudo no pacote atividades: destaques do regulamento por seção,
com versão; comunicados e documentos na mesma tabela, com arquivo no banco
(data URL) e vigência de contrato; agenda com recorrência e evidência; sem
cadastro de assembleia. **Quem lança:** `manage_fund_governance` e
`manage_events`. **Há versão** só para o regulamento (o documento de origem do
destaque).

**Passivo e cotistas dentro do fundo.** Além do pacote cotistas, a página mostra:

- os **resgates programados** (pacote controle), na Análise;
- a concentração e a cobertura dos cotistas, no Cadastro.

Não mostra as movimentações por cotista dentro do fundo (só no detalhe do
cotista).

**FIDC.** A aba existe em código e **não está montada**. Mostraria:

- subordinação, inadimplência e PDD sobre a carteira, a carteira de direitos
  creditórios e os vencidos;
- o aging (a vencer, 1–30, 31–60, 61–90, 91–180, 180+);
- a evolução de subordinação e inadimplência;
- os covenants com o resultado;
- a watchlist (cedente, sacado, ativo, com severidade);
- o diálogo de "Nova estratificação".

Os dados vêm de `fidc_reports`, **digitado à mão** (0 linhas). Fórmulas no
pacote controle (`computeFidcMetrics`).

**Por tipo de fundo.**

- **FII:** muda só a nota da Composição, os temas do regulamento e da agenda, e
  o modelo de demonstração. **Não há** imóveis, rendimentos nem vacância na
  página. Os rendimentos entram em Performance › Amortizações e rendimentos;
  imóveis e vacância moram no módulo de imóveis.
- **Fundo com várias classes:** é tudo por classe, com o cartão de estrutura
  como a única visão do fundo inteiro (subordinação). Não há consolidado do
  fundo nas outras abas.

**Exportações.** Fora dos pacotes oportunidades e controle, a página gera **a
carteira do dia em Excel** (este pacote) e o **extrato em CSV** (pacote
reconciliacao).

---

## Decisões pendentes (suas)

1. **O tipo das classes do FII HIGH:** corrigir no sistema anterior (SUB →
   subordinada, MZ → mezanino), ou só na carga nova?
2. **A classe padrão da página:** a que carrega a carteira, a de maior PL, ou o
   fundo inteiro?
3. **A demonstração oficial:** migrar as apurações digitadas (1 fechada, 3
   rascunhos) ou passar a usar a do administrador?
4. **A ficha:** quem preenche a performance (com benchmark, periodicidade e
   método), a classe ANBIMA, o público-alvo e a tributação, a partir do
   regulamento?
5. **A aba de FIDC:** construir a estratificação a partir de qual fonte
   (relatório do administrador, da servicer, CVM)?

---

## Decisões do usuário (17/11/2026)

Respostas às "Decisões pendentes" acima, tomadas na plataforma nova:

1. **Tipo das classes do FII HIGH:** já resolvido na carga do cadastro (pacote
   cadastro-mestre, decisão 2): BR0E33CTF018 é a subordinada e BR0E33CTF067 a
   Mezanino I. O cadastro antigo não é lido.
2. **Classe padrão da página:** a que **carrega a carteira**, ou seja, a classe viva
   com a carteira mais recente. A classe encerrada sai da barra. "Maior PL" não vem.
3. **Demonstração oficial:** é o **documento do administrador**, guardado como
   documento do fundo. A gerencial sai do livro. As 4 apurações digitadas (1
   fechada, DAMA 05/2026, e 3 rascunhos) entram como **dado manual**, só para
   consulta, com proveniência ("sistema anterior").
4. **Ficha:** os campos que faltam são criados agora, bem modelados:
   - taxa de performance com benchmark, periodicidade e método;
   - classe ANBIMA, público-alvo e tributação como listas fechadas;
   - taxa máxima, taxa de saída e agência de rating;
   - ficha da classe sobre a do fundo, campo a campo;
   - contas com uma principal só, numa transação.

   A migration é perguntada antes de ser aplicada.

5. **Aba de FIDC:** **adiada** até haver fonte (relatório do administrador ou da
   servicer, pela ingestão). O covenant fica como regra do enquadramento (pacote
   controle).

## Divergências

Preenchido à medida que a construção avança.

### Demonstrações, de 11/12/2026: Resultados › Demonstrações

O usuário pediu de volta a gestão das demonstrações do fundo (DRE, fluxo de caixa e balanço), que a decisão de 17/11/2026 tinha deixado só para consulta. A decisão vale agora assim:

1. **Documento oficial segue sendo o do administrador.** A apuração da gestora é gerencial: cada linha leva o selo manual ou estimado, e nunca "oficial".
2. **Apuração por competência** (`AAAA-MM`), uma por classe, com iniciar, editar, recalcular sugestões, salvar, fechar e reabrir. Só o mês **fechado** entra na consolidação, e o fechado não se edita nem se recalcula (regra 16).
3. **Sugestões a partir do livro, na data da competência** (defeito 6: nunca a carteira de hoje). Vêm da última carteira publicada do mês, da anterior e dos fluxos de capital: PL, ativos, a receber, a pagar, disponibilidades, captação líquida e resultado econômico (variação do PL menos a captação). As **taxas e o resultado de marcação contra custo ficam digitados**, porque o livro ainda não os separa.
4. **Modelos versionados, no lugar de edição e exclusão no lugar.** Editar abre uma versão nova e as apurações já feitas guardam as próprias linhas. Encerrar fecha a vigência. Os três modelos-base (crédito privado, multimercado e FII) são do sistema: copia-se e edita-se a cópia.
5. **Nada se apaga:** a apuração tem história (iniciada, editada, recalculada, fechada, reaberta, com autor e motivo).
6. **Permissão nova `gerir_demonstracoes`** (Administrador, Operações, Controller e Diretor de gestão), no lugar do `manage_statements` do sistema anterior. A matriz é proposta e **a confirmar**.
7. **Migration `20261211194247_statements`**, aprovada pelo usuário e aplicada no banco local.
8. **Ainda não importado:** as quatro apurações digitadas do sistema anterior (DAMA 05/2026 fechada e três rascunhos). Entram depois, com origem `sistema_anterior`, a partir de `exportacao/dados-manuais.json`. Aceitação do DAMA 05/2026: ativos R$ 41.277.977,36 + a receber R$ 13.789,57 − a pagar R$ 102.378,60 = PL R$ 41.189.388,33.

### Fatia 1, de 17/11/2026: classe da página e estrutura

1. **Classe padrão:** é a viva que carrega a carteira (`carrierClassId`), e não a de maior PL. A ordem de escolha:
   - a que tem linhas de ativo;
   - depois a carteira mais recente;
   - depois a que tem mais linhas;
   - por último, o maior PL.

   **Classe encerrada fora da barra.** No FII HIGH, a página abre na Subordinada (antes, na Senior V).

2. **Tipo da classe:** só do cadastro, sem dedução pelo nome e sem o selo "inferido". Editar o tipo, a senioridade e o apelido no cartão não vem: o tipo muda em Cadastro › Fundos e classes. A senioridade é fixa pelo tipo (sênior e única 1, mezanino 2, subordinada 3).
3. **Estrutura no backend:** é calculada lá (`classStructure`), e não na action.
   - **Três métricas novas no catálogo:** `indice_de_subordinacao`, `razao_senior` e `sobrecolateralizacao`.
   - **Aviso de datas:** quando as classes estão em carteiras de datas diferentes, a tela avisa.
   - **Aceitação:** FII HIGH com 50,14% de subordinação, 49,86% de razão sênior e 2,0056× de sobrecolateralização, travado em teste.
4. **Retorno acumulado:** vem da cota ajustada (`periodReturn` sobre `adjustQuota`) e aparece no cartão da cota. Na Subordinada do FII HIGH, +527,7%, como no pacote performance.

### Fatia 2, de 17/11/2026: ficha completa e contas

1. **Campos novos, aprovados pelo usuário (migration `20261117192536_fund_sheet_and_accounts`):**
   - **Taxa de performance:** % sobre o que exceder a régua. A régua tem a mesma forma do benchmark: índice, % do índice ou índice + spread. Também guarda a periodicidade, o método (ativo, passivo ou ajuste) e a linha d'água. O sistema anterior tinha só um percentual e um benchmark em texto. A regra de validação (`checkPerformance`) tem teste.
   - **Listas fechadas:** classe ANBIMA, público-alvo e tributação, no lugar de texto livre.
   - **Agência de rating:** com CNPJ, como os outros prestadores.
   - **Outros:** taxa máxima de administração, taxa de saída, mínimos, data de início e observações.
2. **Ficha da classe:** os mesmos campos, mais os prazos. Vazio vale o do fundo (`effectiveSheet`). A taxa de performance e os prazos valem em bloco: uma régua sem a taxa da classe não faz sentido sozinha. O backend devolve a `ficha_efetiva` de cada classe, com a origem de cada campo, e a página do fundo só lê.
3. **Contas:** viraram tabela com vigência (`fund_accounts` + `fund_account_versions`), e encerrar fecha a vigência em vez de apagar.
   - **Rota:** leva o fundo e a conta, e a conta de outro fundo dá 404 (armadilha 9).
   - **Principal:** marcar a principal tira a marca da anterior na mesma transação (regra 6).
   - **Validação:** a conta bancária pede banco, agência e número; a do exterior pede o identificador.
   - **Ainda não implementado:** o pacote sugeria a conta como dado de Pessoas, com a classe como titular. Ela ficou no Cadastro do fundo, com a classe titular opcional.
4. **Não importado:**
   - **Conta CETIP do DAMA:** a única conta do sistema anterior veio com o número mascarado ("****5-9") e precisa ser cadastrada à mão.
   - **Fichas antigas:** os campos preenchidos (taxas, listagem, condomínio, gestora) já tinham entrado na carga do cadastro-mestre. A ficha das classes trazia só o tipo, invertido, e foi descartada (decisão 1).
   - **Xeque-Mate "TEST11":** é valor de teste (armadilha 11); o tratamento é o da carga do cadastro-mestre.

### Fatia 3, de 17/11/2026: Análise › Composição e Vencimentos

1. **Motor:** `fundAnalysis` 1.0.0, puro e com teste. Os casos de `pagina-fundo-caracterizacao` foram portados como teste. O cálculo roda na leitura (como os Big Numbers) e não grava execução. Quatro métricas novas no catálogo:
   - `pdd_estimada`;
   - `exposicao_bruta`;
   - `prazo_medio_ponderado`;
   - `taxa_media_por_familia`.
2. **Números conferidos na base:**
   - **FIDC HIGH (25/09/2026):**
     - PDD de R$ 516.195,44, com 2,52% do crédito e 30,28% do crédito provisionado;
     - crédito de 300,36% do PL;
     - prazo médio de 1.640 dias;
     - faixas de 2,52%, 0,97%, 15,83%, 46,30% e 34,38%;
     - IGP-M + 1,15%.
   - **Xeque-Mate (28/09/2026):**
     - exposição bruta de 148,46%;
     - aluguel de 27,55%;
     - Selic + 1,87%.
   - **Real Estate Related FIDC:** crédito de 86,59%, sem PDD no arquivo.
   - **DAMA:** maior emissor com 36,54%.
3. **Taxa implausível fora da média (decisão; armadilha 3):** a régua passou do pré-trade para `shared/domain/plausibleRate`. Cupom acima de 60% a.a., ou % do índice acima de 400%, fica fora da média e aparece listado.
   - **FIDC HIGH:** a linha 24G02236654 (cupom 80,86) sai da média, e a manchete passa de "IPCA + 7,09%" para **"IPCA + 6,21%"**.
   - **HGI ATIV:** a carteira de 03/07/2026 (memória) não traz cupom no arquivo e fica sem taxa média. Antes mostrava "146,44%".
4. **Segmento e emissor:** seguem o cadastro quando o ativo tem instrumento, e o arquivo quando não tem. É a mesma regra do Enquadramento.
   - **Emissores:** o DAMA passa de 2 para 5 emissores, e o Real Estate Related FIDC de 0 para 3. O maior emissor do DAMA continua com 36,54%.
   - **Segmentos do Xeque-Mate:** a renda variável fica com 74,20% e os fundos com 52,56%. O pacote dava 119,02% de renda variável, porque as cotas negociadas em bolsa estavam no segmento de ações.
5. **Aviso quando falta dado:** sem % de provisão, sem emissor ou sem vencimento no arquivo, a tela explica a falta em vez de mostrar zero (armadilha 4).
   - **Classe sem linhas de ativo:** a tela diz que outra classe carrega a carteira. É o caso da Senior V do FII HIGH.
6. **Navegação:** a sub-aba Vencimentos entrou na entidade fundo, em `navegacao.json`, entre Composição e Look-through. O Look-through continua sem conteúdo e não aparece.

### Fatia 4, de 17/11/2026: carteira do dia e exportação

1. **Carteira do dia:** a rota `GET /investment/funds/:id/positions/:carteiraId` traz os totais, a identidade do PL (`plIdentity`), as linhas e as provisões com `nova` (`markNewProvisions`, regra 8). A carteira só se abre pelo fundo dono.
   - **Identidade do PL:** a diferença não é corrigida na tela; é o que a Reconciliação investiga.
   - **FIDC HIGH (25/09/2026):** ativos R$ 24.383.139,64 + a receber R$ 386.764,33 − a pagar R$ 17.936.958,32 = PL R$ 6.832.945,65. Fecha.
2. **Exportação para Excel (regra 11):** com `exceljs` (MIT), no lugar do `xlsx` do sistema anterior. A versão do `xlsx` no npm está parada e tem alertas de segurança.
   - **Carregamento:** a biblioteca só carrega quando a pessoa exporta.
   - **Testes:** os 14 testes de `export-xlsx.test` foram portados (8 casos) para `shared/lib/exportXlsx`. As abas são Ativos e Provisões, com o contexto em cima.
3. **Não trazido (decisão do usuário):**
   - **Apelido de provisão:** 0 cadastrados no sistema anterior, e o código muda de sentido entre administradores (armadilha 10). Fica para quando houver uso, por administrador.
   - **Também ficaram de fora desta fatia:**
     - "Validar carteira";
     - "Remover posição" (corrigir não apaga; regra 5);
     - a correção de preço sem data ("Não trazer");
     - a comparação D-1 (a Reconciliação já tem).
4. **Limpeza:** a aba Carteira deixou de usar `/investment/ingestion/positions/:id` para as linhas, e o serviço do frontend que lia essa rota saiu.

### Análise › Composição que segue a carteira, de 10/12/2026

Pedido do usuário: a leitura do sistema anterior era a mesma para todo fundo e, no DAMA (só cotas de outros FIIs), mostrava quase só indicadores de crédito. Mudanças (motor `fundAnalysis` 1.1.0, `computeInsights`):

1. **Saíram da tela** a linha "Carteira de dd/mm · fonte · linhas · PL · motor" e a frase por tipo de fundo ("FIDC: o foco é a PDD e a concentração por emissor"), que o perfil dinâmico substitui.
2. **O perfil vem da carteira, não do tipo ANBIMA do fundo.** O segmento que passa de metade dos ativos (crédito, fundos, imóveis, renda variável ou liquidez; senão, mista) escolhe os quatro números que abrem a página e a seção que vem primeiro. O tipo ANBIMA (`perfil`) continua na API, mas a tela não o usa.
3. **Maiores devedores** (novo): o devedor final de cada ativo de crédito, lido da ficha do instrumento no Cadastro (`devedor`, `devedor_cnpj`); na falta, o devedor da última data-base do contrato de crédito. É agrupado pelo CNPJ (sem CNPJ, pelo nome sem acento nem caixa). O ativo sem devedor fica fora da lista e é contado à parte, com o valor, e a tela diz onde preencher. **Hoje nenhum ativo das carteiras locais tem devedor preenchido**, então a lista aparece vazia com esse aviso.
4. **Relatório de PDD:** o emissor passou a coluna própria.
5. **Indicadores novos, para qualquer carteira:** concentração por ativo (top 1, 5 e 10, HHI e número efetivo de ativos), liquidez imediata (caixa, títulos públicos e o que se vende em bolsa) com a cobertura do a pagar e o por tipo de ativo (categoria do cadastro).
6. **Indicadores por perfil:** fundos investidos (listadas e não listadas; gestor e segmento só com a ficha preenchida, com a contagem do que falta), rating do crédito (só quando há nota na ficha) e imóveis por empreendimento (unidades, área e cidades do cadastro).
7. **Cota com ISIN de preenchimento** (`BR0000000000`, regra de dado 2) é nomeada pelo fundo investido (o emissor do cadastro), e não pelo ISIN.
8. **Métricas novas no catálogo:** `perfil_da_carteira`, `concentracao_por_ativo`, `liquidez_imediata` e `maiores_devedores`.

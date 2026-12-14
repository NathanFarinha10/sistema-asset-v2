# Domínio `investment` — Operação (quinto domínio, ADR 0006)

> O que temos, como está e o que fazemos com isso?

Módulos previstos (ADR 0006). Cada um nasce pelo protocolo de migração (`docs/migracao/protocolo.md`) quando tiver equivalente no sistema anterior, em `src/modules/investment/<módulo>/`, com `routes.ts` registrado em `src/api/app.ts`.

| Módulo        | O que guarda ou faz                                   | Tela                                                 |
| ------------- | ----------------------------------------------------- | ---------------------------------------------------- |
| `positions`   | Posição e valor (motor) e modelo de leitura           | Carteiras; abas Carteira                             |
| `funds`       | Fundos e classes como entidade de operação            | Operação › Fundos                                    |
| `assets`      | Ativos detidos pelos fundos                           | Operação › Ativos                                    |
| `underlyings` | Lastros: CCI, CCB, imóvel, unidade                    | Operação › Lastros                                   |
| `portfolios`  | Teses e books                                         | Operação › Portfólios                                |
| `trading`     | Esteira, boletas, pré trading, comitê e pareceres     | Operação › Trading                                   |
| `control`     | Risco, enquadramento, liquidez, performance (motores) | Operação › Controle                                  |
| `ingestion`   | Pipeline de arquivos com bruto imutável (ADR 0007)    | Backoffice › Ingestão                                |
| `movements`   | Boletas e movimentações realizadas (ADR 0003, adendo) | Trading › Boletas; Fundos › Carteira › Movimentações |
| `events`      | Eventos registrados e aprovados                       | Backoffice › Eventos                                 |
| `prices`      | Hierarquia de preços                                  | Backoffice › Preços                                  |
| `liabilities` | Passivo: aplicações e resgates                        | Backoffice › Passivo                                 |
| `closing`     | Fechamento do dia (e Dashboard › Dia da operação)     | Backoffice › Fechamento do dia                       |

Os motores de cálculo são funções puras, com metodologia versionada e execução gravada (ADR 0008). Especialidade (CCI, incorporação, derivativo) estende estes módulos, nunca cria um núcleo paralelo.

## Estado

- `assets`: modelo de leitura da tela Operação › Ativos (`/investment/assets`), só leitura.
  Para cada instrumento, soma a última carteira de cada classe até a data
  (`utils/holdings.ts`):
  - a soma usa só a exposição própria; a participação intra-fundo aparece entre os
    detentores, mas fica fora do total;
  - a tela diz de quando são a carteira mais antiga e a mais nova somadas;
  - as linhas ainda sem instrumento no cadastro são contadas à parte.

  Filtra por nome. A página do ativo tem Panorama, Carteira › Detido por e
  Cadastro.

- `funds`: modelo de leitura da tela Operação › Fundos (`/investment/funds`), só leitura e sem
  importar outros módulos. Para cada fundo e classe, mostra:
  - a última carteira até a data (XML do administrador ou memória da reconstrução);
  - há quantos dias ela chegou;
  - a última carteira do administrador;
  - (o livro e a cota gerencial saíram em 14/12/2026).

  Além da leitura, `funds` tem uma escrita: o **preço médio informado pelo analista**
  (`position_cost_anchors`, 15/12/2026): `GET /:id/positions/:carteiraId/cost-anchors` lista o custo
  por ativo e os lançamentos, `POST /:id/cost-anchors` informa e `POST /:id/cost-anchors/:anchorId/annul`
  anula, com motivo (`informar_preco_medio`). O motor `positionCost` o usa como ponto de partida do
  custo médio (ADR 0008, adendo de 15/12/2026).

  `funds` também gera o **Relatório Gerencial da classe em PDF** (`GET /:id/reports/management`,
  ADR 0014): o `fundReportService` junta os resultados que os serviços do fundo já calculam e o
  `utils/fundReport.ts` os desenha com o kit `@shared/pdf`. Não calcula nada e não guarda o arquivo.

  O PL do fundo só soma as classes quando todas estão no mesmo dia (`utils/fundSummary.ts`).
  A página do fundo tem Panorama, Carteira e Cadastro; as outras abas entram quando tiverem
  conteúdo.

- `ingestion`: o pipeline do XML ANBIMA 4.01 existe, com API (`/investment/ingestion`) e a tela Operação › Backoffice › Ingestão
  (pacote `docs/migracao/pacotes/ingestao-xml-anbima.md`). Ele:
  - guarda o bruto pelo hash;
  - lê com o leitor versionado (`utils/anbima/`);
  - faz as cinco conferências;
  - casa fundo, classe e linhas com o cadastro;
  - grava a carteira do administrador (ABOR), bitemporal por classe e dia.

  A **Nova Carteira** (`/daily/*`, adendo de 13/12/2026 do ADR 0007) lê a data do XML (`xml/read`),
  guarda a revisão (`xml`, com `modo=manual` para a carteira manual), publica direto pelo
  analista (`reviews/:id/publish`, sem aprovação de terceiro; só a anulação da publicada passa por
  aprovação) e aceita o lote histórico (`historical`, um XML por chamada, vale o XML). O motor
  `utils/consolidationStatement.ts` monta o demonstrativo (balanço, ponte do PL, posições).

  Sem livro nem carteira paralela (adendo de 14/12/2026 ao ADR 0003): o consolidado compara o XML
  só com a carteira publicada anterior. O motor puro `utils/movementSuggestions.ts` (v1.0.0) lê a
  diferença de quantidade como **Sugestão de Leitura de Movimentação Realizada** e cruza as
  boletas registradas do período (`matchBoletas`); `utils/movementDecisions.ts` valida a decisão
  do analista para cada sugestão (`movimentacao` ou `ajuste`, `MOVIMENTACAO_SEM_DECISAO` se faltar)
  e a publicação grava as movimentações (`fund_movements`) e cumpre ou registra as boletas na mesma
  transação da carteira. Anular a carteira publicada anula as movimentações dela
  (`shared/database/fundMovements.ts`).

  Para carregar XMLs no banco local:

  ```bash
  npm run investment:ingest-xml -- <arquivo.xml | pasta>
  ```

  O bruto vai para `RAW_FILES_DIR` (`.raw-files/`, fora do git) ou para o Azure
  (`RAW_FILES_STORAGE=azure`). Os achados ficam na execução e na carteira; gravá-los na
  fila de pendências espera o pacote das filas.

- `ingestion` também lê a exportação do sistema anterior (`sistema-asset.carteiras` v1) como
  reconstrução (pacote `docs/migracao/pacotes/carteiras-reconstrucao.md`): cada fonte (XML,
  memória de cálculo) é uma série, e a carteira reconstruída entra sabida desde quando o
  sistema anterior a importou.

  ````bash
  npm run investment:check-legacy-export -- <exportacao>   # confere, sem gravar
  npm run investment:plan-reconstruction -- <exportacao>   # ensaio contra o cadastro
  npm run investment:load-reconstruction -- <exportacao>   # grava
  ```n
  ````

- `movements`: boletas e movimentações realizadas (`/investment/movements`; ADR 0003, adendo de
  14/12/2026). O livro de transações, a carteira paralela, a cota gerencial e a Reconciliação
  saíram do sistema.
  - `POST /boletas` registra uma boleta de compra ou venda de ativo do cadastro, com documento
    (`lancar_boleta`); ela não move carteira nem caixa. `POST /boletas/:id/cancel` a cancela, com
    motivo. Aplicação e resgate de cotistas seguem pelos fluxos de `capital-flows`;
  - `GET /` lista as movimentações realizadas por fundo, classe, ativo, período e sentido;
  - `POST /:id/annul` anula a movimentação, com motivo (`reconciliar`): ela fica no histórico, e a
    boleta que cumpriu volta a ficar `registrada`;
  - a movimentação nasce da decisão do analista na Nova Carteira (módulo `ingestion`), nunca
    sozinha.

- `trading`: a esteira de operações e o comitê (pacote `docs/migracao/pacotes/esteira-e-comite.md`;
  ADR 0012, fase 3), com API em `/investment/trading` e as telas Operação › Trading › Esteira,
  a página da operação e Operação › Trading › Comitê.
  - **Motores puros** (`utils/`): `pipeline.ts` (etapas exigidas, peso no PL, situação, ordem,
    segregação, status, fila), `committee.ts` (ESG, quórum, item da ata × operação),
    `pretrade.ts` (projeção, enquadramento pelos modelos CVM/ANBIMA, impacto congelado; versão
    `1.0.0`) e `basePortfolio.ts` (carteira do administrador → pré-trade).
  - **Na solicitação** ficam congelados a data-base (carteira mais recente da classe), o PL e a
    peso no PL (só informação; não há alçada desde 15/12/2026). O pré-trade roda no servidor sobre
    essa carteira.
  - **Aprovação pelo comitê** (decidida por quem solicita) só com o item de uma ata fechada que
    nomeia a operação; o item é consumido.
  - **Parecer do gestor** (`manager-opinions`): documento livre pedido a partir de uma boleta, de
    uma operação ou avulso, escrito e assinado só pelo gestor; assinado, não muda.
  - **Conferência** liga as boletas registradas à operação; a boleta anterior à aprovação vira
    ressalva.
  - **A fila** de cada etapa é gravada na mesma transação (`shared/database/workQueue.ts`), em
    dias úteis.
  - **Ata do sistema anterior** (histórico, não aprova operação nova):

    ```bash
    npm run trading:load-legacy-minutes -- ../docs/migracao/pacotes/esteira-e-comite/exportacao/atas.json
    ```

  Ainda não feito: liquidez D+30, ilíquidos e resgate no pré-trade (pacote de risco), regras do
  regulamento (pacote de enquadramento), o PDF da ata e o rateio entre fundos (ordem-mãe, nota de corretagem: fora do escopo até haver regra a migrar).

- **Dashboard Geral, fase A** (pacote `docs/migracao/pacotes/dashboard-geral.md`). Cada número
  mora no módulo que o calcula e está no catálogo de métricas (`shared/domain/metrics.ts`):
  - `funds`, `GET /investment/funds/house`: os Big Numbers. Os motores ficam em
    `utils/bigNumbers.ts`, versão `1.0.0`:
    - AUM bruto e variações;
    - gestora pelo CNPJ;
    - tipo e administrador;
    - receita de gestão estimada;
    - eventos de cota.
      A captação do dashboard **não é calculada aqui**: é a registrada nos fundos (capital-flows,
      abaixo). A estimativa por variação de cotas saiu em 26/11/2026, porque captação não se deduz
      do crescimento do PL.
  - `capital-flows`, `/investment/capital-flows` (pedido do usuário de 26/11/2026): a **captação
    registrada** de cada fundo, na aba Carteira › Movimentações. Tabela `fund_capital_flows`, só de
    acréscimo (o erro se anula, com motivo). O condomínio do Cadastro decide o que se lança: o
    fundo **fechado** capta só em nova oferta (aporte, com a oferta identificada; não há resgate);
    o **aberto**, em aplicação e resgate; sem condomínio, nada se lança. As regras e a série mensal
    são funções puras em `shared/domain/capitalFlows.ts`, que o dashboard também lê. Lançar e
    anular pedem `gerir_passivo`. Fundo sem lançamento é "sem registro", e não captação zero. O
    script `registration:classify-condominium` sugere o condomínio pelo perfil (FII, FIAGRO, FIDC e
    FIP, fechado; multimercado, aberto) onde o Cadastro está vazio.
  - `assets`, `GET /investment/assets/asset-classes`: a exposição própria por classe de ativo
    (catálogo: `exposicao_por_classe_ativo`).
  - `closing`, `GET /investment/closing/day`: o fechamento por classe já vista
    (`utils/closing.ts`) e as liquidações das boletas na data.

- `events`: Operação › Backoffice › Eventos, fase A, eventos de cota (`/investment/events`;
  pacote `docs/migracao/pacotes/carteiras-reconstrucao.md`, regras 16 e 17). O motor é
  `utils/quotaEvents.ts`, versão `1.0.0`:
  - amortização, rendimento distribuído e grupamento são registrados e aprovados
    (`evento_de_cota`, `edicao_de_evento_de_cota`, `anulacao_de_evento_de_cota`); a edição anula
    o evento atual e põe o novo no lugar, e excluir é anular: nada se apaga. A API ainda devolve
    os candidatos da série, mas a tela não os mostra mais;
  - a cota ajustada leva o passado para a escala de hoje; o retorno ajustado é o da série
    inteira da classe;
  - os 87 eventos do sistema anterior entram por `npm run events:load-legacy`, marcados como
    "sem segundo olho";
  - o evento aprovado só ajusta a cota e o retorno: não há livro onde lançá-lo (14/12/2026);
  - os eventos de ativos (fase B) vivem no mesmo módulo, em `assetEventService`.

- `performance`: Operação › Controle › Performance (`/investment/performance`; pacote
  `docs/migracao/pacotes/performance.md`). O motor é `utils/performance.ts`, versão `1.0.0`:
  - o retorno é o da cota ajustada por eventos, numa janela com uma regra só: a cota inicial
    é a última em ou antes do fim do período anterior;
  - estatísticas da série (anualizado por dias úteis do calendário, volatilidade, drawdown com
    as datas), rentabilidade mensal e lacunas;
  - o benchmark da classe é cadastrado com vigência (`class_benchmarks`): índice puro, % de
    uma taxa diária ou índice + spread. Sem cadastro, vale o CDI, marcado como provisório;
  - a comparação é só no trecho que a série do benchmark cobre, e a resposta diz o recorte;
  - a cota ajustada (`shared/domain/quotaEvents`), o retorno de índice
    (`shared/domain/marketIndex`) e a série de cota (`shared/database/classQuotaSeries`) foram
    promovidos a `shared/`, porque Eventos, Mercado e Performance usam os mesmos.

- `compliance`: Operação › Controle › Enquadramento (`/investment/compliance`; pacote
  `docs/migracao/pacotes/controle.md`). Um motor de regras só, o do pré-trade
  (`shared/domain/complianceRules`, versão `1.1.0`), no lugar dos três do sistema anterior:
  - `utils/positions.ts` leva a carteira do administrador às posições que as regras leem: o
    segmento e o emissor vêm do cadastro; a cota de fundo é emissor por classe investida; o
    emissor de CRI e CRA é a securitizadora, com a marca; os lotes do mesmo instrumento somam;
  - `utils/assessment.ts` avalia a base e diz quem compõe cada número e o que ficou fora da
    regra (ativo sem emissor, carteira maior que o PL da base). Com PL zero a regra não se
    aplica;
  - a base é a classe ou o fundo inteiro (`compliance_settings`), e as regras do fundo têm
    vigência, fonte e cláusula (`compliance_rules`); a cadastrada substitui o modelo do mesmo
    tipo e alvo;
  - a execução é gravada (`compliance_runs`); a regra fora do limite vira rompimento com
    "desde quando", histórico e pendência na fila de risco e compliance; a exceção pede
    aprovação (`excecao_de_enquadramento`) e tem validade;
  - os segmentos (`shared/domain/segments`) e o motor de regras foram promovidos a `shared/`,
    porque a esteira e o enquadramento usam os mesmos;
  - ainda não feito: look-through, devedor do CRI, covenants do FIDC, Liquidez e Risco.

- `liquidity`: Operação › Controle › Liquidez (`/investment/liquidity`; pacote
  `docs/migracao/pacotes/controle.md`). O motor é `utils/liquidity.ts`, versão `1.0.0`:
  - uma escada só, a curva de desmonte por ativo: a natureza vem do cadastro e o prazo, da regra
    da natureza ou do perfil de liquidez do instrumento (giro diário e prazo de resgate, com
    vigência);
  - os degraus, o caixa de hoje (o D0 da curva) e a cobertura de resgate do fundo aberto, contra
    o maior entre o stress de 20% do PL e a fila prevista no prazo;
  - `utils/cashProjection.ts`: a projeção do caixa do passivo pela data de liquidação, com a
    política de caixa;
  - a execução é gravada por fundo; o fundo sem condomínio ou sem prazos abre pendência no
    backoffice;
  - a fila de resgates mora aqui até a página Backoffice › Passivo existir.

- `risk`: Operação › Controle › Risco (`/investment/risk`; pacote
  `docs/migracao/pacotes/controle.md`). O motor é `utils/risk.ts`, versão `1.0.0`:
  - as estatísticas da cota ajustada de cada classe numa janela de 252 dias úteis, sem os
    retornos que atravessam lacunas;
  - a concentração sobre as posições do Enquadramento (`shared/domain/portfolioPositions`), a
    exposição por segmento e por classe de ativo;
  - o stress por cenário cadastrado (`stress_scenarios`), por categoria e por classe de ativo, com o que
    ficou sem choque;
  - o resumo da última Liquidez é lido da execução dela; a execução do risco é gravada por
    fundo.

- **Avaliação automática dos controles:** `compliance`, `liquidity` e `risk` registram, no
  próprio `routes.ts`, um ouvinte do fim da execução da ingestão
  (`shared/events/controlTriggers`): os fundos que a execução publicou são reavaliados em segundo
  plano (`shared/events/background`, uma tarefa por vez). O `closing` mostra, por fundo, se cada
  controle está em dia com a carteira mais recente.

- `real-estate-equity`: os motores do Real Estate Equity (pacote
  `docs/migracao/pacotes/real-estate-equity.md`, etapa 2), só funções puras e sem rota ainda; a
  ingestão da planilha de fluxos e as telas vêm nas próximas etapas. Cada arquivo de `utils/`
  declara a sua versão (`1.0.0`):
  - `irr.ts`: **uma TIR só** (no lugar das cinco do sistema anterior), com varredura da faixa e
    bisseção; nula, nunca zero, onde não há TIR, e não se reporta acima de 1.000% a.a.;
  - `cashFlow.ts`: as fórmulas das rubricas da planilha (receita, gastos, antes e após o
    financiamento) e a projeção derivada delas;
  - `projection.ts`: a curva de caixa, o capital exigido (pior ponto), o payback que ficou, a
    consolidação do book (soma o fluxo mês a mês, nunca as métricas) e o capital ainda exigido;
  - `constructionCurve.ts`: a curva de obra (a linha de obra, não o custo cheio), os marcos, o
    consolidado do book e a linha do tempo com o financiamento;
  - `dcf.ts`: o valor presente do fluxo que falta e a sensibilidade;
  - `exposure.ts` e `portfolioMetrics.ts`: a exposição de caixa, as métricas do projeto, o
    MOIC, o DPI, o RVPI, a TIR agregada, a curva J e as safras;
  - `capitalControl.ts` e `waterfall.ts`: o controle de capital (modelado sobre o fluxo, não
    caixa) e a cascata de distribuição, europeia e de saldo corrigido;
  - nenhuma função lê o relógio: a data de referência é parâmetro. O motor de premissas e o de
    dívida do sistema anterior não vieram (ver "Divergências" do pacote);
  - 16 testes de aceitação conferem os números reais do pacote (Santuá, Uniq, Santuá 2, o Palme
    Book e o DCF) sobre `tests/fixtures/`.
  - **Ingestão (etapa 3):** seis tabelas `equity_*`, só de acréscimo e com "soubemos em" (lote de
    importação com o arquivo bruto pelo hash, fluxo por rubrica, aportes e distribuições
    modelados, marcações a 100% do projeto, medições e dados do projeto). `utils/legacyImport.ts`
    planeja a importação e aplica as regras de dado como validações; `services/equityImportService.ts`
    grava o lote numa transação, e reimportar os mesmos arquivos não faz nada. O dashboard
    (`utils/dashboard.ts`, `services/equityReadService.ts`) lê o que o sistema sabe. A carga e a
    conferência:

    ````bash
    npm run investment:load-legacy-equity-data -- <exportacao> [--aplicar]
    npm run investment:show-equity-dashboard -- 2026-11-24
    ```n
    ````

  - **Telas (etapa 4):** a leitura (`GET /investment/real-estate-equity/dashboard`, `/organogram`,
    `/projects` e `/projects/:id`) e os books (`/books`, `POST`, `PATCH` e `/books/:id/end`, que
    pedem `gerir_books_equity`). O book é um cenário de alocação sobre fluxos, bitemporal e só de
    acréscimo (`equity_books` e `equity_book_versions`); `utils/book.ts` soma os fluxos mês a mês. O
    dashboard mostra, ao lado do NAV do Equity, o que a carteira conta do topo da cadeia. O
    organograma desenha a cadeia do quadro societário do Cadastro (`shared/domain/ownership`,
    promovido para os dois módulos usarem). O Palme Book entra por:

    ```bash
    npm run investment:load-legacy-equity-books -- <exportacao> [--aplicar]
    ```

- `underlyings`: Operação › Monitoramento › CCIs (`/investment/underlyings`; pacote
  `docs/migracao/pacotes/gestao-de-ccis.md`, etapa 1). A CCI é um instrumento do cadastro (categoria
  `cci`); o que a servicer diz dela é **fato datado pela data-base**, nunca o
  último estado regravado, e só se acrescenta (ADR 0004). Seis tabelas `credit_*`: lote de
  importação (arquivo bruto pelo hash), veículo (com versões e o fundo da plataforma), fato da
  servicer, correção do analista com vigência e motivo (no lugar do `manual_keys`) e o marco da
  execução 9.514. Rating, provisão e indicadores não são gravados: nascem do motor de crédito
  (etapa 2, ADR 0008).
  - `utils/legacyCreditLoad.ts` planeja a carga (função pura) e aplica as regras de dado: o que não
    fecha vira pendência com dono (sem CETIP, sem garantia, parcelas pagas acima do total, etapa
    sem marco datado, veículo sem fundo, data-base defasada, campo preenchido que a carga ainda
    não leva). O documento do mutuário, que viajava no texto livre `obs`, entra no fato da CCI
    (`details.debtorDocument`) e a API só o devolve a quem tem `gerir_credito`;
  - `utils/execution.ts`: o fluxo da execução 9.514, portado com os testes do sistema anterior. Os
    prazos são metas do crédito, não prazos legais; sem marco datado, os dias na etapa são nulos;
  - `utils/effectiveFact.ts`: o valor que vale é o da servicer com a correção do analista por
    cima, num lugar só;
  - a leitura (`GET /investment/underlyings` e `/:id`) devolve os totais (contagem e soma, sem
    métrica derivada), o veículo, a etapa e os campos corrigidos. A carga e a conferência:

    ```bash
    npm run investment:load-legacy-ccis -- ../docs/migracao/pacotes/gestao-de-ccis/exportacao [--aplicar]
    ```

    O export real (`privado/ccis.json`, com nome de devedor) fica fora do git; os testes usam a
    fixture anonimizada de `tests/fixtures/`.

  - **Motor de crédito (etapa 2):** funções puras e versionadas (`1.0.0`), portadas com os testes do
    sistema anterior, mais duas tabelas, `credit_methodology_versions` e `credit_assessment_runs`:
    - `utils/creditRating.ts`: a nota composta (critério sem nota sai da conta e não vale zero), a
      cobertura, as bandas, os tetos e o rating do comitê, que não apaga o calculado. O rating
      fica **preliminar** quando a cobertura é menor que o mínimo da metodologia (padrão 80%);
    - `utils/creditProvision.ts`: a régua de 15 faixas, o arrasto por devedor e veículo, a régua
      por veículo (HIGH REALTY sem PDD) e a elegibilidade. A provisão **não olha a garantia**
      (versão 1.0; o comitê recalibra em versão nova);
    - `utils/creditIndicators.ts`: os indicadores da carteira, o simulador por faixa, a
      concentração e a data-base. As séries de acompanhamento não vêm (eram constantes no código);
    - `utils/creditMethodology.ts`: a metodologia é dado versionado. As curvas, os tetos e os
      cortes de elegibilidade, que o sistema anterior deixava no código, são parâmetros dela; o
      padrão de fábrica sai do arquivo do pacote (`defaultMethodology.json`), sem redigitar;
    - `utils/creditAssessment.ts` roda tudo sobre a carteira, e
      `services/creditAssessmentService.ts` grava a execução (entradas, versão e saída, com o hash
      que a identifica). Rodar de novo sobre o mesmo dado devolve a mais recente, se ela já é essa;
      se o dado voltou a um estado anterior, grava uma nova, porque a tela lê a última. A tela lê a
      execução e não refaz a conta;
    - `utils/portfolioMatch.ts` avisa quando a mesma exposição aparece na carteira do
      administrador e nos fatos da servicer. Aviso, não dedução;
    - a leitura traz a `avaliacao` de cada lastro (`/investment/underlyings`), a metodologia
      (`/methodology`) e as execuções (`/assessments`). Rodar o motor pede `gerir_credito`;
    - o formato da execução (1.1.0) guarda o LTV e a nota de cada pilar e critério, para a tela ler
      o resultado: a página do lastro (modules/investment/underlyings no frontend) e o simulador de
      PDD (`POST /simulation`, que calcula e não grava) usam isso.

    ```bash
    npm run investment:run-credit-assessment -- --semear     # grava a metodologia 1.0
    npm run investment:run-credit-assessment -- --executar   # roda o motor e grava a execução
    ```

  - **Arquivo da servicer (etapa 3):** a ingestão mensal (`/investment/underlyings/servicer-files`:
    prévia, envio, reprocessamento, histórico e modelo; pedem `enviar_arquivo`), sem tabela nova:
    - `utils/servicerSheet.ts` lê o CSV (colunas pelo nome, mapeamento sugerido e confirmado por
      quem envia, lembrado para o mesmo leiaute). O Excel não é lido: salve como CSV;
    - `utils/servicerIngestion.ts` planeja a ingestão: casa cada linha com o cadastro pelo código
      da servicer ou pelo CETIP e monta o fato da data-base. **Uma regra só para o branco: nunca
      apaga o preenchido**, e o campo herdado fica marcado;
    - o que não fecha vira **pendência com dono** na fila de Monitoramento (CCI sem cadastro, CCI
      que sumiu do arquivo, CETIP novo, servicer que discorda de uma correção do analista), e
      fecha quando o arquivo a resolve. A CCI ausente fica "sem confirmar" e nada é arquivado
      sozinho;
    - `services/servicerIngestionService.ts` guarda o bruto pelo hash e grava o lote numa
      transação; reenviar o mesmo arquivo não muda nada, e reprocessar roda sobre o mesmo bruto;
    - `utils/creditSeries.ts` deriva a série mensal de inadimplência por faixa (`/series`), por
      veículo, dos fatos de cada data-base. As séries de recebimento e de rastro esperam o que foi
      pago no mês, que o arquivo não traz.

    ```bash
    npm run investment:ingest-servicer -- <arquivo.csv>                 # simula
    npm run investment:ingest-servicer -- <arquivo.csv> --aplicar [--criar-cadastro] [--incluir-cetip]
    ```

  - **Escritas do analista (etapa 4, parte 2):** três tabelas (`credit_analysis_entries`,
    `credit_collaterals`, `credit_collateral_transfers`), todas só de acréscimo (ADR 0004), e as
    rotas `/investment/underlyings/:id/analysis`, `/execution`, `/corrections`, `/collateral` e
    `/methodology/proposals` (todas pedem `gerir_credito`, com motivo):
    - `utils/creditAnalysis.ts` valida a decisão contra a metodologia vigente (a nota qualitativa é
      uma âncora do critério; o rating do comitê, da escala) e dobra as vigentes na exposição que o
      motor lê. Sem decisão, a exposição é a de antes e o hash não muda;
    - `utils/creditCollateral.ts`: o colateral retido é **o inicial menos os repasses e nunca é
      gravado**; necessário, excedente e os LTVs do imóvel e da venda forçada são controle do
      analista, não métrica do motor (o LTV do motor soma o retido à garantia, uma definição só);
    - `services/creditDecisionService.ts`: DSCR e nota qualitativa entram na hora; rating do comitê,
      elegibilidade manual, default declarado e em recuperação abrem um pedido de aprovação
      (`credito_decisao_analise`) e **quem pede não aprova**; a metodologia nova também
      (`credito_metodologia`, só os parâmetros de `utils/creditMethodologyChange.ts`). Depois de
      toda escrita o motor reexecuta;
    - a carga do legado (`CREDIT_LOAD_VERSION` 1.1.0) leva a análise, o colateral, os repasses
      (`repasses.json`, opcional) e o laudo, e nunca fecha o que foi lançado à mão.

- `liabilities`: Operação › Backoffice › Passivo (`/investment/liabilities`; pacote
  `docs/migracao/pacotes/cotistas.md`). O motor é `utils/liabilities.ts`, versão `1.0.0`:
  - as movimentações do cotista (aplicação, resgate, come-cotas) são lançadas por papel de
    cotista (pessoa × classe, em Cadastro › Pessoas) e anuladas com motivo;
  - a posição e a concentração são derivadas delas e medidas contra as cotas da carteira do
    administrador, com a cobertura do cadastro ao lado;
  - nomes e movimentações pedem `ver_passivo`; lançar e anular, `gerir_passivo`.

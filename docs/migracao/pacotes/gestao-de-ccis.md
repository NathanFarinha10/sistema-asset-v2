# Pacote de migração — Gestão de CCIs (lastro de crédito)

**Lido em:** 24/11/2026, no commit `71a611b` (01/09/2026). A árvore de trabalho está à frente do commit. **Modificados:** `cci-actions.ts`, `cci-import-helpers.ts`, `cci-indicadores.ts`, `cci-schemas.ts`, `cci-types.ts`, `cci-view-types.ts`, `cci.ts`, `cci-detalhe.tsx`, `cci-graficos.tsx`, `cci-import-dialog.tsx`, `cci-panel.tsx`, `cci-visao-geral.tsx` e quatro testes. **Não versionados:** `cci-ativo-actions.ts`, `cci-colateral.ts`, `cci-execucao.ts`, `cci-lamina-pdf.ts`, `cci-planilha.ts`, `cci-execucao.tsx`, `cci-ficha.tsx`, `cci-fotos.tsx`, `cci-listas.tsx`, `cci-planilha-dialog.tsx` e sete testes. O que está aqui é a árvore de trabalho, não o commit.
**Banco lido:** produção, só leitura, em 24/11/2026. Nada foi gravado.
**Dados:** `gestao-de-ccis/exportacao/`. **Código:** `gestao-de-ccis/codigo/` (arquivos `.txt`). **Arquivo de exemplo:** `exportacao/exemplo/base_ccis_anonimizada.json` (o export real do painel de 01/09/2026, com devedor trocado por apelido e CPF/CNPJ removido).
**Sobreposição com pacotes anteriores:** `cci-colateral.ts` já foi no pacote `real-estate-assets` (LTV, colateral retido, repasses, `urlPasta`); a regra de campo vazio e `manualKeys` já foi no `cadastro-mestre`. Aqui eles aparecem **só onde mudam o resultado**, e o código vai de novo para os testes rodarem.

## Em doze linhas

1. **A base é pequena e parada:** 28 CCIs ativas (R$ 22.174.152,73 de saldo), 4 veículos, 1 versão de metodologia, 1 foto, **0 repasses e 0 marcos de execução**. Todas têm **data-base de 31/07/2026** (116 dias antes desta leitura).
2. **Uma única importação criou tudo,** em 01/09/2026, do arquivo `base_ccis_2026-09-01.json` do **painel de crédito** (um HTML que guarda tudo no navegador do analista). Não há integração com a servicer: a "base da servicer" chega por arquivo, à mão, por duas portas (JSON do painel ou planilha CSV/XLSX).
3. **CCI que some do arquivo não acontece nada.** Não é arquivada nem baixada: continua `ativa`, com o saldo da última carga. Só a planilha mostra os códigos ausentes num diagnóstico; a importação do JSON não avisa.
4. **A nota (rating) é calculada, mas usa 2 dos 11 critérios.** Nenhuma CCI tem DSCR, e **nenhuma tem critério qualitativo digitado** (0 de 28): a nota sai só de LTV e dias de atraso, com **cobertura de 60%** (30% nas duas sem garantia). Mesmo assim AAA e AA+ são publicados.
5. **A provisão é uma régua de 15 faixas por dias de atraso, sem efeito de garantia ou LTV,** com **arrasto** do pior atraso do devedor. Hoje: **R$ 10.701.743,05 (48,26% do saldo)**, dos quais R$ 65.088,14 são arrasto (7 CCIs).
6. **Duas CCIs de HIGH REALTY são "sem PDD"** (1.495 e 1.439 dias de atraso, rating D): a régua do veículo as isenta, porque a provisão é apurada fora do modelo. Isso é uma decisão, não um defeito — e é a **única diferença** entre a configuração em uso e a de fábrica.
7. **As séries de acompanhamento não vêm do banco:** são ~1.500 números **digitados no código** (`cci-series-padrao.ts`, extraídos do painel v45), terminando em **06/2026**. O comentário do arquivo fala numa tabela `CciSerie` que **não existe**.
8. **Nenhuma das 28 casa com a carteira dos fundos.** A carteira guarda a CCI pelo **código CETIP** (ex.: `24H01996387`), a servicer pelo **código interno** (`CCI-HB-503192`), e o campo que faria a ponte — `codigo_if` — está **vazio nas 28**. Além disso 3 dos 4 veículos não estão ligados a fundo, inclusive o do **Real Estate Related FIDC**, cuja carteira tem 8 posições para as 8 CCIs.
9. **A execução da 9.514 tem 9 etapas** (7 do rito mais 2 caminhos fora dele) e o "prazo" de cada uma é uma **meta da mesa**, não um prazo legal. 12 CCIs estão em alguma etapa, mas **sem nenhum marco datado**: o "dias na etapa" é desconhecido em todas.
10. **A etapa "Estoque" não tem ligação com imóvel em estoque** (confirmado): é só o marco que fecha o ciclo. Arquivar com motivo "estoque" é outra ação, sem vínculo com o módulo de unidades.
11. **A lâmina em PDF não calcula nada:** lê a ficha pronta.
12. **Nenhuma ação de CCI tem aprovação.** Rating do comitê, DSCR, elegibilidade e a própria metodologia são alterados por uma pessoa só (gestor/analista; a metodologia só gestor), sem justificativa obrigatória e sem guardar o valor anterior.

### Índice das perguntas

| Pergunta                                                                          | Onde está |
| --------------------------------------------------------------------------------- | --------- |
| Importação do painel: colunas, `manualKeys`, precedência, CCI que some e CCI nova | 1.1       |
| Rating: entradas, fórmula, pesos, versão, quem aprova                             | 1.2       |
| PDD: faixas, garantia/LTV, simulador, casos                                       | 1.3       |
| Indicadores e séries                                                              | 1.4       |
| Execução 9.514                                                                    | 1.5       |
| Colateral, garantia, venda forçada, laudo, fotos                                  | 1.6       |
| Lâmina PDF                                                                        | 1.7       |
| Veículos ("quem carrega")                                                         | 1.8       |
| Prospecção                                                                        | 1.9       |
| Dado manual: contagens                                                            | 3.1       |
| Números de aceitação                                                              | 5         |

---

## 0. Mapa do que existe de fato

Linhas = todas as linhas do arquivo. As **duas rotas** do módulo são `/monitoring/ccis` (painel) e `/monitoring/ccis/[id]` (ficha). Não há outra.

### Em uso

| Arquivo                                   | Linhas | Quem monta ou chama                                                                        |
| ----------------------------------------- | -----: | ------------------------------------------------------------------------------------------ |
| `app/(app)/monitoring/ccis/page.tsx`      |      — | monta `CciPanel`                                                                           |
| `app/(app)/monitoring/ccis/[id]/page.tsx` |      — | monta `CciFichaPanel`                                                                      |
| `components/cci/cci-panel.tsx`            |    338 | seis abas: Visão geral, Carteira, Prospecção, Arquivadas, Veículos, Metodologia            |
| `components/cci/cci-visao-geral.tsx`      |    376 | KPIs, gráficos, simulador de provisão, escopo por veículo                                  |
| `components/cci/cci-graficos.tsx`         |    508 | gráficos da visão geral                                                                    |
| `components/cci/cci-detalhe.tsx`          |    390 | gaveta aberta da linha da carteira: abas **Critérios** e **Análise**                       |
| `components/cci/cci-ficha.tsx`            |  1.048 | página da CCI: **Resumo, Dados do ativo, Imóvel e laudo, Colateral, Execução**             |
| `components/cci/cci-execucao.tsx`         |    337 | fluxo de execução                                                                          |
| `components/cci/cci-fotos.tsx`            |    212 | redução e anexo das fotos                                                                  |
| `components/cci/cci-listas.tsx`           |    327 | Arquivadas, Prospecção, nova CCI                                                           |
| `components/cci/cci-veiculos-tab.tsx`     |    119 | vínculo veículo → fundo                                                                    |
| `components/cci/cci-metodologia-tab.tsx`  |    447 | edição e versões da metodologia                                                            |
| `components/cci/cci-import-dialog.tsx`    |    124 | importa o JSON do painel                                                                   |
| `components/cci/cci-planilha-dialog.tsx`  |    282 | importa CSV/XLSX da servicer, com mapeamento e diagnóstico                                 |
| `lib/cci.ts`                              |     49 | barrel                                                                                     |
| `lib/cci-types.ts`                        |    297 | tipos, campos básicos, `camposAlterados`                                                   |
| `lib/cci-view-types.ts`                   |     95 | contratos de tela                                                                          |
| `lib/cci-schemas.ts`                      |    405 | schemas Zod (inclui as invariantes da metodologia)                                         |
| `lib/cci-actions.ts`                      |    643 | metodologia, carteira, veículos, análise, **importação do JSON**                           |
| `lib/cci-ativo-actions.ts`                |    682 | ficha, fotos, dados, execução, arquivar, colateral, prospecção, **importação da planilha** |
| `lib/cci-import-helpers.ts`               |    226 | `converterBase`: JSON do painel → formato do sistema                                       |
| `lib/cci-planilha.ts`                     |    375 | leitura de CSV/XLSX, mapeamento sugerido, diagnóstico                                      |
| `lib/cci-rating.ts`                       |    199 | motor de rating                                                                            |
| `lib/cci-pdd.ts`                          |    164 | motor de provisão e elegibilidade                                                          |
| `lib/cci-metodologia-padrao.ts`           |    627 | metodologia e régua de fábrica                                                             |
| `lib/cci-indicadores.ts`                  |    483 | KPIs, séries, simulador, cruzamento com a carteira XML                                     |
| `lib/cci-series-padrao.ts`                |    944 | **dados** das séries (constantes) e região por UF                                          |
| `lib/cci-series-types.ts`                 |     47 | tipos das séries                                                                           |
| `lib/cci-execucao.ts`                     |    204 | etapas e SLA da execução                                                                   |
| `lib/cci-colateral.ts`                    |    299 | colateral, LTV, repasses, emissão, arquivamento (já enviado)                               |
| `lib/cci-lamina-pdf.ts`                   |    165 | lâmina do ativo, chamada pelo botão da ficha                                               |

### Só teste

| Arquivo                                                        | Linhas |                  Testes |
| -------------------------------------------------------------- | -----: | ----------------------: |
| `tests/cci-colateral.test.ts`                                  |    254 |                      31 |
| `tests/cci-cruzamento.test.ts`                                 |     54 |                       7 |
| `tests/cci-execucao.test.ts`                                   |    182 |                      21 |
| `tests/cci-import.test.ts`                                     |    252 |                      30 |
| `tests/cci-indicadores.test.ts`                                |    327 |                      31 |
| `tests/cci-lamina-pdf.test.ts` (+ `cci-lamina-fixture.ts`, 45) |     32 |                       3 |
| `tests/cci-pdd.test.ts`                                        |    210 |                      20 |
| `tests/cci-planilha.test.ts`                                   |    283 |                      37 |
| `tests/cci-rating.test.ts`                                     |    258 |                      29 |
| **Existentes**                                                 |        |                 **209** |
| **`cci-caracterizacao.test.ts.txt` (novo, 252 linhas)**        |        | **25**, 234 no conjunto |

**Órfãos: nenhum.** Todo arquivo do módulo é alcançado por uma das duas rotas, e as actions menos óbvias têm chamador (`setConfiguracaoAtiva` e `resetMetodologiaPadrao` na aba Metodologia; `renameCci` e `liberarCciDados` na ficha).

---

## 1. Regras de negócio vigentes

O AGENTS.md trata as CCIs na **§14** (importação do painel, ficha do imóvel, execução, `behav`), na **§16** (foto como data URL) e na **§19** (`cruzarCcisComCarteira`). **Rating, PDD, indicadores e simulador não têm seção**: nasceram em três commits — `d6ef0ba` (motor de rating e PDD, "portado e travado por teste"), `de2041a` (integração) e `71a611b` (indicadores, séries e simulador) — e vêm do **painel de origem** (`painel-credito_v45.html`), de onde a metodologia e as séries foram **extraídas, não redigitadas** (os arquivos dizem isso).

### 1.1 Importação do painel (pergunta 1)

**Duas portas, dois formatos, duas regras diferentes.**

**(a) JSON do painel** — `base_ccis_AAAA-MM-DD.json`, importado por `importarBaseCcis(converterBase(json))`. A raiz do arquivo real tem nove chaves: `app` ("rating-ccis"), `versao` ("1.0"), `exportadoEm`, `carteira`, `prospec`, `mapping`, `veiculos`, `reguas`, `hist`. **Só `carteira`, `reguas` e `exportadoEm` são lidas.** `prospec`, `veiculos` e `hist` vêm vazias e são ignoradas.
**Colunas de cada CCI no arquivo real** (nome exato; entre parênteses, quantas das 28 as trazem preenchidas): `id`, `exemplo`, `codigo`, `devedor`, `veiculo`, `saldoDevedor`, `valorGarantia`, `diasAtraso`, `parcelasPagas`, `parcelasTotal`, `taxa`, `indexador`, `vencimento`, `behav`, `duration`, `statusManual`, `ratingManual`, `emissao`, `valorEmissao`, `finalidade`, `valorInadimplente`, `fotos`, `obs`, `manualKeys`, `atualizadoEm` (todas as 28); `statusDetalhe` (12); `elegivelManual` (7 chaves, nenhuma com valor); `estado` (3 chaves, vazias); `colTem`, `colLtv`, `colMeses`, `colProxima`, `colValor`, `colRepasses` (2); `dataLaudo`, `vendaForcada`, `localizacao`, `pasta`, `tipologia`, `area` (1 chave cada, **vazias em todas as 28**).
Formatos do painel que enganam: `parcelasPagas` e `parcelasTotal` vêm como **texto** ("44"); `dataLaudo` é `aaaa-mm`; `emissao` é `mai/22`, `dez/23` ou `2015-03`; `fotos` é `{name, data}` com data URL JPEG; `obs` é uma linha de texto livre que carrega a referência da servicer, o id da emissão, o tipo de amortização ("amort. PRICE"), a cedente e o **CPF/CNPJ do mutuário** (`amortizacaoDe` lê o "amort." dali).
A conversão é **explícita campo a campo** (`converterCci`), com `numero()` tolerante a "1.234,56", `dataIso()` (ISO, dd/mm/aaaa e aaaa-mm) e `behavior()` (só vale com as três janelas). Linhas `exemplo: true` e sem `codigo` são descartadas.

**(b) Planilha da servicer** — CSV ou XLSX, por `importarPlanilhaCcis(converterLinhas(...))`. **20 campos** (`CAMPOS_IMPORTACAO`): `codigo` (obrigatório), `codigo_if`, `devedor`, `veiculo`, `saldo_devedor` (obrigatório), `valor_garantia`, `valor_inadimplente`, `dias_atraso`, `parcelas_pagas`, `parcelas_total`, `behav30`, `behav60`, `behav90`, `taxa`, `indexador`, `duration`, `vencimento`, `emissao`, `valor_emissao`, `data_base`. O cabeçalho do arquivo muda de mês a mês, então o mapeamento é **sugerido** (cabeçalho idêntico à pista primeiro, depois inclusão pelas pistas mais longas) e **confirmado na tela**. A **assinatura de colunas** que o painel guardou do último arquivo da servicer (`mapping.headersKey`, normalizada) é: `codigoservicer | veiculo | mutuario | saldodevedor | valorinadimplente | diasatraso | parcelaspagas | parcelastotal | behavior30 | behavior60 | behavior90 | taxa | indexador | duration | vencimento | emissao | valoremissao | database`. **O nome de exibição original da servicer não é guardado** (só esta forma normalizada), e **o arquivo original da servicer não está no repositório**. O diagnóstico (`diagnosticar`) conta novas, atualizadas, duplicadas, sem código, saldo por veículo e **códigos ausentes**.

**Precedência por campo** (a mesma nas duas portas, salvo onde indicado):

| Grupo de campos                                                                                                                                                                                                                                  | Quem manda                                                                                                                                                    |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Servicer:** `devedor`, `veiculo`, `saldo_devedor`, `valor_garantia`, `valor_inadimplente`, `dias_atraso`, `parcelas_pagas`, `parcelas_total`, `taxa`, `indexador`, `duration`, `vencimento`, `emissao`, `finalidade`, `behav`, `atualizado_em` | **o arquivo**, **exceto** o que estiver em `manual_keys`. A chave protegida é traduzida (`saldoDevedor` → `saldo_devedor`); só 6 nomes do painel têm tradução |
| **Análise:** `dscr`, `rating_manual`, `criterios`                                                                                                                                                                                                | o arquivo só preenche se **não protegido** e **não vazio**; `updateCciAnalise` protege `dscr` e `rating_manual` ao preencher e **solta** ao limpar            |
| **Ficha do imóvel e colateral:** `codigo_if`, `valor_emissao`, `estado`, `localizacao`, `tipologia`, `area`, `data_laudo`, `venda_forcada`, `pasta`, `col_*`                                                                                     | o arquivo **só completa o que está vazio** (`completa`). O branco do arquivo nunca apaga (§14)                                                                |
| **Etapa de execução, detalhe, default declarado, em recuperação**                                                                                                                                                                                | **só na criação**. Uma CCI existente não os recebe do arquivo                                                                                                 |
| **Extrato de colateral (repasses), marcos de execução, fotos**                                                                                                                                                                                   | **semeados só se o ativo ainda não tem**; recriar duplicaria o extrato, cujo saldo depende de todas as linhas                                                 |
| **Réguas por veículo** (JSON)                                                                                                                                                                                                                    | **nova versão de metodologia, não ativada** — salvo a primeira importação, que ativa                                                                          |
| **Veículo**                                                                                                                                                                                                                                      | criado pelo nome, sem vínculo com fundo; o vínculo já feito é preservado                                                                                      |

**Fixar uma correção.** `updateCciDados` grava e acrescenta em `manual_keys` **só o que mudou** (`camposAlterados`); `liberarCciDados` tira só a proteção dos campos da servicer. **Armadilha:** `updateCciFicha` também grava `valor_garantia` **sem** fixá-lo — a próxima importação o sobrescreve.

**As duas portas discordam em um ponto importante:** no **JSON**, o campo **em branco** no arquivo **apaga** o valor gravado (a lista `doArquivo` inclui nulos); na **planilha**, o branco **preserva** (`v !== null`). Travado em teste.

**CCI que some do arquivo:** **nada acontece.** Não há arquivamento, baixa nem alerta no JSON; a planilha lista os `ausentes` no diagnóstico e deixa a decisão com o analista (a regra é manual: **Arquivar**, com motivo quitado, cedido, arrematado ou estoque). Uma CCI quitada que o analista não arquivou continua somando saldo e provisão.
**CCI nova:** nasce `ativa`, com o veículo criado pelo nome; se o arquivo traz proteções do painel (`manualKeys`), elas entram. Fora do arquivo, `createCci` cria à mão (ativa ou em prospecção) e **não** fixa nada.
**Duplicidade:** a chave é o `codigo` (único no banco); `renameCci` é operação à parte, com recusa de duplicata, porque trocar o código faz a próxima importação criar outro ativo.
**Tolerâncias:** a importação aceita parcelas pagas maior que o total (e avisa), dias de atraso negativos (o formulário recusa) e importa **em transação** (60 s).

### 1.2 Rating (pergunta 2)

**A nota é calculada; o analista digita só o qualitativo e o "rating do comitê".** Nada é gravado: o rating é **recalculado a cada leitura** (`avaliarCci`), sem histórico por CCI.
**Estrutura** (`METODOLOGIA_PADRAO`, versão "1.0", "2026-07"): **4 pilares** e **11 critérios**.

| Pilar (peso)                              | Critério (peso no pilar)                     | Tipo                              |
| ----------------------------------------- | -------------------------------------------- | --------------------------------- |
| **Colateral e garantias** (30%)           | LTV (45%)                                    | **automático**, curva por âncoras |
|                                           | Tipo e perfeição da garantia (30%)           | qualitativo, 7 níveis             |
|                                           | Qualidade e liquidez do colateral (25%)      | qualitativo, 6 níveis             |
| **Fluxo de caixa e cobertura** (25%)      | DSCR (45%)                                   | **automático**, curva             |
|                                           | Estrutura de amortização (30%)               | qualitativo, 6 níveis             |
|                                           | Indexação e descasamento (25%)               | qualitativo, 6 níveis             |
| **Qualidade de crédito do devedor** (30%) | Perfil e solidez do devedor (40%)            | qualitativo, 7 níveis             |
|                                           | Histórico de pagamento / inadimplência (35%) | **automático** (dias de atraso)   |
|                                           | Risco setorial e de mercado (25%)            | qualitativo, 5 níveis             |
| **Estrutura e proteções** (15%)           | Subordinação / senioridade (35%)             | qualitativo, 6 níveis             |
|                                           | Fundos de reserva e liquidez (30%)           | qualitativo, 5 níveis             |
|                                           | Robustez jurídica e documental (35%)         | qualitativo, 5 níveis             |

**Curvas (âncoras, interpolação linear, achatada nas pontas).** LTV (%→nota): 0→100, 40→92, 50→86, 60→74, 70→60, 80→44, 90→28, 100→14, 130→0. DSCR (x→nota): 0,7→0, 0,9→10, 1,0→25, 1,05→40, 1,15→58, 1,25→72, 1,35→82, 1,5→92, 2,0→100. Dias de atraso: 0→100, 5→88, 15→68, 30→45, 60→25, 90→8, 180→0. **Qualitativo:** o analista escolhe uma âncora de 0 a 100 (com justificativa opcional de até 600 caracteres).
**Composição** (`compor`): nota do pilar = média ponderada dos critérios **que têm nota**; nota composta = média ponderada dos pilares que têm nota, com o peso redistribuído. **Critério sem nota sai da conta e não vale zero.** `cobertura` = peso dos pilares avaliados ÷ peso total. Um pilar "tem nota" se **ao menos um** critério dele tem — por isso LTV sozinho cobre o pilar de colateral inteiro (30%).
**Escala:** 20 bandas, de **AAA (≥ 93)** até **D (< 12)**: AAA 93, AA+ 90, AA 86, AA- 82, A+ 78, A 74, A- 70, BBB+ 66, BBB 62, **BBB- 58 (piso do grau de investimento)**, BB+ 54, BB 50, BB- 46, B+ 42, B 38, B- 34, CCC 28, CC 22, C 12, D 0. Cada rating tem um **spread** em bps (AAA 120 … C 2.800; D sem taxa) e a taxa indicativa é NTN-B + spread.
**Tetos** (limitam por cima; não são desconto): **default declarado força D**; atraso ≥ 180 dias limita a **CC**; ≥ 90, a **CCC**; recuperação judicial limita a **CC**; LTV > 100% limita a **BB+**; DSCR < 0,9 limita a **B+** e < 1,0 a **BB+**. Vale o mais severo, e o rating final é o **menor** entre a banda e o teto. O **rating do comitê** (`rating_manual`, qualquer das 20 notas) **prevalece na exibição e não apaga o calculado**.
**Versionamento** (`cci_configuracoes`): cada edição cria **uma linha nova** com o payload inteiro (pilares, pesos, bandas, spreads, régua, réguas por veículo, arrasto) e `origem_id`; **só uma é `ativa`**; "voltar" é reativar. `saveConfiguracao` valida as invariantes (pesos somam 1, bandas decrescentes, todo rating com spread, régua sem buraco e com última faixa aberta) e exige `edit_cci_metodologia` (**só gestor**). **Hoje há 1 versão** ("Réguas por veículo do painel (2026-09-01)"), criada **automaticamente pela primeira importação**, idêntica à de fábrica salvo a régua de HIGH REALTY.
**Quem aprova uma mudança de nota: ninguém.** Quem tem `manage_cci` (gestor e analista) altera DSCR, critérios, rating do comitê e default declarado; a trilha diz "Atualizou a análise da CCI X" e **não guarda o valor anterior**. As strings `versao` e `atualizado` dentro da metodologia são texto livre: nada as incrementa.

### 1.3 PDD (pergunta 3)

**Régua de fábrica** (`REGUA_PDD_PADRAO`, calibrada, não interpolada): em dia (≤ 0) **0,14%**; 1–15 **2,17**; 16–30 **4,71**; 31–60 **4,98**; 61–90 **12,93**; 91–120 **28,56**; 121–150 **35,26**; 151–180 **50,32**; 181–210 **55,86**; 211–240 **62,25**; 241–270 **94,96**; 271–300 **95,34**; 301–330 **98,38**; 331–360 **100**; acima de 360 **100**. **Provisão = saldo devedor × percentual da faixa** do atraso.
**Arrasto** (`arrasto_por_veiculo = true`): o atraso usado é o **pior do devedor dentro do mesmo veículo**; a CCI sem nome de devedor não arrasta nem é arrastada (chave única). **Régua por veículo:** `sem_pdd` zera todas as faixas (a provisão é apurada fora do modelo), ou `pcts` sobrescreve percentuais por faixa.
**Efeito de garantia ou LTV na provisão: não existe.** O LTV afeta o **rating** (curva e teto) e a **elegibilidade**, nunca o percentual de provisão. Duas CCIs com 245 dias de atraso provisionam igual (94,96%) com LTV de 20% ou de 130%.
**Elegibilidade** (regra fixa no código, fora da metodologia): inelegível se atraso > 90 dias ou LTV > 100%; a decisão do analista (`elegivel_manual`) prevalece e fica explícita.
**Simulador** (`simularPdd`, em Visão geral): agrupa por **devedor + veículo** (o mesmo grupo do arrasto), deixa mover cada grupo para uma **faixa** da régua e mostra provisão atual × simulada × delta e saldo marcado. **Não grava nada**: o estado é de tela. Opera por faixa e não por dia solto, porque a provisão é uma função em degraus.
**Casos reais por regra:**

| Regra                | Caso real (24/11/2026)                                                                                                                                      |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Arrasto**          | Mendes Administração (FIDC HIGH BRAVE): **10 CCIs**, 7 em dia e 3 com 21 dias; todas provisionam a 4,71% (faixa 16–30). Efeito total R$ 65.088,14 em 7 CCIs |
| **Sem PDD**          | HIGH REALTY: CCIs `22C00048306` (1.495 dias) e `22E01056901` (1.439 dias), saldo R$ 204.098,71, provisão 0, rating D                                        |
| **Degrau 62% → 95%** | `CCI-HB-519427`: 245 dias → 94,96% = R$ 964.421,92 de R$ 1.015.608,59; `CCI-HB-544322`: 182 dias → 55,86% = R$ 1.486.098,98                                 |
| **100%**             | 9 CCIs acima de 360 dias (R$ 7.944.133,88 de saldo, R$ 7.740.035,17 de provisão); a maior, `CCI-WH-335002`, tem 2.232 dias                                  |
| **Perda esperada**   | 3 CCIs em dia pagam 0,14% (R$ 1.725,35 de R$ 1.232.393,16)                                                                                                  |

### 1.4 Indicadores e séries (pergunta 4)

`kpisDe(lista, carteira, cfg)` — **só a situação `ativa` entra**:

| Indicador                                             | Fórmula                                                                           | Unidade      |                       Valor hoje |
| ----------------------------------------------------- | --------------------------------------------------------------------------------- | ------------ | -------------------------------: |
| `n`                                                   | contagem                                                                          | CCIs         |                               28 |
| `saldo`                                               | Σ saldo devedor                                                                   | R$           |                    22.174.152,73 |
| `garantia`                                            | Σ (valor de garantia + **colateral retido**)                                      | R$           |                    40.132.462,82 |
| `ltv`                                                 | saldo ÷ garantia total × 100                                                      | %            |                            55,25 |
| `pdd`, `pdd_pct`, `saldo_liquido`                     | Σ provisão; ÷ saldo; saldo − provisão                                             | R$, %        |            10.701.743,05; 48,26% |
| `pct_atraso`                                          | saldo dos contratos com **qualquer** atraso (> 0) ÷ saldo                         | %            |                            88,02 |
| `inad_90`                                             | saldo dos contratos com atraso **> 90** ÷ saldo                                   | %            |                            53,61 |
| `inad_n`, `inad_valor`                                | CCIs com `valor_inadimplente > 0`; Σ desse valor (parcela **vencida e não paga**) | n, R$        |                 18; 4.630.498,52 |
| `pct_inadimplente`                                    | `inad_valor` ÷ saldo                                                              | %            |                            20,88 |
| `duration_media`, `taxa_media`                        | médias **ponderadas pelo saldo**, só de quem tem o dado                           | anos, % a.a. |                    3,365; 13,857 |
| `elegiveis_n`, `elegiveis_valor`, `inelegiveis_valor` | pela regra de elegibilidade                                                       | n, R$        | 16; 10.287.581,96; 11.886.570,77 |
| `concentracao(top N)`                                 | Σ saldo dos N maiores **devedores** ÷ saldo                                       | %            |                    56,98 (N = 5) |

**`pct_atraso` e `pct_inadimplente` medem coisas diferentes** (o contrato inteiro × só a parcela vencida). **O LTV da carteira divide o saldo de todas as CCIs pela garantia total**, inclusive as duas sem garantia (R$ 204 mil): sem elas o LTV é 54,74%.
**Distribuições** (`porCategoria`, "Não informado" sempre por último): veículo, **região** (pela UF do imóvel), indexador, tipologia, tipo de amortização (lido de `obs`), LTV (histograma). **Região e tipologia saem 100% "Não informado"**: `estado` e `tipologia` estão vazios nas 28.
**Séries** (três, mais uma de emissão), **todas somadas por veículo e lidas de constantes do código**: **recebimentos** (R$ recebido por mês, últimos 15 meses, **meses contíguos com zero**); **rastro** (recebido × inadimplente por mês de vencimento); **faixa** (% do saldo com atraso > 30, > 60 e > 90 dias); **emissão** (volume e taxa média **simples** por safra, lida de `emissao`: "mai/22" e "2022-05" valem). `mediaMovel(12)` é a linha de referência. Cobertura: FIDC HIGH BRAVE de 03/2024, FIDC Real Estate Related de 01/2022 (rastro de 01/2024), FIM B2C Warehouse de 10/2019, **todas até 06/2026**. **HIGH REALTY não tem série.** **Frequência: nenhuma** — o arquivo só muda se alguém reexportar do painel e editar o código.

### 1.5 Execução 9.514 (pergunta 5)

**Nove etapas**, em dois caminhos (`cci-execucao.ts`). **Rito ordinário** (7, em ordem): Solicitação de docs (**meta 5 dias**), Notificação (**30**), Consolidação (**30**), Contratação de leiloeiro (**10**), 1º leilão (**30**), 2º leilão (**15**), **Estoque** (marco que fecha o ciclo, sem prazo). **Fora do rito** (substituem a sequência): Processo judicial (**365**) e Negociação extrajudicial (**60**).
**Os prazos do código são metas da mesa, em dias corridos, e não prazos legais** (o arquivo diz isso). **Os prazos da Lei 9.514/97 não estão codificados** (por exemplo o prazo de purgação após a notificação e os do 1º e 2º leilão); a redação vigente depois da Lei 14.711/2023 deve ser confirmada com o jurídico antes de virar regra.
**O que dispara a passagem de etapa: uma pessoa.** `setCciExecucao` grava a etapa, **carimba a data** em `cci_status_hist` (informável para retroagir, padrão hoje) e é o marco que alimenta o SLA. Repetir a etapa com outra data **corrige** o marco; voltar a uma etapa reabre o relógio. **Nenhuma etapa dispara outra e nenhum prazo vencido muda estado.** O ciclo é **derivado** da etapa (`cicloDoStatus`); texto livre que não é etapa conhecida vira "sem execução".
**Dias na etapa** só contam se o **último marco é a etapa atual**; sem marco a resposta é "não sei". **Hoje: 12 CCIs em etapa** (6 em notificação, 5 em judicial, 1 em consolidação; R$ 13.907.487,59 de saldo), **0 marcos** — o SLA não foi medido em nenhuma delas.
**A etapa "Estoque" não liga a imóvel em estoque (confirmado).** É um passo do fluxo que mostra "ciclo finalizado". Arquivar uma CCI com motivo "estoque" ou "arrematado" é outra ação manual (`setCciArquivada`), sem vínculo com `real_estate_units`. 0 CCIs estão arquivadas.

### 1.6 Colateral e garantia (pergunta 6)

As regras de `cci-colateral.ts` (LTV, LTV de liquidação forçada, deságio, colateral necessário, excedente, extrato de repasses, janela de reavaliação, `urlPasta`) já foram no pacote anterior. **O que muda o resultado:**

- **Valor de garantia** (`valor_garantia`, rotulado "Valor de mercado"): vem do arquivo (`valorGarantia`), e a ficha também o edita. **26 de 28 têm; as duas sem são as de HIGH REALTY.** Quem edita pela aba "Dados do ativo" o fixa; quem edita por "Imóvel e laudo" **não** (armadilha).
- **Venda forçada e data do laudo:** só no painel de origem (`vendaForcada`, `dataLaudo` em `aaaa-mm`) ou na ficha. **0 de 28 têm os dois.** Sem o valor forçado, `ltvForcado` é nulo — **não cai para o de mercado**.
- **Garantia total** (nos KPIs) = laudo + colateral retido (`col_valor`, hoje 0 em todas). `col_tem` está marcado (`false`) em 2.
- **Fotos:** tabela própria `cci_fotos`, data URL; o navegador reduz a **1.100 px no maior lado, JPEG a 72%** antes de subir; **até 12 fotos por ativo**, **2 MB cada e 12 MB no conjunto**; só `data:image/(png|jpeg|webp|gif)` passa; a ficha **regrava a lista inteira** (substitui). A carteira nunca lê foto. **Hoje: 1 foto de 1.520 bytes** (uma captura de tela de teste, `CCI-HB-503181`, 22/09/2026).

### 1.7 Lâmina PDF (pergunta 7)

`buildCciLaminaPdf(ficha)` (kit `criarPdf`, capa `faixa`, marcada confidencial) imprime: devedor, veículo, código IF, situação; quatro KPIs (saldo, rating, LTV com colateral, atraso); **Posição** (saldo, garantia, colateral retido, LTV do imóvel e com colateral, valor de emissão); **Condições** (taxa, indexador, duration, emissão, vencimento, parcelas); **Risco** (rating publicado, calculado se divergir, nota, **cobertura**, grau, elegível); **Inadimplência e provisão** (atraso próprio, atraso da provisão com aviso de arrasto, faixa, provisão, líquido, valor inadimplente, behavior); **Imóvel e colateral** (localização, tipologia, área, laudo, liquidez forçada e LTV, retenção, LTV-alvo, necessário reter, excedente liberável, próxima reavaliação); **Notas da metodologia** (pilares, pesos, tetos); **Execução**; **até 6 fotos**.
**Nenhuma conta é feita só nela:** todo número vem de `colateralDe`, `ltvForcado`, `situacaoExec`, do rating e da provisão que a ficha já calculou; o PDF só formata. **Behavior** é a quantidade de parcelas **pagas** por faixa de atraso (30–59, 60–89, 90+), e não o atraso de hoje.

### 1.8 Veículos, "quem carrega" (pergunta 8)

`cci_veiculos` (nome único, `fund_cnpj` opcional, notas). A CCI aponta **um** veículo (`veiculo_id`, mais `veiculo_nome` como cópia do texto de origem); o veículo aponta **no máximo um** fundo, escolhido à mão na aba Veículos entre os fundos **que têm carteira importada**. **Não há parcela:** o vínculo é 1 CCI → 1 veículo → 1 fundo, sem fração. Nem todo veículo é fundo (HIGH REALTY é empresa).

| Veículo                  | CCIs |            Saldo | Fundo ligado                              | O que a carteira desse fundo tem                                                                                                                                      |
| ------------------------ | ---: | ---------------: | ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| FIDC HIGH BRAVE          |   13 |  R$ 6.760.399,84 | **sim**, 66.940.344/0001-99 ("FIDC HIGH") | 25 posições `titprivado` somando R$ 20,5 mi, com **PL de R$ 6,83 mi**; códigos CETIP (`26G05152838`…)                                                                 |
| FIDC REAL ESTATE RELATED |    8 | R$ 11.939.920,42 | **não**                                   | o fundo (57.620.020/0001-82, hoje "Real Estate Related FIDC") tem carteira de 25/09/2026 com **8 posições `titprivado`** (R$ 9,19 mi), 7 descritas "CCI 24H01996387…" |
| FIM B2C WAREHOUSE        |    5 |  R$ 3.269.733,76 | **não**                                   | 12 posições `titprivado` (R$ 16,0 mi)                                                                                                                                 |
| HIGH REALTY LTDA         |    2 |    R$ 204.098,71 | não é fundo                               | —                                                                                                                                                                     |

**Por que nenhuma das 28 casa com a carteira** (`cruzarCcisComCarteira` compara código da CCI e `codigo_if` com código, ISIN e descrição da posição, em maiúsculas e sem pontuação, com chave de **6 ou mais caracteres**):

1. **Chaves diferentes:** a carteira usa o **código CETIP** (`24H01996387`); a servicer, o código interno (`CCI-HB-503192`). A ponte seria `codigo_if` — **vazio nas 28** (o export do painel não o trouxe).
2. **Vínculo ausente:** o veículo do Real Estate Related FIDC (8 CCIs, mesma contagem das 8 posições) e o da B2C **não estão ligados** a fundo. O cruzamento hoje **não usa o vínculo do veículo**: só compara códigos.
3. **Valores não conferem:** as 8 posições do Real Estate Related somam R$ 9,19 mi contra R$ 11,94 mi de saldo da servicer; a B2C tem 12 posições para 5 CCIs. O único par plausível é "NELLI PARTICIPAÇÕES" (posição `20G00798977`, R$ 377.584,12; CCI `CCI-WH-498596`, R$ 385.464,33), achado por nome do devedor, não por chave.
   A mesma exposição deve existir nos dois cadastros; somar as duas bases conta duas vezes (§19). Hoje a tela só avisa quando há caso.

### 1.9 Prospecção (pergunta 9)

`situacao = prospeccao`: `createCci` cria a análise **à mão** (código, devedor, veículo, saldo, garantia, atraso, DSCR, UF, critérios), com `data_analise`; ela **usa o mesmo motor de rating e a mesma régua** da carteira, e **não entra em nenhum total**. A ficha mostra a nota; `setCciEmCarteira` **promove** (zera `data_analise`); `deleteCciProspeccao` descarta (só prospecção; posição se arquiva). **Todo dado é manual; não há arquivo, não há origem comercial e não há ligação com a Prospecção de Oportunidades** (que, no sistema, não existe como módulo). **Hoje: 0 análises.**

### 1.10 Permissões

`manage_cci` (padrão: gestor e analista): importar, vincular veículo, lançar análise, ficha, fotos, execução, colateral, prospecção, arquivar. **`edit_cci_metodologia` (só gestor):** criar e ativar versão, restaurar a de fábrica — mais restrita de propósito, porque mexer em peso ou banda reprecifica a carteira inteira. Leitura é livre a qualquer usuário autenticado. Sem aprovação (segundo olho) em ação nenhuma. O banco tem **1 usuário** (admin) e nenhuma exceção.

---

## 2. Funções puras e testes

Código em `codigo/`; testes em `codigo/testes/`.

| Função                                                                                                                                                                 | Arquivo                                  | Teste                                                       |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- | ----------------------------------------------------------- |
| `interp`, `scoreLtv/Dscr/Dias`, `ltvDe`, `notaCriterio`, `compor`, `bandaDaNota`, `calcularTetos`, `avaliarCci`, `taxaIndicativa`                                      | `cci-rating.ts`                          | `cci-rating` (29)                                           |
| `normalizar`, `chaveArrasto`, `reguaDoVeiculo`, `faixaDe`, `piorAtrasoDoGrupo`, `pddDe`, `pddCarteira`, `elegivel`                                                     | `cci-pdd.ts`                             | `cci-pdd` (20)                                              |
| `kpisDe`, `garantiaTotalDe`, `porCategoria`, `regiaoDe`, `amortizacaoDe`, séries, `gruposDevedor`, `simularPdd`, `dataBaseDe`, `concentracao`, `cruzarCcisComCarteira` | `cci-indicadores.ts`                     | `cci-indicadores` (31), `cci-cruzamento` (7)                |
| `numero`, `dataIso`, `converterBase`                                                                                                                                   | `cci-import-helpers.ts`                  | `cci-import` (30)                                           |
| `camposAlterados`                                                                                                                                                      | `cci-types.ts`                           | `cci-import`                                                |
| `lerCsv`, `tabular`, `numeroPlanilha`, `dataPlanilha`, `sugerirMapeamento`, `diagnosticar`, `converterLinhas`, `modeloCsv`                                             | `cci-planilha.ts`                        | `cci-planilha` (37)                                         |
| etapas, `fluxoExec`, `situacaoExec`, `diasNaEtapa`                                                                                                                     | `cci-execucao.ts`                        | `cci-execucao` (21)                                         |
| colateral, `recalcularRepasses`, `serieEmissao`, `urlPasta`                                                                                                            | `cci-colateral.ts`                       | `cci-colateral` (31)                                        |
| `buildCciLaminaPdf`                                                                                                                                                    | `cci-lamina-pdf.ts`                      | `cci-lamina-pdf` (3)                                        |
| invariantes da metodologia e da régua (`zNovaConfiguracao`)                                                                                                            | `cci-schemas.ts`                         | **sem teste antes; 9 em `cci-caracterizacao`**              |
| a carteira real de 28 CCIs, ponta a ponta                                                                                                                              | todos                                    | **sem teste antes; 13 em `cci-caracterizacao`**             |
| regra de merge de `importarBaseCcis` e `importarPlanilhaCcis`                                                                                                          | `cci-actions.ts`, `cci-ativo-actions.ts` | **sem teste** — grava no banco; **5 testes de transcrição** |
| `fetchCciCarteira`, `fetchCciFicha`, `importarBaseCcis`, `importarPlanilhaCcis`, `setCciExecucao` e as demais actions                                                  | `cci-actions.ts`, `cci-ativo-actions.ts` | **sem teste** (leem e gravam no banco)                      |

**O que os 25 testes novos travam** (DEFEITO = comportamento atual que não deve ser repetido):

- A metodologia e a régua de fábrica passam nas invariantes; o schema **recusa** pesos de pilar ou critério que não somam 100%, bandas fora de ordem, banda sem spread, régua com buraco e última faixa com teto; a régua tem 15 faixas e o salto 62,25 → 94,96.
- **A carteira real** (fixture de 28 CCIs com devedor anonimizado): cada CCI reproduz rating, nota, faixa, provisão e arrasto; saldo, garantia e LTV; provisão, provisão sem arrasto, efeito e 7 arrastadas; atraso, inadimplência, elegíveis, 19 devedores e concentração; HIGH REALTY sem PDD; casos nominais (AAA, CC por teto, CCC).
- **DEFEITO:** `por_faixa` carrega a faixa da **primeira** CCI (a sem PDD) e mostra 0% para a faixa de mais de 360 dias, que provisiona 97,4%.
- **DEFEITO:** AAA e AA+ com **cobertura de 60%** (só LTV e atraso).
- **DEFEITO:** rating D por nota baixa **sem default declarado**.
- **DEFEITO:** o JSON em branco **apaga**; a planilha em branco **preserva**; o arquivo só **completa** a ficha.

---

## 3. Modelo de dados

### 3.1 Contagens e o que é dado manual (pergunta "dado manual")

| Tabela                      | Linhas | O que é                                                                                       |
| --------------------------- | -----: | --------------------------------------------------------------------------------------------- |
| `cci_ativos`                | **28** | todas `ativa`, todas criadas pela importação de 01/09/2026; **0 arquivadas, 0 em prospecção** |
| `cci_veiculos`              |      4 | nomes do arquivo; **1 ligado a fundo** (vínculo feito à mão em 01/09/2026)                    |
| `cci_configuracoes`         |      1 | criada pela primeira importação; ativa                                                        |
| `cci_repasses`              |      0 | extrato de colateral                                                                          |
| `cci_status_hist`           |      0 | marcos da execução                                                                            |
| `cci_fotos`                 |      1 | teste (1.520 bytes)                                                                           |
| `audit_logs` (ação `cci_*`) |     13 | 01/09 a 23/09/2026; teste do dono                                                             |

**Dado manual real a migrar** (o resto veio do arquivo): **veículo ↔ fundo** (1); **3 correções fixadas** em `manual_keys` (`22C00048306` dias de atraso; `CCI-HB-503176` veículo; `CCI-HB-503180` saldo devedor); **12 etapas de execução** com detalhe de texto (6 notificação, 5 judicial, 1 consolidação); **a régua sem PDD de HIGH REALTY**; as duas CCIs de HIGH REALTY (criadas à mão, sem obs, com data-base 28/07). **Critérios qualitativos: 0. DSCR: 0. Rating do comitê: 0. Elegibilidade manual: 0. Default declarado: 0. Em recuperação: 0.**
**Derivado (recalcular):** rating, nota, cobertura, tetos, spread; provisão, faixa, arrasto; LTVs; elegibilidade; alertas; ciclo, dias na etapa e SLA; todos os KPIs; região; "amort." lido de `obs`.
**Campos de `cci_ativos`** (schema trecho): servicer (`devedor`, `veiculo_id/nome`, `saldo_devedor`, `valor_garantia`, `valor_inadimplente`, `dias_atraso`, `parcelas_*`, `taxa`, `indexador`, `duration`, `vencimento`, `emissao`, `finalidade`, `behav`), análise (`dscr`, `status_manual`, `status_detalhe`, `rating_manual`, `elegivel_manual`, `default_declarado`, `em_recuperacao`, `criterios`, `obs`), estado (`situacao`, `arquivado_*`, `data_analise`), imóvel (`estado`, `localizacao`, `tipologia`, `area`, `data_laudo`, `venda_forcada`, `pasta`), emissão (`codigo_if`, `valor_emissao`), colateral (`col_*`), controle (`manual_keys`, `extras`, `atualizado_em`). Valores em `Decimal`; datas em `Date`; `situacao` e `status_manual` são **texto livre**.
**Exportar:** `npx tsx --env-file=.env scripts/exportar-ccis-plataforma.ts <pasta> [--fotos]`. O `obs` sai com o **CPF mascarado**; o nome do devedor pessoa física permanece: **trate o pacote como confidencial**.

---

## 4. Fontes

| Fonte                                        | Onde                                                                         | Exemplo real                                                                                                                                  |
| -------------------------------------------- | ---------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| **JSON do painel de crédito**                | `Downloads\base_ccis_2026-09-01.json` (e `…2026-08-28.json`), 27 KB          | 28 CCIs; `exportadoEm` 2026-09-01T17:56Z; amostra anonimizada em `exportacao/exemplo/base_ccis_anonimizada.json`                              |
| **Painel de crédito** (HTML, `localStorage`) | `Downloads\painel-credito_v43…v45.html` (474 KB cada; v45 é a de 01/09/2026) | de onde vieram a **metodologia**, a **régua** e as **séries**                                                                                 |
| **Planilha da servicer** (CSV/XLSX)          | **não está no repositório**; só a assinatura de colunas                      | `codigoservicer \| veiculo \| mutuario \| saldodevedor …` (1.1)                                                                               |
| **Planilha do originador**                   | `Downloads\Dados CCIS FIDC HIGH BRAVE - (Jun.26).xlsx` (19 linhas)           | "Mutuário - Nome", "Status adimplência", "Inadimplência", "Tx. juros (1)", "Garantias", "LTV", "Saldo devedor" — **não é importada por nada** |
| **Carteira dos fundos** (XML/memória)        | `portfolio_positions` (`titprivado`)                                         | `24H01996387` ("CCI 24H01996387"), R$ 882.796,74, Real Estate Related FIDC                                                                    |
| **Modelo de CSV**                            | `modeloCsv()`                                                                | cabeçalho com as 20 colunas e uma linha de exemplo                                                                                            |

---

## 5. Números de aceitação

Reproduzir: `exportar-ccis-plataforma.ts` → `aceitacao.json` e `ccis.json`; no sistema, **Operação › Mesas › CCIs**. Referência 24/11/2026. A configuração em uso é a de fábrica com **HIGH REALTY sem PDD**.

**Totais da base (28 ativas):**

| Número                                   |                                                                                                                                                                                                      Valor |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------: |
| Saldo devedor                            |                                                                                                                                                                                           R$ 22.174.152,73 |
| Garantia (laudo; 26 CCIs)                |                                                                                                                                                                                           R$ 40.132.462,82 |
| LTV da carteira                          |                                                                                                                                                                                                     55,25% |
| Provisão                                 |                                                                                                                                                                                  R$ 10.701.743,05 (48,26%) |
| Provisão sem arrasto / efeito do arrasto |                                                                                                                                                                   R$ 10.636.654,90 / R$ 65.088,14 (7 CCIs) |
| Saldo líquido                            |                                                                                                                                                                                           R$ 11.472.409,68 |
| % do saldo com atraso / > 90 dias        |                                                                                                                                                                                            88,02% / 53,61% |
| Inadimplentes / valor vencido            |                                                                                                                                                                18 CCIs / R$ 4.630.498,52 (20,88% do saldo) |
| Elegíveis                                |                                                                                                                                                                                  16 CCIs, R$ 10.287.581,96 |
| Devedores / top 5                        |                                                                                                                                                                                                19 / 56,98% |
| Duration / taxa médias ponderadas        |                                                                                                                                                                                  3,365 anos / 13,857% a.a. |
| Data-base                                |                                                                                                                                                                                        31/07/2026 em todas |
| Por veículo (saldo; provisão)            | Real Estate Related: R$ 11.939.920,42; R$ 7.700.266,71 (64,5%) · FIDC HIGH BRAVE: R$ 6.760.399,84; R$ 307.004,23 (4,5%) · B2C: R$ 3.269.733,76; R$ 2.694.472,11 (82,4%) · HIGH REALTY: R$ 204.098,71; R$ 0 |
| Provisão por faixa                       |                       pe: 3 CCIs · 16–30: 12 (R$ 306.654,67) · 31–60: 1 (R$ 126.714,80) · 91–120: 1 (R$ 76.092,16) · 181–210: 1 (R$ 1.486.098,98) · 241–270: 1 (R$ 964.421,92) · +360: 9 (R$ 7.740.035,17) |
| Distribuição de rating                   |                                                                                                                                      AAA 2, AA+ 3, AA 4, A 2, BBB+ 3, BBB 1, BBB- 1, CCC 1, CC 3, C 1, D 7 |
| Cobertura média da nota                  |                                                                                                                                                                            0,5786 (26 CCIs a 0,6; 2 a 0,3) |

**Dez CCIs reais** (entrada → resultado esperado), todas com `fluxo` e `estrutura` sem nota:

| CCI                         |        Saldo |     Garantia |         LTV |  Dias | Nota → banda             | Rating final                            | Faixa → provisão                                                   |
| --------------------------- | -----------: | -----------: | ----------: | ----: | ------------------------ | --------------------------------------- | ------------------------------------------------------------------ |
| `CCI-HB-503193`             |   249.685,03 | 1.083.000,00 |      23,05% |     0 | 97,69 → AAA              | **AAA** (spread 120)                    | pe 0,14% → R$ 349,56                                               |
| `CCI-HB-503181`             |   297.397,64 |   526.789,09 |      56,45% |     0 | 89,13 → AA               | **AA**                                  | **arrastada** para 16–30: 4,71% → R$ 14.007,43                     |
| `CCI-HB-503183`             |   387.896,89 |   669.641,45 |      57,93% |    21 | 67,64 → BBB+             | **BBB+**                                | 4,71% → R$ 18.269,94                                               |
| `CCI-HB-547942`             |   597.243,80 |   610.374,63 |      97,85% |     0 | 58,51 → BBB-             | **BBB-** (piso do grau de investimento) | pe 0,14% → R$ 836,14                                               |
| `CCI-HB-503176`             | 2.854.021,31 | 6.639.488,99 |      42,99% |   598 | 45,10 → B+               | **CC** (teto ≥ 180 dias)                | 100% → R$ 2.854.021,31                                             |
| `CCI-HB-544322`             | 2.660.399,17 | 5.086.945,11 |      52,30% |   182 | 41,62 → B                | **CC** (teto ≥ 180)                     | 181–210: 55,86% → R$ 1.486.098,98                                  |
| `CCI-HB-519427`             | 1.015.608,59 | 1.701.000,00 |      59,71% |   245 | 37,18 → B-               | **CC** (teto ≥ 180)                     | 241–270: 94,96% → R$ 964.421,92                                    |
| `CCI-WH-546863`             |   266.429,13 |   418.444,02 |      63,67% |    97 | 38,12 → B                | **CCC** (teto ≥ 90)                     | 91–120: 28,56% → R$ 76.092,16; **parcelas pagas > total (alerta)** |
| `CCI-WH-335002`             | 1.288.212,79 |   927.936,79 | **138,83%** | 2.232 | 0 → D                    | **D**                                   | 100% → R$ 1.288.212,79                                             |
| `22C00048306` (HIGH REALTY) |   179.600,15 |            — |           — | 1.495 | 0 → D; **cobertura 0,3** | **D**                                   | **sem PDD** → R$ 0                                                 |

**Simulador:** mover o maior devedor (R$ 2.854.021,31, hoje 598 dias, 100%) para a faixa de 1–15 dias baixa a provisão da carteira em R$ 2.792.089,05 (para R$ 7.909.654,00); para 241–270 dias, em R$ 143.842,67.
**Importação:** o arquivo `base_ccis_2026-09-01.json` tem 28 CCIs, 4 veículos e 1 régua (HIGH REALTY `semPdd`); importado em um banco vazio cria 28 CCIs, 4 veículos e **1 versão de metodologia ativa**.
**Testes:** 234 passam (209 existentes + 25 do pacote).

---

## 6. Armadilhas

1. **A nota só vê LTV e dias.** Com DSCR e qualitativos vazios, o rating de 26 CCIs é função de duas variáveis, com cobertura de 60%. AAA e AA+ saem sem análise de fluxo, devedor ou estrutura. A plataforma nova precisa mostrar a cobertura ao lado do rating **e não publicar rating com cobertura baixa**.
2. **Rating D sem default.** Nota baixa por LTV > 130% e atraso de anos dá banda D, que é o mesmo rótulo de "Inadimplente (default)": sete CCIs aparecem como D sem ninguém ter declarado default.
3. **`por_faixa` mente no percentual.** Guarda a faixa da primeira CCI do grupo; com HIGH REALTY (sem PDD) a faixa +360d aparece com 0%.
4. **JSON apaga, planilha preserva.** O mesmo campo em branco tem efeito oposto conforme a porta. E o JSON regrava `veiculo`, `atualizado_em` e tudo que não está fixado.
5. **`updateCciFicha` não fixa `valor_garantia`.** A correção do laudo some na próxima importação; só a aba "Dados do ativo" fixa.
6. **Só 6 chaves protegidas são traduzidas** do painel; as demais (`colLtv`, `colMeses`, `colProxima`) ficam com o nome de origem em `manual_keys`, inertes (a ficha do imóvel usa "completar vazio", não proteção).
7. **CCI que sai do arquivo continua ativa**, com saldo e provisão da última carga. Quitada e não arquivada soma na carteira.
8. **A data-base é por CCI e fica velha:** todas 31/07/2026. `dataBaseDe` devolve "divergente" se os meses diferem.
9. **Provisão sem efeito de garantia.** Imóvel de 20% de LTV e de 130% provisionam igual.
10. **Arrasto por devedor + veículo, pelo nome normalizado.** Grafia diferente do mesmo devedor (a importação já corrigiu "grafado de outro jeito") quebra o grupo; CCI sem devedor é grupo de uma só.
11. **As séries estão no código,** terminam em 06/2026, não têm HIGH REALTY, e o comentário cita uma tabela `CciSerie` que nunca existiu.
12. **12 CCIs em execução sem nenhum marco:** "dias na etapa" desconhecido; o SLA não funciona sem o histórico.
13. **Prazo da execução é meta da mesa,** não prazo legal; trocar um pelo outro dá falsa segurança jurídica.
14. **`codigo_if` vazio** impede o cruzamento com a carteira; e o cruzamento ignora o vínculo do veículo.
15. **O veículo do Real Estate Related FIDC e o da B2C não estão ligados a fundo,** embora ambos tenham carteira.
16. **LTV da carteira inclui no numerador o saldo de CCI sem garantia** (R$ 204 mil): 55,25% contra 54,74%.
17. **Três cálculos do mesmo LTV** (`ltvDe` em `cci-rating.ts`, `ltvImovel` em `cci-colateral.ts` e a garantia total dos KPIs), com o mesmo resultado hoje e três chances de divergir.
18. **O schema aceita qualquer nota qualitativa de 0 a 100,** não só as âncoras que a tela oferece; a justificativa é opcional.
19. **Nenhuma alteração de rating, DSCR ou metodologia guarda o valor anterior,** e nenhuma tem aprovação.
20. **CPF do mutuário viaja em texto livre (`obs`)** e a lâmina e os testes o repetem se não houver máscara. Ele sai mascarado deste pacote.
21. **Foto de teste (1,5 KB) na base,** e a regravação da lista inteira apaga as outras se a tela mandar uma lista incompleta.
22. **Uma CCI de teste (`CCI-TESTE-MANUAL`) foi criada em 23/09/2026 e não está mais na base,** e a trilha não registra a exclusão: o sistema só exclui análise em prospecção, e esta nasceu na carteira. Foi removida por fora da aplicação (não consegui apurar como).

---

## 7. O que NÃO trazer

| Não trazer                                                       | Por quê                                                                | O que substitui                                                                                                 |
| ---------------------------------------------------------------- | ---------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| **As séries como constantes do código**                          | dado em código, sem fonte nem data                                     | séries mensais da servicer como **fatos** (recebido, vencido, saldo por faixa), por veículo, vindas da ingestão |
| **Rating recalculado e nunca gravado**                           | sem histórico, sem "o que sabíamos em"                                 | rating como **resultado de motor versionado**, guardado por data-base e versão da metodologia                   |
| **`rating_manual` e `criterios` como campos soltos**             | sem justificativa, sem autor, sem valor anterior                       | decisão do comitê como **evento** (quem, quando, motivo, aprovação)                                             |
| **`manual_keys` como lista de strings**                          | mistura vocabulário do painel com o do banco; protege campo, não valor | precedência por campo com **vigência** (o arquivo vale desde X; o analista corrigiu em Y)                       |
| **Duas importações com regras opostas para o branco**            | um bug esperando acontecer                                             | **uma** ingestão com a regra "branco não apaga" e relatório de ausentes                                         |
| **`status_manual` em texto livre + `status_hist`**               | etapa sem marco; ciclo derivado de texto                               | eventos de execução datados; etapa atual é o último evento                                                      |
| **`veiculo_nome` como cópia de texto + vínculo por nome exato**  | casa por nome                                                          | veículo como **participação** no lastro, com fundo e **parcela**                                                |
| **`obs` carregando CPF, cedente, emissor e amortização**         | dado estruturado escondido em texto                                    | campos próprios (emissor, tipo de amortização, cedente) e documento do mutuário em cadastro protegido           |
| **Foto e laudo como data URL no banco**                          | §16; sem hash, sem versão                                              | armazenamento de objetos com hash, tipo, autor, data e vínculo (a ficha já limita a 12 fotos e 12 MB)           |
| **Elegibilidade e tetos fixos no código** (90 dias, 100% de LTV) | regra de negócio fora da metodologia versionada                        | parâmetros da metodologia                                                                                       |
| **`situacao` em texto livre**                                    | "ativa" pode virar "ATIVA"                                             | máquina de estados: prospecção → carteira → arquivada, com motivo e data                                        |
| **O motor de provisão sem garantia** como definitivo             | provisiona igual com LTV 20% e 130%                                    | decisão sua (seção 9); o motor atual é gabarito de comparação                                                   |
| **Região por UF vazia e tipologia vazia**                        | dado que nunca chegou                                                  | ficha do imóvel preenchida na origem                                                                            |

---

## 8. Divergências conhecidas com a arquitetura

| Sua regra                                                                                    | O sistema anterior                                                                                        | Como tratar                                                                                                                                                                                                                                                      |
| -------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A CCI é um lastro com identidade própria                                                     | a CCI é o `codigo` da servicer; o CETIP só existe na carteira, e `codigo_if` está vazio                   | identidade do lastro = **CETIP** (a chave da carteira); o código da servicer é um identificador secundário. `codigo_if` é o elo e precisa ser carregado                                                                                                          |
| Verdade nasce de transações e eventos                                                        | saldo, atraso e garantia são **o último estado do arquivo**; o histórico é uma série em código            | cada arquivo da servicer é um **conjunto de fatos datados** (data-base por CCI); o saldo de hoje é derivado                                                                                                                                                      |
| Tudo bitemporal                                                                              | `atualizado_em` é a data-base (vale desde); **não há "soubemos em"**, e importar de novo sobrescreve      | guardar a data de ingestão de cada versão do arquivo                                                                                                                                                                                                             |
| Toda conta é motor puro e versionado                                                         | **é verdade para rating, PDD e indicadores** (puros e testados); a metodologia é versionada em linha nova | **trazer como estão**, com os 234 testes, e acrescentar o histórico do resultado                                                                                                                                                                                 |
| Métrica com definição única                                                                  | LTV em três lugares; `pct_atraso` e `pct_inadimplente` coexistem                                          | catálogo com uma definição por métrica                                                                                                                                                                                                                           |
| Corrigir não apaga                                                                           | `updateCciDados` sobrescreve e só registra "Corrigiu X"; o JSON apaga o branco                            | correção como evento com valor anterior; estorno e novo lançamento                                                                                                                                                                                               |
| Documento e foto em armazenamento de objetos                                                 | data URL em `cci_fotos`                                                                                   | objeto + hash; a regra de redução (1.100 px / JPEG 72%) pode ficar                                                                                                                                                                                               |
| O que não fecha vira pendência com dono                                                      | alertas (`alertasDe`) só informam; ninguém é dono                                                         | pendências com dono: sem garantia (2), parcelas pagas > total (1), 12 sem marco de execução, 28 sem `codigo_if`, 3 veículos sem fundo, data-base de 31/07                                                                                                        |
| Veículo → quem carrega, com parcela                                                          | 1:1, sem parcela; 3 de 4 sem fundo                                                                        | modelar o veículo como participação do fundo no lastro; ligar os 3 que faltam                                                                                                                                                                                    |
| Prospecção de CCIs em Oportunidades                                                          | prospecção é uma situação da própria CCI, sem funil                                                       | funil de oportunidade; a análise usa o mesmo motor e promove o candidato a lastro                                                                                                                                                                                |
| Importação via ingestão                                                                      | duas telas, JSON e planilha, com arquivos que não ficam guardados                                         | ingestão com o arquivo guardado (hash, data, autor) e o mapeamento confirmado versionado                                                                                                                                                                         |
| Sete abas de entidade (Panorama, Carteira, Análise, Resultados, Risco, Governança, Cadastro) | seis abas do painel + cinco da ficha                                                                      | Panorama = KPIs e séries; **Carteira** = lista e execução; **Análise** = critérios, rating e simulador; **Resultados** = provisão e série; **Risco** = LTV, concentração, arrasto; **Governança** = metodologia e decisões; **Cadastro** = dados, imóvel e fotos |

---

## 9. Perguntas em aberto

1. **A provisão deve considerar a garantia?** Hoje 245 dias provisionam 94,96% com LTV de 20% ou de 130%. A régua é do painel; quem a calibrou e ela vale para o fundo, para a gestora ou para os dois?
2. **Quem é o dono do rating e como ele é aprovado?** Hoje gestor ou analista altera sem justificativa. Existe comitê de crédito formal? O "rating do comitê" tem ata?
3. **Rating com cobertura de 60% pode ser publicado?** Hoje AAA e AA+ saem só de LTV e atraso. Qual cobertura mínima?
4. **De onde vem o DSCR?** A servicer não manda e o painel não apura. Sem fonte, o pilar de fluxo nunca entra.
5. **O arquivo da servicer:** onde fica, com que periodicidade chega, e qual é o nome **de exibição** de cada coluna? Hoje só há a assinatura normalizada, e a base importada é de 31/07/2026.
6. **O que deve acontecer com a CCI que some do arquivo?** Arquivar sozinha como "quitada", gerar pendência para o analista, ou nada (o comportamento atual)?
7. **`codigo_if` (CETIP):** onde obter para as 28? Sem ele nenhuma casa com a carteira dos fundos.
8. **Vínculo dos veículos:** `FIDC REAL ESTATE RELATED` é o fundo 57.620.020/0001-82 e `FIM B2C WAREHOUSE` é o 43.961.015/0001-29? E o `FIDC HIGH BRAVE` com 25 posições (R$ 20,5 mi) contra 13 CCIs (R$ 6,76 mi) e PL de R$ 6,8 mi: o resto da carteira são outras CCIs?
9. **HIGH REALTY sem PDD:** a provisão é apurada onde? Quem decide mantê-la fora do modelo?
10. **Prazos legais da execução:** o jurídico tem os prazos vigentes da Lei 9.514/97 depois da Lei 14.711/2023 para codificar? As metas da mesa (5, 30, 30, 10, 30, 15, 365, 60 dias) valem como estão?
11. **"Estoque" e "arrematado":** a CCI que vira imóvel deve passar a existir no Real Estate Assets? Hoje não há ligação, e as 43 unidades de Bella e Belvedere não vêm de CCI.
12. **Séries:** o histórico de recebimento e inadimplência (digitado até 06/2026) é o oficial? Quem o atualiza?
13. **Metodologia:** a versão "1.0 (2026-07)" é a oficial? Posso trazê-la como versão inicial da plataforma, ou o comitê vai recalibrar?
14. **Dados pessoais:** os devedores pessoa física (CPF em `obs`, nome do mutuário) migram para a plataforma nova com que proteção?
15. **Defeitos** (`por_faixa` com 0%, `updateCciFicha` sem fixar `valor_garantia`, JSON que apaga): quer que eu corrija no sistema anterior enquanto ele segue em produção?

---

## 10. Decisões da plataforma nova (24/11/2026)

Respostas do usuário às perguntas 1, 3, 6 e 14 da seção 9. Valem como divergências deliberadas em relação ao sistema anterior.

| Pergunta                      | Decisão                                                                                                                                                                                                        | Efeito na construção                                                                                                                        |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Provisão e garantia        | A régua de 15 faixas e o arrasto entram **como estão**, sem efeito de garantia, como a versão 1.0 da metodologia. O comitê recalibra depois, em versão nova                                                    | Os números de aceitação da seção 5 (provisão de R$ 10.701.743,05) valem como teste. Efeito de garantia, se vier, é parâmetro da metodologia |
| 3. Rating com cobertura baixa | A cobertura aparece ao lado do rating, e abaixo de um **mínimo parametrizado na metodologia** (padrão 80%) o rating é **preliminar**. As 26 CCIs a 60% e as 2 a 30% saem preliminares                          | A nota calculada continua igual (travada pelos testes); o selo "preliminar" é acréscimo                                                     |
| 6. CCI que some do arquivo    | Vira **pendência com dono** para o analista decidir (quitada, cedida, arrematada ou estoque). Até lá a posição fica marcada como não confirmada                                                                | Regra 7 do AGENTS.md; substitui o "nada acontece" do sistema anterior                                                                       |
| 14. Dado pessoal              | O export real (`ccis.json`, `aceitacao.json`) fica **fora do git**, em `gestao-de-ccis/exportacao/privado/` (ignorada pelo `.gitignore`). No repositório ficam só o arquivo anonimizado e a fixture de 28 CCIs | Os testes de aceitação usam a fixture; a importação inicial lê o export da pasta privada                                                    |

Ficam pendentes as perguntas 2, 4, 5, 7 a 13 e 15. Nenhuma delas bloqueia a primeira etapa.

## 11. Andamento da construção

**Etapa 1 (24/11/2026): o lastro CCI no cadastro e os fatos da servicer.** Feita, com a migration `20261124181319_credit_underlyings` (seis tabelas `credit_*`, sem tocar em tabela existente).

- **Identidade:** a CCI é um instrumento do cadastro (categoria `cci`, mesa de crédito). O código da servicer entra como rótulo (`rotulo_fonte`, fonte `sistema_anterior`) e o CETIP como identificador quando o código tem essa forma (as duas de HIGH REALTY). Nenhuma das outras 26 casa com a carteira dos fundos até o CETIP ser carregado: pendência `sem_codigo_if`.
- **Fato da servicer:** uma linha por CCI e data-base, só de acréscimo (reimportar o mesmo arquivo não muda nada; um arquivo corrigido fecha o conhecimento e abre outra linha). O texto livre `obs` virou campos (referência, id da emissão, amortização, cedente); **o documento do mutuário não entrou** nesta etapa (entrou na parte 2 da etapa 4, visível só a quem tem `gerir_credito`).
- **Correção do analista:** linha com vigência e motivo, que vale sobre o fato (`utils/effectiveFact.ts`). As três do `manual_keys` entram com a ressalva de que autor, data e valor da servicer não foram guardados.
- **Execução 9.514:** marcos de acréscimo, com estorno. As 12 CCIs em etapa entram **sem data** (o sistema anterior não guardou nenhum marco): os dias na etapa ficam desconhecidos, nunca inventados. O motor foi portado com os 21 testes do pacote.
- **Veículo:** cadastro com versões e o fundo da plataforma. Só o FIDC HIGH BRAVE está ligado; os outros três viram pendência `veiculo_sem_fundo`.
- **Números de aceitação conferidos** na fixture anonimizada e no export real: 28 CCIs, saldo de R$ 22.174.152,73, garantia de R$ 40.132.462,82 (26 CCIs), valor vencido de R$ 4.630.498,52 (18), 12 CCIs em execução (R$ 13.907.487,59) e o saldo de cada veículo.
- **O que a conferência achou e não estava no pacote:** duas CCIs (`CCI-HB-503176` e `CCI-HB-503180`) têm LTV-alvo e janela de reavaliação do colateral preenchidos. A carga os deixou de fora, com aviso (`campo_nao_carregado`), até a etapa do colateral; entraram na parte 2 da etapa 4.
- **Divergência:** o rótulo da servicer fica com a fonte `sistema_anterior`, porque foi assim que ele chegou. A fonte `servicer` entra com o leitor do arquivo mensal (etapa 3).

**Etapa 2 (24/11/2026): o motor de crédito.** Feita, com a migration `20261124183650_credit_methodology_and_runs` (duas tabelas: a metodologia versionada e as execuções do motor).

- **Portado com os testes do pacote:** rating (29), provisão (20), indicadores e simulador (31) e cruzamento com a carteira (7), mais os da caracterização, agora sobre a fixture anonimizada. São 195 testes no módulo. **Não vieram:** as séries de acompanhamento (eram constantes no código; passam a ser fatos mensais da servicer, na ingestão) e a região por UF (todos os valores estão vazios).
- **Os números de aceitação da seção 5 batem**, na fixture e no banco local: provisão de R$ 10.701.743,05 (48,26%), arrasto de R$ 65.088,14 em 7 CCIs, 16 elegíveis (R$ 10.287.581,96), 19 devedores com os 5 maiores em 56,98%, a distribuição de rating (AAA 2, AA+ 3, AA 4, A 2, BBB+ 3, BBB 1, BBB- 1, CCC 1, CC 3, C 1, D 7) e a cobertura média de 0,5786.
- **A metodologia é dado versionado.** O que o sistema anterior deixava no código (as curvas de nota, os tetos e o corte de elegibilidade de 90 dias e 100% de LTV) agora é parâmetro da versão, e a versão 1.0 foi gravada com a régua de HIGH REALTY sem PDD, que estava em uso. O padrão de fábrica sai do arquivo do pacote por conversão, sem redigitar número.
- **Decisões do usuário aplicadas:** a provisão entra como está (não olha a garantia); o rating é **preliminar** abaixo de 80% de cobertura (as 28 CCIs hoje: 26 a 60% e 2 a 30%).
- **Correções em relação ao sistema anterior, com os testes que as travam:**
  - o percentual por faixa é o **efetivo** (a faixa de mais de 360 dias mostra 97,4%, não o 0% da primeira CCI, que é de um veículo sem PDD);
  - o LTV tem **uma definição só** (saldo ÷ garantia total); o da carteira e o só das CCIs com garantia (55,25% e 54,74%) saem lado a lado;
  - rating D por nota baixa e **default declarado** são campos distintos no resultado;
  - dentro de um grupo de tetos vale só a primeira regra que se aplica (200 dias registram o teto de 180 e não também o de 90), como no original.
- **A execução do motor** guarda as entradas, a versão e a saída, com o hash que a identifica: rodar de novo sobre o mesmo dado devolve a que já existe. A tela lê a execução gravada.
- **Ainda sem lugar para morar (na etapa 2):** o DSCR, as notas qualitativas, o rating do comitê, a elegibilidade manual, o default declarado e a recuperação judicial. O motor os aceita como entrada, e foram para a aba Análise na parte 2 da etapa 4, como decisão com autor, data e motivo.
- **Metodologia nova:** muda por versão nova, não por edição. A tela e a aprovação por outra pessoa vieram na parte 2 da etapa 4 (hoje a aba Metodologia de Operação › CCIs). A capacidade `gerir_credito` roda o motor e escreve as decisões.

**Etapa 3 (24/11/2026): a ingestão do arquivo da servicer.** Feita, **sem migration nova**: o lote guarda o arquivo bruto pelo hash e o mapeamento confirmado nas tabelas da etapa 1, e as pendências vão para a fila de Atividades.

- **Uma ingestão só**, no lugar das duas telas (JSON do painel e planilha) do sistema anterior. A fonte `servicer` entrou no catálogo, com o leitor, o leiaute e a precedência declarados.
- **Uma regra só para o campo em branco** (a pergunta 3 da seção 8): o branco **nunca apaga** o preenchido. O fato novo parte do último fato conhecido e recebe só o que o arquivo trouxe; os campos herdados ficam listados no fato (`carriedFields`) e contados no lote. O zero é valor, não ausência: 0 dias de atraso no arquivo apaga os 30 de antes.
- **Coluna se acha pelo nome** (regra de dado 4): o mapeamento é sugerido pelo cabeçalho, **confirmado por quem envia**, guardado no lote e lembrado para o mesmo leiaute (pela assinatura das colunas). A prévia mostra o plano antes de gravar. O leitor ignora título solto no topo, aceita `(R$)` no cabeçalho, número brasileiro e americano, data `dd/mm/aaaa` e serial do Excel, UTF-8 e Windows-1252.
- **O que não fecha vira pendência com dono** (mesa de crédito, 5 dias úteis), na fila de Atividades, sem duplicar enquanto aberta e resolvida quando o arquivo a resolve:
  - CCI do arquivo **sem cadastro**: espera o cadastro, e **reprocessar** o mesmo arquivo bruto a traz;
  - CCI ativa que **some do arquivo**: fica sem confirmar (decisão de 24/11/2026), e nada é arquivado sozinho; a leitura devolve `confirmada_no_arquivo_mais_recente`;
  - **CETIP novo**: o que a servicer traz e o cadastro não tem vira pendência para o cadastro (o módulo não escreve no cadastro de outro módulo); por script, `--incluir-cetip`;
  - a **servicer discorda de uma correção** do analista: a correção continua valendo, e a divergência é pendência.
- **Recusa do arquivo inteiro** (nada entra): sem linhas com código, ou data-base no futuro. Recusa da linha: sem saldo, sem data-base. Achado sem recusa: código repetido (vale a primeira linha), dias de atraso negativo, emissão ilegível, parcelas pagas acima do total, CETIP com forma inválida.
- **Conferido contra o banco local:** um CSV de julho, no formato brasileiro, com título solto e cabeçalhos com `(R$)`, gerado dos 28 contratos reais, casa as 28 CCIs e não muda nada (0 fatos novos). O Excel (`.xlsx`) não é lido: o envio dele é recusado com a instrução de salvar como CSV.
- **Série mensal de inadimplência por faixa** (acima de 30, 60 e 90 dias), derivada dos fatos de cada data-base e por veículo, no lugar das constantes do sistema anterior. **Não vieram** as séries de recebimento e de rastro: precisam do que foi pago em cada mês, que o arquivo da servicer não traz. O histórico digitado até 06/2026 não foi carregado, porque a pergunta 12 (se ele é o oficial) segue sem resposta.
- **CETIP e `codigo_if`:** a ponte com a carteira dos fundos continua exigindo o CETIP. Quando a servicer o trouxer, a pendência chega ao cadastro; se o CETIP já for de outro cadastro (o XML tem 53 CCIs), a inclusão é recusada e a saída é a proposta de união do cadastro mestre (ADR 0005).

**Etapa 4, parte 1 (24/11/2026): as páginas de leitura da CCI.** Feita, **sem migration**. A lista e a página de uma CCI (Panorama, Carteira › Quem carrega, Análise, Risco com as três sub-abas, Governança e Cadastro) leem o que as etapas 1 a 3 gravaram. Ver `arquitetura-de-paginas.md` › CCIs.

- **A tela lê resultado:** o rating, a nota por pilar e critério, o LTV e a provisão vêm da execução gravada do motor. O formato da execução subiu para 1.1.0, para guardar o LTV e a nota de cada critério; rodar o motor de novo grava a execução no formato novo.
- **O simulador de PDD** é uma rota de cálculo sem gravação (`POST /investment/underlyings/simulation`). Conferido no navegador contra o número do pacote: mover o maior devedor para a faixa de 1 a 15 dias baixa a provisão em R$ 2.792.089,05.
- **A leitura da ficha** passou a trazer os identificadores, as pendências abertas da CCI e o rótulo de cada etapa da execução.
- **Dado pessoal na tela:** a lista e a ficha mostram o nome do devedor, inclusive pessoa física (pergunta 14 da seção 9, sem resposta). A API já exige login; quem vê o quê por papel é decisão pendente.

**Etapa 4, parte 2 (24/11/2026): as escritas do analista, o colateral e a metodologia nova.** Feita, com a migration `20261124193745_credit_analysis_and_collateral` (três tabelas: `credit_analysis_entries`, `credit_collaterals`, `credit_collateral_transfers`). O usuário autorizou definir o desenho da melhor forma e usar os dados sensíveis que existiam. **A CCI virou aba de Operação › Monitoramento** (`/operacao/ccis`), ao lado de Imóveis e Real Estate Equity; a visão Lastros de Ativos saiu.

- **Decisões de análise** (a pergunta 4, de onde vem o DSCR: **do analista, lançado na aba Análise**; a servicer não manda). DSCR, nota de cada critério qualitativo, rating do comitê, elegibilidade manual, default declarado e em recuperação são linhas só de acréscimo, com autor, data e motivo; limpar uma decisão abre uma linha `cleared` (quem limpou e por quê ficam). Entram na exposição que o motor lê, e o formato do motor não mudou (a exposição sem decisão é a mesma de antes, e o hash também). O valor é validado contra a metodologia vigente (a nota qualitativa é uma das âncoras do critério; o rating do comitê, da escala).
- **Segundo olho onde muda o que se publica:** rating do comitê, elegibilidade manual, default declarado e em recuperação abrem um pedido de aprovação (`credito_decisao_analise`) e só valem quando **outra pessoa** aprova; o executor reconfere a metodologia de hoje. DSCR e nota qualitativa entram na hora. Depois de toda escrita o motor reexecuta.
- **Execução 9.514:** registrar a etapa (data não futura nem anterior ao último marco datado) e estornar o marco, com motivo. **Correção de campo:** fixar e soltar, com motivo, valendo da data-base do fato.
- **Colateral e repasses** (a pergunta 6 de `cci-colateral`, portada com revisão): o retido é **o inicial menos os repasses e nunca é gravado**, para não divergir do extrato. Necessário = saldo ÷ LTV-alvo − garantia; excedente = retido − necessário; sem laudo ou sem saldo, nulo (e não "pode devolver tudo"). O retido entra no LTV do motor (uma definição só: saldo ÷ (garantia + retido)). O repasse não pode ser futuro nem maior que o retido, agenda a próxima reavaliação (data + janela, sem estourar o fim do mês) e se corrige por estorno. O LTV do imóvel, o da venda forçada e o deságio do laudo são controle do analista, não métrica do motor.
- **Imóvel e laudo:** valor de venda forçada, data do laudo, UF, localização, tipologia (lista fechada: Home Equity e Financiamento), área e link da pasta (só `http` e `https`).
- **Carga do legado ampliada** (`CREDIT_LOAD_VERSION` 1.1.0): leva a análise preenchida, o colateral, os repasses (`repasses.json`, opcional) e o laudo. Nas 28 CCIs reais só as duas com LTV-alvo e janela entraram (sem retenção, LTV-alvo 70, janela de 3 meses); análise, laudo e repasses estão vazios. A carga **nunca fecha** uma decisão ou um colateral lançados à mão e **nunca estorna** repasse.
- **Dado sensível:** o **documento do devedor** (CPF/CNPJ do texto `obs`, parte já mascarada pela servicer) passou a entrar no fato da CCI (`details.debtorDocument`) e é herdado pelos fatos seguintes. A API só o devolve a quem tem `gerir_credito`; para os outros o campo some. O nome do devedor continua aberto a quem está logado (pergunta 14 segue sem decisão de visibilidade por papel).
- **Metodologia nova** (hoje a aba Metodologia de Operação › CCIs): a tela mostra a versão vigente, a régua e as versões, e propõe uma versão nova mudando **só** cobertura mínima, elegibilidade, arrasto e o percentual de cada faixa. A proposta é validada pelas invariantes do motor e abre um pedido (`credito_metodologia`); a versão só vale quando outra pessoa aprova, e o executor recusa se a vigente mudou desde o pedido. Pesos, pilares, curvas e tetos mudam por revisão, não por este caminho.
- **Defeito achado na conferência no navegador e corrigido:** ao voltar a um estado anterior (estornar um repasse, remover uma decisão), o motor devolvia a execução **antiga** pelo hash e a tela, que lê a mais recente, ficava com o número velho. Agora só reaproveita a execução se ela é a mais recente; senão grava uma nova.
- **Conferido no navegador:** DSCR 1,35 vira nota 82 no critério e a cobertura sobe de 60% para 85%; colateral retido de R$ 300 mil baixa o LTV de 42,99% para 41,13% e o repasse de R$ 100 mil o leva a 41,73%; o pedido do rating do comitê aparece em Aprovações com o antes e o depois e não pode ser aprovado por quem o abriu; a proposta de metodologia lista as mudanças. Tudo o que foi gravado no teste foi desfeito (as linhas ficam no histórico).

**O que continua sem construir:**

1. **Laudo em arquivo, fotos e a lâmina em PDF.** Os dados do laudo estão na tela, mas o arquivo do laudo e as fotos (uma só no export, de 1,5 KB) pedem o armazenamento de documentos, e a lâmina pede gerador de PDF no backend, que não existe. A decisão do sistema anterior de guardar foto em data URL no banco **não** vem.
2. **Prospecção** de CCIs em Oportunidades › Prospecção de ativos: a CCI em prospecção (situação `prospeccao`) ainda não tem ligação com o funil.
3. **Resultados** e **Carteira › Unidades** da CCI: sem conteúdo a mostrar.
4. As perguntas 2, 5, 7 a 13 e 15 da seção 9 seguem sem resposta; nenhuma bloqueou o que foi construído.


## Implantação: o painel descritivo e a alimentação contínua (10/12/2026)

O painel antigo (`painel-credito_v43`) mostrava recebimentos por mês, rastro de inadimplência por safra e saldos por faixa de atraso, mas **só o arquivo mensal da servicer era alimentado por planilha**; as séries de recebimento e de rastro eram **constantes digitadas no código** (até 06/2026) e uma planilha de histórico que reescrevia tudo. O cálculo de TIR ficou como código morto.

O que entrou:

- **Arquivo de pagamentos**, com dois formatos: **por parcela** (código da CCI, vencimento, valor devido, valor pago, data do pagamento, data-base) e **mensal por veículo** (veículo, mês, recebimentos, safra recebida, safra inadimplente). Os dois viram o mesmo fato (`credit_cash_facts`, bitemporal): recebido, safra paga e safra em aberto por veículo e mês.
- **Regras:** coluna pelo nome; o mapeamento é confirmado por quem envia e lembrado no próximo envio; campo em branco herda o conhecido e nunca apaga; zero é valor, não ausência; o veículo desconhecido fica de fora e vira achado; reenviar o mesmo arquivo não muda nada; o bruto é imutável (hash). O mês sem dado é lacuna, não zero.
- **Telas:** o envio (mensal da servicer e pagamentos) em Operação › CCIs, que **não existia** (só havia o endpoint), e os gráficos de recebido, rastro e cobertura.

Divergências e pendências:

- **TIR fica de fora.** Precisa de emissões, recebimentos e saldo terminal por CCI; entra quando o arquivo por parcela estiver rodando e houver o conjunto-ouro para conferir.
- **Histórico até 06/2026 do painel antigo não foi carregado.** Os números dele são digitados, sem fonte; se forem carregados, entram como "sistema anterior, não conferido" e nunca como oficial.
- **Planilha do originador, colunas de região e tipologia e calendário de dados com pendência por mês sem arquivo** ficam para depois.
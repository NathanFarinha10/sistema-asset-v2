# Mapa de módulos: do Sistema Asset para a plataforma

Cada linha é um tema do sistema anterior. Use esta tabela para escrever o **pedido de base**: os arquivos e as seções citadas são o que o chat do sistema anterior vai abrir.

- **Arquivos:** caminhos relativos à raiz do repositório Sistema Asset. Cada domínio lá é um trio `lib/<d>-types.ts`, `-helpers.ts` e `-actions.ts`, com testes em `tests/<d>*.test.ts`.
- **§:** seção do `AGENTS.md` do Sistema Asset.
- **Fase:** a ordem sugerida em `docs/plano/primeiros-90-dias.md`; `F1` é a primeira fatia.

## Núcleo: carteira, cadastro, ingestão

| Tema | Arquivos no Sistema Asset | § | Destino na plataforma | Fase | Não trazer |
| --- | --- | --- | --- | --- | --- |
| Leitura do XML ANBIMA | `lib/anbima-parser.ts`, `lib/anbima-types.ts`, `tests/anbima*.test.ts` | 18, 20 | Ingestão › adaptador ANBIMA; o XML vira **ABOR** | F1 | Gravar a foto como posição oficial do IBOR |
| Carteiras, consolidação e classe | `lib/carteiras-*`, `tests/ativos-consolidados.test.ts`, `tests/carteira-*.test.ts` | 18, 23, 24 | Motor de posição e valor; Operação › Fundos e Ativos; Dashboard › Visão da gestora | F1 | Consolidado calculado na leitura; escolha da carteira por CNPJ |
| Cadastro mestre de ativos | `lib/ativos-*`, `lib/ativos-sync.ts`, `tests/cadastro-ativos.test.ts` | 29 | Cadastro › Instrumentos (com moldes e correspondência de códigos) | F1 | A chave pelo "campo que vier preenchido" (`assetIdKey`) como identidade |
| Fichas de crédito e de fundo investido | `lib/credito-monitor-*`, `lib/fundos-monitor-*` (tabelas `credit_asset_tags`, `invested_fund_tags`) | 18, 19 | Campos do instrumento e do emissor; aba Análise do ativo | F1 (dado manual) | Tabela de ficha por tela |
| Memória de cálculo | `lib/memoria-calculo-*`, `tests/memoria-*.test.ts` | 20, 22 | Ingestão › adaptador de histórico; **saldo inicial** marcado como reconstrução | F2 | A emenda memória/XML como regra de cálculo |
| Carteira manual | `lib/carteira-manual-*`, `tests/carteira-manual.test.ts` | 13 | Lançamento manual no livro, com aprovação | F2 | Foto digitada como posição |
| Correções de PU, taxa e quantidade | `lib/override-historico.ts`, `lib/carteira-sync.ts` | 18 | Preço manual (Backoffice › Preços) ou estorno no livro; histórico bitemporal | F2 | Override "visual" que diverge do número gravado |
| Fechamento do dia | `lib/fechamento-types.ts`, `components/fechamento-do-dia.tsx`, `tests/fechamento.test.ts` | — | Backoffice › Fechamento do dia; Dashboard › Dia da operação | F2 | — |
| Taxas apropriadas | `lib/taxas-fundo.ts` | — | Motor de cota gerencial; receita da gestora | F2 | — |
| Comparação D-1 | `lib/carteira-comparacao.ts` | — | Reconciliação e "comparar datas" | F2 | — |
| Eventos de cota (amortização, rendimento, grupamento) | `lib/eventos-cota-*`, `ajustarCotaPorEventos` em `carteiras-helpers`, `tests/eventos-de-cota.test.ts`, `tests/eventos-cota-lista.test.ts` | 20, 21, 22 | Backoffice › Eventos (com aprovação); motor de performance | F2 | Inferência de evento pela queda da cota como verdade (vira só sugestão) |
| Detecção de negociações | `lib/asset-trades-*`, `tests/asset-trades.test.ts` | 27 | **Substituída pelo livro de transações.** Sobrevive só como verificação na reconciliação | — | A dedução inteira |
| Extrato do fundo | `lib/extrato-*`, `tests/extrato.test.ts` | 27 | Aba Carteira › Extrato (o próprio livro) | F2 | Extrato deduzido |

## Investimento: mesas, trading e controle

| Tema | Arquivos no Sistema Asset | § | Destino na plataforma | Fase | Não trazer |
| --- | --- | --- | --- | --- | --- |
| Esteira de operações | `lib/esteira-*`, `components/esteira/`, `tests/esteira.test.ts` | 28 | Trading › Esteira; a boleta nasce dela | F3 | Classificação "fora da esteira" pela foto (vira quebra da reconciliação) |
| Pré-trading e comitê | `lib/pretrade-*`, `lib/comite-*`, `lib/committee-pdf.ts`, `tests/pretrade.test.ts`, `tests/comite-esg.test.ts` | 11 | Trading › Simulador e Comitê | F3 | — |
| Enquadramento (CVM, ANBIMA, regulamento) | `lib/compliance-*` (testes junto de `tests/pretrade.test.ts`) | 11 | Controle › Enquadramento; sub-aba do fundo | F3 | — |
| Liquidez | `lib/liquidez-*` | 12 | Controle › Liquidez; aba Risco do fundo | F3 | Duas definições de "caixa de hoje" |
| Resgates programados (passivo) | `lib/resgates-*`, `tests/resgates*.test.ts` | 12 | Backoffice › Passivo; escada de liquidez | F3 | — |
| Cotistas | `lib/cotistas-*`, `lib/cotistas-pdf.ts` | — | Cadastro › Pessoas (papel cotista); Operação › Cotistas | F3 | — |
| Performance e benchmark | `lib/performance-*`, `janelaComparavel`/`retornoEntre` em `carteiras-helpers`, `tests/performance*.test.ts` | 23 | Motor de performance; Controle › Performance; aba Resultados | F2 | — |
| Risco do fundo | `lib/relatorio-risco-*` e a aba de risco do fundo | — | Motor de risco; Controle › Risco | F3 | — |
| Demonstrações (contábil e gerencial) | `lib/demonstracoes-*` | — | Aba Resultados › Contábil e Gerencial | F4 | — |
| FIDC (relatório, covenants, subordinação) | `lib/fidc-*`, `components/fund-fidc-tab.tsx` (sem tela hoje) | — | Aba Risco do FIDC › Subordinação e covenants | F4 | — |
| Governança do fundo | `lib/governanca-*`, `tests/governanca.test.ts` | 25 | Aba Governança; Atividades › Agenda | F3 | Arquivo dentro do banco (vai para armazenamento de objetos) |

## Lastros e especialidades

| Tema | Arquivos no Sistema Asset | § | Destino na plataforma | Fase | Não trazer |
| --- | --- | --- | --- | --- | --- |
| CCIs: base da servicer e importação do painel | `lib/cci-import-*`, `lib/cci-actions.ts`, `lib/cci-types.ts` | 14 | Mesa de crédito › Base da servicer (via ingestão); CCI é **lastro** | F4 | Base isolada sem ligação com o ativo que a carrega |
| CCIs: rating, PDD, simulador, indicadores, séries | `lib/cci-rating*`, `lib/cci-pdd*`, `lib/cci-metodologia-padrao.ts`, `lib/cci-indicadores.ts`, `lib/cci-series*`, `tests/cci*.test.ts` | 14 | Motor de crédito (vale para todo instrumento de fluxo); metodologia versionada | F4 | — |
| CCIs: execução 9.514, colateral, fotos, lâmina | `lib/cci-execucao.ts`, `lib/cci-colateral*`, `lib/cci-lamina-pdf.ts` | 14, 16 | Página do lastro (Risco › Execução 9.514; Carteira › extrato do colateral; Análise › laudo e fotos) | F4 | Foto em data URL no banco |
| PE imobiliário: empreendimentos, projeção, DCF, curva de obra, financiamento | `lib/pe-imob-*`, `lib/imovel-engine.ts`, `lib/capital-control.ts`, `tests/pe-*.test.ts`, `tests/capital-control.test.ts` | 15 | Mesa de real estate › Empreendimentos; empreendimento é **lastro** ligado à participação na SPE | F4 | Métrica do book somada (o book soma fluxos) |
| PE imobiliário: books | `lib/pe-imob-*` (consolidado) | 15 | Operação › Portfólios | F4 | — |
| PE imobiliário: organograma | `lib/pe-imob-diagrama.ts` | 15 | Mesa de real estate › Organograma (prancha livre, não altera cadastro) | F5 | — |
| PE imobiliário: dívida e waterfall (sem tela) | `lib/imob-debt.ts`, `lib/waterfall.ts`, `tests/waterfall.test.ts` | pend. 6 | Motor de projeção (quando a tela voltar) | F5 | — |
| Imóveis: unidades, documentos, linha do tempo, propostas | `lib/imoveis-*`, `lib/imovel-pdf.ts`, `tests/imoveis-fluxo.test.ts` | 16 | Unidade é **lastro**; Mesa de real estate › Estoque e comercial | F4 | Documento dentro do banco |

## Comercial, atividades e gestão

| Tema | Arquivos no Sistema Asset | § | Destino na plataforma | Fase | Não trazer |
| --- | --- | --- | --- | --- | --- |
| CRM (Investment Solutions, Fundos Discricionários) | `lib/crm-*`, `components/crm/` | — | Oportunidades | F5 | — |
| Viabilidade de produtos | `lib/product-*`, `lib/product-engine.ts`, `lib/product-pdf.ts` | — | Oportunidades › Novos produtos | F5 | — |
| Atividades e filas por área | `lib/tarefas-*`, `tests/fila-atividades.test.ts` | 26 | Atividades (Minhas tarefas, Filas) | F3 | — |
| Usuários e permissões | `lib/usuarios-*`, `scripts/scan-guards.mjs`, `tests/permissoes.test.ts`, `tests/seguranca.test.ts` | 3 | Gestão › Usuários e acessos (+ escopo por fundo e mesa) | F1 | — |
| Auditoria | `lib/audit.ts` | — | Gestão › Auditoria (além da trilha bitemporal) | F2 | — |
| Big Numbers (AUM, receita, captação, gestora) | `receitaDeGestao`, `captacaoLiquidaMensal`, `gestorasDosFundos` em `lib/carteiras-helpers.ts`; `tests/receita-gestao.test.ts`, `tests/gestoras.test.ts` | 24 | Dashboard › Visão da gestora; página da gestora | F2 | — |
| Mercado (índices, Focus, curvas) | `lib/market-*` | — | Cadastro › Índices e curvas; Dashboard › Mercado | F2 | — |
| Relatórios PDF | `lib/pdf-kit.ts`, `lib/relatorio-mensal-*`, `lib/*-pdf.ts` | 17 | Gestão › Relatórios; o kit PDF é reaproveitável | F4 | — |
| Research (fora do ar) | `lib/research-*` | — | Emissor › Análise; Mercado | F5 | — |

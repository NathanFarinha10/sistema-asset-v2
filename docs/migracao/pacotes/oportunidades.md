# Pacote de migração: Oportunidades

Resposta ao pedido de base "Oportunidades". Cobre:

- o CRM de Investment Solutions e de Fundos Discricionários (`lib/crm-*`,
  `components/crm/`), inclusive a estruturação de fundos, os fundos
  operacionalizados e a lâmina;
- a viabilidade de novos produtos (`lib/product-*`, `product-engine`,
  `product-pdf`);
- o que existe de Relações com Investidores (relatório mensal e extrato do
  cotista).

- **Origem:** Sistema Asset em 16/11/2026, branch `main` sobre o commit
  `71a611b`. O CRM e o Market Funds estão commitados (`6cb1b84`, `e807f13`).
- **Números conferidos no banco de produção** com um script só de leitura. Nada
  foi gravado.

## Resumo honesto

| Página                                                  | Situação                                                                                                                                                                                                                 |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **CRM** (Investment Solutions e Fundos Discricionários) | Vazio. As 20 tabelas do CRM têm **0 linhas**, salvo o bucket "Módulo" e as suas 4 opções. Os fundos operacionalizados foram marcados e desmarcados em teste em 01/09/2026; hoje são 0                                    |
| **Novos Produtos**                                      | Há **3 simulações** gravadas. Uma é real: **"FIDC High Brave"**, 20/07/2026. O motor é puro e **não tinha teste**; este pacote traz 11 testes novos com essa simulação como gabarito                                     |
| **Prospecção de Ativos**                                | **Não existe.** "Prospecção" no sistema é prospecção de **clientes** (leads do CRM). O ativo nasce direto na solicitação da esteira                                                                                      |
| **Relações com Investidores**                           | A página é "em desenvolvimento". O que existe é o **relatório mensal em PDF** gerado na página do fundo e o **extrato do cotista** (pacote `cotistas`). Não há portal, envio, calendário nem controle do que foi enviado |

## Arquivos que acompanham o pacote (pasta `oportunidades/`)

| Arquivo                                                                                                   | O que é                                                                                                                                                          |
| --------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `codigo/product-types.ts.txt`, `product-engine.ts.txt`, `product-actions.ts.txt`, `product-pdf.ts.txt`    | O motor de viabilidade inteiro, as actions e o PDF                                                                                                               |
| `codigo/product-engine-caracterizacao.test.ts.txt`                                                        | **Novo:** 11 testes, todos passando contra o código atual. Usam o FIDC High Brave como gabarito, travam as regras do motor e marcam três defeitos                |
| `codigo/crm-shared-types.ts.txt`, `crm-types.ts.txt`, `crm-actions.ts.txt`                                | Empresas, contatos, buckets (etiquetas e etapas), tarefas comerciais, colunas, histórico de etapa                                                                |
| `codigo/crm-funds-types.ts.txt`, `crm-funds-helpers.ts.txt`, `crm-funds-actions.ts.txt`                   | Estruturação de fundo: modelo de 6 fases, 15 etapas e 57 atividades; participantes; partes relacionadas; custos; progresso e SLA                                 |
| `codigo/crm-operacionais-types.ts.txt`, `crm-operacionais-actions.ts.txt`, `crm-operacionais.test.ts.txt` | Fundos operacionalizados (só o CNPJ; nome e PL vêm da carteira) e os 6 testes                                                                                    |
| `codigo/crm-lamina-pl.ts.txt`, `lamina-trecho.tsx.txt`                                                    | A lâmina: lê a planilha "BD - Rent. PB" e **guarda no navegador** (`localStorage`)                                                                               |
| `codigo/funil-etapas-trecho.tsx.txt`                                                                      | As etapas padrão de cada funil                                                                                                                                   |
| `codigo/crm-modules.ts.txt`, `crm-recurrence.ts.txt`                                                      | Módulos do CRM e a recorrência de tarefa do CRM (pacote `atividades`)                                                                                            |
| `codigo/relatorio-mensal-types.ts.txt`, `relatorio-mensal-actions.ts.txt`, `relatorio-mensal-pdf.ts.txt`  | O relatório mensal do fundo                                                                                                                                      |
| `codigo/exportar-oportunidades-plataforma.ts.txt`                                                         | O script que gerou a exportação                                                                                                                                  |
| `exportacao/oportunidades.json`                                                                           | Contagens das 21 tabelas, buckets e opções, fundos operacionalizados, trilha de auditoria                                                                        |
| `exportacao/simulacoes.json`                                                                              | As 3 simulações. Para cada uma: premissas gravadas e normalizadas, autor, datas e o resultado do motor (resumo, classes, DRE somada do horizonte, marcos anuais) |

---

## 1. Regras de negócio

O CRM e o motor de produto não têm seção no AGENTS.md; as regras estão no
código. Quando há caso real, ele está citado.

| #   | Regra                                                                                                                                                                                                                                                                         | Onde                                                     | Caso real                                                                                                    |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| 1   | **O fundo operacionalizado guarda só o CNPJ.** Nome e PL vêm da carteira importada, ao vivo.                                                                                                                                                                                  | `crm_operational_funds`                                  | Copiar o PL criaria uma segunda verdade que envelhece a cada importação, e o PL é o número que o painel soma |
| 2   | **O PL somado dos operacionalizados diz quantos ficaram de fora.** O fundo sem carteira entra como zero e é contado em `sem_carteira`.                                                                                                                                        | `somarPL` (testado)                                      | Sem isso, o total parece fechado quando não está                                                             |
| 3   | **O fundo em estruturação pertence a uma área** (Investment Solutions ou Fundos Discricionários).                                                                                                                                                                             | `crm_funds.area` (commit `6cb1b84`)                      | Sem a área, as duas telas mostravam a mesma lista: "seriam a mesma tela em dois lugares"                     |
| 4   | **O funil de cada módulo é uma etiqueta de escolha única** ("etapa_<área>") com opções padrão. Ela é criada ao abrir a tela e pode ser editada.                                                                                                                               | `module-page`, `ensureKanbanBucket`                      | —                                                                                                            |
| 5   | **O vínculo de uma empresa a uma área é a opção do bucket "Módulo".** Sem a opção, a aba Cadastros da área filtrava por um valor inexistente e mostrava lista vazia sem dizer por quê.                                                                                        | `ensureModuleOption`                                     | Opções criadas em 01/09/2026 e 16/09/2026                                                                    |
| 6   | **Mudar a coluna de uma tarefa grava o histórico** (de onde, para onde, quem, quando). Criar a tarefa já numa coluna também grava.                                                                                                                                            | `crm_task_stage_history`                                 | —                                                                                                            |
| 7   | **A estruturação de um fundo nasce de um modelo de 6 fases** (planejamento, documentação, registro CVM e CNPJ, operacional, compliance e risco, captação e início). O progresso é atividades concluídas ÷ total. A fase atual é a primeira com atividade aberta.              | `FUND_PIPELINE_TEMPLATE`, `fundProgress`, `currentPhase` | —                                                                                                            |
| 8   | **Troca de responsável na atividade de estruturação guarda quantos dias ficou com cada um** (`days_held`).                                                                                                                                                                    | `crm_fund_activity_history`                              | —                                                                                                            |
| 9   | **Custo de estruturação** é fixo (R$) ou percentual do PL, por período (mensal, trimestral, semestral, anual), anualizado por períodos por ano.                                                                                                                               | `costAnnualValue`                                        | —                                                                                                            |
| 10  | **No motor de viabilidade, a taxa mensal é a equivalente composta da anual**, (1 + a)^(1/12) − 1, para meta, ativo, perda, caixa e taxas.                                                                                                                                     | `product-engine`                                         | Travado no teste: a sênior a 16,5% a.a. chega a 116,5 em 12 meses                                            |
| 11  | **A cascata paga a meta da sênior, depois a da mezanino (ou única), e a subordinada fica com o resíduo.** Com resultado negativo, a sênior e a mezanino ficam com zero e a subordinada absorve.                                                                               | `waterfall`                                              | —                                                                                                            |
| 12  | **Simulação antiga ganha os padrões do que falta** (`normalizeAssumptions`), em vez de quebrar.                                                                                                                                                                               | `product-engine`                                         | —                                                                                                            |
| 13  | **A lâmina lê a planilha pela legenda da linha 1** (D = data, A = rentabilidade, C = cartões, P = pizza, NA = ignora), não pelo nome da coluna.                                                                                                                               | `laminas-panel`                                          | —                                                                                                            |
| 14  | **A lâmina em PDF é captura de um cartão HTML** (html2canvas), não documento montado: é a exceção declarada ao kit de PDF.                                                                                                                                                    | §17                                                      | —                                                                                                            |
| 15  | **Quem pode alterar:** CRM, `manage_crm` (gestor, analista, operacional); simulação de produto, `manage_products` (gestor, analista). A leitura é livre para quem está logado (§3). Até 16/11/2026, **quatro actions do CRM gravavam sem trava** (armadilha 1, já corrigida). | §3                                                       | —                                                                                                            |

---

## 2. Funções puras e testes

| Função                                                                                                                       | Arquivo                      | Teste                                               |
| ---------------------------------------------------------------------------------------------------------------------------- | ---------------------------- | --------------------------------------------------- |
| `defaultAssumptions`, `normalizeAssumptions`, `runProjection` (com `waterfall`, `irrMonthly` e `npv` internas)               | `product-engine`             | **`product-engine-caracterizacao.test` (11, novo)** |
| `somarPL`, `formatCnpj`                                                                                                      | `crm-operacionais-types`     | `crm-operacionais.test` (6)                         |
| `costAnnualValue`, `annualToPeriod`, `fundProgress`, `currentPhase`, `generalSlaDays`, `stageAverageSla`, `participantLabel` | `crm-funds-helpers`          | nenhum                                              |
| `generateRecurrenceDates`                                                                                                    | `crm-recurrence`             | nenhum (pacote `atividades`)                        |
| Leitura da planilha da lâmina (`parseWorkbook`)                                                                              | `laminas-panel` (componente) | nenhum                                              |

### O motor de viabilidade, passo a passo (`runProjection`)

**Entradas** (`ProductAssumptions`):

| Grupo            | Campos                                                                                                                                                                         |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Tipo e horizonte | FIDC ou FII; horizonte em meses; data de início                                                                                                                                |
| Classes          | Tipo (sênior, mezanino, subordinada, única); meta = benchmark (CDI, IPCA ou pré) + spread; capital inicial; captação mensal e por quantos meses                                |
| Mercado          | CDI e IPCA a.a., fixos no horizonte                                                                                                                                            |
| Carteira         | Ativos com peso relativo, tipo de rendimento (CDI+, IPCA+, pré), spread e perda a.a.; % do PL alocado (o resto é caixa); % do CDI que o caixa rende; valorização a.a. (só FII) |
| Taxas e custos   | Administração, gestão e custódia (% a.a. sobre o PL); performance (% sobre o excesso de um benchmark); auditoria e outros (R$/mês); estruturação (R$, no mês 1)                |
| Distribuição     | Mensal ou não; % do resultado                                                                                                                                                  |

**A cada mês:**

1. **Captação:** cada classe compra cotas na cota corrente (começa em 100).
2. **Receita:** PL antes do resultado × % alocado, repartido pelos pesos. Cada
   ativo rende (índice + spread) mensalizado. O caixa rende % do CDI. No FII há
   valorização.
3. **Perda:** investido × perda mensalizada. **No FII é sempre zero.**
4. **Despesas:** taxas sobre o PL antes do resultado, mais os custos fixos, a
   estruturação no mês 1 e a performance.
5. **Resultado líquido** = margem financeira (receita + perda) − despesas.
6. **Cascata** (regra 11). A cota de cada classe anda pelo resultado ÷ PL dela.
7. **Distribuição** (se ligada): % do resultado **de cada classe** sai da cota.
8. **Indicadores:** subordinação = (mezanino + subordinada) ÷ PL; índice do
   fundo; índice do CDI.
9. **No último mês**, o PL é "resgatado" para fechar os fluxos da TIR.

**Saídas:**

- mês a mês: DRE, balanço, fluxo de caixa e classes;
- resumo: PL final, captado, distribuído, retorno acumulado e anualizado, CDI
  acumulado, subordinação final, TIR do fundo;
- por classe: cota final, retorno, retorno a.a., benchmark, spread realizado e
  **TIR** mensal por bisseção, anualizada.

**O que o motor não é:**

- **não é DRE da gestora.** A taxa de gestão é despesa do fundo; não há receita
  da gestora, rebate nem custo da casa;
- **não há "carteira-alvo" com vencimentos.** A carteira é uma alocação
  percentual que se reequilibra todo mês.

---

## 3. Modelo de dados e contagens (16/11/2026)

| Tabela                                                                                                                   | O que guarda                                                                                                                                                                                                                                                                    | Linhas                                                                               |
| ------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `crm_companies`                                                                                                          | Empresa ou pessoa: nome, **tipo** (lead, cliente, parceiro), **situação** (aberto, ganho, perdido), parceiro PF/PJ, notas                                                                                                                                                       | **0**                                                                                |
| `crm_contacts`                                                                                                           | Contato **da empresa**: nome, cargo, telefone, e-mail, notas                                                                                                                                                                                                                    | **0**                                                                                |
| `crm_buckets` / `crm_bucket_options`                                                                                     | Etiquetas configuráveis (única ou múltipla): o "Módulo" e as etapas de funil "etapa_<área>"                                                                                                                                                                                     | **1 / 4** (só "Módulo": Prospecção, Investment Solutions, Market Funds, Operacional) |
| `crm_company_bucket_values`                                                                                              | Etiqueta de cada empresa, e por isso **a etapa do funil**                                                                                                                                                                                                                       | **0**                                                                                |
| `crm_tasks` (+ `crm_task_columns`, `crm_company_task_columns`, `crm_task_stage_history`)                                 | Tarefa comercial: prazo, prioridade, área, responsável, empresa, contato, coluna do quadro, recorrência; colunas por área; empresa numa coluna; histórico de coluna                                                                                                             | **0** em todas                                                                       |
| `crm_funds`                                                                                                              | Fundo em estruturação: tipo, área, início, situação, dono; campos **em texto livre** (estrutura, coordenador, oferta, público-alvo, **previsão do montante inicial**, prazo, taxas, outros custos, **PL**, custos); CNPJ; gestor, administrador e custodiante (empresas do CRM) | **0**                                                                                |
| `crm_fund_participants`, `crm_fund_phases`, `crm_fund_stages`, `crm_fund_activities`, `crm_fund_subtasks` (+ históricos) | Quem participa (por papel); fases, etapas, atividades e subtarefas do cronograma de estruturação                                                                                                                                                                                | **0** em todas                                                                       |
| `crm_fund_related_parties`                                                                                               | Prestador, investidor PF ou escritório ligados ao fundo                                                                                                                                                                                                                         | **0**                                                                                |
| `crm_fund_costs`                                                                                                         | Custos do fundo (fixo ou %, por período)                                                                                                                                                                                                                                        | **0**                                                                                |
| `crm_operational_funds`                                                                                                  | CNPJ de fundo operacionalizado por Investment Solutions                                                                                                                                                                                                                         | **0** (4 eventos de teste em 01/09/2026)                                             |
| `product_simulations`                                                                                                    | Nome, tipo e premissas em JSON                                                                                                                                                                                                                                                  | **3**                                                                                |

**Dado manual a trazer: só as simulações**, e só a real com certeza. A lâmina
não está no banco (armadilha 3).

| Simulação           | Tipo | Criada em      | Autor          | Observação                                     |
| ------------------- | ---- | -------------- | -------------- | ---------------------------------------------- |
| FIDC Teste          | FIDC | 07/07/2026     | Nathan Farinha | Premissas padrão do motor                      |
| FII Top             | FII  | 07/07/2026     | Nathan Farinha | Premissas padrão do motor                      |
| **FIDC High Brave** | FIDC | **20/07/2026** | Nathan Farinha | **Premissas próprias: é a do fundo FIDC HIGH** |

---

## 4. Fontes

| Dado                                       | Fonte                                                                                                                                                                                                                                                                            | Exemplo real                                  |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| Empresas, contatos, tarefas e estruturação | Digitação no CRM. Há exportação para CSV/Excel (`crm-export`), não importação                                                                                                                                                                                                    | Nenhum registro                               |
| Etapas do funil                            | Código (opções padrão), editáveis na tela                                                                                                                                                                                                                                        | Ver a pergunta "etapas"                       |
| Simulações                                 | Digitação na tela de Novos Produtos                                                                                                                                                                                                                                              | FIDC High Brave                               |
| Lâmina                                     | **Planilha Excel** carregada na tela, aba **"BD - Rent. PB"**: linha 1 com a legenda (D, A, C, P, NA), linha 2 com os rótulos, uma linha por mês a partir da 3. Lidos: data, rentabilidade do mês e acumulada, PL e composição. Os dados ficam **no navegador** de quem carregou | Não há cópia no sistema; a planilha é da área |
| PL dos operacionalizados                   | Carteira importada (XML e memória)                                                                                                                                                                                                                                               | —                                             |
| Relatório mensal                           | Carteira, demonstrações, liquidez, cotistas e ficha do fundo                                                                                                                                                                                                                     | Gerado na página do fundo                     |

---

## 5. Números de aceitação

### Simulação real: FIDC High Brave

**Premissas**, como gravadas (as completas estão em `simulacoes.json`):

- FIDC, 48 meses desde 01/08/2026, CDI 14,25% e IPCA 4,64% a.a.
- **Classes:**

  | Classe      | Meta        | Capital  |
  | ----------- | ----------- | -------- |
  | Sênior      | CDI + 2,25% | R$ 18 mi |
  | Mezanino    | CDI + 3,25% | R$ 6 mi  |
  | Subordinada | resíduo     | R$ 6 mi  |

- **Carteira:** 95% alocada.
  - "Carteira Atual": peso 24,1, IPCA + 16,34%, perda de 2% a.a.
  - "Pipeline": peso 75,9, IPCA + 16%, perda de 2% a.a.
  - O caixa rende 95% do CDI.
- **Taxas e custos:** administração 0,18%, gestão 0,50%, custódia 0,10%;
  auditoria R$ 3.000/mês e outros R$ 2.900/mês; sem performance, sem
  estruturação e sem distribuição.

**Resultado** (motor atual, travado no teste novo):

| Item                                        | Valor            |
| ------------------------------------------- | ---------------- |
| PL final                                    | R$ 56.279.314,53 |
| Retorno acumulado / a.a.                    | 87,60% / 17,03%  |
| CDI acumulado                               | 70,38%           |
| TIR do fundo                                | 17,42% a.a.      |
| Subordinação final (mezanino + subordinada) | 41,08%           |

| Classe      | Cota final | Retorno a.a. | Spread realizado | TIR a.a. |
| ----------- | ---------- | ------------ | ---------------- | -------- |
| Sênior      | 184,21     | 16,50%       | 2,25 p.p.        | 16,88%   |
| Mezanino    | 190,61     | 17,50%       | 3,25 p.p.        | 17,90%   |
| Subordinada | 194,76     | 18,13%       | 3,88 p.p.        | 18,55%   |

| DRE do horizonte (48 meses)                                                                          | R$                |
| ---------------------------------------------------------------------------------------------------- | ----------------- |
| Receita dos ativos                                                                                   | 29.919.770,84     |
| Receita do caixa                                                                                     | 1.058.948,62      |
| Perdas                                                                                               | −3.124.158,40     |
| Margem financeira                                                                                    | 27.854.561,06     |
| Despesas (adm 298.430,16; gestão 827.761,10; custódia 165.855,27; auditoria 144.000; outras 139.200) | −1.575.246,53     |
| **Resultado líquido**                                                                                | **26.279.314,53** |

Marcos (PL total): mês 1 R$ 30,39 mi; mês 12 R$ 35,09 mi; mês 24 R$ 41,07 mi;
mês 36 R$ 48,07 mi; mês 48 R$ 56,28 mi.

A **TIR da classe** sai acima do retorno a.a. (16,88% contra 16,50% na sênior)
porque o fluxo do aporte é descontado como se fosse do fim do mês 1 (`npv`
começa em i + 1). A diferença é de convenção, não de conta, mas aparece na tela
como dois números diferentes para a mesma classe.

### Funil

Não há nenhuma empresa, nenhum fundo em estruturação e nenhuma tarefa. **A
contagem por etapa, em qualquer data, é zero.** As etapas de funil
("etapa_<área>") nem chegaram a ser criadas no banco: elas nascem ao abrir a
visão em quadro, e isso nunca aconteceu.

---

## 6. Armadilhas

1. **Escritas sem trava passavam pelo verificador.** `cancelRecurrence`,
   `renameTaskColumn`, `ensureModuleOption` e `ensureKanbanBucket` gravavam sem
   `assertCapability`, e `npm run check:rbac` não as via porque `cancel`,
   `rename` e `ensure` não estavam na lista de verbos dele. **Corrigido em
   16/11/2026** no sistema anterior: as quatro têm trava, e os verbos entraram
   no verificador. Na plataforma nova, a lição é que um verificador por prefixo
   de nome é frágil; a trava deve ser estrutural (toda escrita passa por um
   ponto único que exige a capacidade).
2. **Dois quadros de funil para a mesma empresa.** A etapa é uma etiqueta
   (`crm_company_bucket_values`, quadro "companies-kanban") **ou** a posição da
   empresa numa coluna de tarefas (`crm_company_task_columns`, quadro
   "companies-columns-kanban"). Além disso, a situação "ganho/perdido" é outro
   campo, independente da etapa "Fechado/Perdida". A mesma empresa pode estar
   "Fechado" no funil e "aberto" na situação.
3. **A lâmina vive no navegador.** A planilha lida fica no `localStorage` de quem
   a carregou. Outro computador, outro usuário ou o navegador limpo não veem
   nada. O "PL" que o painel de Fundos Discricionários mostra (`useLaminaPLMap`)
   sai **dali**, e não da carteira. O mesmo fundo mostra PLs diferentes em
   máquinas diferentes.
4. **Os números da estruturação são texto livre.** "PL", "Previsão do montante
   inicial", taxas e custos são `String`, e o painel converte com
   `parsePLNumber`. "R$ 50 mi", "50.000.000" e "50MM" são três leituras.
5. **O motor não tem perda de crédito no FII** (perda informada é ignorada) e
   **compara qualquer produto com o CDI**, mesmo o FII de meta IPCA (teste
   "defeito").
6. **A performance é mensal**, sobre a margem antes das despesas, sem marca
   d'água (teste "defeito").
7. **A perda maior que a subordinada deixa o PL dela negativo**, e a sênior
   nunca perde: a cota fica parada em 100 (teste "defeito"). Num FIDC com
   inadimplência alta, o motor diz que a sênior está protegida quando não está.
8. **A simulação não tem versão.** Salvar sobrescreve as premissas (só o nome e
   a data mudam). Não há autor da alteração, não há comparação de cenários, e a
   edição **não vai para a auditoria** (só criar e excluir vão).
9. **"Prospecção" é ambígua.** No CRM é prospecção de cliente (lead); no pedido
   da plataforma nova é de ativo. São coisas diferentes.

---

## 7. O que NÃO trazer

| Não trazer                                                                            | Por que existia                                                                                | Trazer no lugar                                                                                  |
| ------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| A camada "formato legado do Supabase" (`crm-types` em snake_case traduzido na action) | O CRM foi portado de outro sistema (Supabase), e a tradução manteve os componentes sem mudança | Tipos do domínio da plataforma nova                                                              |
| Buckets genéricos como etapa de funil                                                 | Era o mecanismo de etiqueta do sistema de origem                                               | Etapa como campo da oportunidade, com lista fechada por funil, histórico e motivo de perda       |
| Dois quadros de funil e a situação "ganho/perdido" separada da etapa                  | —                                                                                              | Uma máquina de estados: etapa terminal "ganho" ou "perdido", com motivo                          |
| `crm_contacts` e `crm_companies` próprios                                             | O CRM era um produto à parte                                                                   | Cadastro › Pessoas (papel "contato", "contraparte", "cotista")                                   |
| `crm_tasks` com recorrência e colunas próprias                                        | Idem                                                                                           | Atividades, com origem "comercial"                                                               |
| Lâmina no `localStorage`                                                              | Atalho do protótipo                                                                            | Dado no servidor, com a rentabilidade e o PL da carteira (motor de performance), não da planilha |
| Campos numéricos em texto na estruturação                                             | Formulário genérico                                                                            | Número com unidade                                                                               |
| `crm-alert-config` (limites de alerta de banco em `localStorage`)                     | Ferramenta de diagnóstico do sistema de origem                                                 | Nada                                                                                             |
| Dados do CRM                                                                          | —                                                                                              | Nada: está vazio                                                                                 |

**É regra e deve vir:**

- o fundo operacionalizado referenciado pelo CNPJ, com o PL ao vivo e o
  "sem carteira" declarado;
- a área do fundo;
- o histórico de etapa;
- o modelo de estruturação em fases (como modelo de atividades);
- o motor de viabilidade, corrigindo os três defeitos e com versão;
- a lâmina lida por legenda.

---

## Respostas às perguntas específicas

### Investment Solutions e Fundos Discricionários (CRM)

- **Etapas, em ordem** (opções padrão; editáveis):

  | Módulo                 | Etapas                                                                  |
  | ---------------------- | ----------------------------------------------------------------------- |
  | Prospecção             | Início, Entrar em Contato, Agendar Reunião, Follow-up, Fechado, Perdida |
  | Investment Solutions   | Concepção, Estruturação, Aprovação, Em Operação, Encerrado              |
  | Fundos Discricionários | Concepção, Estruturação, Aprovação, Em Operação, Encerrado (iguais)     |
  | Operacional            | Recebido, Em Análise, Em Execução, Concluído, Cancelado                 |

  **Não há regra de mudança**: nenhum campo obrigatório, nenhuma aprovação,
  nenhuma etapa que não volta. **Não há motivo de perda.** "Perdido" é uma
  situação da empresa, sem campo de motivo.

- **Campos da oportunidade:** **não há "oportunidade"**. O objeto do funil é a
  **empresa** (lead, cliente, parceiro) com situação e etiquetas.
  - Não existem valor esperado, probabilidade, previsão de fechamento nem
    produto.
  - O responsável está na **tarefa**, não na empresa.
  - No funil de fundos, o objeto é o **fundo em estruturação** (`crm_funds`),
    com cronograma, participantes e custos.
  - **Diferença entre os dois funis:** só a área (`fundos` ou `market_funds`).
    Telas e etapas são iguais (commit `6cb1b84`: "mesma tela de Estruturação,
    em outra área da gestão").
- **Empresa e contato:** são tabelas próprias. O contato pertence a uma empresa.
  **Não há ligação com o cotista** (`cotistas`) nem com o cadastro de fundos;
  a empresa só aparece como gestor, administrador ou custodiante do fundo em
  estruturação.
- **Fundo operacionalizado:** é um **fundo do sistema** (com carteira)
  marcado pela área de Investment Solutions como operado por ela. Só o CNPJ é
  gravado; o PL é o da carteira. **Não há passagem automática** de
  oportunidade (ou fundo em estruturação) para fundo operacional: são dois
  cadastros sem ligação.
- **Metas de captação:** **não existem.** O painel compara o "PL" com a
  "previsão do montante inicial" (os dois em texto livre, do fundo em
  estruturação) ou com o PL da **lâmina** (do navegador), não com a carteira.
- **Distribuidores:** não há cadastro próprio. Seriam empresas do CRM (parceiro)
  ou participante "comercial" do fundo em estruturação. **Não há comissão nem
  rebate.**
- **Tarefas comerciais:** têm prazo, prioridade, responsável, coluna e
  recorrência. Ficam ligadas à **empresa e/ou ao contato**. **Não há lembrete**
  (notificação).
- **Lâmina:** existe o gerador (`laminas-panel`).
  - **Dados:** cadastro do fundo em estruturação (CNPJ, classe CVM, público-alvo,
    gestor, administrador, custodiante) e a planilha "BD - Rent. PB"
    (rentabilidade do mês e acumulada, PL, composição para a pizza).
  - **Leiaute:** um cartão HTML com cabeçalho, cartões, gráfico de linha,
    tabela mensal e pizza, capturado em PNG e posto num A4 retrato.

### Novos Produtos

- **O motor:** seção 2.
- **Salvas, sim; versão, não.** Cada simulação tem nome, tipo, premissas, autor
  da criação e datas. Não têm versão, autor da alteração nem comparação de
  cenários.
- **O PDF** ("Estudo de Viabilidade", capa cheia) contém:
  - resumo;
  - premissas de mercado e carteira;
  - premissas de taxas e custos;
  - classes com meta, PL final e cota;
  - evolução anual (mês, PL total, subordinação, índice do fundo).

### Prospecção de Ativos

**Não existe** acompanhamento de ativo antes da esteira: nem tabela, nem etapa.
O ativo começa na **solicitação** da esteira (pacote `esteira-operacoes`), que já
carrega o ativo, o emissor, a taxa, o vencimento e a marcação de "análise de
crédito exigida". A ficha de crédito (`credit_asset_tags`) e a análise da CCI
existem para o ativo **já** na carteira.

O que precisaria ir junto para a esteira, pelo que ela pede hoje:

- a identidade do ativo (ou o cadastro mestre);
- o emissor;
- a taxa e o indexador;
- o vencimento;
- o valor;
- a mesa (que a categoria define, §29);
- a indicação de crédito privado (que exige a etapa de análise).

Documento e análise preliminar não têm lugar hoje.

### Relações com Investidores

- **Comunicações:** o sistema gera o **relatório mensal do fundo** em PDF, sob
  demanda, na página do fundo, e o **extrato do cotista** (base vazia). Não
  gera carta do gestor nem informe de rendimentos. O fato relevante é cadastrado
  como comunicado da governança (0 cadastrados, pacote `atividades`).
- **Envio:** não há portal, envio, lista de destinatários, calendário nem
  registro do que foi enviado e quando.
- **Relatório mensal: o que é calculado e o que é digitado.**

  | Calculado da carteira e dos motores                                                                                                                                                                                                                                                       | Digitado                                                                                                                                  |
  | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
  | PL, cota, cotas; rentabilidade do mês, do ano, de 12 meses e desde o início, contra o CDI; volatilidade e drawdown; alocação por segmento; dez maiores posições; taxa média e prazo médio; exposição de crédito e PDD; demonstrações do mês; níveis de liquidez; concentração de cotistas | Na ficha do fundo: taxas de administração, gestão, performance e custódia; benchmark (texto); prazos de cotização e liquidação do resgate |

  **Não há texto digitado** (comentário do gestor). Atenção: o "no mês" vem das
  Demonstrações, **sem ajuste de eventos**, e os outros prazos vêm da cota
  ajustada (pacote `performance`, armadilha 2).

---

## Decisões pendentes (suas)

1. **A lâmina:** a planilha "BD - Rent. PB" continua sendo a fonte da
   rentabilidade e do PL da lâmina, ou a lâmina passa a sair do motor de
   performance?
2. **O que é "oportunidade"** na plataforma nova: a empresa (como hoje), um
   negócio com valor e probabilidade, ou o fundo em estruturação?
3. **Metas de captação:** quem define e por quê (fundo, classe, distribuidor).
4. **O motor de viabilidade:** corrigir os três defeitos (perda no FII,
   benchmark do produto, performance sem marca d'água) e a perda além da
   subordinada antes de migrar, ou migrar como está e corrigir lá?
5. **"FII Top" e "FIDC Teste":** são premissas padrão; descartar?

## Divergências e decisões (16/11/2026)

Decisões do usuário sobre as pendências deste pacote:

1. **Oportunidade é um negócio ligado a uma Pessoa do Cadastro**, com valor, probabilidade,
   previsão, responsável, etapa única com histórico e motivo de perda. Não é a empresa (como no
   sistema anterior) nem o fundo em estruturação. As tarefas comerciais viram Atividades.
2. **Motor de viabilidade:** portado como metodologia **1.0.0**, igual ao sistema anterior e
   travado pelo FIDC High Brave. A **1.1.0** corrige os quatro defeitos, e cada versão da
   simulação grava a metodologia usada. Os quatro defeitos:
   - perda também no FII;
   - índice do fundo pela classe de referência (a única ou a sênior), não sempre o CDI;
   - performance depois das demais despesas, com marca d'água;
   - perda além da subordinada passando para a mezanino e depois para a sênior.

   O FIDC High Brave dá os mesmos números nas duas metodologias.

3. **A lâmina sai do motor de performance** e da carteira, não da planilha no navegador.
4. **Ordem:** CRM e Novos Produtos primeiro; Prospecção e Relações com Investidores depois.
5. **Importação:** só o FIDC High Brave entra, com o id, o autor e as datas de lá, e só porque
   o motor 1.0.0 confere com o resultado exportado (PL R$ 56.279.314,53; TIR 17,4249% a.a.).
   "FIDC Teste" e "FII Top" ficam de fora.

O que mudou em relação ao sistema anterior em Novos Produtos:

- **A simulação tem versões.** Salvar cria a versão seguinte, com a nota, o autor, a
  metodologia e o resumo; a anterior fica, e a tela compara duas versões. Isso resolve a
  armadilha 8.
- **A prévia roda o motor sem gravar.** Só salvar vira versão.
- **O tipo do fundo não muda numa versão:** para isso, cria-se outra simulação.
- **Capacidade `simular_produto`:** é de Administrador, Diretor de gestão, Gestor de portfólio,
  Analista de investimentos e Comercial e RI. O `manage_products` de lá era de gestor e
  analista. Matriz proposta, a confirmar.
- **Pendentes:**
  - o PDF "Estudo de Viabilidade", porque a plataforma ainda não tem kit de PDF;
  - a convenção da TIR da classe, que desconta o aporte como do fim do mês 1 e é mantida e
    explicada na tela.

### CRM: funis de Investment Solutions e Fundos Discricionários (16/11/2026)

O que veio do pacote e o que mudou:

- **A oportunidade é um negócio, não a empresa.**
  - Tem cliente (Pessoa do Cadastro, não `crm_companies`), fundo, produto, valor esperado,
    probabilidade, previsão de fechamento e responsável.
  - **A etapa é uma só**: Qualificação, Reunião, Proposta, Negociação, Ganha ou Perdida. Isso
    resolve a armadilha 2, os dois quadros e a situação separada.
  - **Cada mudança de etapa vai para o histórico** (regra 6). "Perdida" exige o motivo, que o
    sistema anterior não tinha.
- **As etapas são as mesmas nos dois funis**, como era lá. As etapas antigas desses módulos
  (Concepção, Estruturação…) descreviam o fundo, não o negócio, e ficam no fundo em
  estruturação.
- **Fundo em estruturação:**
  - segue o modelo de 6 fases, 15 etapas e 57 atividades (`FUND_PIPELINE_TEMPLATE`, regra 7),
    com o progresso e a fase atual;
  - pertence a uma área (regra 3);
  - liga-se ao fundo do Cadastro quando o CNPJ sai;
  - o montante-alvo é número, não texto (armadilha 4).
  - Participantes, partes relacionadas e custos do sistema anterior não vieram: estavam
    vazios.
- **Fundo operacionalizado** guarda só o fundo, e o PL vem da carteira mais recente de cada
  classe (regra 1). O fundo sem carteira entra como zero e é contado (`somarPL`, regra 2, com
  os testes portados). Desmarcar não apaga.
- **Meta de captação** é por fundo ou classe e compara com o PL da carteira. No sistema
  anterior, o PL vinha da planilha no navegador (armadilha 3). Encerrar não apaga.
- **Toda escrita passa pela capacidade `gerir_oportunidades`, na rota.** Isso resolve a
  armadilha 1, das escritas sem trava.
- **Ainda não feito:**
  - a tarefa comercial ligada à oportunidade, que hoje se cria em Atividades sem o vínculo;
  - a lâmina, que deve sair do motor de performance;
  - Prospecção de Ativos;
  - os relatórios e envios de Relações com Investidores.

### Ajuste dos funis (17/11/2026, pedido do usuário)

- **O funil de negócio (Qualificação → Ganha/Perdida) foi para Relações com Investidores.**
  Ele descreve a relação com um escritório de investimentos ou uma pessoa física, não um fundo
  novo. A página de RI passa a ter esse funil; os relatórios aos cotistas continuam pendentes.
- **Investment Solutions e Fundos Discricionários têm um funil de fundos novos**, até a proposta:
  Originação, Análise preliminar, Desenho do produto, Proposta, Aprovada ou Descartada.
  "Descartada" exige o motivo. A oportunidade aprovada leva à estruturação com um clique, já
  ligada a ela.
- **As duas áreas são idênticas** (mesmo funil e mesmas abas); só muda a área que toca. A aba de
  metas deixou de ser só dos Discricionários: a meta de captação aparece na linha de cada fundo
  operado, nas duas áreas. A meta por classe continua na API, mas a tela define a meta do fundo.
- **Nada recolhido:** as oportunidades encerradas aparecem por filtro (Em andamento, sucesso,
  perda), e o checklist da estruturação mostra uma fase por vez, escolhida numa linha de fases.
- As oportunidades antigas de teste com etapas do funil de negócio numa área de fundos ficam
  fora das colunas; não havia dado real.
- **A aba Fundos operados saiu** (mesmo dia, pedido do usuário: não tinha mais utilidade). As
  duas áreas ficam com Funil de fundos e Estruturação. A API e as tabelas de fundos operados e
  de metas de captação continuam, sem tela, com o histórico que já têm; nada foi apagado.

### Relações com Investidores: cadastro, prospecção, tarefas e painel (8/12/2026, pedido do usuário)

Construído a partir de três telas do CRM anterior enviadas pelo usuário (lista de Prospecção,
quadro de Tarefas, central de Parceiros), **sem pacote de migração completo**. Divergências e
pendências:

- **Cadastro próprio de RI**, com vínculo opcional à Pessoa do Cadastro mestre: o lead sem
  CPF/CNPJ existe sem poluir o dado mestre. O documento, quando informado, é validado.
- **Os catálogos** (Instituições, Tipo de Player, Área de Atuação) foram inferidos das telas; as
  opções reais do sistema anterior **não foram confirmadas**. A Classificação é A / B / C
  (decisão do usuário). O bucket "Módulo" das telas não foi trazido.
- **Tarefas** com quatro colunas (Início, Entrar em contato, Agendar reunião, Follow-up),
  prioridade, responsável e prazo, e aparecem em Atividades (origem `relacionamento`), mas só se
  movem ou concluem pelo quadro de RI. **Sem recorrência**, que não foi confirmada.
- **Exportação CSV e Excel** com um conjunto de colunas assumido, não conferido com o antigo.
- **As tabelas `ir_*` não são bitemporais** (ADR 0004): seguem o padrão do funil, com histórico de
  etapas. Nada é apagado; o contato é encerrado, não excluído.
- **Sem valores financeiros** (pedido do usuário, mesmo dia): a aba Negócios e o ticket estimado
  saíram da tela, da API, do motor e da exportação. O funil de Negócios continua em `pipelines`
  só na API, e a oportunidade de investidor exige uma relação (`parte_id`).

### Novos Ativos: esteiras de análise por tipo de ativo (17/11/2026, decisões do usuário)

O sistema anterior não tinha nada antes da esteira (seção "Prospecção de Ativos" acima): o
ativo nascia na solicitação. O desenho é novo, sem pacote a migrar.

- **A página Prospecção de Ativos virou Novos Ativos** (`/oportunidades/novos-ativos`).
- **Uma esteira por tipo de ativo**, escolhidas pelo usuário: **Crédito estruturado** (CRI, CRA,
  debênture, CCB, CCI, nota comercial) e **Cotas de fundos** (FIDC, FII, outros). Imóveis e
  participações ficam para depois. As etapas e o checklist de cada uma estão em
  `opportunity/pipelines/utils/prospectRules.ts` e criam-se com o ativo
  (`asset_prospect_checks`).
- **Critérios que bloqueiam:** entrar numa etapa pede o checklist das anteriores resolvido
  (feito ou "não se aplica", com o porquê). Recomendar pede os dados que a esteira de Trading usa
  (crédito: emissor, valor, indexador, taxa, vencimento; fundos: gestor, valor, CNPJ do fundo), o
  parecer de análise anexado (`parecer_analise`) e a recomendação escrita. Descartar pede o
  motivo.
- **Termina na recomendação da mesa.** O comitê formal é o da esteira de Trading, para não haver
  dois. A recomendação vira a tese da operação.
- **Do recomendado ao Cadastro e à esteira (removido em 8/12/2026):** o Novo instrumento abria
  preenchido (`/registration/instruments/draft-from-prospect`) e a Nova operação também
  (`/investment/trading/draft-from-prospect`), e os dois voltavam ligados ao ativo pelos eventos
  `cadastro.instrumento_criado_do_ativo` e `esteira.operacao_aberta_do_ativo`. **Divergência
  decidida pelo usuário:** o processo de Novos Ativos não tem vínculo com o Cadastro nem com a
  esteira de Trading. Saíram as duas rotas, os dois eventos, a busca de instrumentos do ativo e as
  colunas `instrument_id` e `trade_operation_id` de `asset_prospects` (migration
  `20261208150000_prospect_drop_links`).
- **Quem escreve:** a capacidade nova `analisar_novos_ativos`, com os mesmos papéis que solicitam
  operação na esteira (Administrador, Diretor de gestão, Gestor de portfólio, Analista de
  investimentos).
- **Documentos** usam a mesma tabela dos funis (`pipeline_documents`, com `asset_prospect_id`);
  vieram tipos novos: parecer de análise, relatório de due diligence, demonstrações financeiras e
  lâmina.

### Viabilidade como etapa e o que o funil de fundos ganhou (17/11/2026, decisões do usuário)

- **Novos Produtos saiu da barra.** Cada fundo tem estrutura e tese próprias, e ficou difícil
  encaixá-los num modelo único de viabilidade. A viabilidade virou a etapa **Viabilidade** do
  funil de fundos, entre Desenho do produto e Proposta. O motor (1.0.0 e 1.1.0), as simulações e
  o FIDC High Brave importado continuam no backend, sem tela; nada foi apagado.
- **O que a viabilidade guarda** (`opportunity_viabilities`, só acréscimo): o estudo anexado (o
  modelo de cada fundo, em planilha ou PDF) e poucos números-chave digitados, com o selo
  "manual": PL-alvo, retorno esperado em % a.a. com a base (CDI+, IPCA+…), taxa de gestão,
  prazo em meses, o parecer (viável, viável com ressalvas, inviável) e a justificativa.
- **Critérios de etapa que bloqueiam.** Entrar em Proposta pede o estudo de viabilidade anexado
  e o parecer favorável. Entrar em Aprovada pede também a proposta ou o term sheet anexado, a
  data do comitê e quem aprovou (gravados no evento da etapa). Falta → `CRITERIO_PENDENTE`, com
  a mensagem dizendo o que falta. O funil de investidores não tem critério além do motivo.
- **Documentos** (`pipeline_documents`) da oportunidade ou do fundo em estruturação, com o
  arquivo pelo hash (ADR 0007); retirar não apaga. A estruturação mostra também os da
  oportunidade de onde veio.
- **Participantes** (`pipeline_participants`) do fundo em desenho, do Cadastro › Pessoas:
  administrador, custodiante, auditor, escriturador, distribuidor, assessor jurídico, agência de
  rating, outro. Retirar não apaga.
- **Atividade da estruturação vira tarefa.** Com responsável e prazo, a atividade pendente abre
  um item em Atividades (origem `estruturacao`, com a pessoa, fora da fila). Concluir no
  checklist resolve; trocar o responsável ou o prazo cancela e abre outro; encerrar a
  estruturação cancela; reabrir abre de novo. Como a esteira e a agenda, o item só anda pela
  origem: na fila, "Abrir onde se resolve" leva ao fundo em estruturação. O cartão mostra as
  atividades atrasadas.
- **Da estruturação ao Cadastro.** "Cadastre o fundo" abre o Novo fundo do Cadastro preenchido
  (`GET /registration/funds/draft`): nome, taxa de gestão da viabilidade vigente e os
  prestadores entre os participantes (só CNPJ vai como documento). Criado o fundo, o Cadastro
  publica `cadastro.fundo_criado_da_estruturacao`, e a estruturação passa a apontar para ele.
- **Leitura do funil** (métricas, com a fonte no histórico de etapas, dono: a área do funil):

  | Métrica              | Fórmula                                                                               | Unidade    |
  | -------------------- | ------------------------------------------------------------------------------------- | ---------- |
  | Tempo médio na etapa | média dos dias entre entrar na etapa e o evento seguinte, só das passagens encerradas | dias       |
  | Estão na etapa agora | oportunidades cuja última etapa é esta                                                | quantidade |
  | Taxa de sucesso      | encerradas com sucesso ÷ (sucesso + perda)                                            | %          |
  | Motivos de perda     | motivos digitados na perda, agrupados sem diferenciar maiúsculas                      | quantidade |

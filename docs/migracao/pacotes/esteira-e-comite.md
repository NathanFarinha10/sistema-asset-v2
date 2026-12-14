# Pacote de migração: esteira de operações, alçadas e comitê

> Recebido em 09/11/2026, em resposta a `docs/migracao/pedidos/esteira-e-comite.md`. Neste
> repositório, a pasta que o texto chama de `esteira-operacoes/` está em
> `docs/migracao/pacotes/esteira-e-comite/`.

Este pacote cobre três partes do sistema anterior:

- a esteira de operações (`lib/esteira-*`, AGENTS.md §28);
- a ata de comitê (`lib/comite-*`, §11);
- o contrato do pré-trade que a esteira chama (`lib/pretrade-*` sobre `lib/compliance-*`, §11).

Na plataforma nova, essas telas ficam em Operação › Trading:

- `/operacao/trading/esteira`;
- `/operacao/trading/operacoes/:id`;
- `/operacao/trading/comite`.

- **Origem:** Sistema Asset em 09/11/2026, branch `main` sobre o commit `71a611b`.
  A esteira e as filas estão na árvore de trabalho e ainda não foram commitadas.
- **Números conferidos no banco de produção** em 09/11/2026, com scripts que só
  leem. Nada foi gravado.
- **Testes:** `esteira.test.ts` (31), `pretrade.test.ts` (40) e
  `comite-esg.test.ts` (15). Os 86 passam.
- **Resumo honesto:** o motor está pronto e travado por teste, mas **só foi usado
  em teste**.
  - Há **1 operação** no banco: um teste, cancelado.
  - Há **0 operações abertas**.
  - Há **1 ata**: DAMA, de 06/07/2026, aprovada, sem impacto congelado e sem
    participantes.
  - Não há nenhuma configuração de alçada, nenhum vínculo de conferência e
    nenhum cenário salvo.
  - O controle de movimentos começa em 27/10/2026, mas a última negociação
    detectada é de 28/09/2026. Portanto, o aviso "fora da esteira" **nunca rodou
    sobre dado real**.
  - Este pacote leva **regra e contrato**. Não leva histórico.

Arquivos que acompanham o pacote (pasta `esteira-operacoes/`):

| Arquivo                                                                              | O que é                                                                                                                                                                                                     |
| ------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `codigo/esteira-types.ts.txt`                                                        | Etapas, resultados, status, capacidade/área/prazo por etapa, exceções, situações de movimento, schemas zod                                                                                                  |
| `codigo/esteira-helpers.ts.txt`                                                      | Motor puro: `etapasExigidas`, `exigeComite`, `situacaoDaOperacao`, `validarRegistro`, `statusDepois`, `resultadoDoPreTrade`, `proximaEtapa`, `tarefaDaEtapa`, `desfechoDasTarefas`, `classificarMovimentos` |
| `codigo/esteira-actions.ts.txt`                                                      | As actions (criar, registrar cada etapa, rodar o pré-trade, cancelar, configurar, justificar). **Referência, não modelo**: ver "Não trazer"                                                                 |
| `codigo/esteira.test.ts.txt`                                                         | Os 31 testes da esteira                                                                                                                                                                                     |
| `codigo/comite-types.ts.txt`, `comite-helpers.ts.txt`, `comite-actions.ts.txt`       | A ata: tipos, decisão, ESG (os três pilares com o texto do modelo Highpar), helpers do ESG, actions                                                                                                         |
| `codigo/comite-esg.test.ts.txt`                                                      | Os 15 testes do ESG da ata                                                                                                                                                                                  |
| `codigo/committee-pdf.ts.txt`                                                        | O PDF da ata (sobre o `pdf-kit`, §17)                                                                                                                                                                       |
| `codigo/pretrade-types.ts.txt`, `pretrade-helpers.ts.txt`, `pretrade-actions.ts.txt` | Simulação (`simulatePreTrade`), congelamento (`freezeImpact`/`normalizeImpact`), aderência da execução (`matchExecution`)                                                                                   |
| `codigo/pretrade.test.ts.txt`                                                        | Os 40 testes do pré-trade                                                                                                                                                                                   |
| `codigo/compliance-types.ts.txt`, `compliance-helpers.ts.txt`                        | As regras de enquadramento e os modelos CVM/ANBIMA que o pré-trade avalia                                                                                                                                   |
| `codigo/carteiras-helpers-trecho.ts.txt`, `carteiras-types-trecho.ts.txt`            | `projectPreTrade`, `preTradeValue`, `taxaPlausivel` e os tipos da carteira projetada                                                                                                                        |
| `codigo/usuarios-types-trecho.ts.txt`                                                | Papéis e a matriz `PERMISSIONS` das capacidades da esteira e do comitê                                                                                                                                      |
| `codigo/nova-operacao-dialog-trecho.tsx.txt`, `operacao-dialog-trecho.tsx.txt`       | De onde vem a marca de crédito privado, a lista de atas oferecidas e os candidatos da conferência                                                                                                           |
| `codigo/exportar-esteira-plataforma.ts.txt`                                          | O script que gerou a exportação                                                                                                                                                                             |
| `exportacao/operacoes.json`                                                          | A operação de teste com as 4 etapas, o impacto congelado e a alçada recalculada hoje                                                                                                                        |
| `exportacao/atas.json`                                                               | A ata DAMA com ESG e operações simuladas                                                                                                                                                                    |
| `exportacao/configuracoes.json`, `vinculos.json`, `cenarios.json`                    | Vazios (`[]`) e exportados assim de propósito                                                                                                                                                               |
| `exportacao/permissoes.json`                                                         | Matriz padrão, exceções gravadas (nenhuma), usuários (1, admin)                                                                                                                                             |
| `exportacao/auditoria.json`                                                          | Os 21 eventos da esteira, do comitê e do pré-trade, inclusive dos registros que já não existem                                                                                                              |
| `exportacao/resumo.json`                                                             | As contagens                                                                                                                                                                                                |

Para gerar a exportação de novo:

```bash
npx tsx --env-file=.env scripts/exportar-esteira-plataforma.ts docs/plataforma/pacotes/esteira-operacoes/exportacao
```

---

## 1. Regras

| #   | Regra                                                                                                                                                                                                                                                                                                                                                                          | Seção    | Caso real / por quê                                                                                                                   |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **Seis etapas, sempre nesta ordem:** solicitação → análise → pré-trade → aprovação → ordem → conferência.                                                                                                                                                                                                                                                                      | §28      | —                                                                                                                                     |
| 2   | **A análise só é exigida na compra de crédito privado** (`etapasExigidas(side, creditoPrivado)`). Todas as outras etapas valem para toda operação. Venda de crédito privado não passa por análise. Compra de FII também não, salvo se marcada.                                                                                                                                 | §28      | A operação de teste (compra de crédito no HGI ATIV) passou pela análise. A venda de RECD11 do DAMA (apagada) foi direto ao pré-trade. |
| 3   | **"Crédito privado" é uma marca da solicitação.** Vem ligada quando o segmento é `credito_privado`. Num FIDC, que entra como "fundos", marca-se à mão. A tela só a envia se for compra (`side === "compra" && credito`). Fica guardada em `dados.credito_privado` da etapa de solicitação, não numa coluna da operação.                                                        | §28      | Cota de FIDC é crédito na prática, mas o segmento a classifica como fundo.                                                            |
| 4   | **A ordem é conferida no servidor** (`validarRegistro`). Recusa: operação que não está em andamento; etapa que a operação não exige; etapa anterior que falta; etapa que já tem uma posterior registrada.                                                                                                                                                                      | §28      | Não se aprova sem pré-trade. Não se refaz o pré-trade depois de aprovada, porque a aprovação foi dada sobre aquele impacto.           |
| 5   | **Refazer acrescenta; vale o registro mais recente.** `trade_operation_steps` tem uma linha por registro. A situação usa o último de cada etapa. Uma etapa conta como **feita** quando o último registro não é `negativo`.                                                                                                                                                     | §28      | O pré-trade que desenquadra pode ser refeito depois de ajustar a operação, e o registro reprovado fica na trilha.                     |
| 6   | **O que o resultado negativo faz depende da etapa** (`statusDepois`): análise ou aprovação → **reprovada**; ordem ou conferência → **cancelada**; pré-trade → **continua em andamento** (refazer); conferência não negativa → **concluída**.                                                                                                                                   | §28      | Reprovar é decisão de mérito. Cancelar é a execução que não aconteceu.                                                                |
| 7   | **O pré-trade vira resultado sozinho** (`resultadoDoPreTrade`): qualquer bloqueante gera `negativo`; alerta ou desenquadramento novo gera `ressalvas`; o resto gera `positivo`. Na action, os bloqueantes são as regras bloqueantes violadas depois da operação, **mais um** se houver alerta bloqueante: caixa negativo, liquidez que não paga o resgate ou regra bloqueante. | §28, §11 | A operação de teste desenquadrou por caixa −4,98% do PL depois da compra (seção 5).                                                   |
| 8   | **O pré-trade é o mesmo motor da tela de Pré-Trading** (`simulatePreTrade`). Roda **no servidor**, sobre a carteira mais recente do fundo/classe, e o impacto é congelado na etapa (`dados.impacto`, `dados.base_date`).                                                                                                                                                       | §28, §11 | Duas simulações (tela e esteira) dariam números diferentes para a mesma operação.                                                     |
| 9   | **Alçada em % do PL** (`exigeComite`): acima de `alcada_pct`, a aprovação exige ata. O padrão é 5% (`ALCADA_PADRAO_PCT`), por fundo em `esteira_config`. Igual ao limite ainda é alçada do gestor (`>`, não `>=`).                                                                                                                                                             | §28      | A operação de teste: R$ 2,5 mi sobre R$ 50,17 mi = **4,98%**, dentro da alçada.                                                       |
| 10  | **PL desconhecido vai ao comitê** (`pl == null` ou `<= 0` dá `exige: true`, `pct: null`).                                                                                                                                                                                                                                                                                      | §28      | Sem número, a precaução é subir.                                                                                                      |
| 11  | **O PL é o da classe na carteira mais recente. Sem a classe, é a soma das classes do fundo.** É recalculado a cada leitura, inclusive na hora de aprovar, e não fica congelado na solicitação.                                                                                                                                                                                 | §28      | No HGI ATIV, a carteira mais recente é de 03/07/2026, quatro meses antes da operação (armadilha 9).                                   |
| 12  | **Acima da alçada, a aprovação precisa de ata do mesmo fundo com decisão `aprovado` ou `aprovado_ressalvas`.** Sem ata e com resultado não negativo, a resposta é `CONFLICT`. Reprovar (`negativo`) dispensa a ata.                                                                                                                                                            | §28      | —                                                                                                                                     |
| 13  | **Pelo comitê, a data da aprovação é a da reunião** (`dados.aprovada_em = meetingDate`). Pelo gestor, é a do registro.                                                                                                                                                                                                                                                         | §28      | A janela de execução e o "executada antes da aprovação" contam dessa data.                                                            |
| 14  | **Aprovar a própria solicitação sem comitê não é bloqueado**, mas vira ressalva visível na operação ("Aprovada pela mesma pessoa que solicitou, sem comitê.").                                                                                                                                                                                                                 | §28      | Com uma pessoa só no sistema, bloquear travaria a esteira.                                                                            |
| 15  | **Uma capacidade por etapa:** `esteira_solicitar`, `_analisar`, `_compliance` (pré-trade), `_aprovar`, `_executar` (ordem e conferência).                                                                                                                                                                                                                                      | §28      | Segregação de funções. Na prática não segrega (armadilha 7).                                                                          |
| 16  | **Cada etapa abre uma atividade na fila da área responsável.** Análise vai para Crédito / Análise, pré-trade para Risco e Compliance, aprovação para Gestão, ordem e conferência para o Backoffice. Prazos em dias corridos: análise 3, pré-trade 1, aprovação 2, ordem 1, conferência 5. A aprovação que vai ao comitê sai com prioridade alta.                               | §28, §26 | Já entregue no pacote `filas-por-area`.                                                                                               |
| 17  | **Quem conclui a atividade é o registro da etapa** (`desfechoDasTarefas`). A etapa feita conclui a sua (fica com quem registrou, se ninguém tinha puxado) e abre a próxima. O pré-trade desenquadrado deixa a atividade aberta. Reprovação ou cancelamento tiram tudo da fila. O quadro de Atividades recusa mexer à mão numa atividade da esteira.                            | §28      | Senão a fila mentiria sobre onde a operação está.                                                                                     |
| 18  | **A conferência liga a operação às movimentações da carteira** que a executaram, por `esteira_vinculos` com a chave natural (fundo, classe, ativo, data). Para concluir sem resultado negativo, é preciso ao menos um movimento. Um movimento já vinculado a outra operação, ou justificado como exceção, é recusado.                                                          | §28      | O id de `asset_trades` muda quando a detecção é refeita (§27).                                                                        |
| 19  | **O aviso vem da carteira, não da esteira** (`classificarMovimentos`). Cada negociação detectada desde o início do controle (padrão 27/10/2026) cai numa situação, nesta precedência: `isenta_caixa` (compromissada e `ativos_caixa`) › `vinculada` › `excecao` › `casada` / `antes_da_aprovacao` › `fora_da_esteira`.                                                         | §28      | O fundo de caixa gira todo dia; cobrar boleta dele afogaria o aviso.                                                                  |
| 20  | **"Casada" é uma sugestão.** Exige mesmo fundo e mesmo sentido, ativo igual (chave) ou nome parecido (Jaccard ≥ 0,34), operação aprovada e não reprovada nem cancelada, e negócio até 60 dias **depois** da aprovação. Negócio anterior à aprovação de uma operação que casa vira `antes_da_aprovacao`: vincular explica, mas não apaga.                                       | §28      | —                                                                                                                                     |
| 21  | **Exceção justificada** (`manage_compliance`) leva motivo de uma lista (`EXCECOES`) e texto, com quem justificou. É reversível (`desfazerJustificativa`).                                                                                                                                                                                                                      | §28      | —                                                                                                                                     |
| 22  | **Cancelar é um registro, não uma exclusão** (`cancelarOperacao`, `esteira_solicitar`, motivo obrigatório). Grava um registro na etapa `solicitacao` com resultado `negativo`, põe o status em `cancelada` e cancela as atividades abertas. Não existe action para apagar operação.                                                                                            | §28      | A operação de teste terminou assim (seção 5).                                                                                         |
| 23  | **ESG da ata: três pilares fixos** (ambiental, social, governança), com o texto do modelo de ata da Highpar. Cada pilar tem avaliação e evidência. Aprovar com ESG incompleto **avisa e não bloqueia** (`esgPendenteNaAprovacao`).                                                                                                                                             | §11      | A ata DAMA tem os três pilares avaliados e nenhuma evidência.                                                                         |
| 24  | **A ata congela o impacto** (`impact_json`) em vez de recalcular: reaberta depois que a carteira mudou, mostraria outro número e deixaria de provar o que o comitê viu. No PDF, nada de `→`.                                                                                                                                                                                   | §11, §17 | A ata DAMA **não** tem impacto congelado: foi criada sem passar pela simulação.                                                       |
| 25  | **O `coupom` do XML não é taxa confiável.** Só entra no carrego médio o que passa em `taxaPlausivel`, e a cobertura viaja junto.                                                                                                                                                                                                                                               | §11      | Juro em reais em parte dos emissores.                                                                                                 |
| 26  | **Carteira projetada tem uma linha só de caixa**, e **a liquidez que paga o resgate não desconta o próprio resgate.**                                                                                                                                                                                                                                                          | §11      | Travadas por teste em `pretrade.test.ts`.                                                                                             |

---

## 2. Funções e testes

O código completo está em `esteira-operacoes/codigo/`. Fica fora deste texto
para que o documento possa ser lido. O que portar, e como:

| Módulo                            | Portar                                                                                                                            | Observação                                                                                                                                                                                                        |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `esteira-types`                   | Constantes e schemas                                                                                                              | `ETAPAS`, `ETAPA_CAPABILITY`, `ETAPA_AREA`, `ETAPA_PRAZO_DIAS`, `RESULTADOS`, `STATUS_OPERACAO`, `EXCECOES`, `SITUACOES_MOVIMENTO`. Os schemas são a forma das entradas, não o contrato final (ver "Não trazer"). |
| `esteira-helpers`                 | **Inteiro, como está**                                                                                                            | É puro e tem 31 testes. `classificarMovimentos` entra quando houver movimento a classificar; a fonte muda (boleta, não dedução).                                                                                  |
| `esteira-actions`                 | **Não**                                                                                                                           | Leia para entender a orquestração: transação etapa + status + fila, ata e pré-trade no servidor. A borda nova é outra.                                                                                            |
| `comite-types` / `comite-helpers` | Decisão, tipos de operação, `ESG_PILLARS` e `ESG_INTRO` (texto do modelo), `normalizeEsg`, `esgSummary`, `esgPendenteNaAprovacao` | O texto dos pilares é do modelo de ata da Highpar. Não reescreva.                                                                                                                                                 |
| `comite-actions`                  | **Não**                                                                                                                           | Ata mutável, impacto vindo do cliente, exclusão física (armadilhas 3 a 5).                                                                                                                                        |
| `committee-pdf`                   | Estrutura do documento                                                                                                            | Depende do `pdf-kit` (§17).                                                                                                                                                                                       |
| `pretrade-helpers`                | `simulatePreTrade`, `freezeImpact`, `normalizeImpact`                                                                             | `matchExecution` e `similaridade` **não**: a aderência por texto vira vínculo explícito.                                                                                                                          |
| `compliance-*`                    | Modelos de regra e avaliação                                                                                                      | Os modelos são ponto de partida, não o regulamento de nenhum fundo (seção 4).                                                                                                                                     |
| `carteiras-helpers` (trecho)      | `projectPreTrade`, `preTradeValue`, `taxaPlausivel`                                                                               | Já podem ter vindo no pacote de carteiras.                                                                                                                                                                        |

### O contrato do pré-trade (o que a esteira precisa)

**Entrada:** a carteira-base (posições, PL, caixa, a receber e a pagar), a lista de
operações simuladas, os fluxos (resgate, aporte) e as regras do fundo (modelos
CVM/ANBIMA mais as do regulamento cadastradas em `compliance_rules`).

```ts
type Trade = {
  side: "comprar" | "vender";
  description: string;
  value: number;
  segment: string;
  issuer?: string;
  indexador?: string;
  rate?: number;
  maturity?: string;
  asset_key?: string;
  liquidity_days?: number;
};
type Flow = { kind: "resgate" | "aporte"; value: number; date: string };
```

**Saída** (`FrozenImpact`, o que se congela na etapa e na ata):

```ts
{
  base_date: string; frozen_at: string;
  net_worth_before: number; net_worth_after: number; net_cash_impact: number;
  metrics: { label: string; unit: "pp" | "%" | "anos"; before: number; after: number }[];
  compliance: { name: string; source: string; severity: "alerta" | "bloqueante";
                direction: "max" | "min"; limit_pct: number;
                before: number; after: number; ok_after: boolean }[];
  redemption: { ... } | null;   // cobertura do resgate pelo caixa e liquidez
}
```

**Bloqueante** significa que a operação não segue. Há três fontes:

1. uma regra com `severity: "bloqueante"` violada depois da operação;
2. caixa negativo depois da operação;
3. a liquidez que não paga o resgate programado.

Uma regra `alerta` violada só gera `ressalvas`. A tolerância é de 0,1 pp.

---

## 3. Dados

| Tabela                                             | Linhas | Conteúdo                                                                                                                                                                      | Migra?           |
| -------------------------------------------------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- |
| `trade_operations`                                 | 1      | Teste: FII HGI ATIV, compra "Teste de Ativo", R$ 2.500.000, crédito privado, **cancelada**                                                                                    | **Não**: é teste |
| `trade_operation_steps`                            | 4      | Solicitação positivo → análise positivo ("Teste 1") → pré-trade negativo → solicitação negativo ("Cancelada"), todos em 27/10/2026, Nathan Farinha                            | Não              |
| `committee_minutes`                                | 1      | DAMA, reunião 06/07/2026, "Aquisição de crédito" (segmento fundos), R$ 2 mi, compra de "FII HIGH", **aprovado**, ESG 3/3 sem evidência, participantes em branco, impacto nulo | Decisão pendente |
| `esteira_config`                                   | 0      | —                                                                                                                                                                             | Nada a migrar    |
| `esteira_vinculos`                                 | 0      | —                                                                                                                                                                             | Nada a migrar    |
| `pre_trade_scenarios`                              | 0      | —                                                                                                                                                                             | Nada a migrar    |
| `compliance_rules`                                 | 0      | Nenhuma regra de regulamento cadastrada. O pré-trade usa só os modelos                                                                                                        | Nada a migrar    |
| `tasks` com `operation_id`                         | 0      | —                                                                                                                                                                             | Nada a migrar    |
| `role_permissions` / `user_permissions` da esteira | 0 / 0  | A matriz padrão do código vale inteira                                                                                                                                        | Nada a migrar    |
| `users`                                            | 1      | admin                                                                                                                                                                         | —                |

**Dados de teste apagados direto no banco.** A trilha de auditoria registra
dados que já não existem:

| O que                               | Detalhe na auditoria                                                                       |
| ----------------------------------- | ------------------------------------------------------------------------------------------ |
| Operação `2b5ec671…`                | DAMA, venda de RECD11, R$ 100 mil. Pré-trade "com alertas", depois aprovada                |
| Operação `1b0b0083…`                | DAMA, compra "TESTE CRI esteira", R$ 100 mil. Análise favorável, depois cancelada          |
| `esteira_config` do DAMA            | Alçada 5%, início em 01/09/2026                                                            |
| Exceção justificada                 | BRZAGHCTF007 em 23/09/2026                                                                 |
| Um cenário de pré-trading e uma ata | Excluídos pela própria tela (`pretrade_scenario_delete` e `committee_delete` na auditoria) |

Não há action de excluir operação. As duas operações, a configuração e a exceção
saíram por fora da aplicação. Não migre nada disso.

---

## 4. Fontes

| Dado                       | De onde vem                                                                                                                                                                                                                              | Dono                                                                                                                            |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Alçada (% do PL)           | `esteira_config.alcada_pct` por fundo; sem linha, o padrão do código (5%)                                                                                                                                                                | **Ninguém registrado.** O 5% foi um padrão posto por quem desenvolveu, não uma decisão da gestora documentada. Decisão pendente |
| Início do controle         | `esteira_config.inicio`; padrão 27/10/2026 (a implantação)                                                                                                                                                                               | Compliance (`manage_compliance`)                                                                                                |
| Ativos de caixa isentos    | `esteira_config.ativos_caixa` (chaves de ativo)                                                                                                                                                                                          | Compliance                                                                                                                      |
| PL para a alçada           | `portfolio_snapshots.net_worth` da carteira mais recente da classe                                                                                                                                                                       | Arquivo do administrador ou memória de cálculo                                                                                  |
| Carteira-base do pré-trade | Carteira mais recente do fundo/classe (`fetchPreTradeContext`)                                                                                                                                                                           | Idem                                                                                                                            |
| Regras de enquadramento    | Modelos no código (`ruleTemplates(perfil)`, em `compliance-helpers`): emissor ≤ 20% (alerta, ANBIMA); ativo ≤ 20% (alerta, interno); FIDC com crédito ≥ 50% (bloqueante, CVM 175). Mais `compliance_rules` do regulamento: 0 cadastradas | Compliance                                                                                                                      |
| Ata                        | Digitada em Trading › Comitê                                                                                                                                                                                                             | `manage_committee` (gestor, compliance)                                                                                         |
| Parecer de cada etapa      | Texto livre no registro                                                                                                                                                                                                                  | Quem registra                                                                                                                   |
| Ordem (boleta)             | Digitada: data, quantidade, preço, contraparte                                                                                                                                                                                           | Backoffice / gestor (`esteira_executar`)                                                                                        |
| Movimento que a executou   | `asset_trades`, deduzido da variação de quantidade entre carteiras (§27)                                                                                                                                                                 | Dedução, não fonte                                                                                                              |

---

## 5. Números de aceitação

### 5.1 Os testes

Os 86 testes portados devem passar sem afrouxar asserção. Os 31 da esteira, um
por regra:

- compra de crédito privado passa pela análise; venda e compra de FII não;
- alçada: acima do % do PL vai ao comitê; sem PL, vai por precaução;
- a etapa atual é a primeira exigida ainda não feita;
- resultado negativo não conta como feita;
- vale o registro mais recente da etapa;
- aprovação pelo próprio solicitante, sem comitê, vira ressalva;
- pelo comitê, a data da aprovação é a da reunião;
- não se aprova sem o pré-trade;
- etapa que a operação não exige é recusada;
- refazer o pré-trade depois da aprovação não pode;
- operação encerrada não recebe etapa;
- status depois de cada desfecho;
- pré-trade: bloqueante desenquadra, alerta é ressalva;
- a próxima fila segue as etapas exigidas;
- cada etapa vai para a fila da sua área, com prazo e categoria;
- aprovação que vai ao comitê sai com prioridade alta e avisa da ata;
- etapa feita conclui a atividade dela e abre a da próxima;
- pré-trade desenquadrado deixa a atividade aberta para refazer;
- reprovada ou cancelada: conclui a da etapa e tira o resto da fila;
- conferência fecha a esteira: nada novo na fila;
- antes do início do controle não é cobrada;
- sem operação nenhuma: fora da esteira;
- ativo de caixa e compromissada são isentos;
- operação aprovada antes, na janela, mesmo sentido: casada;
- sentido oposto não casa;
- negócio antes da aprovação é sinalizado, não perdoado;
- fora da janela de 60 dias depois da aprovação não casa como execução;
- operação reprovada ou cancelada não explica movimentação;
- chave do ativo igual casa mesmo com nome diferente;
- vínculo manual e exceção justificada valem sobre a sugestão;
- vincular a uma operação aprovada depois não apaga a ordem trocada.

### 5.2 A operação real (teste cancelado, `operacoes.json`)

| Verificação                               | Esperado                                                                                           |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Etapas exigidas (compra, crédito privado) | as 6                                                                                               |
| Alçada hoje                               | R$ 2.500.000 ÷ R$ 50.172.516,98 = **4,98%** do PL; `exige_comite = false` (limite 5%)              |
| Pré-trade congelado (base 03/07/2026)     | PL de R$ 50.172.516,98 antes e depois; impacto no caixa de −R$ 2.500.000                           |
| Caixa                                     | 0,00% para **−4,98%** do PL. Caixa negativo é alerta bloqueante, portanto o resultado é `negativo` |
| Maior emissor                             | 38,71% para 38,71%: regra ANBIMA de 20% violada **antes e depois** (alerta)                        |
| Ativo                                     | 38,71%: regra interna de 20% (alerta)                                                              |
| Top 5 emissores                           | 68,86% para 71,75%                                                                                 |
| Liquidez D+30                             | 67,45% para 62,47%                                                                                 |
| Ativos ilíquidos                          | 28,88% para 33,87%                                                                                 |
| Carrego médio / prazo médio               | 0 para 14% / 0 para 3,53 anos (a carteira-base não tinha taxa plausível)                           |
| Status depois do pré-trade negativo       | continua `em_andamento`                                                                            |
| Status depois do cancelamento             | `cancelada`; etapa atual recalculada = `solicitacao` (o último registro de solicitação é negativo) |

### 5.3 Aderência da ata DAMA à carteira (`matchExecution`, mostra o defeito)

A ata de 06/07/2026 aprovou a compra de "FII HIGH" por R$ 2 mi.

|                                | Ativo        | Data       | Quantidade × PU     | Valor                                |
| ------------------------------ | ------------ | ---------- | ------------------- | ------------------------------------ |
| O que `matchExecution` escolhe | HIGH FII MEZ | 13/07/2026 | +5.035 × 119,19     | R$ 600.106, "parcial", aderência 30% |
| A execução real                | HIGH FII SRV | 24/07/2026 | 19.875,76 × 100,625 | **R$ 2,0 mi**                        |

A causa é um empate de similaridade: "FII HIGH" contra "HIGH FII MEZ" e "HIGH FII
SRV" dá a mesma nota. O valor não desempata, e ganha o primeiro movimento. Além
disso, a quantidade da MEZ no DAMA vai e volta entre 13/07 e 22/07 (+5.035,
−10.055, +25.125, −13.388, +30.085, −30.065). É ruído da dedução por foto, não
negócio. Na plataforma nova, o caso de aceitação é o oposto: **a boleta liga a
operação ao negócio, e não há aderência a calcular.**

---

## 6. Armadilhas

1. **Teste apagado por fora da aplicação.** Duas operações, a configuração do
   DAMA e uma exceção sumiram do banco, mas continuam na auditoria. Quem cruzar a
   auditoria com as tabelas achará órfãos. É lixo de teste, não perda.
2. **Qualquer ata aprovada do fundo serve para qualquer operação.** A action
   confere só o fundo e a decisão. Não confere ativo, valor, sentido, se a ata já
   foi usada, nem se a reunião é posterior à solicitação. A ata DAMA de R$ 2 mi
   poderia aprovar uma operação de R$ 50 mi de outro ativo.
3. **Reunião anterior à operação muda a janela.** Como a data da aprovação é a da
   reunião, um negócio feito entre a reunião e a abertura da operação conta como
   "casado" e não como "antes da aprovação".
4. **O impacto da ata vem do navegador.** `freezeImpact` roda na tela e a action
   grava o JSON que recebe. Na esteira, o pré-trade roda no servidor. Na ata, não.
5. **A ata é mutável e a exclusão é física.** A decisão pode passar de aprovado
   para pendente e voltar. A ata DAMA fez exatamente isso em quatro edições. Uma
   ata citada por uma operação pode ser alterada ou apagada depois.
6. **Participantes é texto livre. Não há quórum, voto nem assinatura.** Na única
   ata, o campo está vazio. "Comitê aprovou" hoje quer dizer "alguém com
   `manage_committee` marcou aprovado".
7. **A segregação de funções não segrega.** O gestor tem todas as capacidades da
   esteira (solicitar, analisar, pré-trade, aprovar, executar) e as do comitê. O
   admin tem tudo. A autoaprovação só gera ressalva. Com 1 usuário, tudo foi
   feito pela mesma pessoa.
8. **"Crédito privado" é marca manual** e decide se há análise. Uma compra de
   cota de FIDC sem a marca pula a análise sem aviso.
9. **O PL da alçada pode estar velho.** A carteira mais recente do HGI ATIV era de
   03/07/2026 para uma operação de 27/10/2026. A alçada e o pré-trade foram
   calculados sobre uma foto de quatro meses atrás, e a tela não alerta.
10. **A alçada é recalculada a cada leitura.** Uma carteira nova entre a
    solicitação e a aprovação pode fazer a operação subir ou descer de alçada no
    meio do caminho.
11. **A aderência por texto ignora o valor** (seção 5.3). E "casada" por Jaccard
    ≥ 0,34 junta nomes parecidos de papéis diferentes.
12. **Prazos em dias corridos e datas em UTC.** "Hoje" é `toISOString().slice(0,10)`:
    depois das 21h em Brasília, já é amanhã. O prazo de 1 dia do pré-trade cai em
    sábado se a operação entrar na sexta.
13. **O cancelamento reaproveita a etapa `solicitacao` como negativa.** Não existe
    evento de cancelamento. Quem lê a trilha precisa saber que "solicitação
    negativa" significa "cancelada".
14. **A conferência pode ser fechada como negativa sem movimento**, e isso
    cancela a operação. Não há como dizer "executada fora da carteira importada".
15. **O controle nunca rodou sobre dado real.** O início é 27/10/2026 e a última
    negociação detectada é de 28/09/2026. "Zero alertas" não prova nada.
16. **A ata tem tipo e segmento incoerentes.** "Aquisição de crédito" com segmento
    "fundos" e um FII no ativo: o tipo é escolhido numa lista e não confere com o
    que foi operado.

---

## 7. Não trazer

| Do sistema anterior                                                                  | Por quê                                                   | Na plataforma nova                                                                                                    |
| ------------------------------------------------------------------------------------ | --------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Conferência contra movimentos **deduzidos** da carteira (`asset_trades`)             | A dedução erra lote, identidade e oscila (§27; seção 5.3) | A **boleta** do livro é o negócio. A conferência é a conciliação da boleta com a carteira do administrador            |
| Aderência por similaridade de texto (`matchExecution`, `similaridade`, "casada")     | Empata e escolhe errado                                   | Vínculo **explícito** boleta → operação, gravado na hora da ordem                                                     |
| `esteira_vinculos` pela chave natural (fundo, classe, ativo, data)                   | Remendo porque o id do movimento muda a cada redetecção   | Chave estrangeira para a boleta, que tem id estável                                                                   |
| Reuso de `tasks` com `operation_id` / `etapa`                                        | A atividade genérica ganhou campos de um módulo só        | Fila com **origem tipada** (a etapa da operação é a origem do item)                                                   |
| Impacto da ata calculado no navegador                                                | O servidor grava o que o cliente manda                    | Simulação no servidor, congelada com a versão das regras                                                              |
| Ata mutável com exclusão física                                                      | Não prova o que o comitê decidiu                          | Ata **imutável depois de fechada**, com versão, participantes (pessoas), votos e quórum. Correção vira nova versão    |
| Ata e operação sem ligação (qualquer ata do fundo serve)                             | Armadilha 2                                               | A ata aprova **operações nomeadas** (ativo, sentido, valor máximo). A operação cita o item da ata e o consome         |
| Cancelamento como "solicitação negativa"                                             | Armadilha 13                                              | Evento `cancelada` explícito, com motivo                                                                              |
| `dados` JSON solto por etapa (`credito_privado`, `aprovada_em`, `ata_id`, `impacto`) | Contrato implícito, sem schema no banco                   | Colunas ou tipos por etapa. `credito_privado` na operação                                                             |
| "Hoje" em UTC e prazo em dias corridos                                               | Armadilha 12                                              | Data no fuso de Brasília. Prazo em dias úteis com o calendário de feriados                                            |
| PL da alçada lido na hora, de qualquer foto                                          | Armadilha 9 e 10                                          | PL **da data-base** declarada, congelado na solicitação junto com a alçada aplicada, e com aviso de idade da carteira |

O que **é regra** e vem: as seis etapas e a ordem; a análise só na compra de
crédito; o resultado negativo por etapa; a alçada em % do PL com "PL desconhecido
vai ao comitê"; a data da reunião como data da aprovação; o pré-trade no servidor
com o impacto congelado; a fila por etapa; a autoaprovação visível; o controle
"negócio sem operação" (agora sobre boleta e conciliação); o ESG com aviso e sem
bloqueio; a ata que congela o que o comitê viu.

---

## Respostas às perguntas específicas

**1. Regra de `etapasExigidas`.**
`ETAPAS.filter(e => e !== "analise" || (side === "compra" && creditoPrivado))`.
Todas as etapas valem para toda operação, exceto a análise, que só entra na
compra marcada como crédito privado.

**2. Status, `statusDepois` e `validarRegistro`.**

- Status possíveis: `em_andamento`, `concluida`, `reprovada`, `cancelada`.
- Etapa atual: a primeira exigida ainda não feita. Feita = o último registro da
  etapa não é negativo.
- `validarRegistro` recusa, nesta ordem:
  1. operação fora de `em_andamento` ("A operação não está mais em andamento.");
  2. etapa não exigida ("Esta operação não passa por esta etapa.");
  3. etapa anterior exigida não feita ("Falta a etapa anterior: X.");
  4. qualquer etapa posterior já registrada ("Uma etapa posterior já foi
     registrada; esta não pode mais ser refeita.").

O resultado negativo em cada etapa:

| Etapa       | Negativo leva a                                                      |
| ----------- | -------------------------------------------------------------------- |
| Solicitação | Só pelo cancelamento: `cancelada`                                    |
| Análise     | `reprovada`                                                          |
| Pré-trade   | continua `em_andamento`; refaz-se o pré-trade                        |
| Aprovação   | `reprovada`                                                          |
| Ordem       | `cancelada`                                                          |
| Conferência | `cancelada` (a conferência positiva ou com ressalvas dá `concluida`) |

**3. Como se calcula `exige_comite` e a alçada.**

- `pct = valor ÷ PL × 100`, e `exige = pct > alcada_pct`.
- PL nulo ou ≤ 0 dá `exige = true` com `pct = null`.
- `alcada_pct` vem de `esteira_config` do fundo; sem configuração, é 5%.
- O PL é o da classe na carteira mais recente; sem a classe, é a soma das classes
  do fundo.
- O cálculo é refeito a cada leitura, inclusive no momento da aprovação.

**4. O comitê.**

- **O que a ata guarda:**
  - fundo, título e data da reunião;
  - tipo de operação, ativo, segmento, emissor, indexador, valor, taxa (texto) e
    vencimento;
  - justificativa, decisão (`pendente`, `aprovado`, `aprovado_ressalvas`,
    `reprovado`), condições, participantes (texto livre) e notas;
  - operações e fluxos simulados (JSON), ESG (JSON, três pilares) e impacto
    congelado (JSON).
- **Ligação com operações:** só no sentido operação → ata (`dados.ata_id` da
  etapa de aprovação). A ata não sabe quais operações a citam. As atas antigas
  não viraram operações.
- **ESG:** os três pilares do modelo de ata Highpar, cada um com avaliação e
  evidência. Incompleto avisa e não bloqueia.
- **Quem cria e aprova:** quem tem `manage_committee` (gestor, compliance, admin)
  cria, edita, muda a decisão e exclui.
- **Quórum:** não existe. Não há voto, assinatura nem regra de composição.

**5. Contrato do pré-trade.** Ver a seção 2, "O contrato do pré-trade".

**6. Capacidades por papel e segregação de funções.**

| Capacidade           | Padrão no código    | Etapa                      |
| -------------------- | ------------------- | -------------------------- |
| `esteira_solicitar`  | gestor, analista    | Solicitação e cancelamento |
| `esteira_analisar`   | gestor, analista    | Análise                    |
| `esteira_compliance` | gestor, compliance  | Pré-trade                  |
| `esteira_aprovar`    | gestor              | Aprovação                  |
| `esteira_executar`   | gestor, operacional | Ordem e conferência        |
| `manage_committee`   | gestor, compliance  | Ata                        |
| `manage_compliance`  | gestor, compliance  | Configuração, exceções     |

O admin tem tudo, sempre. Não há exceção gravada. O único usuário é admin.
Segregação real: nenhuma (armadilha 7). A sugestão para a plataforma nova:

- quem solicita não aprova sem comitê (bloqueio, não ressalva);
- quem aprova não executa;
- quem executa não confere a própria ordem.

O mapeamento dos papéis antigos para os da plataforma nova fica em "Decisões
pendentes".

**7. Ordem e conferência.**

- A ordem guarda data, quantidade, preço e contraparte, mais o parecer.
- **Não há** custos, corretagem, liquidação, rateio entre fundos nem boleta
  multi-fundo. A operação é de um fundo e uma classe.
- A conferência escolhe os movimentos numa lista de candidatos:
  - mesmo sentido;
  - situação "fora da esteira", ou "casada" com esta operação;
  - data do negócio ≥ data da aprovação.
- Sem resultado negativo, exige ao menos um movimento.

**8. Cancelamento.**

- Quem tem `esteira_solicitar`, em qualquer etapa, enquanto a operação está em
  andamento. Motivo obrigatório.
- Efeito: grava um registro na etapa `solicitacao` com resultado `negativo`, põe
  o status em `cancelada` e cancela as atividades abertas da fila.
- Não há exclusão.

**9. Operações abertas hoje.** **Zero.** Há uma operação no banco, e ela está
cancelada (teste de 27/10/2026). Não há nada a migrar em voo.

---

## Decisões pendentes

1. **Alçada:** quem é o dono do número e qual é o valor por fundo. Hoje, 5% para
   todos por padrão do código, sem decisão registrada.
2. **A ata DAMA de 06/07/2026 migra?** Está aprovada, mas não tem participantes
   nem impacto congelado, e o tipo é incoerente com o ativo. A execução que ela
   explica (HIGH FII SRV, R$ 2,0 mi em 24/07/2026) é anterior à esteira.
3. **Papéis e segregação:** como os seis papéis antigos (admin, gestor, analista,
   compliance, operacional, leitura) viram os da plataforma nova, e se a
   autoaprovação passa de ressalva a bloqueio.
4. **Quórum do comitê:** composição mínima e votos. Sem essa definição, a ata
   imutável só registra quem esteve presente.
5. **Prazos da fila:** dias corridos ou úteis, e se o prazo de 1 dia do pré-trade
   se mantém.

---

## Decisões do usuário (09/11/2026)

1. **Alçada:** 5% do PL para todos os fundos. Diretor de gestão e Diretor de risco e compliance
   mudam por fundo na tela (`definir_alcada`), com data de início e motivo.
2. **Ata DAMA de 06/07/2026:** migra como histórico (`npm run trading:load-legacy-minutes`).
   Fica fechada, sem quórum e sem impacto, e não aprova operação nova. O item fica sem ativo do
   cadastro, porque "FII HIGH" não identifica o FII.
3. **Papéis por etapa** (bloqueio, não ressalva):

   | Etapa                | Papéis                                                            |
   | -------------------- | ----------------------------------------------------------------- |
   | Solicitar e cancelar | Gestor de portfólio, Analista de investimentos, Diretor de gestão |
   | Análise              | Analista de investimentos                                         |
   | Pré-trade            | Analista e Diretor de risco e compliance                          |
   | Aprovação            | Gestor de portfólio, Diretor de gestão                            |
   | Ordem                | Trader                                                            |
   | Conferência          | Operações                                                         |

   Segregação: quem solicita não aprova sem o comitê; quem aprova não registra a ordem; quem
   registra a ordem não confere. O Administrador tem todas as capacidades, mas a segregação
   vale para ele também.

4. **Quórum:** a ata só fecha como aprovada com voto favorável do Diretor de risco e
   compliance e de pelo menos um entre o Diretor de gestão e o Gestor de portfólio.
5. **Prazos:** dias úteis (o "Não trazer" já pedia). Mantidos os números: análise 3, pré-trade
   1, aprovação 2, ordem 1, conferência 5.

## Divergências (o que a plataforma nova faz diferente, e por quê)

| Sistema anterior                                                                                        | Plataforma nova                                                                                                                                                                                                                                                                    | Por quê                                                                                                                                                                              |
| ------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Autoaprovação sem comitê vira ressalva                                                                  | Bloqueio (403 `SEGREGACAO_DE_FUNCOES`), assim como aprovar → ordem e ordem → conferência                                                                                                                                                                                           | Decisão 3                                                                                                                                                                            |
| PL da alçada relido a cada leitura                                                                      | Data-base, PL e alçada congelados na solicitação; a tela avisa a carteira com mais de 5 dias                                                                                                                                                                                       | Armadilhas 9 e 10                                                                                                                                                                    |
| Pré-trade sobre a carteira mais recente no momento                                                      | Sobre a carteira-base congelada na solicitação, a mesma da alçada                                                                                                                                                                                                                  | Uma decisão, uma foto                                                                                                                                                                |
| Qualquer ata aprovada do fundo serve                                                                    | A ata nomeia operações (sentido, ativo, valor máximo); o item é consumido por uma operação; a ata do sistema anterior não aprova                                                                                                                                                   | Armadilha 2                                                                                                                                                                          |
| Ata mutável, exclusão física, impacto vindo do navegador                                                | Rascunho editável; fechada não muda; correção é versão nova; o impacto é calculado no servidor ao fechar                                                                                                                                                                           | Armadilhas 4 e 5                                                                                                                                                                     |
| Participantes em texto livre, sem quórum                                                                | Votos de usuários cadastrados no papel em que votam; quórum conferido ao fechar                                                                                                                                                                                                    | Decisão 4                                                                                                                                                                            |
| Cancelamento como "solicitação negativa"                                                                | Evento `cancelamento` com motivo; libera o item da ata                                                                                                                                                                                                                             | Armadilha 13                                                                                                                                                                         |
| `dados` JSON por etapa                                                                                  | Colunas por etapa em `trade_operation_events`; `credito_privado` na operação                                                                                                                                                                                                       | "Não trazer"                                                                                                                                                                         |
| Conferência contra movimentos deduzidos (`esteira_vinculos`, `classificarMovimentos`, `matchExecution`) | Conferência liga boletas do livro (id estável); boleta anterior à aprovação vira ressalva                                                                                                                                                                                          | "Não trazer"; os 12 testes de `classificarMovimentos` e os 10 de `matchExecution` não foram portados                                                                                 |
| Prazo em dias corridos, "hoje" em UTC                                                                   | Dias úteis (calendário ANBIMA), dia de Brasília                                                                                                                                                                                                                                    | Armadilha 12                                                                                                                                                                         |
| Pré-trade com liquidez D+30, ilíquidos, resgate e limites internos                                      | Ainda não: as funções de concentração interna, liquidez e resgate não vieram (são do pacote de risco). Os 5 testes de resgate ficam pendentes                                                                                                                                      | Função sem código não se porta                                                                                                                                                       |
| Modelo FIDC (mínimo de 50% em crédito, bloqueante)                                                      | Ainda não aplicado: o perfil do fundo não está no cadastro, e o pré-trade usa os dois modelos gerais (emissor e ativo, 20%, alerta)                                                                                                                                                | Pacote de enquadramento                                                                                                                                                              |
| Impacto da ata com o segmento do item escolhido na tela                                                 | Segmento pela categoria do ativo do cadastro; item sem ativo entra como "fundos"                                                                                                                                                                                                   | Provisório até o item ter segmento próprio                                                                                                                                           |
| Análise só na compra de crédito privado                                                                 | Análise em toda operação, de qualquer ativo e sentido; a coluna `private_credit` ficou sem efeito (a plataforma grava falso)                                                                                                                                                       | Decisão do usuário, 12/12/2026                                                                                                                                                       |
| Páginas Ideias e Boletas e Rateio (ordem-mãe, execuções, rateio entre fundos, nota de corretagem)       | Ideias foi removida. Boletas virou página de leitura das boletas do livro de todos os fundos, com a liquidação pela data e o vínculo com a operação; compra ou venda sem operação é o controle "boleta sem operação". Ordem-mãe, rateio e nota de corretagem não foram construídos | O pacote diz que a operação é de um fundo e uma classe e que não há rateio nem boleta multi-fundo; sem regra nem arquivo para migrar, não se inventa. Decisão do usuário, 12/12/2026 |
| Comitê obrigatório acima da alçada (% do PL)                                                            | Quem solicita escolhe levar ou não ao comitê, qualquer que seja o ativo ou o valor; a alçada é a sugestão que vem marcada                                                                                                                                                          | Decisão do usuário, 12/12/2026                                                                                                                                                       |

## Testes portados

- `esteira.test.ts`: 18 dos 31. Os 12 de `classificarMovimentos` não vêm, e o da autoaprovação
  como ressalva virou bloqueio. Mais 8 novos: segregação, prazo em dia útil, ressalva
  registrada e a alçada da operação de teste (4,98%).
- `comite-esg.test.ts`: os 15, mais 9 novos (quórum e item da ata).
- `pretrade.test.ts`: 25 dos 40 (sem os 10 de `matchExecution` e os 5 de resgate × liquidez),
  mais 4 da carteira-base.

---

## Simulador e pré-trade 1.1.0: construção (16/11/2026)

Decisões do usuário (15/11/2026): o Simulador avalia regras, liquidez e risco; os cenários ficam
salvos com nome; a etapa de pré-trade da esteira e o impacto da ata usam o mesmo motor.

O que foi construído:

- **Motor 1.1.0** (`trading/utils/simulator.ts`, puro, com testes). A projeção é feita nas linhas
  da carteira, o formato que os três motores de Controle leem:
  - a compra acrescenta uma linha (do instrumento do cadastro ou de um ativo livre) e sai do
    caixa;
  - a venda reduz, na proporção, as linhas do instrumento na classe e entra no caixa;
  - captação e resgate mudam caixa e PL;
  - o caixa continua numa linha só (regra 26).

  A avaliação, antes e depois:
  - as regras cadastradas do fundo sobre os modelos do perfil (`effectiveRules`, com a base
    classe ou fundo da configuração do Enquadramento);
  - as métricas de antes (caixa, maior emissor, top 5, carrego, prazo médio);
  - a curva e a cobertura de resgate: a fila, o maior cotista e os resgates simulados no prazo
    entram no exigido;
  - o HHI por emissor e o stress de cada cenário vigente.

- **Promoção para `shared/domain`:** os motores de liquidez (`liquidity/`), de risco (`risk/`) e a
  política do enquadramento (`compliance/policy.ts`). Os módulos de Controle re-exportam pelos
  próprios `utils`, sem mudar resultado. A conferência no banco local: o "antes" do DAMA dá o
  mesmo maior emissor do Enquadramento (19,5846%) e o mesmo HHI do Risco (0,124583).
- **Esteira e ata:** a etapa de pré-trade e o fechamento da ata gravam o impacto 1.1.0, com a
  liquidez e o risco. O impacto antigo (1.0.0) continua legível. A ata, que é do fundo, simula
  as operações na classe de maior PL.
- **Trading › Simulador** (`/operacao/trading/simulador`):
  - a escolha da classe;
  - a carteira-base, que é a mais recente até a data da faixa;
  - o editor de operações e de fluxos;
  - o resultado antes × depois;
  - os cenários salvos (`pretrade_scenarios`, migration
    `20261115182011_investment_pretrade_scenarios`), arquivados em vez de apagados.

  Simular é leitura. Salvar e arquivar pedem `simular_operacao`, que é uma matriz proposta, a
  confirmar.

Simulação conferida com o DAMA na data-base de 24/09/2026: venda de R$ 1 mi de TGAR11 e resgate
de R$ 5 mi.

| Medida                     | Antes         | Depois                             |
| -------------------------- | ------------- | ---------------------------------- |
| PL (R$ mi)                 | 38,05         | 33,05                              |
| Caixa                      | 0%            | −12,1% (bloqueante)                |
| Maior emissor              | 19,58%        | 22,55% (novo rompimento do modelo) |
| Stress do cenário de teste | −13,73% do PL | −15,51% do PL                      |

A cobertura de resgate não foi avaliada porque falta o condomínio do DAMA no cadastro.

### Divergências e pendências

- **Fecha a divergência "pré-trade com liquidez, resgate e limites":** a liquidez, a cobertura e
  as regras cadastradas entram. Os 5 testes de resgate × liquidez do sistema anterior continuam
  sem porte, porque o motor de liquidez é outro (uma escada por ativo, pacote controle). Em vez
  deles, há testes novos.
- **Venda só do que a classe tem:** vender mais do que a carteira-base mostra é bloqueante, e a
  simulação vende só o que há. Na esteira, a venda de ativo sem cadastro continua como linha
  negativa, com alerta.
- **Prazo de liquidez do ativo livre:** entra como prazo de resgate de uma cota. Para renda fixa
  livre, vale o vencimento informado.
- **A ata simula na classe de maior PL.** Num fundo com várias classes, a ata ainda não diz de
  qual classe é a operação.
- **Sem story no Storybook** para os componentes do Simulador: são locais ao módulo.

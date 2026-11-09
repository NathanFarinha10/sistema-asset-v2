# Pedido de base — Esteira de operações, alçadas e comitê

Escrito em 09/11/2026 (fase 3 do ADR 0012). Resposta esperada: o pacote de migração, a
guardar em `docs/migracao/pacotes/esteira-e-comite.md`, com o código em
`docs/migracao/pacotes/esteira-e-comite/`.

O que já veio em pacotes anteriores, e por isso aqui só se pede o que falta:

- **Pacote filas-de-atividades:** trechos de `esteira-types.ts` (etapas, capacidade e área de
  cada etapa, prazo, categoria) e de `esteira-helpers.ts` (`proximaEtapa`, `tarefaDaEtapa`,
  `desfechoDasTarefas`).
- **Pacote livro-e-cota-gerencial:** os schemas de nova operação e de registro de etapa, e o
  fato de que nenhuma operação do DAMA passou pela esteira; há uma ata de comitê
  (06/07/2026, compra de FII HIGH).

```markdown
## Pedido de base — Esteira de operações, alçadas e comitê

Estou construindo a **esteira de operações** na plataforma nova: Operação › Trading ›
Esteira (`/operacao/trading/esteira`; a operação abre em `/operacao/trading/operacoes/:id`)
e Operação › Trading › Comitê (`/operacao/trading/comite`). O domínio é `investment`,
módulo `trading`.

Na plataforma nova:

- **Papéis:** são dez (ADR 0012): Administrador, Diretor de gestão, Gestor de portfólio,
  Analista de investimentos, Trader, Diretor de risco e compliance, Analista de risco e
  compliance, Operações, Controller, e Comercial e RI. Cada etapa da esteira vira uma
  capacidade ligada a papéis.
- **Segregação de funções:** quem aprova não executa a mesma operação, e quem executa não
  liquida.
- **Comitê:** aprova com o Diretor de gestão e/ou o Gestor do fundo e com o Diretor de risco
  e compliance.
- **A ordem executada vira boleta no livro de transações**, que já existe: compra, venda,
  aplicação e resgate, com liquidação própria e documento. A conferência deixa de comparar
  com a carteira importada e passa a ser a reconciliação do livro contra o administrador.
- **A mesa de cada posição** vem da classe de ativo e da organização (já existe).

Pelo mapa de módulos, o equivalente no Sistema Asset é:

- Esteira: `lib/esteira-*`, `components/esteira/`, `tests/esteira.test.ts` (§28);
- Pré-trading e comitê: `lib/pretrade-*`, `lib/comite-*`, `lib/committee-pdf.ts`,
  `tests/pretrade.test.ts`, `tests/comite-esg.test.ts` (§11);
- Enquadramento: `lib/compliance-*` (§11), mas só o contrato com a esteira (ver abaixo);
- Permissões: `lib/usuarios-*`, `tests/permissoes.test.ts` (§3), só a parte da esteira.

Já recebi trechos de `esteira-types.ts` e `esteira-helpers.ts` (etapas, `ETAPA_CAPABILITY`,
`ETAPA_AREA`, `ETAPA_PRAZO_DIAS`, `proximaEtapa`, `tarefaDaEtapa`, `desfechoDasTarefas`) e
os schemas `novaOperacaoSchema` e `registrarEtapaSchema`. Preciso do resto, no modelo
"Pacote de migração":

1. **Regras de negócio** que valem hoje, cada uma com a seção do AGENTS.md e o caso real.
2. **Funções puras e testes:** o código completo de `esteira-types.ts`,
   `esteira-helpers.ts`, `comite-*` e `pretrade-*` (as partes puras), e os testes
   `esteira.test.ts`, `pretrade.test.ts` e `comite-esg.test.ts`.
3. **Modelo de dados atual:** `TradeOperation`, `TradeOperationStep`, `CommitteeMinute` e o
   que mais a esteira usa. Também o que é dado manual, com contagem: operações por status,
   atas e pareceres.
4. **Fontes:** de onde vem a alçada (valor, tipo, fundo), a ata e o parecer.
5. **Números de aceitação:** operações reais que passaram pela esteira, com etapas,
   resultados e status em cada passo.
6. **Armadilhas.**
7. **O que NÃO trazer.**

Perguntas específicas desta funcionalidade:

- **Etapas exigidas:** qual é a regra completa de `etapasExigidas(side, creditoPrivado)`? A
  venda pula a análise? A compra que não é de crédito privado pula a análise? Há outro
  critério (segmento, valor, fundo)?
- **Status:** quais são os status da operação, a tabela completa de `statusDepois` e
  `validarRegistro`, e o que acontece com resultado negativo em cada etapa (volta, reprova
  ou só fica aberta)?
- **Alçada:** como se calcula `exige_comite`? Por valor da operação, por % do PL do fundo,
  por segmento, por tipo de ativo ou por fundo? Quais são os limites hoje, e quem os definiu?
- **Comitê:**
  - o que a ata guarda (pauta, participantes, votos, decisão, o "impacto congelado");
  - como a ata se liga às operações;
  - o que é o ESG do `comite-esg`;
  - quem pode criar e aprovar a ata;
  - se há quórum ou voto mínimo.
- **Pré-trade:** só o contrato, com a entrada (carteira atual e operação), a saída (o que
  volta) e o que é "desenquadramento bloqueante". As regras de enquadramento em si virão
  num pacote próprio.
- **Capacidades:**
  - que papéis do sistema anterior têm `esteira_solicitar`, `esteira_analisar`,
    `esteira_compliance`, `esteira_aprovar` e `esteira_executar`;
  - se há regra que impeça a mesma pessoa de aprovar e executar, ou de solicitar e aprovar.
- **Ordem e conferência:** a ordem guarda data, quantidade, preço e contraparte. Há
  liquidação, corretagem ou custos? Uma ordem pode ser rateada entre fundos? Como a
  conferência escolhe as movimentações (só as deduzidas por foto)?
- **Cancelamento:** quem pode cancelar uma operação, em que etapas, e o que acontece com as
  atividades abertas.
- **Dados reais:** quantas operações existem, em que status, e quais estão abertas hoje e
  precisam continuar na plataforma nova.
```

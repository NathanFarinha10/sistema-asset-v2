# 0008. Motores puros versionados e catálogo de métricas

- Estado: aceita
- Data: 2026-11-03

## Contexto

No Sistema Asset, o mesmo número teve dois valores em telas diferentes:

- exposição de crédito de R$ 37,7 mi contra R$ 135,4 mi;
- consolidado de R$ 369,2 mi contra R$ 467,8 mi;
- duas definições de "caixa de hoje".

Além disso, cada consolidado lia cerca de 116 mil posições a cada requisição.

## Decisão

- **Motor é uma função pura**: recebe dados e metodologia e devolve resultado, sem banco e sem HTTP.
- **Cada execução é gravada:** entradas, versão da metodologia, saída e identificador da execução.
- **A metodologia é dado versionado**, com aprovação: pesos de rating, faixas de PDD, cenários de stress, hierarquia de preços, alçadas e tolerâncias. Mudar a metodologia gera execução nova; nunca reescreve a antiga.
- **Catálogo de métricas:** todo número exibido tem nome, fórmula, unidade, fonte e dono. Duas telas que mostram "PL" leem a mesma métrica.
- **Modelo de leitura:** posição diária, PL, exposição e risco ficam materializados e são atualizados por evento. **A tela não soma linhas.**

## Consequências

- Divergência entre telas vira impossível por construção, e não por disciplina.
- Os helpers puros e testados do sistema anterior são candidatos naturais a motor (via pacote de migração).
- Toda tela nova que precisa de um número novo começa pela métrica no catálogo.

## Adendo de 15/12/2026 — o preço médio informado pelo analista

O motor `positionCost` (métrica `resultado_acumulado`, versão 1.1.0) calcula o custo médio histórico
de cada posição e **nunca deduz operação da diferença entre duas carteiras** (regra de dado 1).
Com isso, a posição cuja quantidade mudou sem decisão registrada, e a que vem de operações antigas
que nunca foram registradas, ficava sem custo.

- **O preço médio é dado informado, com proveniência.** A tabela `position_cost_anchors` guarda o
  que o analista informa por ativo da classe: a data-base (a posição ao fim do dia), a quantidade, o
  preço médio, o motivo e o autor. Só se acrescenta: corrigir é anular, com motivo, e lançar outro.
  Informar e anular exigem a capacidade `informar_preco_medio`.
- **Ele é o ponto de partida do custo e vale mais que o histórico.** Quando há um preço médio
  informado vigente na data da carteira, o custo parte da quantidade informada × o preço médio, e
  vale mais que o PU de compra do arquivo e que o PU da primeira carteira. O vigente é o de
  data-base mais recente até o dia da carteira (e, no mesmo dia, o último lançado).
- **As operações registradas depois o alteram, pela mecânica de sempre.** Compras, vendas e eventos
  decididos **depois** da data-base seguem a regra do motor: a compra soma ao custo médio ponderado;
  venda, vencimento e amortização tiram quantidade ao custo médio; grupamento, desdobramento e
  bonificação mudam a quantidade e deixam o custo total. O que foi decidido até a data-base já está
  dentro do número informado e não se aplica de novo.
- **Não autoriza deduzir.** Se a quantidade informada, mais as decisões depois dela, não chega à
  quantidade da carteira, a posição segue sem custo e a razão aparece.
- **Como se sabia.** A leitura respeita o conhecimento (ADR 0004): um lançamento anulado depois de
  uma data ainda valia nela.
- **Onde se vê e se edita.** Em Operação › Fundos › Carteira › **Preço Médio**; o custo continua sendo
  lido pela Posição do dia, que não refaz conta.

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

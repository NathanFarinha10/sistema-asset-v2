# 0013. Planilha de fluxos dentro do sistema: reimportação e ajuste do analista

- Estado: aceita (etapa 1 entregue em 12/12/2026; etapas 2 e 3 pendentes)
- Data: 2026-12-11

## Contexto

Os números do Real Estate Equity (caixa, payback, TIR, obra, books) nascem da planilha "Fluxos de Caixa HDI": uma aba por empreendimento, com os meses nas linhas e as rubricas nas colunas. Hoje ela entra por um script de linha de comando (`investment:load-legacy-equity-data`), a partir de uma pasta de CSV e JSON que o sistema anterior exportou. O analista não consegue corrigir uma rubrica nem trazer a planilha atualizada pela tela, e quem mexe na planilha precisa pedir uma nova carga.

O banco já guarda o fluxo em lotes de importação, com o arquivo bruto pelo hash (ADR 0007) e vigência de conhecimento (ADR 0004). Reimportar fecha o conhecimento do que mudou e abre o novo, mas **troca o fluxo inteiro do projeto**: um ajuste feito à mão num mês seria perdido em silêncio na próxima carga, o que as regras de dado proíbem (campo vazio ou fonte nova não apaga o que outra pessoa preencheu).

Além disso, o script do sistema anterior (`import-pe-fluxos.mjs`) acha as rubricas pela **posição** da coluna (B, D, F…). A regra 4 do `AGENTS.md` manda achar pelo nome.

## Decisão

1. **Duas camadas, lidas juntas.** A **base** é o que a planilha traz (lote de importação, como hoje). Os **ajustes do analista** ficam numa tabela própria, por projeto, mês e rubrica, com valor, motivo, autor e vigência. A leitura devolve a base com os ajustes por cima, célula a célula, e a célula ajustada leva o selo **manual**. Quem calcula (motor de projeção, books, obra) continua lendo uma série pronta e não sabe de onde veio cada célula.
2. **Ajustar é acrescentar.** Alterar um ajuste fecha o conhecimento do anterior e abre o novo; remover um ajuste também só fecha o conhecimento (a célula volta ao valor da base). Nada é apagado, e dá para ver o fluxo como estava em qualquer data.
3. **Reimportar a planilha** é um fluxo de três passos: enviar o arquivo (guardado bruto, com hash); ver a **prévia**, sem gravar, com o que mudou por projeto, mês e rubrica; e **aplicar**, que grava o lote novo. A base muda; os ajustes permanecem.
4. **Conflito é pendência, nunca troca silenciosa.** Se a base de uma célula com ajuste mudou na planilha nova, a prévia mostra os três valores (base antiga, base nova, ajuste) e o analista escolhe manter o ajuste ou descartá-lo. Uma célula que a planilha nova traz **vazia** onde antes havia valor é mostrada como "vazio na planilha" e só entra com confirmação.
5. **Leitor da planilha por nome de cabeçalho**, com a versão do leiaute registrada no lote. Cabeçalho que não se reconhece vira pendência com dono, não erro na tela. A aba de cada projeto se liga ao cadastro pelo código da planilha (`rotulo_fonte`), como hoje.
6. **Processamento fora do pedido da tela.** A planilha tem 113 abas e 29 MB: a leitura roda em segundo plano e a tela acompanha o andamento (ADR 0007). A prévia fica guardada até alguém aplicá-la ou descartá-la.
7. **Autoria e permissão.** Ajustar, enviar e aplicar exigem papel próprio (`ajustar_fluxos_equity`); a tela mostra quem ajustou, quando e por quê.

## Consequências

- O analista passa a manter os números dentro do sistema sem perder a rastreabilidade: cada ajuste aponta para quem fez e para o motivo, e a planilha original continua guardada.
- Uma nova tabela bitemporal (`equity_flow_adjustments`) e uma de prévias de importação exigem migration; o `EquityFlowRow` e o lote atual não mudam.
- O leitor de `.xlsx` entra como dependência do backend e é a parte mais arriscada: ele precisa do arquivo real para ser escrito e testado (o dossiê de aceitação ganha o arquivo e os números que ele provocou).
- Sai a dependência da carga por linha de comando para o dia a dia; o script continua para a carga inicial e para reprocessar.
- Fica para depois: ajuste de aportes, marcações e medições (as outras tabelas `equity_*`), que seguem o mesmo desenho.

## Etapas

1. **Entregue (12/12/2026).** Ajustes do analista: tabela `equity_flow_adjustments`, `PUT /projects/:id/flow-adjustments` e `DELETE /projects/:id/flow-adjustments/:mes/:rubrica` (capacidade `ajustar_fluxos_equity`), leitura com os ajustes por cima da base (`utils/flowAdjustments.ts`, função pura) e a Planilha do projeto, editável, na aba Análise do empreendimento. O aviso de que a planilha mudou a célula depois do ajuste já aparece.
2. Envio da planilha, leitura por cabeçalho, prévia e aplicação.
3. Resolução de conflitos entre planilha nova e ajustes.

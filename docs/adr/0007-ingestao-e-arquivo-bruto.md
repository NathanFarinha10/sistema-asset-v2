# 0007. Ingestão por pipeline e arquivo bruto imutável

- Estado: aceita
- Data: 2026-11-03

## Contexto

No Sistema Asset, cada fonte entrava do seu jeito: o XML por uma action, a memória de cálculo lida no navegador, o painel de CCIs por conversor próprio. Os problemas:

- PDFs e fotos ficavam dentro do banco;
- um leiaute novo virava erro na tela, ou dado errado em silêncio;
- a memória de 43 MB travava o navegador.

## Decisão

- Toda fonte passa pelo mesmo pipeline:
  1. receber;
  2. **guardar o bruto** (armazenamento de objetos, com hash; o repetido é descartado);
  3. ler com o **parser da fonte e do leiaute** (versionado);
  4. normalizar para o modelo comum;
  5. **validar**;
  6. **casar com o cadastro**;
  7. publicar no núcleo;
  8. disparar os recálculos.
- O processamento é **assíncrono**, numa fila com reexecução e idempotência. A tela nunca espera um parser.
- O que não fecha (leiaute novo, regra violada, sem par) vira **pendência** em Atividades › Pendências de dados, com dono e SLA. Resolvido, o mesmo arquivo bruto é reprocessado.
- Cada fonte tem um **contrato**: o que traz, quando deve chegar, quem é o dono e qual leiaute. Arquivo atrasado gera alerta.
- As regras sobre dado de entrada aprendidas no sistema anterior viram **validações**, cada uma com teste e com o arquivo que a provocou.

## Consequências

- Reprocessar é barato e seguro, e o histórico de cada número aponta para o arquivo de origem.
- O armazenamento de objetos é obrigatório desde o começo (o HighSDK já traz Azure Blob).
- Documentos (laudos, contratos, fotos) usam o mesmo armazenamento, com metadados no banco.

# Registros de decisão (ADRs)

Uma decisão estrutural por arquivo, numerada e nunca reescrita. Mudar de ideia é criar um ADR novo que **substitui** o anterior, com o motivo.

| #                                             | Decisão                                                                      | Estado                                        |
| --------------------------------------------- | ---------------------------------------------------------------------------- | --------------------------------------------- |
| [0001](0001-repositorio-novo.md)              | Repositório novo; o sistema anterior vira referência                         | Aceita                                        |
| [0002](0002-base-highsdk.md)                  | Base técnica do HighSDK                                                      | Aceita                                        |
| [0003](0003-livro-de-transacoes.md)           | Livro de transações (IBOR); o administrador é o ABOR                         | Aceita; livro retirado em 14/12/2026 (adendo) |
| [0004](0004-dado-bitemporal.md)               | Dado bitemporal                                                              | Aceita                                        |
| [0005](0005-cadastro-mestre.md)               | Cadastro mestre e correspondência de identificadores                         | Aceita                                        |
| [0006](0006-secoes-e-dominios.md)             | Seis seções na barra, cinco domínios no código                               | Aceita                                        |
| [0007](0007-ingestao-e-arquivo-bruto.md)      | Ingestão por pipeline e arquivo bruto imutável                               | Aceita                                        |
| [0008](0008-motores-e-metricas.md)            | Motores puros versionados e catálogo de métricas                             | Aceita                                        |
| [0009](0009-rotas-e-navegacao.md)             | Rotas, faixa da seção e contexto na URL                                      | Aceita                                        |
| [0010](0010-design.md)                        | Gramática da Stripe com a paleta Highpar                                     | Aceita                                        |
| [0011](0011-migracao-por-pacotes.md)          | Migração por pacotes pedidos ao sistema anterior                             | Aceita                                        |
| [0012](0012-organizacao-e-classificacao.md)   | Organização, classes de ativo e papéis como dado (a mesa saiu em 09/12/2026) | Aceita                                        |
| [0013](0013-planilha-de-fluxos-no-sistema.md) | Planilha de fluxos no sistema: reimportação e ajuste do analista             | Aceita                                        |
| [0014](0014-relatorios-em-pdf.md)             | Relatórios em PDF gerados no servidor, com o documento Highpar               | Aceita                                        |

Modelo de um ADR novo:

```markdown
# NNNN. Título curto

- Estado: proposta | aceita | substituída por NNNN
- Data: AAAA-MM-DD

## Contexto

O problema e o que o motivou (com o caso real, quando houver).

## Decisão

O que foi decidido, em frases afirmativas.

## Consequências

O que fica mais fácil, o que fica mais difícil, o que precisa ser feito por causa disso.
```

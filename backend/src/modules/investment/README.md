# Domínio `investment` — Operação (quinto domínio, ADR 0006)

> O que temos, como está e o que fazemos com isso?

Módulos previstos (ADR 0006). Cada um nasce pelo protocolo de migração (`docs/migracao/protocolo.md`) quando tiver equivalente no sistema anterior, em `src/modules/investment/<módulo>/`, com `routes.ts` registrado em `src/api/app.ts`.

| Módulo           | O que guarda ou faz                                   | Tela                             |
| ---------------- | ----------------------------------------------------- | -------------------------------- |
| `positions`      | Posição e valor (motor) e modelo de leitura           | Carteiras; abas Carteira         |
| `funds`          | Fundos e classes como entidade de operação            | Operação › Fundos                |
| `assets`         | Ativos detidos pelos fundos                           | Operação › Ativos                |
| `underlyings`    | Lastros: CCI, CCB, imóvel, unidade                    | Operação › Lastros               |
| `portfolios`     | Teses e books                                         | Operação › Portfólios            |
| `desks`          | Mesas e suas ferramentas                              | Operação › Mesas                 |
| `trading`        | Ideias, esteira, boletas e rateio, simulador, comitê  | Operação › Trading               |
| `control`        | Risco, enquadramento, liquidez, performance (motores) | Operação › Controle              |
| `ingestion`      | Pipeline de arquivos com bruto imutável (ADR 0007)    | Backoffice › Ingestão            |
| `reconciliation` | IBOR × ABOR e quebras                                 | Backoffice › Reconciliação       |
| `ledger`         | Livro de transações, só de acréscimo (ADR 0003)       | Backoffice › Livro de transações |
| `events`         | Eventos registrados e aprovados                       | Backoffice › Eventos             |
| `prices`         | Hierarquia de preços                                  | Backoffice › Preços              |
| `liabilities`    | Passivo: aplicações e resgates                        | Backoffice › Passivo             |
| `closing`        | Fechamento do dia                                     | Backoffice › Fechamento do dia   |

Os motores de cálculo são funções puras, com metodologia versionada e execução gravada (ADR 0008). Especialidade (CCI, incorporação, derivativo) estende estes módulos, nunca cria um núcleo paralelo.

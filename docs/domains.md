# Os cinco domínios da plataforma

Todo módulo mora em `modules/<domínio>/<módulo>/`, no backend e no frontend. O HighSDK traz
quatro domínios; a plataforma de investimentos acrescenta o quinto, `investment` (ADR 0006).
As seis seções da barra lateral são o que o usuário vê; os domínios são como o código se
organiza.

| Seção da barra  | Domínio        | Pergunta                                         | Route group do frontend |
| --------------- | -------------- | ------------------------------------------------ | ----------------------- |
| Dashboard Geral | —              | Como está a casa?                                | `(dashboard)`           |
| Atividades      | `task`         | O que precisa acontecer, por quem e até quando?  | `(atividades)`          |
| Cadastro        | `registration` | O que é cada coisa e quem é cada pessoa?         | `(cadastro)`            |
| Oportunidades   | `opportunity`  | O que ainda não é carteira?                      | `(oportunidades)`       |
| Operação        | `investment`   | O que temos, como está e o que fazemos com isso? | `(operacao)`            |
| Gestão          | `management`   | Quem usa o sistema e como ele está regulado?     | `(gestao)`              |

O mapa nome ↔ pasta acima é a única tradução autorizada. Não crie `cadastros/`, `operacoes/`
nem variações.

**Rotas.** Diferente do HighSDK, a URL do frontend leva o nome da seção, em português e sem
acento (`/operacao/fundos/:id/risco`, ADR 0009). O route group organiza a pasta; o segmento
da seção está na própria pasta da rota. A API continua em inglês, pelo recurso (`/funds`).

---

## Dashboard Geral — sem domínio

Não tem backend próprio. O frontend compõe os **contratos públicos** dos outros domínios
(Visão da gestora, Mercado, Dia da operação, Painéis salvos). Se o painel precisa de um número,
o domínio dono publica a métrica (ADR 0008); o painel não calcula.

## `task` — Atividades

A **atividade**: dono ou fila, prazo e origem. Pendência de dados, aprovação e etapa da esteira
são atividades de origens diferentes.

Módulos previstos: `tasks`, `queues`, `approvals`, `agenda`, `requests`.

## `registration` — Cadastro

O **dado mestre** (ADR 0005): uma identidade (UUID) por coisa, um mapa de identificadores por
fonte, precedência declarada por campo, unir e separar com histórico.

Módulos previstos: `instruments`, `issuers`, `people`, `fund-structures`,
`market-references`, `sources`.

## `opportunity` — Oportunidades

Tudo o que ainda não é carteira: funil comercial, novos produtos, prospecção de ativos e
relações com investidores. Os módulos de CRM do HighSDK **não** vieram; entram pelo protocolo
de migração, se e quando forem necessários.

Módulos previstos: `pipelines`, `products`, `prospecting`, `investor-relations`.

Em 8/12/2026, `investor-relations` nasceu: cadastro de relações (investidores, distribuidores,
prestadores e originadores, com Pessoa opcional), prospecção por etapa, contatos, interações
e o painel, calculado pelo motor
`summarizeRelations` (ADR 0008). As tabelas `ir_*` seguem o padrão do funil (etapa, histórico de
etapas e `updatedAt`), sem as duas datas do ADR 0004: é gestão comercial, não livro nem cadastro
mestre. O funil de Negócios (`pipelines`) liga cada oportunidade de investidor a uma relação.

Em 9/12/2026 a página foi reorganizada: o cadastro virou dois (Parceiros e Investidores, cada um
com situação ativo/inativo), a prospecção virou funil de verdade para os dois e, ao fechar, leva a
relação ao cadastro do seu tipo (`registered_at`, `relationship_status`); a etapa do funil ficou
opcional para quem entra direto no cadastro; a aba Tarefas saiu (a tabela `ir_tasks` ficou
guardada, sem uso).

Em 17/11/2026, as esteiras de Novos Ativos (o que era `prospecting`) nasceram dentro de
`pipelines`: usam a mesma mecânica de etapa, critério e documento dos funis. `products` ficou
sem tela (a viabilidade virou etapa do funil de fundos). Desde 8/12/2026, Novos Ativos não se
liga ao Cadastro nem à esteira de Trading: aprovar o ativo é o fim do processo.

## `investment` — Operação (o quinto domínio)

O livro da gestora e tudo que lê dele: posições, fundos, ativos, lastros, portfólios, mesas,
trading, controle e backoffice. Os **motores de cálculo** são módulos daqui, puros e
versionados (ADR 0008).

Módulos previstos: `positions`, `funds`, `assets`, `underlyings` (lastros), `portfolios`,
`desks`, `trading`, `control`, `ingestion`, `reconciliation`, `ledger`, `events`, `prices`,
`liabilities`, `closing`.

**Especialidade não é domínio.** CCI, incorporação e derivativo estendem os módulos de
`investment` (lastro, motor de crédito, motor de projeção).

## `management` — Gestão

Quem usa a plataforma e como ela está regulada. Os módulos `auth`, `users` e `permissions`
vieram do HighSDK; o escopo por fundo e por mesa foi acrescentado ao usuário.

Módulos: `access` (hoje `auth`, `users`, `permissions` e o acesso editável em `access`), `audit`, `people-org` e
`metrics-catalog` (só API). Metodologias, relatórios e configurações não têm tela em Gestão.

---

## Em qual domínio a minha funcionalidade nasce?

Responda na ordem e pare no primeiro "sim":

1. É sobre **o que uma coisa é** (instrumento, emissor, pessoa, fundo, índice, fonte)? → `registration`
2. É sobre **o que a gestora tem, opera, calcula ou concilia**? → `investment`
3. É sobre **o que ainda não é carteira** ou o que se mostra para fora? → `opportunity`
4. É sobre **algo a fazer**, com responsável e prazo? → `task`
5. É sobre **a própria plataforma** (acesso, metodologia, métrica, relatório, auditoria)? → `management`

Nenhum "sim"? **Pare e pergunte.** Um sexto domínio exige ADR.

## Quando um domínio precisa de outro

1. **Banco:** chave estrangeira entre domínios é normal.
2. **Código:** o módulo lê pelo próprio repository; nunca importa arquivo interno de outro.
3. **Código comum:** sobe para `shared/`.
4. **Frontend:** consumir o `index.ts` de outro módulo só para componente de apresentação.

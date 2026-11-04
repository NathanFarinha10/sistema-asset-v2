# 0006. Seis seções na barra, cinco domínios no código

- Estado: aceita
- Data: 2026-11-03

## Contexto

A organização macro da barra lateral é decisão do usuário e não muda: Dashboard Geral, Atividades, Cadastro, Oportunidades, Operação e Gestão.

O HighSDK tem quatro domínios (`registration`, `opportunity`, `management`, `task`) e proíbe um quinto sem decisão registrada. Nenhum dos quatro comporta carteira, mercado, risco e backoffice.

## Decisão

| Seção da barra | Domínio do código | Módulos previstos |
| --- | --- | --- |
| Dashboard Geral | — | Sem domínio: o frontend compõe contratos públicos dos outros (route group `(dashboard)`) |
| Atividades | `task` | `tasks`, `queues`, `approvals`, `agenda`, `requests` |
| Cadastro | `registration` | `instruments`, `issuers`, `people`, `fund-structures`, `market-references`, `sources` |
| Oportunidades | `opportunity` | `pipelines`, `products`, `prospecting`, `investor-relations` |
| Operação | **`investment`** (novo) | `positions`, `funds`, `assets`, `underlyings` (lastros), `portfolios`, `desks`, `trading`, `control`, `ingestion`, `reconciliation`, `ledger`, `events`, `prices`, `liabilities`, `closing` |
| Gestão | `management` | `access`, `methodologies`, `metrics-catalog`, `reports`, `audit`, `settings`, `people-org` |

- `registration` passa a responder "o que é cada coisa e quem é cada pessoa": é o dado mestre, não só o contato.
- Os **motores de cálculo** (posição e valor, cota gerencial, performance, risco, liquidez, crédito, enquadramento, projeção, receita) são módulos de `investment`, puros e versionados (ADR 0008).
- **Especialidade não é domínio.** CCI, incorporação e derivativo estendem os módulos de `investment` (lastro, motor de crédito, motor de projeção), nunca criam um núcleo paralelo.
- O `docs/domains.md` herdado do HighSDK é atualizado com o quinto domínio na primeira entrega.

## Consequências

- Uma página nova sempre cai numa das seis seções e num dos cinco domínios.
- A barra lateral não cresce; a faixa da seção é que recebe as páginas.
- Dashboard Geral não tem backend próprio. Ele lê os contratos públicos, o que obriga cada domínio a publicar o que o painel precisa.

## Adendo (2026-11-03)

- O `docs/domains.md` foi reescrito com os cinco domínios, o mapa seção ↔ domínio ↔ route group e a árvore de decisão.
- Cada domínio tem uma pasta em `backend/src/modules/<domínio>/` com um `README.md` que lista os módulos previstos. Nenhum endpoint de negócio existe ainda.
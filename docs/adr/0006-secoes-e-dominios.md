# 0006. Seis seções na barra, cinco domínios no código

- Estado: aceita
- Data: 2026-11-03

## Contexto

A organização macro da barra lateral é decisão do usuário e não muda: Dashboard Geral, Atividades, Cadastro, Oportunidades, Operação e Gestão.

O HighSDK tem quatro domínios (`registration`, `opportunity`, `management`, `task`) e proíbe um quinto sem decisão registrada. Nenhum dos quatro comporta carteira, mercado, risco e backoffice.

## Decisão

| Seção da barra  | Domínio do código       | Módulos previstos                                                                                                                                                                           |
| --------------- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dashboard Geral | —                       | Sem domínio: o frontend compõe contratos públicos dos outros (route group `(dashboard)`)                                                                                                    |
| Atividades      | `task`                  | `tasks`, `queues`, `approvals`, `agenda`, `requests`                                                                                                                                        |
| Cadastro        | `registration`          | `instruments`, `issuers`, `people`, `fund-structures`, `market-references`, `sources`                                                                                                       |
| Oportunidades   | `opportunity`           | `pipelines`, `products`, `prospecting`, `investor-relations`                                                                                                                                |
| Operação        | **`investment`** (novo) | `positions`, `funds`, `assets`, `underlyings` (lastros), `portfolios`, `desks`, `trading`, `control`, `ingestion`, `reconciliation`, `ledger`, `events`, `prices`, `liabilities`, `closing` |
| Gestão          | `management`            | `access`, `audit`, `people-org`, `metrics-catalog` (só API; ver adendo de 2026-12-08)                                                                                                       |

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

## Adendo (2026-12-08)

- **Gestão ficou com três páginas:** Usuários e Acessos, Auditoria e Organização. Saíram Metodologias, Catálogo de Métricas, Relatórios e Configurações. Os módulos previstos de Gestão passam a ser `access`, `audit`, `people-org` e `metrics-catalog` (só API).
- **Metodologia mora onde se aplica:** a metodologia de crédito é a aba Metodologia de Operação › CCIs (capacidade `gerir_credito`).
- **Catálogo de métricas** segue no código (ADR 0008) e a API `GET /management/metrics` foi mantida; ele volta como explicação no ponto de uso, não como tela.
- **Relatórios** ficam para outro momento, e as Configurações foram retiradas.
- **Auditoria de verdade:** trilha só de acréscimo (`audit_events`) das escritas e dos acessos, sem guardar o conteúdo enviado, visível só com `ver_auditoria` (Administrador e Diretor de risco e compliance). Detalhes em `backend/src/modules/management/README.md`.
- **Acesso editável (2026-12-08):** o padrão de capacidades e de visibilidade de páginas continua no código; o Administrador ajusta por papel (editar e ver) e abre exceção por pessoa (editar), e o banco guarda só os ajustes. Esconder página vale só na tela. Administrador e Desenvolvimento não se editam. Detalhes em `backend/src/modules/management/README.md`.

## Adendo (2026-12-16): os nomes na barra lateral

- **Só o rótulo mudou:** a seção que se chamava **Operação** passa a se chamar **Gestão**, e a que se chamava **Gestão** passa a se chamar **Admin**. Os ids (`operacao`, `gestao`), as rotas (`/operacao`, `/gestao`), os route groups e os domínios do código (`investment`, `management`) ficam como estavam.
- **Gestão não é mais só a seção de usuários:** a palavra "Gestão" também nomeia a área de equipe (fila de tarefas), o papel Diretor de gestão e a Gestão Diária (hoje Nova Carteira). Ao ler "Gestão" num texto, o contexto diz qual é: a seção da barra, a área de equipe ou o papel.
- Os textos dos ADRs anteriores seguem com os nomes da época; os caminhos "Operação › …" e "Gestão › …" da documentação viva foram atualizados para "Gestão › …" e "Admin › …".

## Adendo (2026-12-16): escopo por gestora

- **Quem vê e age é decidido pela gestora.** A gestora é uma unidade `gestora` do organograma, e a pessoa é membro dela pela participação em aberto (a mesma que o Admin › Organização edita; nenhuma tabela nova). A tarefa de um fundo pertence à gestora do fundo (CNPJ da gestora vigente na ficha do fundo); a tarefa sem fundo não tem gestora e é só de quem a criou ou está com ela.
- **Sem vínculo, nada.** Quem não é membro de nenhuma gestora e não tem o acesso explícito a todas não enxerga tarefa de gestora alguma. O acesso a todas é o campo `scope_all` do usuário (Admin › Usuários e Acessos, seção Gestoras); Administrador e Desenvolvimento já veem todas, pelo papel. Os papéis de gestão que precisam ver tudo recebem o acesso a todas no cadastro, não no código.
- **A regra mora em um lugar:** `shared/domain/managerScope.ts` (função pura) e `shared/database/managerScope.ts` (lê as participações); o middleware `attachManagerScope` deixa o resultado em `req.managerScope`. Leitura fora do escopo omite o item; ação fora do escopo responde 403 com `FORA_DA_GESTORA`. A tarefa só é delegada a quem também é da gestora do fundo.
- **Primeira fase (Atividades):** Minhas tarefas, Filas por área (com o seletor de gestora e a contagem por gestora), Aprovações e Agenda. O resumo das filas aceita `?gestora=` e devolve as gestoras da pessoa com o que cada uma tem em aberto.
- **Segunda fase (pendente):** estender o mesmo escopo à leitura de dados, módulo a módulo (Fundos e Gestoras, carteiras e backoffice, ativos e monitoramento, oportunidades, cadastro e o Dashboard, que passa a somar só as gestoras permitidas). O cadastro compartilhado (instrumentos, emissores, índices) continua aberto a todos. Solicitações e alertas de Atividades também ficam para essa fase.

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
- **Segunda fase (feita no mesmo dia): o escopo chega aos dados.** Valem as mesmas regras, agora em Fundos e Gestoras, Gestão (carteiras, fechamento, risco, enquadramento, liquidez, ativos, imóveis, CCIs, esteira), Cadastro de fundos e gestoras, Oportunidades, Solicitações e o sino (pedidos de aprovação). O Dashboard não tem regra própria: ele compõe os contratos públicos, que já devolvem só o escopo da pessoa, então os números do painel passam a somar só as gestoras permitidas.
  - **Rota que recebe o id de um fundo** usa `guardFundScope({ params | query | body })` depois de `authenticate` (a guarda não serve em `router.param`, que roda antes dele) e responde 403 `FORA_DA_GESTORA`. Fundo inexistente passa e a rota dá o 404 dela.
  - **Rota cujo id é de um recurso do fundo** (boleta, movimentação, subclasse, carteira, rompimento, imóvel, CCI, oportunidade…) resolve o fundo dono no service e confere com `assertFundsInScope`.
  - **Lista e agregado** filtram pelas entradas (`fundIdsInScope`, `filterByFund`, `restrictFundIds`, `fundScopeWhere`): o que é de fora some sem erro e os totais (AUM, captação, total da casa no risco) somam só os fundos do escopo. Os motores de cálculo continuam puros: o escopo corta as entradas, nunca entra neles.
  - **Fundo sem gestora conhecida** só aparece para quem vê todas. Por isso quem não vê todas só cria fundo numa gestora de que faz parte, e não limpa a gestora de um fundo.
  - **Fica aberto** o cadastro mestre (instrumentos, emissores, índices, classificações, prestadores, pessoas, tipos de taxa, modelos de demonstração, cenários de stress, perfis de liquidez, metodologia de crédito, eventos e preços manuais de ativo, projetos de Real Estate Equity). Onde uma lista aberta mostra posição por fundo (cotas nas carteiras, "onde é usado" do instrumento, observações de preço), só essa parte é filtrada ou mascarada.
  - **Oportunidades:** a que aponta para um fundo segue a gestora do fundo; o que ainda é pré-fundo (prospects, produtos, relação com investidores) é visível a quem tem o papel. **Solicitações:** a que cita fundo segue a gestora do fundo; a sem fundo é de todos que gerem solicitações, porque a triagem precisa vê-la antes de existir tarefa.
  - **CCIs:** o resumo e o histórico das execuções do motor de crédito somam a casa inteira, então quem não vê todas recebe `resumo: null` e histórico vazio; só `all` roda a execução.
  - **Jobs, executores de aprovação e listeners** (sem requisição) seguem sem escopo.
  - **Arquivos de servicer e de pagamentos de CCI:** o lote não tem fundo, mas cada linha tem um veículo e o veículo tem (ou não) um fundo. Quem não vê todas só envia, prévia ou reprocessa um arquivo cujos efeitos caiam todos em fundos da sua gestora; conta também a CCI que o arquivo da servicer deixa de trazer (ela ganharia pendência de ausência), a linha sem cadastro pelo veículo da linha e o veículo novo, que nasce sem fundo e só passa para quem vê todas. O arquivo mensal costuma listar a carteira inteira, então na prática ele é de quem vê todas, salvo quando a casa só tem CCIs da gestora da pessoa. No pagamento, o veículo que o cadastro não conhece não é gravado e não barra. Recusa com 403 `FORA_DA_GESTORA`. O histórico de lotes, que guarda totais e achados da casa inteira, mostra a quem não vê todas só os lotes que ele mesmo enviou (e que, por passarem na conferência, só têm efeitos no escopo dele).
  - **Prévia de arquivo do administrador** (`POST /ingestion/preview`): lê só os bytes que a pessoa enviou; o `ja_recebido` (nome e id de um arquivo igual já recebido) só aparece para quem alcança algum fundo dele. O envio do XML é a Gestão Diária, já escopada.
  - **Fica sem escopo por decisão:** o rascunho de fundo (`GET /registration/funds/draft`) só existe enquanto a estruturação não tem fundo, então é pré-fundo; o preço manual vale para todos os fundos que têm o ativo, porque preço é dado de mercado.

# Domínio `management` — Gestão

> Quem usa o sistema e como ele está regulado?

Módulos previstos (ADR 0006). Cada um nasce pelo protocolo de migração (`docs/migracao/protocolo.md`) quando tiver equivalente no sistema anterior, em `src/modules/management/<módulo>/`, com `routes.ts` registrado em `src/api/app.ts`.

| Módulo            | O que guarda ou faz                                                            | Tela                                        |
| ----------------- | ------------------------------------------------------------------------------ | ------------------------------------------- |
| `auth`            | Login, sessão por cookie, recuperação de senha (HighSDK)                       | — (já existe)                               |
| `users`           | Usuários, áreas e escopo (HighSDK + escopo)                                    | Gestão › Usuários e acessos (já existe)     |
| `permissions`     | Papéis (HighSDK)                                                               | Gestão › Usuários e acessos (já existe)     |
| `access`          | Ajustes de acesso: capacidade por papel, página por papel e exceção por pessoa | Gestão › Usuários e acessos (já existe)     |
| `metrics-catalog` | Catálogo de métricas (ADR 0008)                                                | — (só API; vira explicação no ponto de uso) |
| `panels`          | Painéis salvos, montados com métricas do catálogo                              | Dashboard Geral › Painéis salvos            |
| `audit`           | Trilha de ações e acessos                                                      | Gestão › Auditoria (já existe)              |
| `people-org`      | Estrutura, áreas e mesas                                                       | Gestão › Organização (já existe)            |

## Permissão por capacidade

Cada rota de escrita pede uma capacidade em `shared/domain/capabilities.ts`, pelo middleware
`requireCapability`. Passa quem tiver qualquer um dos papéis da capacidade; quem não tiver
recebe 403 com `SEM_PERMISSAO`.

| Capacidade               | Papéis                                                                                                                 |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| `lancar_boleta`          | Administrador, Operações                                                                                               |
| `estornar_lancamento`    | Administrador, Operações                                                                                               |
| `calcular_cota`          | Administrador, Operações, Controller, Diretor de gestão, Diretor de risco e compliance, Analista de risco e compliance |
| `enviar_arquivo`         | Administrador, Operações                                                                                               |
| `sincronizar_pendencias` | Administrador, Operações                                                                                               |
| `editar_organizacao`     | Administrador, Diretor de gestão                                                                                       |
| `editar_classificacao`   | Administrador, Diretor de gestão                                                                                       |
| `esteira_solicitar`      | Administrador, Gestor de portfólio, Analista de investimentos, Diretor de gestão                                       |
| `esteira_analisar`       | Administrador, Analista de investimentos                                                                               |
| `esteira_pretrade`       | Administrador, Analista de risco e compliance, Diretor de risco e compliance                                           |
| `esteira_aprovar`        | Administrador, Gestor de portfólio, Diretor de gestão                                                                  |
| `esteira_ordem`          | Administrador, Trader                                                                                                  |
| `esteira_conferir`       | Administrador, Operações                                                                                               |
| `gerir_comite`           | Administrador, Diretor de gestão, Gestor de portfólio, Diretor de risco e compliance                                   |
| `definir_alcada`         | Administrador, Diretor de gestão, Diretor de risco e compliance                                                        |

- A matriz foi decidida pelo usuário em 05/11/2026; as capacidades da esteira e do comitê, em
  09/11/2026 (ADR 0012, fase 3), com a segregação de funções conferida no serviço da esteira.
- O frontend tem um espelho dela (`modules/management/auth/capabilities.ts`), só para esconder
  botões; quem decide é a API.
- A tela Gestão › Usuários e acessos gerencia pessoas, papéis e áreas e tem as abas de edição e de visualização por papel (módulo `access`, abaixo). Só o
  Administrador a usa, porque as rotas de usuários pedem esse papel.
- Ainda falta o escopo por fundo e mesa (`user_scopes`), que não tem rota.

## Organização (`people-org`, ADR 0012)

A tela Gestão › Organização (`/gestao/organizacao`) e a API `/management/organization`.

- **O organograma:** grupo, gestoras, áreas e mesas; nome e lugar editáveis, com histórico.
- **Mesa:** nome livre e uma especialidade (`shared/domain/organization.ts`), que traz as
  ferramentas da mesa.
- **Pessoas:** cada pessoa entra numa unidade com cargo e período, e pode estar em várias.
- **Fundos:** cada fundo se liga a uma ou mais mesas, como responsável ou participante, com
  parcela opcional (até 100% no total).
- **Cargos:** cadastro editável; o cargo fora de uso fica inativo.
- **Quem edita:** a capacidade `editar_organizacao` (Administrador e Diretor de gestão); ler é
  livre para quem está logado.
- **Mesas na Operação:** o seletor de mesa lê as mesas cadastradas
  (`GET /management/organization/desks`), e a faixa mostra as ferramentas pela especialidade.
- **Carga inicial:** `npm run org:seed`.

**Papéis (ADR 0012):** os papéis passaram a ser os dez de `shared/domain/roles.ts`; o
`npm run prisma:seed` renomeia os antigos (Gestão, Mesa, Risco e compliance, Backoffice).

**Fase 2 (feita):** a mesa de cada posição sai da classificação (Cadastro › Classificações): exceção da posição, regra da classe de ativo ou o valor herdado. Operação › Ativos já filtra e mostra a mesa por posição.

**Ainda não feito:**

- as páginas de trabalho de mesa criada depois da carga (hoje só as cinco primeiras abrem);
- as filas de Atividades seguindo o organograma (ainda é a lista fixa de
  `shared/domain/areas.ts`).

## Catálogo de métricas (`metrics-catalog`, ADR 0008)

Não há tela de catálogo (foi retirada em 08/12/2026): o catálogo vira explicação no módulo em que cada número aparece. A API é `GET /management/metrics`, só leitura.

- **Onde mora:** o catálogo é código versionado em `shared/domain/metrics.ts`.
- **O que cada métrica traz:** nome, definição, fórmula, unidade, fonte, dono, o motor que a
  calcula, o selo e as telas que a mostram.
- **Regra de entrada:** número novo entra no catálogo antes de entrar numa tela. As respostas
  da API citam as métricas que mostram.
- **Primeiras métricas:** nasceu com os números do Dashboard Geral (pacote
  `dashboard-geral`).
- **Ainda não:** a explicação de cada número no ponto de uso, e a edição com aprovação.

## Acesso editável (`access`)

A API é `/management/access`; a tela é Gestão › Usuários e acessos (abas Edição por papel e Visualização por papel, e as exceções no painel da pessoa).

- **O padrão mora no código** (`shared/domain/capabilities.ts`, espelhado no frontend). O banco guarda só o que o Administrador mudou: `access_role_capabilities` (papel × capacidade), `access_role_pages` (papel × página do `navegacao.json`) e `access_user_capabilities` (exceção por pessoa, com motivo). Linha ausente = vale o padrão; "restaurar" apaga a linha.
- **Quem decide a capacidade:** a exceção da pessoa, se houver; senão, qualquer um dos papéis dela, já com os ajustes (`hasCapability(roles, capacidade, userId)`). A política fica em memória (`setCapabilityPolicy`), carregada pelo middleware `refreshAccessPolicy` (relê a cada 10 s) e recarregada na hora a cada edição.
- **Travados:** Administrador e Desenvolvimento ignoram ajustes por papel (`PAPEL_TRAVADO`, 409).
- **Rotas:** `GET /me` (qualquer pessoa logada: o acesso dela no papel ativo); as demais só do Administrador: `GET /policy`, `PUT /roles/:papel/capabilities/:capacidade`, `PUT /roles/:papel/pages/:pagina_id`, `DELETE /roles/:papel`, `GET /users/:id`, `PUT` e `DELETE /users/:id/capabilities/:capacidade`.
- **Visualização é só da tela:** esconder uma página não bloqueia a leitura na API.
- **O frontend** lê `/me` uma vez por pedido (`modules/management/auth/server/requestAccess.ts`); se a API não responder, vale o padrão do código.

## Auditoria (`audit`)

A tela é Gestão › Auditoria (`/gestao/auditoria`) e a API é `/management/audit` (`options`, `events`, `export`), só leitura. Só quem tem a capacidade `ver_auditoria` (Administrador e Diretor de risco e compliance) abre.

- **O que guarda (tabela `audit_events`, só de acréscimo):** quando, quem (id e e-mail), tipo (`acao` ou `acesso`), o que (`METODO /caminho/:id`) e um resumo ("Registrou · Área"), a área e a entidade tocadas, o status HTTP, o resultado (`ok`, `recusada`, `erro`) e o IP.
- **Nunca guarda o conteúdo enviado** (corpo e consulta), para a trilha não virar uma segunda cópia de dado sensível.
- **Ações:** o middleware global `auditTrail` (em `app.ts`) registra toda escrita (POST, PUT, PATCH, DELETE) de pessoa autenticada ao terminar a resposta; a área e o identificador vêm da rota que atendeu.
- **Acessos:** entrada, entrada recusada, saída, pedido de código e redefinição de senha, registrados pelo controller de `auth`.
- **Não derruba a requisição:** `recordAuditEvent` (`shared/database/auditLog.ts`) engole e loga a falha de gravação.
- **Sem chave estrangeira para `users`:** a trilha sobrevive à pessoa e ao que foi apagado.
- **Limites conhecidos:** escritas sem autenticação (401) não entram, porque não há quem atribuir; a tentativa de entrar com e-mail errado entra com o e-mail digitado.
- **Filtros:** pessoa, tipo, resultado, área, período (dia de São Paulo) e busca livre; a exportação traz até 5.000 eventos e avisa quando trunca.

## Painéis salvos (`panels`; pacote dashboard-geral, fase C)

A tela é Dashboard Geral › Painéis salvos (`/inicio/paineis`, e cada painel em
`/inicio/paineis/:id`). A API é `/management/panels`.

- **O que é:** o painel é da pessoa, com uma lista ordenada de cartões.
- **Cartão:** uma métrica do catálogo (`utils/cards.ts`, `CARD_PARAMS`), com os parâmetros
  dela: a gestora, a comparação, a série, o período ou o indicador.
- **Números:** o painel não cria número. A tela lê cada cartão do módulo que o calcula.
- **Compartilhar** (decisão do usuário de 09/11/2026): o dono marca o painel como
  compartilhado. Quem tem o link e está logado vê, só para leitura, e pode duplicar para si.
- **Quem edita:** só o dono edita, compartilha e arquiva. Não há capacidade.
- **Arquivar:** o painel não se apaga, arquiva; o link deixa de abrir para os outros.

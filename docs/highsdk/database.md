# 🗄️ Banco de dados

> **Adaptado à plataforma de investimentos.** A seção 3 (soft delete) vale só para as tabelas de configuração herdadas do HighSDK (`User`, `Permission`, `Status`). **Tabela de negócio segue o ADR 0004:** colunas `validFrom`/`validTo` e `knownFrom`/`knownTo`, atualizar é fechar a linha vigente e abrir outra, e nada se apaga. As funções de leitura e escrita ficam em `backend/src/shared/database/bitemporal`. O livro de transações é só de acréscimo (ADR 0003). Toda mudança de schema atualiza este arquivo e, se estrutural, o ADR correspondente.

O `prisma/schema.prisma` é a **fonte estrutural da verdade**. Nada muda no banco por fora dele.

---

## 1. Regras inegociáveis

1. Toda mudança estrutural (tabela, coluna, enum, índice, relação) passa por
   `schema.prisma` + migration versionada em `prisma/migrations/`.
2. Nunca executar SQL manual no banco para alterar estrutura ou dados.
3. **Nunca** modificar, renomear ou remover uma migration já criada. Ajuste é migration nova.
4. **Perguntar ao usuário antes** de rodar qualquer comando que aplique migration
   (`prisma migrate dev`, `migrate deploy`, `db push`, `db execute`).
5. Bancos mantidos por outros sistemas são **somente leitura**: nada de migrations, nada
   de escrita. Introspecção (`prisma db pull`) em uma pasta separada, com client isolado.

---

## 2. `onDelete` explícito em toda relação

O default do Prisma é invisível na leitura, e o comportamento de exclusão do pai é uma
**decisão de modelagem** — não um acidente. Declare sempre.

| Situação                                                              | Use        | Exemplo                          |
| --------------------------------------------------------------------- | ---------- | -------------------------------- |
| **Posse** — o filho não existe sem o pai; é parte do agregado         | `Cascade`  | `ContactPhone`, `ContactAddress` |
| **Referência opcional** — o filho existe sem o pai; a coluna é `null` | `SetNull`  | `Task.opportunityId`             |
| **Referência obrigatória** — catálogo que não pode sumir              | `Restrict` | `Opportunity.pipelineStageId`    |

Na dúvida entre posse e referência, pergunte: _"apagar o pai deveria apagar este dado?"_.
Se a resposta for "não, é histórico/referência/catálogo", **não é posse**.

`onUpdate` fica no default (`Cascade`) — ids do sistema são imutáveis.

> ⚠️ Cuidado com cascata + storage externo: apagar a linha do banco **não** apaga o arquivo
> no blob storage. Ele fica órfão. Trate isso explicitamente no service.

---

## 3. Soft delete

- Toda entidade exposta pela API tem `deletedAt DateTime?`.
- `DELETE` na API preenche `deletedAt`. **Nunca** apaga a linha.
- Toda leitura e listagem filtra `deletedAt: null`.
- Índice em `deletedAt` (ou índice composto que o inclua) para as listagens não degradarem.

**Soft delete e unicidade não se misturam bem.** Decida por campo e documente:

| Estratégia                      | Efeito                                                                |
| ------------------------------- | --------------------------------------------------------------------- |
| Ignorar `deletedAt` na checagem | O valor continua ocupado após a remoção (recomendado para CPF/e-mail) |
| Filtrar `deletedAt: null`       | Remover libera o valor para reuso (típico de catálogos por nome)      |

O HighSDK adota: **documento e e-mail continuam ocupados** após o soft delete; **nomes de
catálogo são liberados**.

---

## 4. Unicidade garantida pela aplicação

Quando a unicidade fica só no service (sem índice único no banco), o custo é conhecido —
assuma-o conscientemente e documente:

- Duas requisições simultâneas com o mesmo valor podem passar as duas pela checagem.
- Duplicatas anteriores à regra continuam no banco e só aparecem quando alguém edita.

Se isso for inaceitável, a correção é **índice único no banco** — e aí é preciso converter
o erro `P2002` do Prisma no mesmo `409` que o service já devolve, para o contrato não mudar.

Padrão do helper de unicidade (o registro nunca conflita consigo mesmo):

```ts
const ensureDocumentAvailable = async (
  document: string,
  currentId?: string,
) => {
  const existing = await contactRepository.findByDocument(document);

  if (existing && existing.id !== currentId) {
    throw documentAlreadyRegisteredError();
  }
};
```

---

## 5. Atomicidade

Todo fluxo que escreve em **mais de uma tabela** é atômico:

```ts
const moveStage = (input: MoveStageInput) =>
  prisma.$transaction(async (tx) => {
    const opportunity = await tx.opportunity.update({
      where: { id: input.opportunityId },
      data: { pipelineStageId: input.toStageId },
    });

    await tx.opportunityStageHistory.create({
      data: {
        opportunityId: opportunity.id,
        fromStageId: input.fromStageId,
        toStageId: input.toStageId,
        changedById: input.changedById,
      },
    });

    return opportunity;
  });
```

- O **repository** expõe a operação de negócio inteira (`moveStage`), não primitivas soltas.
- O **service** nunca encadeia duas chamadas de repository que escrevem — isso impede rollback.
- _Nested writes_ (`create: { … }` aninhado) já são atômicos e dispensam `$transaction`.

---

## 6. Índices

Crie índice para:

- toda FK (o Prisma não cria automaticamente em todos os bancos);
- toda coluna usada em `where` de listagem (`deletedAt`, `status`, `assigneeId`, `dueAt`);
- toda coluna usada em `orderBy` de listagem paginada;
- combinações frequentes, como índice composto `(assigneeId, status, dueAt)`.

Índice é barato de criar e caro de descobrir que faltava — em produção, às 3h da manhã.

---

## 7. Convenções de nomenclatura

| Elemento    | Convenção                             | Exemplo                       |
| ----------- | ------------------------------------- | ----------------------------- |
| Model       | `PascalCase` singular                 | `Contact`, `OpportunityStage` |
| Campo       | `camelCase`                           | `documentNumber`, `dueAt`     |
| Enum        | `PascalCase` / valores `UPPER`        | `TaskStatus.PENDING`          |
| Relação N:N | Model explícito com `@@id([a,b])`     | `UserPermission`              |
| Timestamps  | `createdAt`, `updatedAt`, `deletedAt` | sempre estes nomes            |

Todo model exposto pela API tem os três timestamps. Sem exceção.

---

## 8. Seed

`prisma/seed.ts` popula apenas **dados de referência obrigatórios** — aquilo sem o que o
sistema não sobe:

- status e enums materializados em tabela;
- catálogos mínimos (tipos de contato, origens);
- o funil padrão com suas etapas;
- o usuário administrador inicial.

O seed é **idempotente** (`upsert`): rodar duas vezes não duplica nada. Dados de demonstração
ficam em um script separado — nunca no seed.

---

## 9. Documentação do schema

Toda alteração estrutural atualiza, na **mesma entrega**, a referência humana do banco
(tabelas, colunas, tipos, nulos, defaults, enums e o que cada coluna armazena). Entregar
mudança de schema sem atualizar a documentação é o equivalente, no banco, a mudar uma rota
sem atualizar o Swagger.

## 10. Tabelas atuais da plataforma

Espelho do `backend/prisma/schema.prisma`. As migrations ficam em `backend/prisma/migrations/`:

| Migration                                        | O que cria                                                                                               |
| ------------------------------------------------ | -------------------------------------------------------------------------------------------------------- |
| `20261104100154_init_access`                     | As tabelas de acesso (usuários, permissões, áreas, escopo)                                               |
| `20261104100155_registration_instruments`        | O cadastro de instrumentos                                                                               |
| `20261104103058_registration_funds_issuers`      | O cadastro de fundos, classes e emissores                                                                |
| `20261104173852_investment_ingestion`            | A ingestão: arquivo bruto, execuções e a carteira do administrador (ABOR)                                |
| `20261104184342_task_queues`                     | As filas por área (itens e eventos) e o vínculo pessoa × área com período                                |
| `20261104191609_ingestion_source_reconstruction` | A fonte e a reconstrução nas carteiras de fonte (`source`, `reconstruction`, `legacy_id`, `legacy_meta`) |
| `20261105124217_investment_ledger`               | O livro de transações: lançamentos, pernas e o corte de cada classe                                      |
| `20261105131820_investment_ledger_valuations`    | A cota gerencial: cada cálculo do livro avaliado, com preços, versões e a comparação com a cota oficial  |
| `20261105142621_management_organization`         | A organização (ADR 0012): unidades com versões, cargos, pessoas nas unidades e fundos nas mesas          |

Aplicar migration (`npm run prisma:migrate:deploy`) pede autorização a cada vez. No banco local de desenvolvimento estão aplicadas as dez.

A carga inicial da organização é `npm run org:seed`: o grupo, as duas gestoras, as cinco áreas e os cargos (a mesa saiu do sistema em 09/12/2026 e a carga não cria mais unidades `mesa`). Os papéis novos (e a troca de nome dos antigos) entram pelo `npm run prisma:seed`.

### Acesso (configuração herdada)

| Tabela              | O que guarda                                                                                                                                                        | Observação                                         |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| `Status`            | Situação do usuário (`ACTIVE`, `INACTIVE`, `BLOCKED`)                                                                                                               | Configuração herdada; soft delete                  |
| `User`              | Usuário: nome, e-mail, senha (hash), situação, telefone, último login, `scope_all`                                                                                  | `scope_all` = vê todos os fundos e mesas           |
| `Permission`        | Papéis (Administrador, Gestão, Mesa, Risco e compliance, Backoffice)                                                                                                | Configuração herdada; soft delete                  |
| `UserPermission`    | Papel atribuído ao usuário                                                                                                                                          | Posse do usuário (`Cascade`)                       |
| `user_areas`        | Área de trabalho do usuário (`area_slug` do catálogo em `shared/domain/areas.ts`), com período: entrou (`assigned_at`, `assigned_by`) e saiu (`left_at`, `left_by`) | Posse do usuário. Sair fecha o período, não apaga  |
| `user_scopes`       | Escopo do usuário: `kind` (`DESK` ou `FUND`) e `scope_ref` (slug da mesa ou id do fundo)                                                                            | Sem FK para fundo até o cadastro de fundos existir |
| `PasswordResetCode` | Código de redefinição de senha (hash) com validade                                                                                                                  | Posse do usuário                                   |

### Cadastro de instrumentos (`registration/instruments`, ADR 0004 e 0005)

Categoria, molde, tipo de identificador e fonte são texto validado com Zod; os catálogos ficam em `src/modules/registration/instruments/types/instrument.types.ts`.

| Tabela                       | O que guarda                                                                                                                            | Observação                                                                                                 |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `instruments`                | A identidade: UUID, `legacy_id` (id no sistema anterior), quem criou e quando                                                           | Imutável; nunca se apaga                                                                                   |
| `instrument_versions`        | Nome, categoria, molde, CNPJ do emissor, observações e `field_sources` (fonte, autor e data de cada campo)                              | Bitemporal: `valid_from`/`valid_to` e `known_from`/`known_to`. Posse do instrumento (`Cascade`)            |
| `instrument_identifiers`     | Correspondência: `kind` (isin, cetip, ticker, matricula, selic_vencimento, rotulo_fonte), `value`, `source`, primeira e última aparição | Bitemporal. O `rotulo_fonte` só vale para a fonte que o trouxe. Identificador de preenchimento nunca entra |
| `instrument_union_proposals` | Proposta de união: motivo, destino sugerido, situação (`PENDING`, `APPROVED`, `REJECTED`), quem decidiu e quando                        | Destino opcional (`SetNull`)                                                                               |
| `instrument_union_members`   | Instrumentos da proposta, como `MEMBER` (entra na união) ou `CANDIDATE` (destino possível)                                              | Posse da proposta (`Cascade`); referência obrigatória ao instrumento (`Restrict`)                          |

### Cadastro de fundos, classes e emissores (`registration/fund-structures` e `registration/issuers`)

O fundo e o emissor se identificam pelo CNPJ (único); a classe, pelo ISIN da classe com vigência. Tudo o que muda é bitemporal, como nos instrumentos.

| Tabela                   | O que guarda                                                                                                                                                                       | Observação                                                                            |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `funds`                  | A identidade: UUID e CNPJ                                                                                                                                                          | Imutável                                                                              |
| `fund_versions`          | Nome, código do tipo ANBIMA, gestora (CNPJ e nome), administrador, custodiante, listagem, ticker, condomínio, taxas de gestão, administração e custódia (% a.a.) e `field_sources` | Bitemporal. Posse do fundo (`Cascade`)                                                |
| `fund_identifiers`       | O nome do fundo em cada fonte, com o período (histórico de nome)                                                                                                                   | Bitemporal                                                                            |
| `fund_classes`           | A identidade da classe, dentro do fundo, com a chave do sistema anterior (`legacy_key`)                                                                                            | Única por fundo e chave. Posse do fundo                                               |
| `fund_class_versions`    | Nome, tipo (`unica`, `senior`, `mezanino`, `subordinada`) e de onde veio o tipo (`decisao`, `classe_unica`, `nome`)                                                                | Bitemporal; a classe encerrada tem `valid_to`                                         |
| `fund_class_identifiers` | ISIN, chave provisória da memória (`MEMORIA-…`) e o nome em cada fonte                                                                                                             | Bitemporal                                                                            |
| `issuers`                | A identidade do emissor: UUID e CNPJ                                                                                                                                               | Imutável. O instrumento aponta para ele pelo CNPJ (`instrument_versions.issuer_cnpj`) |
| `issuer_versions`        | Nome (nulo até vir da Receita ou da CVM), origem do nome e o fundo da casa quando o emissor é ele                                                                                  | Bitemporal. Fundo da casa é referência opcional (`SetNull`)                           |

### Ingestão (`investment/ingestion`, ADR 0003, 0004 e 0007)

O arquivo bruto e a execução só se acrescentam. A carteira do administrador é o ABOR: fonte de conferência, não posição oficial, e bitemporal por classe e dia.

| Tabela                      | O que guarda                                                                                                                                                                                                                                                                                                                                                                                                                                       | Observação                                                                                                                                                                       |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ingestion_files`           | O arquivo bruto: fonte, SHA-256, tamanho, nome original, tipo, chave no armazenamento de objetos, quem enviou e quando                                                                                                                                                                                                                                                                                                                             | Imutável. O hash é único: reenviar os mesmos bytes não cria registro                                                                                                             |
| `ingestion_runs`            | Uma leitura do bruto: leiaute, versão do leitor, situação (`RUNNING`, `DONE`, `REFUSED`, `FAILED`), gerador, achados do arquivo, motivo (`envio` ou `reprocessamento`)                                                                                                                                                                                                                                                                             | Só se acrescenta. Referência obrigatória ao arquivo (`Restrict`)                                                                                                                 |
| `admin_positions`           | A carteira de uma fonte (`source`: `xml_anbima` ou `memoria_de_calculo`), marcada como `reconstruction` quando veio do sistema anterior (com `legacy_id` e `legacy_meta`): CNPJ, ISIN do header, data, fundo e classe casados (ou o motivo da pendência), situação (`publicada` ou `pendente`), prestadores, cota, quantidade, PL, ativos, a receber, a pagar, cotas em trânsito, o header em texto, despesas, conferências, se concilia e achados | Bitemporal: `valid_from` é a data da posição; o conhecimento fecha quando chega outra versão do mesmo dia e da mesma fonte. Fundo e classe são referências opcionais (`SetNull`) |
| `admin_position_lines`      | As linhas, na ordem do arquivo: bloco, código, ISIN, descrição, emissor, indexador, vencimento, quantidade, PU, valor com sinal, face, operação, PDD, risco, exposição (`propria` ou `participacao_intra_fundo`), instrumento casado e os campos em texto                                                                                                                                                                                          | Posse da carteira (`Cascade`). Nada é somado nem descartado                                                                                                                      |
| `admin_position_provisions` | As provisões: código, sentido (C ou D), data e valor                                                                                                                                                                                                                                                                                                                                                                                               | Posse da carteira (`Cascade`)                                                                                                                                                    |

### Filas por área (`task/queues`, pacote filas-de-atividades)

O item guarda o estado de agora; a história é o evento, que só se acrescenta (como o livro, ADR 0003). Item não se apaga: cancela-se com motivo.

| Tabela              | O que guarda                                                                                                                                                                                                                                                                                                                                                           | Observação                                                                                                                                                             |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `queue_items`       | Origem (`pessoa`, `esteira`, `ingestao`, `cadastro`, `reconciliacao`, `agenda`, `solicitacao`), tipo, título, área, responsável, situação (`OPEN`, `IN_PROGRESS`, `WAITING`, `RESOLVED`, `CANCELED`), prioridade, prazo em dia útil, quando entrou na fila e quando foi puxado, assunto (tipo, id, rótulo), fundo, detalhes, referência à origem, chave de duplicidade | `open_dedupe_key` é única e só preenchida enquanto o item está aberto: o mesmo problema não abre dois itens. Responsável e fundo são referências opcionais (`SetNull`) |
| `queue_item_events` | Uma mudança: tipo, de, para, comentário, quem (nulo = a regra) e quando                                                                                                                                                                                                                                                                                                | Só se acrescenta. Posse do item (`Cascade`)                                                                                                                            |
| `queue_item_reminders`| A regra de lembrete da tarefa: tipo (`antes_do_prazo` ou `data_fixa`), dias úteis antes do prazo ou o dia fixo, nota, quem criou e o cancelamento (quem e quando)                                                                                                                                                                                                      | Só se acrescenta: cancela-se com autor e data, nada se apaga (16/12/2026)                                                                                              |
| `queue_item_reminder_states`| O que cada pessoa fez com o aviso: lido, dispensado ou adiado até um dia; uma linha por regra e por pessoa                                                                                                                                                                                                                                                             | Estado de tela por pessoa; o responsável novo não herda o do anterior (16/12/2026)                                                                                     |

### Livro de transações (`investment/ledger`, ADR 0003 e adendo)

O livro só recebe acréscimos: corrigir é estornar (um lançamento que anula outro) e lançar de novo. O conhecimento é `recorded_at`; o estorno registra quando o original deixou de valer.

| Tabela              | O que guarda                                                                                                                                                                                                                                                                                                                                                     | Observação                                                                                                                       |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `ledger_entries`    | O lançamento: fundo, classe, tipo (`saldo_inicial`, `compra`, `venda`, `aplicacao`, `resgate`, `provisao`, `liquidacao`, `evento`, `ajuste`, `estorno`), data da operação e de liquidação, descrição, o lançamento que o estorno anula, origem, se é reconstrução, documento de origem, quando e por quem foi registrado                                         | `reverses_id` é único: um lançamento é anulado uma vez só. Fundo e classe são referências obrigatórias (`Restrict`)              |
| `ledger_legs`       | As pernas: conta (`ativo`, `caixa`, `a_receber`, `a_pagar`, `cotas`), instrumento, quantidade e valor com sinal, nota                                                                                                                                                                                                                                            | Posse do lançamento (`Cascade`); instrumento é referência obrigatória quando existe (`Restrict`)                                 |
| `ledger_cutoffs`    | O dia de corte de cada classe: a carteira de fonte de onde saiu o saldo inicial, o lançamento de abertura, o motivo e quem decidiu                                                                                                                                                                                                                               | Um corte por classe (`class_id` único)                                                                                           |
| `ledger_valuations` | Um cálculo da cota gerencial (ADR 0008): dia, "como sabíamos em", gatilho, versões do motor de posição e de preço, a política usada, cada ativo com preço, fonte, data e se é antigo, ativos, caixa, a receber, a pagar, PL, cotas, cota, o selo (`oficial`, `quebra`, `estimado`, `gerencial`, `incompleta`), a cota oficial e a diferença em pb, quem e quando | Só se acrescenta: recalcular grava outro, e vale o mais recente do dia. Fundo e classe são referências obrigatórias (`Restrict`) |

### Organização (`management/people-org`, ADR 0012)

O nome e o lugar de cada unidade são bitemporais: renomear ou mover fecha o conhecimento da versão anterior, guarda a vigência até hoje e abre a nova. As ligações de pessoas e de fundos têm período: sair fecha o período, não apaga.

| Tabela                  | O que guarda                                                                                         | Observação                                                                                                |
| ----------------------- | ---------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `org_units`             | A identidade da unidade: tipo (`grupo`, `gestora`, `area`) e slug único, estável                     | O slug é único e não muda com o nome                                                                      |
| `org_unit_versions`     | Nome, unidade-mãe, CNPJ (gestora), tipo de área, descrição (especialidade e gestora ligada: sem uso) | Bitemporal. Mãe é referência obrigatória quando existe (`Restrict`); gestora ligada, opcional (`SetNull`) |
| `job_titles`            | Os cargos: nome, descrição, área típica, ordem e se está ativo                                       | Cargo fora de uso fica inativo; não se apaga                                                              |
| `org_memberships`       | Pessoa × unidade × cargo, com início e fim                                                           | Uma pessoa pode estar em várias unidades. Posse do usuário (`Cascade`); unidade e cargo, `Restrict`       |
| `desk_fund_assignments` | Mesa × fundo (ou uma classe dele), papel (`responsavel`, `participante`), parcela em %, início e fim | Um fundo pode ter várias mesas; as parcelas somam até 100%                                                |

### Classificação de investimento (`registration/classifications`, ADR 0012, fase 2)

"Classe de ativo" e "subclasse de ativo" são sempre por extenso: "subclasse" sozinha é a subclasse do fundo. O nome e o lugar de cada valor são bitemporais; as ligações têm período e se fecham, não se apagam.

| Tabela                       | O que guarda                                                                                                          | Observação                                                          |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| `taxonomy_nodes`             | A identidade de um valor: eixo (`classe_de_ativo`, `estrategia`, `listagem`, `indexador`, `setor`, `regiao`) e código | O código é único e não muda com o nome                              |
| `taxonomy_node_versions`     | Nome, valor-pai (só a subclasse, dentro de uma classe de ativo), descrição e ordem                                    | Bitemporal. Dois níveis só na classe de ativo                       |
| `taxonomy_category_defaults` | A classe de ativo padrão de cada categoria de instrumento, com período                                                | Uma aberta por categoria                                            |
| `instrument_classifications` | A classificação de um ativo num eixo; na classe de ativo, é a exceção ao padrão                                       | Uma aberta por ativo e eixo                                         |
| `fund_classifications`       | O mandato do fundo (ou de uma classe dele) num eixo, ao lado do tipo ANBIMA                                           | Uma aberta por fundo, classe e eixo                                 |
| `desk_asset_class_rules`     | A mesa padrão de uma classe de ativo ou subclasse                                                                     | Vale a do valor mais específico                                     |
| `desk_position_overrides`    | A mesa de um ativo dentro de um fundo, quando foge da regra                                                           | Vence a regra; o mesmo ativo pode ser de mesas diferentes por fundo |

**A mesa saiu do sistema em 09/12/2026.** As tabelas `desk_fund_assignments`, `desk_asset_class_rules` e `desk_position_overrides`, as unidades `mesa` de `org_units`, o escopo `DESK` de `user_scopes`, os `desk_slugs` das atividades e das ocorrências da agenda, o `desk` do prospecto e o `desk` de `instrument_versions` (agora opcional, migration `20261209150000_instrument_desk_optional`) seguem no banco sem uso: corrigir não apaga, e o código não lê nem grava mais esses dados. A classe de ativo de cada posição é calculada em `shared/domain/assetClassResolution.ts`: a exceção do ativo e, na falta dela, o padrão da categoria.

### Esteira de operações e comitê (`investment/trading`, ADR 0012, fase 3)

A trilha da operação só recebe acréscimos; a ata fechada não muda (a correção é uma versão nova); a boleta do livro liga a operação ao negócio (pacote `esteira-e-comite`).

| Tabela                     | O que guarda                                                                                                                                                                                                                                                                   | Observação                                                                 |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------- |
| `trade_operations`         | A operação: fundo, classe, ativo (opcional), sentido, segmento, marca de crédito privado, valor, tese; a data-base, o PL e o peso no PL congelados na solicitação (a alçada saiu em 15/12/2026; as colunas antigas ficam como história); o item da ata que a aprovou; o status | O status resume a trilha e muda junto com o evento, na mesma transação     |
| `trade_operation_events`   | Um registro por etapa (refazer acrescenta) e o cancelamento, com resultado, parecer, autor e o status depois. Aprovação: data e item da ata; pré-trade: impacto congelado e versão do motor; ordem: data, quantidade, preço e contraparte                                      | Nunca se altera nem se apaga                                               |
| `trade_operation_bookings` | A boleta do livro (`ledger_entries`) que executou a operação, ligada na conferência                                                                                                                                                                                            | Uma boleta explica uma operação só (`ledger_entry_id` único, `Restrict`)   |
| `boleta_revisions`         | A correção de uma boleta registrada: o antes e o depois dos campos mudados, o motivo, o autor e a hora                                                                                                                                                                         | Só acréscimo (15/12/2026)                                                  |
| `manager_opinions`         | O Parecer do gestor: fundo, título, pedido, texto livre (JSON), situação (`solicitado`, `assinado`, `cancelado`), a boleta ou a operação de origem (opcionais), quem pediu, quem assinou e o cancelamento com motivo                                                           | O rascunho se edita; assinado, não muda (15/12/2026)                       |
| `position_cost_anchors`    | O preço médio que o analista informa para um ativo da classe: data-base (a posição ao fim do dia), quantidade, preço médio, motivo, autor e a anulação com motivo. É o ponto de partida do custo médio histórico (ADR 0008, adendo de 15/12/2026)                              | Só acréscimo: corrigir é anular e lançar outro (15/12/2026)                |
| `trade_approval_limits`    | **Legada** (15/12/2026): a alçada de um fundo (% do PL) a partir de uma data, com o motivo; não é mais lida nem gravada                                                                                                                                                        | Só acréscimo; vale a mais recente até o dia. Sem linha, 5%                 |
| `committee_minutes`        | A ata: fundo, reunião, pauta, situação (`rascunho`, `fechada`, `substituida`), decisão, ESG, impacto congelado, versão e a ata que ela corrige; a marca do sistema anterior                                                                                                    | O rascunho se edita; fechada, não muda                                     |
| `committee_items`          | As operações que a ata aprova: sentido, ativo (opcional), descrição e valor máximo                                                                                                                                                                                             | Cada item aprova uma operação (`trade_operations.committee_item_id` único) |
| `committee_votes`          | Participante (usuário), papel em que vota e voto                                                                                                                                                                                                                               | Uma linha por pessoa e ata; o quórum é conferido ao fechar                 |
| `pretrade_scenarios`       | Um cenário do Simulador: fundo, classe, nome, nota, operações e fluxos hipotéticos (JSON, no formato do corpo da simulação), quem criou e alterou                                                                                                                              | Guarda a entrada, não o resultado. Edita-se; não se apaga, arquiva-se      |

A atividade de cada etapa vai para `queue_items` com origem `esteira`, gravada pela mesma transação do evento (`shared/database/workQueue.ts`).

### Índices, curvas e Focus (`registration/market-references`; pacote dashboard-geral, fase B)

Tudo só recebe acréscimos. Um ponto que a fonte revisa não é sobrescrito: a coleta registra a revisão como aviso.

| Tabela               | O que guarda                                                                                                                           | Observação                                                         |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `market_series`      | O catálogo das séries: código, nome, tipo (`taxa_diaria`, `inflacao_mensal`, `indice_nivel`), fonte, código no SGS, unidade, categoria | Criada a partir de `utils/catalog.ts` na primeira coleta           |
| `market_quotes`      | O ponto de cada série num dia, como chegou na primeira coleta                                                                          | Único por série e data; a inflação vem carimbada no dia 1º do mês  |
| `focus_expectations` | A mediana anual do Focus (com média, desvio, mínimo, máximo e respondentes) por indicador, ano e data da pesquisa                      | O histórico é o que vale; guardado desde 2025                      |
| `yield_curves`       | A ETTJ da ANBIMA de um dia, com os parâmetros Svensson                                                                                 | A ANBIMA guarda poucos dias: o histórico começa na primeira coleta |
| `yield_curve_points` | Os vértices em dias úteis: prefixada, real e inflação implícita                                                                        | Posse da curva (`Cascade`)                                         |
| `market_collections` | Cada coleta: gatilho (`manual` ou `script`), quem pediu, início, fim e o resultado de cada série                                       | A execução é gravada (ADR 0008)                                    |

### Painéis salvos (`management/panels`; pacote dashboard-geral, fase C)

| Tabela                  | O que guarda                                                                                                      | Observação                                                        |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| `dashboard_panels`      | Nome, descrição, dono, visibilidade (`privado` ou `compartilhado`), de qual painel é cópia e quando foi arquivado | Não se apaga: arquiva. Dono é referência obrigatória (`Restrict`) |
| `dashboard_panel_cards` | Cada cartão: a métrica do catálogo, os parâmetros (JSON validado por tipo) e a ordem                              | Configuração do painel: salvar substitui a lista (`Cascade`)      |

### Atividades: agenda, aprovações, solicitações e recorrência (`task/*`; pacote atividades)

Nada aqui se apaga: a série se encerra, a ocorrência se cumpre ou se cancela, o documento se retira e o pedido se decide, sempre com quem e quando.

| Tabela                   | O que guarda                                                                                                                                               | Observação                                                                                      |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `obligation_series`      | A obrigação do fundo: título, categoria, área dona, regra de repetição (JSON), primeira data, fim, antecedência em dias úteis, modelo e registro de origem | Fundo é referência obrigatória (`Restrict`); classe é opcional (`SetNull`). Encerrar não apaga  |
| `obligation_occurrences` | Um vencimento: data, situação (`pendente`, `cumprida`, `cancelada`), quem fechou e o item aberto na fila                                                   | Única por série e data: a regra pode rodar de novo sem duplicar. Posse da série (`Cascade`)     |
| `fund_documents`         | Documento ou comunicado do fundo: tipo, título, data, vigência (só contrato), protocolo, a ocorrência de que é evidência e o arquivo (nome, SHA-256)       | O arquivo fica no armazenamento de bruto, pela chave do hash (ADR 0007). Retira-se com motivo   |
| `approval_requests`      | Pedido de aprovação: tipo, assunto, o que o executor precisa, antes e depois, motivo, quem pediu, quem decidiu e o resultado                               | `open_key` é única e só preenchida enquanto o pedido está pendente: um pedido aberto por objeto |
| `service_requests`       | Solicitação: quem pediu, canal, fundo, recebimento, prazo, situação, área da triagem, a tarefa gerada e a resposta                                         | Fundo é referência opcional (`SetNull`)                                                         |
| `task_recurrences`       | A recorrência de uma tarefa de pessoa: o que a próxima ocorrência herda, a regra, a primeira data e o fim                                                  | `queue_items.recurrence_id` aponta para cá (`SetNull`). Encerrar não apaga                      |

A atividade da obrigação e a tarefa da solicitação vão para `queue_items` (origens `agenda` e `solicitacao`), gravadas na mesma transação da mudança (`shared/database/workQueue.ts`).

### União de cadastros (`registration/instruments`, ADR 0005, adendo de 10/11/2026)

| Tabela              | O que guarda                                                                                                                                                                   | Observação                                                                                                       |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| `instrument_merges` | Uma união executada: o cadastro que saiu, o que ficou, a proposta de origem, motivo, quem pediu e quem aprovou, o que foi movido (JSON) e, se desfeita, quando, quem e por quê | Origem e destino são referências obrigatórias (`Restrict`). Não se apaga: desfaz-se, e a linha guarda o desfazer |

### Grupos econômicos (`registration/issuers`, ADR 0005, fase B)

| Tabela                    | O que guarda                                              | Observação                                                                        |
| ------------------------- | --------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `economic_groups`         | A identidade do grupo econômico                           | O nome é da versão                                                                |
| `economic_group_versions` | Nome e observações do grupo em cada vigência (bitemporal) | Posse do grupo (`Cascade`). Encerrar o grupo é terminar a vigência; nada se apaga |

`issuer_versions` ganhou o grupo (`group_id`, `Restrict`), o setor (`sector_node_id`, um nó do eixo `setor` de `taxonomy_nodes`, `Restrict`) e o rating público (`public_rating`, `rating_agency`, `rating_date`).

### Ficha do fundo e da classe (`registration/fund-structures`, ADR 0005, fase C)

`fund_versions` ganhou os demais prestadores (`auditor_*`, `registrar_*`, `distributor_*`, CNPJ e nome) e os prazos (`application_quota_days`, `application_settlement_days`, `redemption_quota_days`, `redemption_settlement_days` e `terms_day_count`, `uteis` ou `corridos`). `fund_class_versions` ganhou as taxas da classe (`management_fee`, `administration_fee`, `custody_fee`), nulas quando valem as do fundo.

### Réguas de mercado: correções e feriados (`registration/market-references`, ADR 0005, adendo de 11/11/2026)

| Tabela                     | O que guarda                                                                                                     | Observação                                                                                           |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `market_quote_corrections` | A correção aprovada de um ponto: série, data, o valor que valia, o valor novo, motivo, quem pediu e quem aprovou | Só recebe acréscimos. `market_quotes` não é reescrita: vale a correção mais recente da data          |
| `calendar_holidays`        | Feriado lançado à mão numa praça (`nacional`, `b3`, `sao_paulo`): data, nome, quem lançou e, se retirado, quando | O da praça `nacional` é carregado no calendário de dias úteis na subida do servidor e a cada escrita |

`market_series` ganhou `created_by` (nulo é a série do catálogo do código), `ended_at` e `ended_by` (a série criada à mão se encerra).

### Pessoas (`registration/people`, ADR 0005, adendo de 11/11/2026)

| Tabela             | O que guarda                                                                                                                       | Observação                                                                                       |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `people`           | A identidade: tipo (`pf` ou `pj`) e o documento (CPF ou CNPJ, só dígitos)                                                          | Documento único quando existe; nulo é a pendência "sem documento". Imutável depois de preenchido |
| `person_versions`  | Nome, nome fantasia ou social, e-mail, telefone, observações e o KYC (situação, data, validade, risco, PEP), com a fonte por campo | Bitemporal (ADR 0004). Posse da pessoa (`Cascade`)                                               |
| `person_roles`     | Um papel com vigência: `cotista`, `devedor`, `contraparte`, `prestador` ou `contato`; detalhe, fundo e, no contato, de quem        | Pessoa, fundo e pessoa relacionada são referências (`Restrict`). Encerra-se; não se apaga        |
| `person_documents` | Documento da pessoa: tipo, título, data, validade e o arquivo (nome, SHA-256, tamanho, tipo)                                       | O arquivo fica no armazenamento de bruto, pela chave do hash (ADR 0007). Retira-se com motivo    |

### Reconciliação (`investment/reconciliation`; pacote reconciliacao)

| Tabela                        | O que guarda                                                                                                                                             | Observação                                                                                      |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `reconciliation_runs`         | Uma execução por classe e dia: a carteira do administrador e a avaliação do livro comparadas, a versão do motor, a política e o resultado                | A execução é gravada (ADR 0008). Só recebe acréscimos                                           |
| `reconciliation_breaks`       | A quebra: tipo, instrumento, os dois lados, a diferença, o tamanho em reais, de quando a quando, situação (`aberta`, `resolvida`, `justificada`) e causa | Uma aberta por classe e chave. A justificada guarda a diferença aceita: com outro valor, é nova |
| `reconciliation_break_events` | O histórico da quebra: aberta, atualizada, causa, chamado, pedido de justificativa, justificada, resolvida                                               | Posse da quebra (`Cascade`)                                                                     |

A pendência de cada quebra vai para `queue_items` (origem `reconciliacao`), aberta e fechada na mesma transação da execução (`shared/database/workQueue.ts`).

### Eventos de cota (`investment/events`; pacote carteiras-reconstrucao, regras 16 e 17)

| Tabela              | O que guarda                                                                                                                                                               | Observação                                                                                               |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `fund_quota_events` | O evento de uma classe: data, tipo (`amortizacao`, `rendimento`, `grupamento`), total, valor por cota ou fator, origem, se passou por segunda pessoa, quem pediu e aprovou | Fundo e classe são referências obrigatórias (`Restrict`). Não se apaga: anula-se, com aprovação e motivo |

O evento importado do sistema anterior guarda como nasceu lá (`legacy_origin`: `manual` ou `memoria`), o autor e a data originais, e entra com `second_eye = false`.

### Preço manual (`investment/prices`; pacote livro-e-cota-gerencial, seção "Preços")

| Tabela          | O que guarda                                                                                         | Observação                                                                                                                                                                                        |
| --------------- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `manual_prices` | O preço de um ativo num dia, informado à mão: o valor, o motivo e a fonte, quem pediu e quem aprovou | Instrumento é referência obrigatória (`Restrict`). Vence as fontes no dia (fonte `manual` da hierarquia). Não se apaga: anula-se, com aprovação. Um vigente por ativo e dia, conferido no serviço |

A cota gerencial lê o preço manual "como sabíamos em": vale a partir de `created_at` (a aprovação) e até `annulled_at`.

### Eventos de ativos (`investment/events`, fase B)

| Tabela         | O que guarda                                                                                                                                  | Observação                                                                                                                                        |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `asset_events` | O evento de um ativo: tipo (`rendimento`, `juros`, `amortizacao`, `vencimento`), data com, pagamento, valor por unidade, quem pediu e aprovou | Instrumento é referência obrigatória (`Restrict`). Não se apaga: anula-se, com aprovação e motivo, e os lançamentos dele no livro recebem estorno |

Os lançamentos que o evento gera ficam em `ledger_entries` com `source = 'evento'` e `source_ref.evento_ativo` = id do evento, gravados na mesma transação que o evento.

### Benchmark da classe (`investment/performance`; pacote performance)

| Tabela             | O que guarda                                                                                                                              | Observação                                                                                               |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `class_benchmarks` | O benchmark de uma classe numa vigência: tipo (`indice`, `percentual`, `spread`), o código da série, o percentual ou o spread, e a origem | Classe é referência obrigatória (`Restrict`). Um aberto por classe: o novo encerra o anterior na véspera |

O resultado do motor de performance não é gravado: é recalculado a cada leitura, com a versão na resposta.

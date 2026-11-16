# Pacote de migração: Atividades (Agenda, Aprovações, Solicitações e Minhas tarefas)

> Recebido em 09/11/2026, em resposta a `docs/migracao/pedidos/atividades.md`.

Resposta ao pedido de base "Atividades". Cobre a agenda e a governança do fundo
(`lib/governanca-*`, `fund_events`, AGENTS.md §25), a recorrência das atividades
(`lib/tarefas-*`, §26, regra 10 do pacote `filas-por-area`) e o que existe — ou
não existe — de segundo olho e de solicitação.

- **Origem:** Sistema Asset em 09/11/2026, branch `main` sobre o commit `71a611b`.
  A governança e a fila por área estão na árvore de trabalho e não foram commitadas.
- **Números conferidos no banco de produção** com scripts só de leitura, em
  09/11/2026. Nada foi gravado.
- **Resumo honesto:**
  - **Agenda:** o desenho existe e está testado, mas **a base está vazia**. Há
    1 obrigação (vencida há 122 dias), 0 documentos e 0 destaques de regulamento.
  - **Aprovações:** **não existem.** Nenhuma ação pede segunda pessoa. Quatro
    ações deixam trilha de quem fez, e os casos reais mostram o que faltou.
  - **Solicitações:** **não existem.** Nenhum registro de pedido de outra área ou
    de fora.
  - **Recorrência:** existe, mas em **três motores diferentes**, nenhum testado.
  - Este pacote leva **regra e lições**, quase nenhum dado.

Arquivos que acompanham o pacote (pasta `atividades/`):

| Arquivo                                                         | O que é                                                                                                                                                                                                  |
| --------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `codigo/governanca-types.ts.txt`                                | Tipos de documento e comunicado, seções do regulamento, sugestões por tipo de fundo, modelos de obrigação (`OBRIGACOES_MODELO`), evidência por categoria, schema com validação do arquivo                |
| `codigo/governanca-helpers.ts.txt`                              | `statusVigencia`, `chaveDeTopico`, `sugestoesPendentes`, `obrigacoesSugeridas`, `agruparPorSecao`                                                                                                        |
| `codigo/governanca.test.ts.txt`                                 | Os 13 testes da governança                                                                                                                                                                               |
| `codigo/governanca-actions.ts.txt`                              | Actions de documentos, contratos a vencer e regulamento (para ver permissão, teto e auditoria)                                                                                                           |
| `codigo/fund-events-trecho.ts.txt`                              | Obrigações: tipos (categoria, situação, recorrência) e actions, incluindo a geração da próxima ocorrência                                                                                                |
| `codigo/tarefas-recorrencia-delegacao-trecho.ts.txt`            | Recorrência da atividade, troca de responsável, puxar e devolver                                                                                                                                         |
| `codigo/crm-recurrence.ts.txt`, `crm-recorrencia-trecho.ts.txt` | O terceiro motor de recorrência (tarefas do CRM), com a action sem trava                                                                                                                                 |
| `codigo/recorrencia-caracterizacao.test.ts.txt`                 | **Novo:** 7 testes que travam o comportamento de hoje da recorrência, defeitos incluídos. Não é especificação; é o que não se deve copiar sem querer                                                     |
| `codigo/exportar-atividades-plataforma.ts.txt`                  | O script que gerou a exportação                                                                                                                                                                          |
| `exportacao/atividades.json`                                    | Contagens; obrigações, documentos e regulamento; atividades; as trilhas do "segundo olho" (correções de preço, validações, eventos de cota, metodologia CCI, auditoria); a matriz de quem pode cada ação |

---

## 1. Regras

### Agenda e governança

| #   | Regra                                                                                                                                                                                                                                                                                                                                                     | Seção    | Caso real                                                                    |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | ---------------------------------------------------------------------------- |
| 1   | **Obrigação não é atividade.** A obrigação (`fund_events`) é o calendário do fundo, com recorrência. A atividade (`tasks`) é o trabalho de alguém, com responsável. A Agenda do fundo mostra as duas lado a lado; as atividades são as do quadro, **filtradas pelo fundo, não copiadas**.                                                                 | §25      | Duas cópias divergiriam no primeiro "concluir".                              |
| 2   | **Categorias de obrigação são uma lista no código** (`FundEventCategory`): auditoria, assembleia, regulatório (CVM/B3), análise e rating, contratos, operacional, financeiro, outro.                                                                                                                                                                      | §25      | —                                                                            |
| 3   | **Modelos de obrigação por tipo de fundo** (`OBRIGACOES_MODELO`, 12 modelos). Um clique preenche título, categoria e recorrência; o analista põe a data. O modelo **some da sugestão** quando já há obrigação com o mesmo título, comparado sem acento, caixa ou pontuação (`obrigacoesSugeridas`, `chaveDeTopico`).                                      | §25      | São sugestão, não obrigatório.                                               |
| 4   | **Concluir uma obrigação recorrente gera a próxima.** A data é a da obrigação atual mais o intervalo, no calendário. A próxima nasce pendente, com os mesmos título, categoria, notas e recorrência.                                                                                                                                                      | §25      | Ver as armadilhas 1 a 5.                                                     |
| 5   | **A evidência é um documento ligado à obrigação** (`fund_documents.event_id`). `EVIDENCIA_POR_CATEGORIA` sugere o tipo: auditoria gera parecer, assembleia gera ata, regulatório gera informe, financeiro gera aviso aos cotistas, e o resto gera "outro documento". O documento precisa ser do **mesmo fundo** da obrigação (a action recusa).           | §25      | —                                                                            |
| 6   | **Comunicado e documento são a mesma tabela**, separados por `grupo`. O grupo **sai do tipo** e nunca é escolhido à parte (`grupoDoTipo`). Comunicado é o que foi divulgado: fato relevante, convocação, ata, informe e aviso. Documento é o que sustenta a gestão: regulamento, contratos, política, parecer e laudo.                                    | §25      | —                                                                            |
| 7   | **O arquivo é opcional.** Há comunicado que se registra só pelo protocolo CVM/B3.                                                                                                                                                                                                                                                                         | §25      | —                                                                            |
| 8   | **Contrato tem vigência; "a vencer" é 60 dias** (`statusVigencia`). O dia do vencimento ainda é vigente. Sem data de fim, o prazo é indeterminado. **Só contrato** tem vigência (`isContrato`: tipo `contrato_*`).                                                                                                                                        | §25      | São 60 dias para renegociar antes de ficar descoberto.                       |
| 9   | **Os contratos que vencem aparecem também no dashboard Operacional**, de todos os fundos: os que vencem na janela e os já vencidos.                                                                                                                                                                                                                       | §25      | Para não depender de alguém abrir o fundo.                                   |
| 10  | **Arquivo no banco tem regras.** Só PDF, imagem e Office, validado por data URL na action, porque HTML ou SVG executaria script no domínio. O teto é 10 MB por documento e 300 documentos por fundo. A listagem **não traz o arquivo**, que vem sob demanda.                                                                                              | §16, §25 | —                                                                            |
| 11  | **O regulamento é guardado como destaques, não como campos.** Cada destaque é um tópico numa de 11 seções fixas, com a cláusula e a **versão do regulamento** de onde saiu. Os temas típicos de cada tipo de fundo (`SUGESTOES_REGULAMENTO`, 23 temas) aparecem como "ainda não preenchido". Apagar a versão deixa o destaque sem fonte, mas não o apaga. | §25      | Um regulamento com quórum diferente por matéria não cabe num campo "quórum". |
| 12  | **Quem escreve o quê:** <ul><li>regulamento, comunicados e documentos pedem `manage_fund_governance` (gestor, operacional, compliance);</li><li>obrigações pedem `manage_events` (gestor, operacional, analista, compliance);</li><li>atividades pedem `manage_tasks` (os mesmos quatro papéis). O admin tem tudo.</li></ul>                              | §3, §25  | —                                                                            |

### Atividades (Minhas tarefas)

| #   | Regra                                                                                                                                                                                                                                                                                  | Seção    | Caso real                                  |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | ------------------------------------------ |
| 13  | **Concluir uma atividade recorrente gera a próxima, na mesma transação.** A data é o **prazo** da atual mais o intervalo; sem prazo, conta da data da conclusão. **Atividade de área volta para a fila**, sem responsável e com `queued_at` agora. Sem área, segue com a mesma pessoa. | §26      | Quem fez a última não vira dono da rotina. |
| 14  | **Unidades de recorrência:** nenhuma, dia, semana, mês, ano, com intervalo inteiro (mínimo 1). "Trimestral" é mês com intervalo 3.                                                                                                                                                     | §26      | —                                          |
| 15  | **Delegar é editar o responsável.** Quem tem `manage_tasks` troca o responsável de qualquer atividade. Mudar área ou responsável recalcula os marcos da fila (`marcosDaFila`). Na atividade da esteira **a área não muda**, mas o responsável muda.                                    | §26, §28 | Ver a armadilha 12.                        |
| 16  | **Puxar e devolver têm regra própria.** Puxa quem é da área; gestor e admin puxam em qualquer área. Devolve quem está com a atividade; gestor e admin devolvem qualquer uma. Os dois vão para a auditoria.                                                                             | §26      | Já no pacote `filas-por-area`.             |

### O que hoje faz as vezes de segundo olho

Não existe aprovação por segunda pessoa no sistema. O que existe é trilha, ou
ressalva:

| #   | Regra                                                                                                                                                                                                                                                                                                               | Seção                     | Caso real                                                            |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------- | -------------------------------------------------------------------- |
| 17  | **Esteira:** aprovar acima da alçada exige ata de comitê aprovando. Abaixo, basta o parecer do gestor. **Aprovar a própria solicitação sem comitê não é bloqueado**: fica como ressalva na operação ("Aprovada pela mesma pessoa que solicitou, sem comitê.").                                                      | §28                       | Já no pacote `esteira-operacoes`.                                    |
| 18  | **Exceção na esteira** (movimento fora da esteira justificado) grava motivo e quem justificou. Pede `manage_compliance` (gestor, compliance).                                                                                                                                                                       | §28                       | 1 exceção, de teste, em 27/10/2026.                                  |
| 19  | **Correção de preço ou taxa grava antes e depois** (`position_override_history`, por campo, com nome de quem mudou), na mesma transação da correção. **O PL só muda quando a correção é sincronizada**, com botão próprio. Enquanto não, a carteira soma pelo arquivo. Pede `edit_fund_info` (gestor, operacional). | §13 (conferência), código | Ver a seção 5.                                                       |
| 20  | **Validar a carteira do dia** é uma marca manual ("conferida"), separada da conciliação automática. Grava quem e quando. Pede `validate_portfolio` (gestor, operacional). **Nada impede** que valide quem importou ou corrigiu.                                                                                     | código                    | 2 carteiras validadas, ambas por quem as corrigiu.                   |
| 21  | **Evento de cota (amortização, rendimento) é registrado, nunca deduzido.** A memória sugere; o analista confirma. Pede `import_portfolio`. Uma pessoa, um clique.                                                                                                                                                   | §21                       | Os 66 rendimentos do HGI CI FII levaram o retorno de +8,4% a +83,5%. |
| 22  | **A metodologia de CCI é versionada.** Salvar cria uma versão nova e nunca altera a anterior; voltar é reativar uma versão antiga. Pede `edit_cci_metodologia` (gestor). Ninguém aprova.                                                                                                                            | §14                       | 1 versão, ativa desde 01/09/2026.                                    |

---

## 2. Funções puras e testes

| Função                                            | Arquivo                                                                      | O que faz                                                                                                                                                          | Testes                                          |
| ------------------------------------------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------- |
| `statusVigencia(fim, hoje, janela=60)`            | `governanca-helpers`                                                         | Vigente, a vencer, vencido ou sem prazo, e os dias até o fim (negativo se passou)                                                                                  | `governanca.test` (4)                           |
| `chaveDeTopico(s)`                                | `governanca-helpers`                                                         | Normaliza o texto sem acento, caixa ou pontuação; serve para tópico de regulamento e título de obrigação                                                           | `governanca.test` (1)                           |
| `sugestoesPendentes(perfil, itens)`               | `governanca-helpers`                                                         | Temas do regulamento ainda não preenchidos para o tipo de fundo. O mesmo tópico em outra seção não conta                                                           | `governanca.test` (3)                           |
| `obrigacoesSugeridas(perfil, existentes)`         | `governanca-helpers`                                                         | Modelos de obrigação do tipo de fundo que ainda não estão na agenda                                                                                                | `governanca.test` (1)                           |
| `agruparPorSecao(itens)`                          | `governanca-helpers`                                                         | Destaques na ordem fixa das seções, só as que têm conteúdo; dentro da seção, pela posição e depois pelo tópico                                                     | `governanca.test` (1)                           |
| `grupoDoTipo`, `isContrato`, `fundDocumentSchema` | `governanca-types`                                                           | Grupo derivado do tipo; vigência coerente; HTML recusado e PDF aceito                                                                                              | `governanca.test` (3)                           |
| `nextRecurrence(from, unit, interval)`            | **duplicada**: `tarefas-actions.ts:33` e `carteiras-actions.ts` (obrigações) | Próxima data da recorrência. Não é exportada e **não tem teste** no sistema anterior                                                                               | `recorrencia-caracterizacao.test` (7, **novo**) |
| `generateRecurrenceDates(inicio, config)`         | `crm-recurrence`                                                             | Recorrência do CRM: diária, semanal (dia da semana), mensal (dia do mês, **corta no último dia**) e datas avulsas. Gera de uma vez até 180 dias ou 200 ocorrências | nenhum                                          |

O teste de caracterização roda com `node:test`, sem banco, e passa (7 de 7). Ele
mostra o que vale manter (mês, trimestre e ano no calendário; intervalo mínimo 1)
e trava os quatro defeitos:

- o fim de mês transborda (31/01 vira 03/03, e a série fica no dia 3);
- 29/02 mais um ano vira 01/03;
- a próxima conta do prazo, então concluir com atraso cria uma próxima já vencida;
- não existe dia útil.

---

## 3. Modelo de dados atual e o que é dado manual

Tudo neste tema é **dado manual**: nada chega de arquivo, de API ou de regra
automática, exceto a atividade que a esteira abre.

| Model                                   | Tabela                                                    | Campos que importam                                                                                                                                                                                                                        | Registros em 09/11/2026                                          |
| --------------------------------------- | --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------- |
| `FundEvent`                             | `fund_events`                                             | `fund_cnpj`, `fund_name` (copiado na criação), `title`, `category`, `event_date`, `status` (pendente / concluido), `recurrence_unit`, `recurrence_interval`, `notes`, `created_by`. **Sem classe, sem responsável, sem data de conclusão** | **1**                                                            |
| `FundDocument`                          | `fund_documents`                                          | `grupo`, `tipo`, `titulo`, `data_ref`, `class_key` ("" = fundo inteiro), `contraparte`, `vigencia_inicio`/`fim`, `protocolo`, `event_id` (evidência), `arquivo_nome`, `arquivo_data` (data URL), `arquivo_tamanho`                         | **0** (1 de teste, criado e apagado em 14/10/2026)               |
| `FundRegulationItem`                    | `fund_regulation_items`                                   | `secao`, `topico`, `conteudo`, `referencia` (cláusula), `destaque`, `posicao`, `document_id` (versão do regulamento), `class_key`                                                                                                          | **0** (1 de teste, criado e apagado em 14/10/2026)               |
| `Task`                                  | `tasks`                                                   | Ver o pacote `filas-por-area`. Recorrência em `recurrence_unit` e `recurrence_interval`                                                                                                                                                    | **2** (abertas, sem área, sem recorrência)                       |
| `CrmTask` e colunas, histórico de etapa | `crm_tasks`, `crm_task_columns`, `crm_task_stage_history` | Quadro do CRM por área comercial (prospecção, fundos, operacional, market funds, parceiros, geral), com recorrência por "mãe e filhas"                                                                                                     | **0** em todas                                                   |
| `CrmFundActivity`, `CrmFundSubtask`     | `crm_fund_activities`, `crm_fund_subtasks`                | Atividades de estruturação de fundo, com responsável interno **ou participante externo**                                                                                                                                                   | **0**                                                            |
| `FundRedemption`                        | `fund_redemptions`                                        | Resgates programados (liquidação, cotização, situação)                                                                                                                                                                                     | **0**                                                            |
| `CciStatusEtapa`                        | `cci_status_hist`                                         | Marco de cada etapa da execução de CCI (SLA)                                                                                                                                                                                               | **0**                                                            |
| `RealEstateUnitEvent`                   | `real_estate_unit_events`                                 | Linha do tempo do imóvel (jurídico, obra, vistoria…)                                                                                                                                                                                       | **0** (2 de teste, apagados em 23/09/2026)                       |
| `CommitteeMinute`                       | `committee_minutes`                                       | Ata do **comitê de investimentos** (não é assembleia de cotistas)                                                                                                                                                                          | **1** (DAMA, 06/07/2026)                                         |
| `FidcCovenant`                          | `fidc_covenants`                                          | Limite de covenant do FIDC                                                                                                                                                                                                                 | **1** (FIDC HIGH 66.940.344/0001-99, subordinação mínima de 20%) |
| `PositionOverride` e histórico          | `position_overrides`, `position_override_history`         | Preço, taxa e quantidade manuais por **fundo × ativo**, sem data; o valor sincronizado                                                                                                                                                     | **4** atuais, **5** no histórico, 1 pessoa                       |
| `PortfolioSnapshot.validated`           | `portfolio_snapshots`                                     | `validated`, `validated_by`, `validated_at`                                                                                                                                                                                                | **2** de 11.923                                                  |
| `FundQuotaEvent`                        | `fund_quota_events`                                       | Ver o pacote `livro-piloto-dama`                                                                                                                                                                                                           | **87** (79 manuais, 8 vindos da memória de cálculo)              |

**A única obrigação:** DAMA FII (53.866.872/0001-01).

- Dados: "Auditoria Anual", categoria auditoria, data 10/07/2026, **pendente**, sem recorrência, sem evidência.
- Criada em 07/07/2026.
- **Vencida há 122 dias** e ainda aparece no dashboard Operacional.

**Assembleia não tem cadastro.** Ela existe apenas em três lugares:

- como categoria de obrigação;
- como dois tipos de comunicado (convocação e ata de assembleia);
- como seção do regulamento (prazo de convocação e quóruns).

Não há pauta, deliberação, voto, quórum apurado, nem ligação entre a convocação e a ata.

---

## 4. Fontes

| Dado                                                        | De onde vem hoje                                                                                                                                                                                           | Observação                                                                                                                                                                                                                                                                                                    |
| ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Obrigações                                                  | **Digitadas** na aba Governança, uma a uma. Os 12 modelos estão no código e foram escritos por nós                                                                                                         | Não há integração com calendário CVM, ANBIMA ou B3. Os prazos nas dicas dos modelos ("AGO até 120 dias após o exercício", "informe trimestral até 45 dias", "informe anual até 90 dias") **são texto de ajuda, não regra**, e precisam ser conferidos pelo compliance antes de virar regra na plataforma nova |
| Documentos e comunicados                                    | **Upload manual** (data URL no banco) ou só o protocolo                                                                                                                                                    | Nada vem do Fundos.NET, do site do administrador ou de e-mail                                                                                                                                                                                                                                                 |
| Regulamento                                                 | **Digitado** pelo analista a partir do PDF                                                                                                                                                                 | O PDF do regulamento entraria como documento do tipo "regulamento" e o destaque apontaria para ele. Nunca foi feito                                                                                                                                                                                           |
| Contratos                                                   | **Upload manual**, com vigência digitada                                                                                                                                                                   | —                                                                                                                                                                                                                                                                                                             |
| Eventos de ativos (vencimento, juros, amortização do papel) | **Não há agenda.** O vencimento sai da carteira importada (`maturity` da posição) e aparece na aba Vencimentos de cada fundo, como cronograma por faixa                                                    | Não há fluxo de pagamento por papel nem evento corporativo                                                                                                                                                                                                                                                    |
| Liquidações                                                 | **Resgates programados** (`fund_redemptions`, §12), digitados na aba Passivo. Hoje são 0. A liquidação D+2 de compra e venda só aparece como provisão no XML (código 21, ver o pacote `livro-piloto-dama`) | Nenhuma das duas aparece em agenda                                                                                                                                                                                                                                                                            |
| Marcos de CCI                                               | Etapa da execução, registrada na ficha da CCI. Hoje são 0                                                                                                                                                  | Tem SLA por etapa (pacote `filas-por-area`, regra 18)                                                                                                                                                                                                                                                         |
| Covenants de FIDC                                           | Digitados (1)                                                                                                                                                                                              | São verificados contra o relatório do FIDC, não agendados                                                                                                                                                                                                                                                     |

---

## 5. Números de aceitação

A agenda não tem números para conferir: são 1 obrigação, 0 documentos e 0
destaques. Os números deste tema são os **casos do segundo olho**, que estão
inteiros em `exportacao/atividades.json` (`segundo_olho`).

**1. Preço manual corrigido quatro vezes em três minutos e validado no mesmo minuto.**
Fundo DAMA FII, ativo BRCSH4CTF005, em 28/08/2026, sempre a mesma pessoa:

| Hora         | Ação                                                                                                            |
| ------------ | --------------------------------------------------------------------------------------------------------------- |
| 14:24        | PU sem correção para 5,54, depois 2,00, e **validou a carteira de 24/08**                                       |
| 14:27        | PU para 5,647, depois 5,20                                                                                      |
| 31/08, 17:31 | **Sincronizou:** o PL exibido da carteira passou de R$ 30.726.513,79 para R$ 30.508.314,06 (**−R$ 218.199,73**) |

A correção sincronizada (PU 5,20, valor de R$ 2.602.942,16) **continua ativa**.
Como a correção é por fundo e ativo, **sem data**, esse valor aparece em
**todas** as carteiras do DAMA em que o papel está, inclusive as do histórico e a
comparação com o dia anterior. O pacote `livro-piloto-dama` já tinha apontado que
5,20 parece valor de teste.

**2. Outras correções de preço.**

- XEQUE-MATE FIMM, CASH3, em 31/08/2026: PU 3,85 e quantidade 480.000, sincronizados. O PL foi de R$ 12.808.021,48 para R$ 12.846.521,48 (+R$ 38.500). A correção foi removida depois.
- HGI CI FII: CRI YES Jundiaí II de 1.002,7786 para 990 (31/08). Outras duas correções em 23/07 (BRTSSACRI331, BRASTECRI1O6), sem sincronização.

**3. As duas carteiras validadas** foram as de FII HIGH MZ de 04/05/2026 e DAMA de 24/08/2026. A auditoria registra mais duas:

- a do HGI ATIV de 26/06, desfeita no mesmo minuto;
- a do FII BTowers de 25/05, que não está mais marcada.

**Nenhuma** teve segunda pessoa.

**4. Eventos de cota** (a rentabilidade inteira depende deles; seção 21):

| Fundo                    | Espécie     | Origem       | Quantidade | Total            |
| ------------------------ | ----------- | ------------ | ---------- | ---------------- |
| HGI CI FII               | rendimento  | lista colada | 66         | R$ 22.528.067,72 |
| DAMA FII                 | rendimento  | lista colada | 13         | R$ 5.467.835,31  |
| HGAG11                   | amortização | memória      | 1          | R$ 19.006.503,27 |
| FII HIGH                 | amortização | memória      | 4          | R$ 15.903.654,14 |
| B2C Warehouse            | amortização | memória      | 2          | R$ 4.899.999,92  |
| Real Estate Related FIDC | amortização | memória      | 1          | R$ 2.281.002,14  |

- Cada linha foi confirmada por **uma pessoa, num clique**.
- No HGI, esse clique levou o retorno do período de **+8,4% para +83,5%**. É a ação de maior impacto do sistema, e nunca passou por segunda pessoa.
- A importação da memória do FII HIGH foi refeita três vezes em cinco minutos (28/09, 19:31 a 19:36), sempre substituindo os eventos dela (a trilha de auditoria registra as três).

**5. A matriz de quem pode cada ação** está em `exportacao/atividades.json`
(`capacidades`). Hoje há **1 usuário**, o admin, que pode tudo. A segregação
nunca foi exercida.

---

## 6. Armadilhas

**Recorrência**

1. **O fim de mês transborda.** `setUTCMonth` de 31/01 cai em 03/03, e a série
   fica no dia 3 para sempre. Uma obrigação "todo último dia do mês" é impossível
   de expressar. O CRM corta no último dia do mês, então os dois motores dão datas
   diferentes para a mesma regra.
2. **A próxima conta do prazo, não da conclusão.** Concluir com atraso gera uma
   próxima ocorrência já vencida, e ninguém fica sabendo que o ciclo pulou.
3. **Concluir duas vezes gera duas próximas.** Nem `updateTask` nem
   `updateFundEvent` olham a situação atual: reabrir e concluir de novo, ou um
   duplo clique, cria outra ocorrência. Não há chave que impeça duas ocorrências
   na mesma data.
4. **Na obrigação, criar a próxima e concluir a atual não são atômicos** (duas
   escritas soltas, ao contrário da §6). Na atividade são.
5. **A série não tem fim, nem dono.** Não há data de término nem "parar a
   série", a não ser editar a ocorrência pendente para "não se repete". Apagar a
   pendente encerra a série em silêncio.
6. **Há três motores de recorrência:** `tasks`, `fund_events` (os dois iguais e
   duplicados) e o CRM. O do CRM gera tudo de uma vez (até 180 dias), em **horário
   local**, e regenera apagando as futuras pendentes. A action `cancelRecurrence`
   do CRM **não chama `assertCapability`**, e `npm run check:rbac` não a pega
   porque o verbo `cancel` não está na lista do verificador.
7. **Não há dia útil.** A próxima ocorrência cai no sábado (15/08/2026, no teste).

**Agenda**

8. **Obrigação sem dono.** Só há `created_by`. Ela não vira atividade e não entra
   em fila; quem a "cumpre" é quem clicar em concluir.
9. **Concluir não exige evidência, e a evidência não conclui.** As duas coisas
   são independentes. A evidência fica na ocorrência concluída; a próxima nasce
   sem nada, o que está certo.
10. **Uma obrigação vencida e pendente fica no topo para sempre.** A lista do
    Operacional (`fetchUpcomingEvents`) não tem limite inferior. A auditoria do
    DAMA está lá há 122 dias.
11. **"Hoje" é a data UTC.** Depois das 21h em Brasília, o sistema já está no
    dia seguinte: a obrigação vira "vencida" e o contrato perde um dia. Mesma
    armadilha do pacote `filas-por-area`.

**Delegação e trilha**

12. **Delegar não tem regra nem trilha.** Qualquer papel com `manage_tasks` põe
    qualquer pessoa como responsável de qualquer atividade, inclusive alguém de
    fora da área e inclusive na atividade da esteira (só a área é travada), o que
    contorna o `podePuxar`. `updateTask` **não grava auditoria**: puxar e devolver
    deixam rastro, reatribuir não.
13. **O nome do fundo é copiado na obrigação** (`fund_name`) no dia da criação.
    O nome que vale é o do cadastro (§20, "O nome que o sistema mostra").
14. **Obrigação é do fundo, documento é da classe.** `fund_events` não tem
    classe; um informe por classe não tem onde morar.

**Segundo olho**

15. **O preço manual não tem data.** A correção vale para o fundo e o ativo em
    todas as datas, e o valor sincronizado também. Um preço corrigido hoje
    reescreve o que a tela mostra do passado (caso DAMA, seção 5).
16. **A validação é um booleano sobrescrevível.** Validar, desvalidar e validar
    de novo deixa só a última no registro; o resto fica apenas na auditoria. E
    valida quem importou e corrigiu.
17. **O evento de cota é o número de maior impacto e o de menor controle.** A
    única trava, na lista colada, é deixar de fora o dia que já tem evento do
    mesmo tipo.

---

## 7. O que NÃO trazer

| Não trazer                                                                                          | Por que existia                                             | Trazer no lugar                                                                                                                                                                                                                                                                                               |
| --------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `nextRecurrence` duplicada, calendário UTC sem dia útil, próxima gerada ao concluir                 | Foi o mínimo que funcionou                                  | **Uma** regra de recorrência pura e testada, com âncora explícita: dia fixo, último dia útil do mês, D+N úteis após um evento (como "até 45 dias após o trimestre"). Fim da série. Ocorrência identificada por (série, data devida) para não duplicar. A próxima ocorrência nasce da **regra**, não do clique |
| O motor de recorrência do CRM (gera 180 dias de uma vez, apaga e recria) e as tabelas do CRM        | Veio de outro produto (CRM)                                 | Nada. As tabelas estão vazias                                                                                                                                                                                                                                                                                 |
| Obrigação sem responsável                                                                           | O módulo nasceu como "eventos monitorados"                  | Obrigação com área dona. Na janela de antecedência, ela abre o **item de fila** (origem "agenda") com prazo                                                                                                                                                                                                   |
| `fund_name` copiado na obrigação                                                                    | —                                                           | Referência ao fundo; o nome sai do cadastro                                                                                                                                                                                                                                                                   |
| Arquivo como data URL no banco                                                                      | Não havia bucket (§16)                                      | Armazenamento de objeto com hash, e a evidência referenciando o arquivo                                                                                                                                                                                                                                       |
| Correção de preço por fundo × ativo **sem data**, e a "sincronização" que reescreve o valor exibido | Remendo para quando o arquivo do administrador vinha errado | Preço manual **datado e bitemporal**, como lançamento que pede aprovação e tem antes e depois. Nunca uma máscara sobre a carteira                                                                                                                                                                             |
| `validated` booleano                                                                                | —                                                           | Aprovação como evento: quem pediu, quem aprovou, quando, e a regra de que **não aprova quem pediu**                                                                                                                                                                                                           |
| Aprovar a própria solicitação "com ressalva"                                                        | Havia uma pessoa só                                         | Decisão sua (ver as pendências): bloquear, ou manter a ressalva com alçada                                                                                                                                                                                                                                    |
| Dados                                                                                               | —                                                           | **Nada** a migrar, exceto talvez a obrigação "Auditoria Anual" do DAMA (vencida, sem evidência) e o covenant do FIDC HIGH. Os registros de teste já foram apagados                                                                                                                                            |

O que **é regra** e deve vir:

- obrigação ≠ atividade;
- evidência ligada à obrigação, do mesmo fundo;
- comunicado e documento numa tabela, com o grupo derivado do tipo;
- vigência com janela de 60 dias, em que o dia do vencimento ainda é vigente;
- regulamento por destaques com versão de origem;
- sugestões por tipo de fundo que não obrigam;
- a recorrente de área volta para a fila;
- os tipos de arquivo aceitos.

---

## Respostas às perguntas específicas

### Agenda e governança

- **Tipos de obrigação e quem os define.** São 8 categorias fixas no código:
  auditoria, assembleia, regulatório (CVM/B3), análise e rating, contratos,
  operacional, financeiro e outro. Os 12 modelos dentro delas também estão no
  código, escritos por nós; não vêm de CVM nem de ANBIMA, e ninguém da área os
  validou. Não há distinção entre regulatório CVM e regulatório ANBIMA. Informe e
  auditoria são modelos; contrato é categoria de obrigação **e** tipo de
  documento com vigência.
- **Recorrência.** A unidade (dia, semana, mês ou ano) e o intervalo ficam
  gravados em cada ocorrência. A próxima **nasce ao concluir a atual**: data da
  atual mais o intervalo, no calendário. Não há regra "por regulamento" nem
  "N dias após o fim do período". O código e o teste estão no pacote.
- **Evidência.** É um **documento** em `fund_documents`, com `event_id`. Pode ter
  arquivo (PDF, imagem ou Office, até 10 MB, como data URL no banco), só o
  protocolo, ou só título e resumo. Não há link externo como campo próprio; caberia
  no resumo.
- **`statusVigencia`** vale **só para contrato** (tipo `contrato_*` com
  `vigencia_fim`). A obrigação não usa: tem `days_until` e `is_overdue`
  (pendente e com a data no passado), sem janela de "a vencer".
- **Dono.** A obrigação não tem dono, só quem criou. Ela **não vira atividade**:
  a Agenda mostra as atividades do fundo ao lado das obrigações, mas a ligação é
  só visual, pelo fundo. Quem quiser que alguém cuide cria a atividade à mão.
- **Alerta.** Não há notificação (e-mail, push ou atividade). Há duas listas no
  dashboard Operacional:
  - as 12 obrigações pendentes mais próximas, incluindo as vencidas, de todos os
    fundos;
  - os contratos que vencem em até **60 dias** ou já venceram.

  Na aba do fundo, cada obrigação mostra "em N dias" ou "vencida".

- **Assembleias.** Não há cadastro: não existem pauta, convocação ligada à ata,
  quórum apurado nem deliberação. O que existe está na seção 3: a categoria, os
  dois tipos de comunicado e os quóruns do regulamento como texto. Não confunda
  com o **comitê de investimentos** (`committee_minutes`, 1 ata), que é decisão
  interna e já está no pacote `esteira-operacoes`.
- **Eventos de ativos e liquidações.** Não aparecem em agenda nenhuma.
  - O vencimento do papel aparece na aba Vencimentos do fundo, tirado da carteira.
  - Os resgates programados estão na aba Passivo, e hoje são 0.
  - A liquidação de compra e venda só aparece como provisão no XML.
  - Juros, amortização do papel e eventos corporativos não existem como evento.

### Aprovações (segundo olho)

- **Nenhuma ação pede segunda pessoa.** O que existe:
  - a esteira com alçada, onde o comitê é a segunda instância acima de 5% do PL;
  - a autoaprovação, que fica como ressalva, sem bloqueio;
  - trilha de antes e depois na correção de preço;
  - auditoria de quem fez em todas as outras.

  Estorno não existe (as negociações são deduzidas da carteira, não lançadas).
  Carteira manual, evento de cota, metodologia de CCI e validação de carteira são
  de uma pessoa só.

- **O que quase deu errado por faltar:**
  1. O preço do BRCSH4CTF005 no DAMA passou por 5,54, 2,00, 5,647 e 5,20 em três
     minutos. A mesma pessoa validou a carteira no mesmo minuto e sincronizou
     três dias depois. O PL exibido caiu R$ 218 mil, e o valor manual aparece em
     todo o histórico do papel. **Ainda está ativo.**
  2. 66 rendimentos colados de uma vez mudaram o retorno do HGI CI FII de +8,4%
     para +83,5%. Estava certo, mas ninguém conferiu.
  3. A memória do FII HIGH foi reimportada três vezes em cinco minutos,
     substituindo amortizações a cada vez.

  Os três são candidatos naturais à página Aprovações: preço manual, evento de
  cota e substituição de histórico.

### Solicitações

- **Não existe registro de pedido** de outra área nem de fora (cotista,
  administrador, auditor, regulador). O que chega perto:
  - a "solicitação" da esteira, que é interna e só para compra e venda;
  - o quadro de tarefas do CRM, vazio;
  - as atividades de estruturação com participante externo, também vazias.
- **O que se pede com mais frequência e quem atende:** o sistema não sabe. Essa
  resposta precisa vir das áreas: e-mail, planilha ou conversa.

### Minhas tarefas

- **Recorrência (regra 10):**
  - concluir gera a próxima na mesma transação;
  - a data é o prazo mais o intervalo, ou a conclusão mais o intervalo quando não há prazo;
  - a recorrente de área volta para a fila sem responsável e com `queued_at` agora;
  - a recorrente sem área fica com a mesma pessoa;
  - a próxima herda título, descrição, categoria, prioridade, fundo, área, recorrência e criador.

  O código está em `tarefas-recorrencia-delegacao-trecho.ts.txt`, e os defeitos
  estão na seção 6.

- **Delegar para uma pessoa** existe como **troca de responsável** na edição da
  atividade. Pode quem tem `manage_tasks` (gestor, operacional, analista,
  compliance), sobre qualquer atividade e para qualquer pessoa, sem conferir a
  área e **sem auditoria**. Devolver à fila tem regra e auditoria. Há uma
  intenção declarada no tipo `MyTeam` ("gestor e admin puxam e atribuem em
  qualquer fila") que o servidor não aplica à atribuição.

---

## Decisões do usuário (09/11/2026)

| Pergunta                            | Decisão                                                                  |
| ----------------------------------- | ------------------------------------------------------------------------ |
| Autoaprovação                       | **Nunca**: quem pede não aprova nem devolve o próprio pedido             |
| Aprovações no primeiro corte        | **Estorno do livro, mais a estrutura** (registro de executores por tipo) |
| Solicitações                        | **Construir o básico**: registro, triagem, tarefa e resposta             |
| Modelos de obrigação                | **Sugestão**, a confirmar pelo compliance                                |
| Obrigação "Auditoria Anual" do DAMA | **Migra**, pendente e vencida                                            |
| Antecedência da fila                | **10 dias úteis** antes do vencimento, por obrigação                     |

## Divergências

O que a plataforma faz diferente do sistema anterior, e por quê.

1. **O vencimento nasce da regra, não do clique em concluir.** A série cria as ocorrências até
   400 dias à frente (`occurrencesBetween`), contadas da primeira data. No sistema anterior a
   próxima nascia ao concluir, a partir da data vencida, e uma obrigação esquecida parava de
   gerar vencimentos.
2. **Uma regra de repetição só** (`shared/domain/recurrence.ts`), para a Agenda e para as
   tarefas: unidade e intervalo, âncora (mesmo dia, último dia útil do mês, N dias úteis depois
   do fim do mês) e ajuste ao dia útil pelo calendário ANBIMA. O fim de mês não transborda
   (31/01 mais um mês é 28/02, e o seguinte volta a 31/03).
3. **A obrigação abre atividade na fila.** Na janela de antecedência, o vencimento vira um item
   na fila da área dona. O item só anda pela obrigação (cumprir ou cancelar na Agenda): a fila
   nunca diz que uma obrigação foi cumprida sem ela ter sido.
4. **O arquivo sai do banco.** A evidência e o documento guardam nome, tamanho e SHA-256; os
   bytes ficam no armazenamento de bruto (ADR 0007). Documento não se apaga: retira-se com
   motivo.
5. **O estorno deixou de ser imediato.** `POST /investment/ledger/entries/:id/reverse` abre um
   pedido (202) e outra pessoa aprova em Atividades › Aprovações. A aprovação confere as regras
   do estorno de novo; se o livro mudou e o estorno não cabe mais, o pedido volta a pendente.
   O estorno fica em nome de quem pediu, e quem aprovou fica no pedido.
6. **Não há tabela de tarefas.** A tarefa é um item de fila de origem `pessoa`; a recorrência
   é `task_recurrences`. Delegar é uma ação da fila, com evento `atribuido`: delega quem está
   com o item, quem o criou, quem poderia puxá-lo, a gestão ou o administrador, e fora da área
   do item só a gestão ou o administrador.
7. **A tarefa de área recorrente volta para a fila** (igual ao sistema anterior); a sem área
   fica com a pessoa da recorrência. Resolver, reabrir e resolver de novo não abre a mesma
   ocorrência duas vezes.
8. **Solicitações é tela nova**, sem equivalente. A capacidade `gerir_solicitacoes` (triar,
   converter, encerrar) e a `gerir_agenda` foram propostas na construção e ficam a confirmar.
9. **Não vieram:** as duas tarefas de teste ("Conciliar PL"), o quadro do CRM, a seção de
   regulamento (espera a tela dele, no Cadastro) e as correções de preço do BRCSH4CTF005
   (decisão pendente, item 1 abaixo). Preço manual, evento de cota e substituição de histórico
   entram em Aprovações quando os módulos donos registrarem os seus executores.

### Pendente

- Retirar documento tem rota, mas ainda não tem botão na tela.
- Com uma pessoa só no sistema, nenhum pedido de estorno é aprovado (é a regra "nunca").
- `npm run agenda:sync` precisa de um agendador externo, uma vez por dia útil.

## Decisões pendentes (suas)

1. **Correção do BRCSH4CTF005 no DAMA** (PU 5,20, sincronizada). Desfazer no
   sistema anterior ou manter? Ela afeta o que a tela mostra em todo o histórico
   do papel. Não mexi.
2. **Autoaprovação.** Na plataforma nova, quem pede pode aprovar (com ressalva)
   ou não pode nunca? Hoje há uma pessoa só, então "nunca" trava tudo até haver
   segunda pessoa por área.
3. **O que entra em Aprovações no primeiro corte.** Sugestão: preço manual, evento
   de cota, estorno e substituição de histórico.
4. **Os prazos regulatórios dos modelos.** Quem os confirma: compliance ou o
   administrador?
5. **Solicitações.** De onde vêm os pedidos hoje, e de quem. Sem isso a página
   nasce sem caso real.
6. **A obrigação "Auditoria Anual" do DAMA** (10/07/2026, pendente): migra ou é
   descartada?

## Segundo usuário de desenvolvimento (12/11/2026)

Com um usuário só no ambiente local, nenhum pedido de aprovação fechava (a regra é "quem pede
não aprova"). Por decisão do usuário, o modo sem login (`AUTH_DISABLED=true` no backend e
`NEXT_PUBLIC_DISABLE_AUTH=true` no frontend, proibido em produção) ganhou um segundo usuário
fixo, "Desenvolvimento 2 (segundo olho)":

- o `npm run prisma:seed` garante os dois usuários;
- o cookie `hp_dev_user=segundo` escolhe o segundo; o backend (`authenticate`) e a casca do
  frontend (`getHubContext`) leem o mesmo cookie;
- a troca é feita em Minha conta (`/conta`), num cartão que só aparece nesse modo.

Testado de ponta a ponta com os dois usuários: lançar evento de cota (o grupamento 20:1 do FII
BTowers, de 30/12/2020, pedido por um e aprovado pelo outro), anular evento, corrigir ponto de
série (devolver com motivo e aprovar) e a recusa da autoaprovação nos três.

## Ajustes de tela (16/11/2026)

Pedidos do usuário:

- As seis páginas de Atividades deixam de mostrar a pergunta no cabeçalho. A pergunta continua
  no `navegacao.json` e na arquitetura de páginas, como guia de conteúdo.
- Nos filtros de visão: "Comigo" passa a "Atribuídas" e "Fechadas"/"Fechados" passa a
  "Finalizadas" (Minhas tarefas, Filas por área, Pendências de dados).
- Pendências de dados perde os filtros por tipo, com contagem (a lista mostra a visão inteira).
- Corrigido o erro ao criar tarefa, ao listar pessoas para delegar e ao encerrar recorrência:
  o serviço montava a URL com o caminho da pasta no lugar de `/task/queues`.

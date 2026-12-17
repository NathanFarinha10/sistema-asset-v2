# Pacote de migração: atividades e filas por área

A fila de trabalho do sistema anterior (`lib/tarefas-*`, AGENTS.md §26) e as
filas que a esteira abre (§28).

- **Origem:** Sistema Asset em 04/11/2026, branch `main` sobre o commit `71a611b`.
  A fila por área e a esteira já estavam na árvore de trabalho e não foram
  commitadas.
- **Números conferidos no banco de produção** com scripts só de leitura, em
  04/11/2026. Nada foi gravado.
- **Resumo honesto:** o motor existe e está travado por teste, mas **quase não foi
  usado**. Há 2 atividades no banco, nenhuma com área, e 1 usuário, sem área.
  Este pacote leva **regra**, não histórico.

Arquivos que acompanham o pacote (pasta `filas-de-atividades/`):

| Arquivo                                                                           | O que é                                                                                                                             |
| --------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `codigo/tarefas-types.ts.txt`, `tarefas-helpers.ts.txt`, `tarefas-actions.ts.txt` | O módulo inteiro: tipos e áreas, regras puras da fila, actions (criar, editar, puxar, devolver, excluir)                            |
| `codigo/fila-atividades.test.ts.txt`                                              | Os 13 testes da fila                                                                                                                |
| `codigo/esteira-trecho.ts.txt`                                                    | Área, prazo e categoria por etapa; `tarefaDaEtapa`, `desfechoDasTarefas`; abertura sem duplicar e fechamento pelo registro da etapa |
| `codigo/esteira-fila.test-trecho.ts.txt`                                          | Os testes da esteira na fila (área, prazo, prioridade e desfecho de cada etapa)                                                     |
| `codigo/cci-execucao.ts.txt`, `codigo/cci-execucao.test.ts.txt`                   | O outro SLA do sistema: prazo-alvo por etapa da execução de CCI, contado de marcos, e os testes                                     |
| `codigo/usuarios-areas-trecho.ts.txt`                                             | A edição das áreas de uma pessoa (só administrador, com auditoria)                                                                  |
| `codigo/exportar-filas-plataforma.ts.txt`                                         | O script que gerou a exportação                                                                                                     |
| `exportacao/atividades.json`, `areas.json`, `resumo.json`                         | As 2 atividades, as 4 áreas com os membros (nenhum), as contagens                                                                   |

---

## 1. Regras

| #   | Regra                                                                                                                                                                                                                                                                                                                                           | Seção   | Caso real                                                                                           |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- | --------------------------------------------------------------------------------------------------- |
| 1   | **A fila não é tabela: é a atividade com área e sem responsável.** Puxar é dar responsável, devolver é tirar. A mesma atividade aparece no quadro, na Agenda do fundo e na fila, sem cópia.                                                                                                                                                     | §26     | Duas listas (fila e quadro) divergiriam: o item puxado continuaria na fila.                         |
| 2   | **As áreas são uma lista no código** (`TEAM_AREAS`): Backoffice, Crédito / Análise, Risco e Compliance, Gestão. O banco guarda só a chave; chave que não está na lista é ignorada na leitura.                                                                                                                                                   | §26     | Risco e Compliance e Gestão entraram com a esteira: o pré-trade e a aprovação precisavam de dono.   |
| 3   | **Uma pessoa pode estar em várias áreas** (`users.areas`, lista). Só o administrador edita, e a mudança vai para a auditoria (`user_areas_change`).                                                                                                                                                                                             | §26     | —                                                                                                   |
| 4   | **Puxa quem é da área; gestor e admin puxam e devolvem em qualquer fila** (`podePuxar`, a mesma regra na tela e na action).                                                                                                                                                                                                                     | §26     | São eles que redistribuem quando a fila trava ou alguém sai.                                        |
| 5   | **Puxar é atômico.** Grava só se a atividade ainda está aberta e sem responsável; o segundo clique simultâneo recebe `CONFLICT`.                                                                                                                                                                                                                | §26     | Dois analistas puxando o mesmo item ficariam os dois com ele.                                       |
| 6   | **Devolve quem está com a atividade; gestor e admin devolvem qualquer uma.**                                                                                                                                                                                                                                                                    | §26     | —                                                                                                   |
| 7   | **A espera se mede por marcos** (`marcosDaFila`): `queued_at` é quando entrou na fila e só reinicia se ela sair e voltar (devolvida, mudou de área); `claimed_at` é quando a pessoa atual pegou e reinicia se mudar a pessoa. Editar sem mexer em área e responsável não zera nada. Sem área, os dois somem.                                    | §26     | A espera de um item editado voltava a zero e escondia o item mais velho da fila.                    |
| 8   | **Ordem da fila = ordem em que se deveria puxar:** prioridade, depois prazo (sem prazo por último), depois quem entrou primeiro (`ordenarFila`).                                                                                                                                                                                                | §26     | —                                                                                                   |
| 9   | **O resumo tem uma linha por área, mesmo vazia** (`resumoDasFilas`): na fila, com alguém, atrasadas, espera máxima e média em dias inteiros.                                                                                                                                                                                                    | §26     | Fila zerada também é informação para o gestor.                                                      |
| 10  | **Recorrente de área volta para a fila** ao ser concluída: a próxima ocorrência nasce sem responsável. Recorrente sem área segue com a mesma pessoa. A próxima data conta do **prazo** da atual (não da conclusão).                                                                                                                             | §26     | Quem fez a última não vira dono da rotina.                                                          |
| 11  | **A etapa da esteira abre a atividade na área responsável** (`ETAPA_AREA`): análise em Crédito, pré-trade em Risco e Compliance, aprovação em Gestão, ordem e conferência no Backoffice.                                                                                                                                                        | §28     | —                                                                                                   |
| 12  | **Prazo por etapa, em dias corridos** (`ETAPA_PRAZO_DIAS`): análise 3, pré-trade 1, aprovação 2, ordem 1, conferência 5.                                                                                                                                                                                                                        | §28     | A conferência espera o XML do dia do negócio.                                                       |
| 13  | **Prioridade alta só na aprovação que vai ao comitê**; o resto da esteira nasce média.                                                                                                                                                                                                                                                          | §28     | É a etapa que mais trava.                                                                           |
| 14  | **Quem conclui a atividade da esteira é o registro da etapa** (`desfechoDasTarefas`): etapa feita conclui a dela (fica com quem registrou, se ninguém tinha puxado) e abre a próxima; pré-trade desenquadrado a deixa aberta para refazer; reprovação ou cancelamento cancelam o que estiver aberto.                                            | §28     | Concluir no quadro diria que a operação andou sem ela ter andado.                                   |
| 15  | **O quadro recusa concluir, cancelar, excluir ou mudar a área** de uma atividade da esteira (`CONFLICT`). Puxar e devolver continuam valendo.                                                                                                                                                                                                   | §28     | —                                                                                                   |
| 16  | **A esteira não abre duas atividades para a mesma etapa:** antes de criar, procura uma aberta com a mesma operação e etapa.                                                                                                                                                                                                                     | §28     | É a única deduplicação do sistema.                                                                  |
| 17  | **Toda escrita pede `manage_tasks`** (gestor, operacional, analista, compliance; admin sempre). Áreas da pessoa pedem administrador.                                                                                                                                                                                                            | §3, §26 | —                                                                                                   |
| 18  | **SLA de etapa conta de marco, em dias corridos, e é prazo-alvo, não prazo legal** — no único lugar do sistema com SLA de verdade, a execução de CCI (`cci-execucao`): docs 5, notificação 30, consolidação 30, leiloeiro 10, 1º leilão 30, 2º leilão 15, negociação 60, judicial 365. Estouro é `dias > sla`, e a tela diz quantos dias acima. | §14     | Sem o marco de quando entrou na etapa, não existe SLA (foi por isso que a etapa ganhou dono único). |

---

## 2. Funções puras e testes

| Função                                        | Arquivo           | O que faz                                                                            | Testes                         |
| --------------------------------------------- | ----------------- | ------------------------------------------------------------------------------------ | ------------------------------ |
| `estaAberta`, `estaNaFila`                    | `tarefas-helpers` | Aberta = a fazer ou em andamento; na fila = aberta, com área, sem responsável        | `fila-atividades.test`         |
| `podePuxar(quem, area)`                       | `tarefas-helpers` | Membro da área, gestor ou admin; sem área, ninguém                                   | `fila-atividades.test` (3)     |
| `marcosDaFila(antes, depois, agora)`          | `tarefas-helpers` | `queued_at` e `claimed_at` depois de uma mudança de área ou responsável              | `fila-atividades.test` (6)     |
| `diasDesde`, `ordenarFila`, `resumoDasFilas`  | `tarefas-helpers` | Espera em dias inteiros; ordem da fila; resumo por área                              | `fila-atividades.test` (3)     |
| `tarefaDaEtapa(op, etapa, hoje, exigeComite)` | `esteira-helpers` | Título, descrição, categoria, prioridade, área e prazo da atividade da etapa         | `esteira.test`                 |
| `desfechoDasTarefas(...)`                     | `esteira-helpers` | O que o registro da etapa faz com as atividades: concluir, cancelar, abrir a próxima | `esteira.test`                 |
| `slaDe`, `etapaDe` e o quadro de SLA          | `cci-execucao`    | Prazo-alvo por etapa da execução de CCI e o estouro                                  | `cci-execucao.test` (incluído) |

O código completo está em `filas-de-atividades/codigo/`. Os testes são o melhor ponto
de partida: `marcosDaFila` e `ordenarFila` valem para qualquer item de fila,
venha de pessoa, da esteira ou de uma carga.

---

## 3. Modelo de dados atual

| Model            | Tabela                  | Campos que importam                                                                                                                                                                                                                                                                                                                                                                                                  | Registros                                                                            |
| ---------------- | ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `Task`           | `tasks`                 | `title`, `description`, `category` (operacional, analise, comite, risco, geral), `status` (a_fazer, em_andamento, concluida, cancelada), `priority` (baixa, media, alta, urgente), `due_date` (data, sem hora), `fund_cnpj` + `fund_name`, `assignee_id`, **`area`**, **`queued_at`**, **`claimed_at`**, `operation_id` + `etapa` (esteira), `recurrence_unit` + `recurrence_interval`, `created_by`, `completed_at` | **2**, as duas abertas, sem área                                                     |
| `User.areas`     | `users.areas` (texto[]) | As áreas de cujas filas a pessoa puxa                                                                                                                                                                                                                                                                                                                                                                                | 1 usuário (admin), **nenhuma área**                                                  |
| `AuditLog`       | `audit_logs`            | `task_claim`, `task_release`, `task_delete`, `user_areas_change`, `esteira_etapa`                                                                                                                                                                                                                                                                                                                                    | 2 puxadas, 1 devolução, 1 exclusão, 5 etapas, todas em 27/10/2026 (teste da esteira) |
| `TradeOperation` | `trade_operations`      | A operação da esteira que dona as atividades                                                                                                                                                                                                                                                                                                                                                                         | 1, cancelada                                                                         |

**Não existe:** tabela de histórico da atividade, comentário, situação
"aguardando terceiro", SLA por área ou tipo configurável, calendário de
feriados, origem da atividade além de `operation_id`.

**Dado manual que precisa vir:**

| O quê                                                                                 | Registros | Recomendação                                                                                                                                                            |
| ------------------------------------------------------------------------------------- | --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| "Conciliar PL do FII HIGH" — Nathan, prazo 09/07/2026, média, fundo gravado como DAMA | 1         | Confirmar com o Nathan se ainda vale; o fundo do registro (DAMA) não bate com o título (FII HIGH)                                                                       |
| "Conciliar PL" — Nathan, prazo 24/09/2026, alta, FII BTowers                          | 1         | Idem                                                                                                                                                                    |
| Membros das áreas                                                                     | 0         | **Cadastrar na plataforma nova**: ninguém foi posto em área no sistema anterior. Para o backoffice receber as pendências do cadastro mestre, alguém precisa estar nele. |

Nenhuma atividade é só histórico: não há concluída nem cancelada no banco.

---

## 4. Fontes

Não há fonte externa: as atividades nascem de pessoas (quadro de Atividades,
Agenda do fundo) ou da esteira. O exemplo real é a exportação (`atividades.json`):

```json
{
  "titulo": "Conciliar PL",
  "categoria": "risco",
  "situacao": "a_fazer",
  "prioridade": "alta",
  "prazo": "2026-09-24",
  "fundo_nome": "FII BTOWERS",
  "area": null,
  "responsavel": "Nathan Farinha",
  "criador": "Nathan Farinha",
  "na_fila_desde": null
}
```

**As pendências de dados do sistema anterior não são atividades.** São calculadas
na leitura, mostradas numa tela e não têm dono, prazo nem registro de quem
resolveu. É o que o motor novo deve passar a receber:

| Pendência hoje                                                               | Onde é calculada                                  | Área natural       |
| ---------------------------------------------------------------------------- | ------------------------------------------------- | ------------------ |
| Carteira ausente, divergente ou a validar no fechamento do dia               | `fetchFechamento` / `montarFechamento` (§13, §18) | Backoffice         |
| XML que não concilia (`reconciled = false`)                                  | `validatePosition` (pacote ingestão)              | Backoffice         |
| Identificador em conflito na sincronização do cadastro; posição sem cadastro | `planejarSincronizacao`, `sem_cadastro` (§29)     | Backoffice         |
| CCI que existe no painel da servicer e na carteira XML                       | `cruzarCcisComCarteira` (§19)                     | Crédito            |
| Movimentação fora da esteira ou executada antes da aprovação                 | `classificarMovimentos` (§28)                     | Risco e Compliance |
| Etapa de execução de CCI acima do SLA                                        | `cci-execucao` (§14)                              | Crédito            |
| Contrato a vencer em 60 dias                                                 | `statusVigencia` (§25)                            | Risco e Compliance |
| Obrigação do fundo vencida                                                   | `fund_events` (§25)                               | Quem a cadastrou   |
| Lacuna de mais de um mês na série da memória; ativo sem par na emenda        | `lacunasNaSerie`, emenda (§20)                    | Backoffice         |

---

## 5. Números de aceitação

O banco não tem volume para servir de gabarito; os números de aceitação são os
casos dos testes, que valem como especificação.

| Caso                      | Entrada                                                                                      | Resultado esperado                                                                                                   |
| ------------------------- | -------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Entrar na fila            | Nova, área backoffice, sem responsável, às 12h de 27/10                                      | `queued_at` = 27/10 12h, `claimed_at` nulo                                                                           |
| Editar não zera           | Na fila desde 20/10 9h; edita o título                                                       | `queued_at` continua 20/10 9h                                                                                        |
| Puxar                     | Na fila desde 20/10; Ana puxa em 27/10                                                       | `queued_at` 20/10, `claimed_at` 27/10                                                                                |
| Devolver                  | Com a Ana; devolvida em 27/10                                                                | `queued_at` 27/10, `claimed_at` nulo                                                                                 |
| Trocar de área            | Backoffice para Crédito em 27/10                                                             | `queued_at` 27/10                                                                                                    |
| Ordem                     | média sem prazo; urgente prazo 01/12; média prazo 01/11; média sem prazo na fila desde 01/10 | urgente → média 01/11 → média sem prazo (01/10) → média sem prazo                                                    |
| Resumo                    | 2 na fila do backoffice (desde 20/10 e 26/10), 1 com a Ana atrasada; agora 27/10 12h         | Backoffice: 2 na fila, 1 com alguém, 1 atrasada, espera máxima 7 dias, média 4; as outras três áreas aparecem vazias |
| Quem puxa                 | Analista do backoffice na fila de crédito; gestor sem área na fila de crédito                | Recusa; aceita                                                                                                       |
| Puxada simultânea         | Dois cliques no mesmo item                                                                   | Um grava; o outro recebe `CONFLICT`                                                                                  |
| Prazo da esteira          | Conferência aberta em 02/11/2026                                                             | Prazo 07/11/2026 (5 dias corridos, cai num sábado)                                                                   |
| Aprovação acima da alçada | Etapa aprovação com comitê                                                                   | Área gestão, prioridade alta                                                                                         |
| Pré-trade desenquadrado   | Resultado negativo, operação em andamento                                                    | A atividade do pré-trade continua aberta; nada novo abre                                                             |
| Operação reprovada        | Aprovação negativa                                                                           | Conclui a da aprovação e cancela as abertas                                                                          |

---

## 6. Armadilhas

1. **O prazo é em dias corridos, sem calendário.** O caso de aceitação acima põe
   a conferência num sábado. Não há tabela de feriados em lugar nenhum do
   sistema (o resgate programado avisa que o regulamento conta dias úteis e o
   sistema não, §12).
2. **"Atrasada" compara a data UTC.** `is_overdue` usa
   `new Date().toISOString().slice(0, 10)`: depois das 21h em Brasília já é o dia
   seguinte, e a atividade que vence hoje aparece atrasada à noite.
3. **Mudar situação não deixa rastro.** `createTask` e `updateTask` não gravam
   auditoria: concluir, cancelar, reabrir, trocar de área ou de responsável pela
   edição não ficam registrados. Só puxar, devolver e excluir (e a área da
   pessoa) vão para `audit_logs`. Não há comentário nem histórico por atividade.
4. **Qualquer transição vale.** Concluída volta a "a fazer" pela edição (e
   `completed_at` é apagado); não há regra de quem pode fazer cada transição além
   de `manage_tasks`. A esteira é a única exceção.
5. **Excluir é exclusão real.** `deleteTask` apaga a linha (a esteira recusa).
6. **Prioridade é digitada.** Não há cálculo; a esteira só sobe a aprovação de
   comitê para alta. Prioridade e prazo competem na ordem da fila sem relação
   entre si: uma "urgente" sem prazo passa à frente de uma "média" vencida.
7. **Estourar o prazo só muda a cor.** Não há alerta, notificação nem
   escalonamento; o resumo conta as atrasadas por área.
8. **Deduplicação só na esteira.** Para o resto, nada impede abrir duas vezes a
   mesma atividade — quem encontra o mesmo problema de novo cria outro item.
9. **A origem automática se reconhece pelo título.** A atividade da esteira
   começa com "Esteira ·" e tem `operation_id`; não há campo de origem genérico.
   A próxima ocorrência de uma recorrente herda o criador da original.
10. **A recorrente gera a próxima a partir do prazo**, não da conclusão: concluir
    com atraso pode criar a próxima já vencida.
11. **O fundo é texto duplicado** (`fund_cnpj` + `fund_name`), gravado na
    criação. Num dos dois registros reais, o título fala de um fundo e o campo
    guarda outro.

---

## 7. O que NÃO trazer

| No sistema anterior                                                                                                                          | Por que existe                                  | Na plataforma nova                                                                                                                                |
| -------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Áreas como constante no código (`TEAM_AREAS`) e `users.areas` como texto[]                                                                   | Eram duas áreas; uma linha no código bastava    | Área é cadastro, e o vínculo usuário × área é tabela com período (entrou, saiu)                                                                   |
| Uma única tabela `tasks` para atividade de pessoa, rotina recorrente e etapa da esteira, distinguidas por `operation_id` e prefixo no título | A esteira chegou depois e reaproveitou o quadro | Item de fila com **origem** tipada (pessoa, esteira, ingestão, reconciliação, cadastro) e a referência ao objeto que o gerou                      |
| Pendências calculadas na leitura, sem dono (tabela da seção 4)                                                                               | Não havia motor de fila                         | Cada regra que acha um problema abre (ou reencontra) um item com chave de deduplicação; quando o problema some, a regra fecha o item com o motivo |
| Prazo digitado ou somado em dias corridos, comparado em UTC                                                                                  | Não havia calendário                            | SLA por tipo de item e área, em dias úteis do calendário da praça, com fuso de Brasília                                                           |
| Situação livre editável e sem histórico                                                                                                      | O quadro era um kanban pessoal                  | Máquina de estados com transições permitidas por papel e um evento por mudança (quem, quando, de, para, comentário)                               |
| `deleteTask`                                                                                                                                 | —                                               | Item não se apaga; cancela-se com motivo                                                                                                          |
| `fund_cnpj` + `fund_name` copiados no item                                                                                                   | Não havia cadastro de fundo                     | Referência ao fundo do cadastro mestre                                                                                                            |

O que **vem como está**: as regras 1, 4 a 9, 11 a 16 e 18, e os testes que as
travam.

---

## Respostas às perguntas específicas

### Fila e dono

- **Áreas que existem:** Backoffice, Crédito / Análise, Risco e Compliance,
  Gestão. **Quem pertence:** ninguém. O único usuário do banco (Nathan, admin)
  não está em área nenhuma e puxa de qualquer fila por ser admin.
- **Várias áreas:** sim, `users.areas` é lista.
- **Como o item chega a uma área:**
  - na esteira, por **regra fixa por etapa** (`ETAPA_AREA`);
  - nas atividades de pessoa, **quem cria escolhe** a área (ou nenhuma).
  - Não há regra por tipo fora da esteira.
- **Como se pega:** botão "Puxar", gravação atômica (regra 5). O dono
  individual é o `assignee_id`, além da área.
- **Devolver:** sim, "Devolver à fila" (regra 6), auditado.
- **Passar para outra área:** sim, editando a área (menos na esteira); a
  espera recomeça, e **não fica registrado** (armadilha 3).

### Situações e histórico

- **Situações:** a fazer, em andamento, concluída, cancelada. Não existe
  "aguardando terceiro".
- **Transições:** qualquer uma, por quem tem `manage_tasks` (armadilha 4), salvo
  a atividade da esteira, que só muda pelo registro da etapa.
- **O que fica registrado:** `completed_at` ao concluir; `queued_at` e
  `claimed_at`; auditoria de puxar, devolver e excluir. Sem comentário, sem
  histórico de situação.
- **Reabrir:** sim, editando a situação; `completed_at` é apagado.
- **Item que perdeu sentido:**
  - na esteira, a reprovação ou o cancelamento da operação cancela os itens
    abertos automaticamente;
  - fora dela, alguém cancela ou exclui à mão.

### Prazo e SLA

- **Como o prazo é definido:**
  - prazo **digitado**, ou **fixo por etapa** na esteira, em dias corridos;
  - sem dia útil e sem calendário de feriados;
  - o SLA por etapa da execução de CCI (regra 18) é o único "SLA" com esse
    nome, e também é corrido.
- **Estouro:**
  - a atividade fica marcada como atrasada (cor) e entra na contagem de
    atrasadas da área;
  - na CCI, a etapa mostra quantos dias acima;
  - sem alerta nem escalonamento.
- **Prioridade:**
  - quatro níveis digitados (urgente, alta, média, baixa), sem cálculo;
  - a ordem da fila é prioridade, depois prazo, depois chegada.

### Duplicidade e origem

- **Evitar duplicata:** só a esteira (mesma operação + etapa aberta).
- **Itens automáticos:** só os da esteira. Têm `operation_id`, `etapa` e o
  título "Esteira · …". O criador é quem registrou a etapa anterior.

### Dados

- **Quantos:** 2 atividades, ambas "a fazer", sem área, com o Nathan,
  vencidas (09/07 e 24/09/2026). Nenhuma concluída, cancelada ou da esteira. A
  única operação da esteira (de teste, 27/10/2026) está cancelada.
- **O que vem:** as 2 abertas, se o Nathan confirmar que ainda valem.
- **SLAs ou configurações digitadas à mão:** nenhuma. Os prazos da esteira e os
  SLAs da CCI estão no código (`ETAPA_PRAZO_DIAS`, `cci-execucao`). A alçada da
  esteira (`esteira_config.alcada_pct`) é configuração da esteira, não da fila.

---

## Decisões pendentes

1. **Quem entra em cada área.** Sem isso, a primeira carga de pendências do
   cadastro mestre cai numa fila que só admin e gestor podem puxar.
2. **As 2 atividades abertas:** migrar ou encerrar.
3. **Calendário:** dias úteis de qual praça (B3/ANBIMA), para SLA e prazo.

---

## Decisões do usuário (04/11/2026)

1. **Áreas:** o Nathan entra no Backoffice, com data de entrada. As demais áreas
   ficam vazias até alguém ser cadastrado pela tela de Gestão. As quatro áreas do
   sistema anterior correspondem ao catálogo novo (`shared/domain/areas.ts`):
   - Backoffice → `backoffice`;
   - Crédito / Análise → `mesa-credito`;
   - Risco e Compliance → `risco-compliance`;
   - Gestão → `gestao`.
2. **As 2 atividades abertas não migram.** A conciliação de PL passa a nascer das
   conferências da ingestão, com dono e prazo.
3. **Calendário:** prazos e SLAs em dias úteis do calendário ANBIMA (feriados
   nacionais), no fuso de Brasília. "Atrasada" vira à meia-noite de Brasília.

## Construção (04/11/2026)

Módulo `backend/src/modules/task/queues` (as pendências de dado entraram nele: o catálogo,
a conversão das cargas e da ingestão, e a fila são um motor só).

**Veio como está, com os testes:**

- quem puxa;
- estar na fila;
- os marcos da fila (`queuedAt`, `claimedAt`);
- a ordem da fila;
- o resumo por área;
- a espera em dias inteiros (regras 1, 4, 7, 8 e 9).

**Mudou, pelo "O que NÃO trazer":**

1. **Máquina de estados.** As situações são aberto, em andamento, aguardando terceiro,
   resolvido e cancelado. Cada transição tem quem pode fazê-la:
   - puxar: só item aberto e sem responsável;
   - devolver: quem está com o item, a gestão ou o administrador;
   - aguardar terceiro: pede o motivo;
   - resolver: pede o item puxado;
   - cancelar: pede motivo, e pode quem criou o item de pessoa, a gestão ou o
     administrador;
   - reabrir: só a gestão ou o administrador, com motivo;
   - mudar de área: o item volta para a fila da área nova.
2. **Um evento por mudança** (`queue_item_events`), com quem, quando, de, para e
   comentário. Item não se apaga.
3. **Origem tipada e chave de duplicidade.** `open_dedupe_key` é única entre os itens
   abertos. A regra que acha o problema abre o item, reencontra o que já está aberto e
   fecha o que sumiu, só dentro do que ela cobre (`planPendencySync`).
4. **Prazo em dias úteis do calendário ANBIMA**, no fuso de Brasília
   (`shared/domain/calendar.ts`, decisão 3). "Atrasada" vira à meia-noite de Brasília.
5. **Pessoa × área com período** (`user_areas` com entrou e saiu). Sair da área não
   apaga a linha.
6. **Quem redistribui:** as permissões `Administrador` e `Gestão` fazem o papel de
   "gestor e admin" do sistema anterior.

**Pendente:**

- **SLA das pendências** (`PENDENCY_SLA`), confirmado pelo usuário em 04/11/2026 (o
  sistema anterior não tinha):
  - arquivo recusado e erro de leitura: 1 dia útil, prioridade alta;
  - fundo sem cadastro e classe sem casamento: 2 dias úteis, alta;
  - papel sem cadastro ou em conflito: 3 dias úteis, média;
  - campo fora do leiaute: 5 dias úteis, baixa;
  - pendências do cadastro: 5 dias úteis, média.
- **Esteira e execução de CCI** (regras 11 a 14, 16 e 18): entram com os módulos delas.
  A regra 15 (a fila não conclui a esteira) já está na máquina de estados.
- **O Nathan no Backoffice** (decisão 1): entra quando o usuário dele existir na
  plataforma. Pela tela de Gestão, a área é um vínculo com data de entrada.

## API, telas e sincronização (04/11/2026)

- **API:** `/task/queues` (Swagger).
  - Itens por visão: abertos, na fila, comigo, fechados.
  - Resumo por área, item com os eventos e as ações.
  - Atividade de pessoa e sincronização manual da ingestão.
- **Telas:**
  - Atividades › Filas por área: uma linha por área, mesmo vazia, e a fila da área na
    ordem em que se deveria puxar.
  - Atividades › Pendências de dados: filtro por situação e por tipo.
  - O painel do item mostra o que não fechou, o link para onde se resolve, o histórico e
    as ações da situação.
- **Sincronização:**
  - a ingestão avisa por evento de domínio ao fim de cada execução;
  - o cadastro sincroniza pelo script `task:sync-pendencies`.
  - Na primeira carga local, a fila recebeu:
    - **cadastro:** 76 itens (52 cotas sem CNPJ, 11 emissores sem nome, 9 uniões a
      decidir, 1 classe com ISIN de preenchimento, 1 gestora pelo nome, 1 ISIN
      suspeito e 1 taxa a confirmar);
    - **ingestão:** os itens dos arquivos de exemplo.
- **Usuário de desenvolvimento.** No modo sem login, o seed cria o usuário fixo, sem
  senha utilizável, porque puxar grava o responsável.
- **Escrita sem papel por área.** A permissão de cada ação é conferida pela máquina de
  estados (área, gestão, administrador). As rotas pedem só autenticação, como as da
  ingestão.

## Painel do item, mais simples (26/11/2026)

Pedido do usuário: deixar o painel do item mais bonito e simplificado. A API e as ações não mudaram; mudou só a tela (`QueueItemPanel`).

- **Etiquetas sob o título:** a situação, a prioridade e o prazo saem como etiquetas no cabeçalho, e o prazo atrasado em terracota ("Atrasado · prazo 24/11/2026"). Deixam de ser linhas da ficha. O "(dias úteis)" virou a dica da etiqueta.
- **Descrição primeiro:** o texto do item abre o corpo, e o link "Abrir onde se resolve" vem logo abaixo.
- **Ficha só com o que existe:** a linha sem valor ("Sobre —", "Repete —") não aparece mais. Ficam Origem, Sobre, Área, Com, Repete e Na fila desde, quando houver, num bloco suave.
- **Histórico em linha do tempo:** um ponto por evento, o mais recente destacado.
- **Rodapé enxuto:**
  - o comentário perde a dica longa (ela virou o texto de apoio do campo) e o erro "Escreva o motivo…" continua;
  - "Delegar a" fica numa linha só, o seletor com o botão;
  - uma única ação principal à direita (Resolver, Puxar, Retomar ou Reabrir) e as demais como texto à esquerda (Comentar, Aguardar terceiro, Devolver à fila, Cancelar). Antes eram até cinco botões quebrando em duas linhas, com dois botões azuis.
- **No `shared`:** o `SidePanel` ganhou o `subtitle` (etiquetas sob o título) e o `Pill` ganhou o tom `overdue` (terracota), ambos com story no Storybook.

## Quatro áreas de equipe e mesa como etiqueta (26/11/2026)

Pedido do usuário: manter, neste primeiro momento, as áreas de equipe **Análise, Monitoramento, Gestão e Backoffice** como as filas por área de **todas** as atividades, e deixar as mesas só como etiquetas, para guiar um dashboard de visualização posterior (ADR 0012, adendo de 26/11/2026).

- **Áreas:** `shared/domain/areas.ts` passa a ter só as quatro, nesta ordem. Saem as cinco mesas, Risco e compliance e Comercial. A API recusa área fora delas.
- **Para onde vai cada origem** (confirmado pelo usuário, com o ajuste de Risco abaixo):

  | Área          | O que cai nela                                                                                                                                                                                  |
  | ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
  | Backoffice    | ingestão e pendências de dados; cadastro (cotas sem CNPJ, uniões a decidir); conciliação; liquidação e resgates; conferência da boleta e **pré-trade** da esteira; **enquadramento**; agenda de auditoria, **regulatório**, operacional e financeiro |
  | Análise       | etapa de análise da esteira; novos ativos e ideias (Oportunidades)                                                                                                                              |
  | Monitoramento | lastro de CCIs (carga da servicer, PDD, covenants); agenda de análise e rating                                                                                                                  |
  | Gestão        | aprovação e ordem da esteira; comitês e atas; agenda de assembleia, contratual e outros                                                                                                         |

- **Risco e compliance → Backoffice:** na primeira pergunta o mapa propunha o pré-trade, o enquadramento e o regulatório em Monitoramento; na segunda, sobre o destino do que era de Risco e compliance, o usuário escolheu o **Backoffice**. Vale a resposta específica.
- **Mesa como etiqueta:** `QueueItem.deskSlugs` e `TaskRecurrence.deskSlugs` (migration `queue_desk_tags`, só acréscimo de coluna), com o slug da mesa da organização. Automática e editável:
  - a esteira etiqueta cada atividade com a mesa do ativo (a ordem deixou de ir para a mesa: é da Gestão); as pendências da servicer levam a mesa de crédito;
  - tarefa criada à mão aceita `mesas`; no painel do item, as mesas se ligam e desligam (`etiquetar`, evento `mesas_alteradas`); quem pode: o responsável, o criador, quem é da área, a gestão e o administrador;
  - a mesa que não existe na organização é recusada (`MESA_INVALIDA`); repetir a mesma lista dá `SEM_MUDANCA`; a recorrência passa as mesas às próximas ocorrências.
- **Telas:** as quatro filas em Atividades › Filas por área e no quadro de Operações; a etiqueta aparece nas listas e no cabeçalho do painel do item; o modal de nova tarefa traz as mesas.
- **Dados já gravados:** `npm run task:reclassify-areas` (simula por padrão; `--aplicar` grava, idempotente). Aplicado no banco local: 24 itens (1 da análise da esteira para Análise, 4 da servicer para Monitoramento com a etiqueta de crédito, 19 de Risco e compliance para Backoffice) e 1 série da agenda; nenhuma pessoa estava vinculada às áreas antigas.
- **Fica para o dashboard por mesa** (ainda não construído): o que ele responde (carga, espera, atraso por mesa), se um item com duas mesas conta nas duas, e o filtro por mesa nas listas.

## Atribuição da nova tarefa e coluna de origem (27/11/2026)

Pedido do usuário para a lista e o formulário de Atividades › Minhas tarefas.

- **Lista:** a "Origem" deixa de ser a linha de texto sob o título e vira **coluna própria**, entre "Item" e "Área". Sob o título fica só o assunto (por exemplo, a CCI ou o fundo), quando houver. A tabela é a mesma das filas e das pendências, então a coluna aparece nelas também.
- **Formulário:** o campo "Para quem" passa a se chamar **"Atribuição"**, com três opções: **Para mim** (era "Fica comigo"), **Fila** (era "Vai para a fila de uma área"; escolhe-se a área) e **Usuário** (novo: atribui a tarefa direto a um usuário, sem fila; escolhe-se a pessoa na lista de usuários ativos).
- **Regra (API):** `POST /task/queues/items` aceita `responsavel_id`. A tarefa nasce em andamento com essa pessoa e sem fila. O usuário não se mistura com a fila nem com "para mim" (`ATRIBUICAO_AMBIGUA`), tem de estar no cadastro (`PESSOA_INVALIDA`), e sem nenhum dos três destinos a tarefa não tem dono (`TAREFA_SEM_DONO`). A recorrência atribuída a um usuário continua com ele nas próximas ocorrências. A regra está em `taskDestinationProblem` (pura, com testes).

## Filtros nas tarefas e código sistêmico (27/11/2026)

Pedido do usuário: mais possibilidades de filtro nas tarefas e um código sistêmico em cada uma, para identificar e analisar.

- **Código sistêmico:** número inteiro sequencial e único (`queue_items.code`, sequência do banco), dado na criação e nunca reaproveitado. A tela o mostra como **`#123`**, no formato que o usuário escolheu (só o número, sem prefixo). A API devolve `codigo` (inteiro, para ordenar e analisar). A migration `queue_item_code` numerou os itens que já existiam pela data de criação, não pela ordem física da tabela (aplicada: 143 itens, de 1 a 143; os novos continuam dali). Aparece na lista (coluna "Código"), no quadro, no cabeçalho do painel do item e na busca.
- **Filtros de Minhas tarefas** (lista e quadro, em Em Aberto e Finalizadas): barra com **busca** e seis filtros de escolha, que se somam:
  - **Busca:** título, assunto, descrição ou código, sem acento nem maiúscula. `#84` casa só o código exato (`#8` não traz o 84); um número sem `#` casa por dentro.
  - **Prioridade, Situação, Prazo** (a faixa que a API calcula), **Origem, Área** (inclui "Sem área") **e Mesa** (inclui "Sem mesa").
  - As opções de origem, área, mesa e situação são só as que existem nos itens; prioridade e prazo são fixas. A barra mostra "Mostrando N de M" e "Limpar filtros (n)".
  - Os filtros de escolha ficam na URL (`?situacao=`, `?origem=`, `?fila=`, `?mesa=`, `?prazo=`, `?prioridade=`), então o link guarda o recorte; a busca é só da tela. A filtragem roda no navegador sobre os itens que a API já devolveu (`utils/taskFilters.ts`, pura, com testes).
- **Fica para depois:** os mesmos filtros nas Filas por área e nas Pendências de Dados, e buscar o item pelo código direto na API.

### Ajustes: código sem o `#` e quadros de área menores (27/11/2026)

- **Código só como número:** a tela passa a mostrar `145`, e não `#145` (lista, quadro e painel). A API não muda (`codigo` já era o inteiro). Na busca, um número (`84`) casa o **código exato** além do texto que o contém (`8` não traz o 84); com `#` na frente (`#84`) casa só o código, e o `#` continua valendo mas não é mais anunciado.
- **Filas por área:** os quadros seletores de área ficaram compactos: as quatro áreas numa só linha (antes eram três por linha e a quarta numa segunda), com menos margem interna e texto menor, cerca de 94 px de altura cada. A informação é a mesma (na fila, com alguém, espera máxima e média, atrasados).

### Filas por área: quadros redesenhados, "Em Aberto" e filtros (27/11/2026)

- **Quadros seletores de área redesenhados:** menos poluição, com uma hierarquia clara. Em cima, o nome da área e, só quando há, o **atraso em etiqueta terracota** ("120 atrasados"); no meio, o número que importa em tamanho de destaque, **quantos estão na fila** (cinza quando é zero); embaixo, uma linha só: "N com alguém · espera máx. X d". Saiu a espera média (o painel de Operações a mostra) e o texto "Fila vazia" (o zero cinza já diz). As quatro áreas continuam numa só linha.
- **"Todos os abertos" virou "Em Aberto"**, como em Minhas Tarefas. As outras visões (Na fila, Atribuídas, Finalizadas) ficam como estavam.
- **Mesmos filtros de Minhas Tarefas** na lista da área escolhida: busca e os filtros de prioridade, situação, prazo, origem e mesa. O filtro de **área não aparece**, porque a lista já é de uma área só. Os filtros de escolha ficam na URL e se mantêm ao trocar de área; "Limpar filtros" zera tudo. A lógica ficou no hook `useTaskFilters`, que as duas telas compartilham.

### Texto dos quadros, Pendências de Dados fora e documentos nas tarefas (27/11/2026)

- **Quadros de área:** a linha de baixo passa a dizer **"N Atribuídas em Aberto"** (antes "N com alguém") e perde a **espera máxima**, que é indicador de painel (Operações), não de seletor de fila. A API continua devolvendo `espera_max_dias` e `espera_media_dias` para esse painel.
- **A aba Pendências de Dados foi excluída** (`/atividades/pendencias`, `PendencyCatalog`): toda pendência já vira tarefa numa fila de área, então a aba duplicava. Atividades passa a ter cinco páginas (Minhas Tarefas, Filas por Área, Aprovações, Agenda, Solicitações). Os links que apontavam para ela (listas de ativos, lastros, catálogo de instrumentos e o exemplo de proveniência) agora abrem Filas por Área. A API mantém o filtro `pendencias=true`; nenhuma tela o usa hoje.
- **Documentos em toda tarefa:** qualquer tarefa, de qualquer origem e situação, aceita anexos. Seção **"Documentos"** no painel do item:
  - **Anexar** (envio imediato), **Baixar** e **Retirar com motivo** (mínimo de 5 caracteres). Retirar não apaga: o documento sai da lista principal e fica em "Retirados", com quem retirou, quando e por quê (regra 5 do `AGENTS.md`).
  - **Formatos:** PDF, imagem (PNG, JPG, WebP), Word, Excel, PowerPoint, CSV e texto; até **20 MB**. O formato é conferido pela extensão e pelo tipo declarado.
  - **Guarda:** conteúdo endereçado pelo SHA-256 (`rawFileKey('tarefas', sha)`, ADR 0007), imutável; subir o mesmo arquivo de novo não duplica o conteúdo. Tabela `queue_item_documents` (migration `queue_item_documents`, só acréscimo), com a linha do documento ligada ao item.
  - **Histórico:** cada anexo e cada retirada gera evento (`documento_anexado`, `documento_retirado`) na mesma transação, e o painel mostra o nome do arquivo.
  - **Quem pode:** as regras puras `canManageDocuments` e `canWithdrawDocument` (em `queueRules.ts`, com testes) valem na API; a tela mostra a mensagem da recusa.
  - **Lista:** a coluna do título mostra um clipe com a quantidade de documentos vigentes (`qtd_documentos`).
  - **API:** `POST /task/queues/items/{id}/documents` (multipart, campo `arquivo`), `GET /task/queues/documents/{docId}/file` e `POST /task/queues/documents/{docId}/withdraw`; no Swagger.
- **Pendente:** o formatador de tamanho e o salvamento de arquivo estavam repetidos em outros módulos; ficaram em `shared/utils/file.ts` e só as tarefas o usam por ora.

### Aba Solicitações fora e documentos da Agenda (27/11/2026)

- **A aba Solicitações foi excluída** (`/atividades/solicitacoes` e o módulo `task/requests` do frontend). Atividades passa a ter quatro páginas: Minhas Tarefas, Filas por Área, Aprovações e Agenda. O backend (`/task/requests`, a tabela e a capacidade `gerir_solicitacoes`) fica como está, sem tela; a tarefa de origem "Solicitação" que já exista deixa de ter link de "onde se resolve".
- **Agenda sem a visão "Documentos" e sem o botão "Guardar documento":** quem quer guardar um arquivo anexa à tarefa (seção "Documentos" do painel). Ficou na Agenda só a **evidência do vencimento** ("Anexar evidência", no painel da ocorrência), que é o comprovante do cumprimento e continua listada nela. A API `/task/agenda/documents` não mudou.

### Lista da Agenda: "Finalizada", coluna Fundo e evidência só na ficha (27/11/2026)

- **"Cumprida" virou "Finalizada"** na situação da lista, da ficha e do calendário, e o botão "Cumprir" virou "Finalizar" (o comentário do item na fila ficou "Evento finalizado na Agenda."). O código da API segue `cumprida`: é contrato, não texto.
- **O fundo do evento ganhou coluna própria** ("Fundo", depois de "Evento"); deixou de ser a linha pequena sob o título.
- **A coluna "Evidência" saiu da lista.** A evidência fica só na ficha do vencimento (documentos ligados, "Anexar evidência").

### Textos de Aprovações e da Agenda, e o sino de notificações (27/11/2026)

- **Aprovações:** o estado vazio da visão "Pendentes" passa a dizer **"Nada Aguardando Aprovação"**, sem texto de apoio (saiu "Um pedido de estorno do livro aparece aqui…").
- **Agenda: "Obrigações" virou "Eventos"** nos textos da tela: a visão, o botão ("Novo evento"), o formulário ("Criar evento"), as colunas, os vazios e as mensagens de erro da API. Os nomes técnicos (`obrigacao`, rotas, tabelas) não mudaram.
- **"Sincronizar" da Agenda** faz duas coisas, e é seguro repetir: cria os vencimentos de cada evento pela regra, até 400 dias à frente, e abre na fila da área dona o vencimento que entrou na janela de antecedência (dias úteis antes do prazo, 10 por padrão). Roda sozinho depois de cada criação ou encerramento de evento. Como o que entra na janela muda com o passar do tempo, sem ninguém mexer, **a sincronização virou automática e o botão saiu da tela** (27/11/2026): o servidor sincroniza ao subir e **de hora em hora** (`task/agenda/scheduler.ts`, iniciado no `server.ts` depois de carregar os feriados, porque a janela conta dias úteis). Uma rodada não começa por cima da anterior, erro vai para o log sem derrubar o servidor, e só se registra a rodada que mudou algo. Vale também com mais de um servidor, porque a sincronização é idempotente. A rota `POST /task/agenda/sync` e `npm run agenda:sync` ficam para uso manual do administrador.
- **Sino de notificações** (antes desligado, "em construção"): mostra os **alertas de quem está logado**, calculados na hora por `GET /task/alerts`, sem tabela nova nem migration.
  - **O que entra:** tarefa ou vencimento da Agenda aberto, com prazo vencido, hoje ou nos próximos 5 dias úteis, que **está com a pessoa** ou que **ela criou à mão** (origem "Atividade"; a pendência que a ingestão abre leva o nome de quem carregou o arquivo e só alerta se estiver com ele); vencimento de **evento criado pela pessoa** que ainda não virou tarefa dela; **pedido de aprovação que espera a decisão dela** (tem a capacidade do tipo e não foi quem pediu); **pedido dela que outra pessoa decidiu** nos últimos 7 dias.
  - **Gravidade:** alta (vencido ou hoje), média (aprovação a decidir, pedido devolvido), baixa (chegando, pedido aprovado). A lista vem ordenada por gravidade, prazo e data.
  - **Lido:** guardado no navegador (`localStorage`, validado com Zod). O id do alerta muda quando o estado muda (de "vence hoje" para "atrasada"), então volta a ser novo; o que se resolveu some e sai do guardado. O número no sino é o de não lidos; há "Marcar todas como lidas" e **"Limpar lidas"** (27/11/2026), que esconde da lista os já lidos para ela não ficar longa. Os limpos ficam guardados à parte no navegador (`highpar.alertas.limpos`); o alerta limpo que mudar de estado (outro id) volta como novo, e o que se resolveu sai do guardado.
  - **Atualização:** ao entrar, a cada minuto, ao voltar para a aba e ao abrir o sino.
  - **Ainda não entram:** quebra nova num fundo da pessoa, arquivo atrasado e "tarefa atribuída a você por outra pessoa" (pedem registro do que já foi visto no servidor). Regras puras em `alertRules.ts`, com testes.
  - **Tela:** componente `NotificationBell` (shared, com story) e módulo `task/alerts` (serviço, hook `useAlerts`, utilitários do lido).

### Agenda e histórico dentro do fundo (17/12/2026)

- **A Agenda também mora no fundo:** Gestão › Fundos › (fundo) › **Governança › Agenda** é a Agenda de Atividades filtrada pelo fundo (a API já filtrava por `fundo_id`), sem o seletor de fundo, com o **Novo evento** já no fundo. É a mesma série e a mesma ocorrência vistas por outro caminho: finalizar numa tela vale na outra, e nada se copia.
- **Histórico do fundo** (Governança › **Histórico**, `GET /task/agenda/history?fundo_id=`): a linha do tempo de tudo que já aconteceu, com filtro. Traz **todos** os documentos (cada versão de regulamento e contrato, fato relevante, ata, relatório gerencial, os vencidos e os retirados, com a situação de hoje e o arquivo), os vencimentos que já passaram (finalizado, cancelado, atrasado) e a vida dos eventos (criado, encerrado com o motivo). O vencimento pendente que ainda não venceu continua só na Agenda.
- **Cadastro só com o vigente:** a aba Documentos da ficha do fundo passou a mostrar **só o que vale hoje**, e diz quantos ficaram de fora (comunicados, versões anteriores, vencidos, retirados) com o caminho para o Histórico. `GET /registration/funds/:id/documents` aceita `?exibir=vigentes|todos` (padrão `vigentes`).
- **O que é "vigente"** (decisão de 17/12/2026, uma regra só em `shared/domain/fundDocuments.ts`): comunicado é fato com data e nunca vale nem é substituído; regulamento, contrato, política, parecer e laudo têm versões, e vale a de data mais nova do mesmo tipo (no contrato, da mesma contraparte; em "outro contrato" e "outro documento", um por título); passou da validade, é vencido; retirado com motivo não vale. Como o Cadastro não pede a contraparte, dois contratos do mesmo tipo guardados por lá (por exemplo, dois consultores) se substituem: para os dois valerem, guarde o documento pelo Histórico do fundo, que pede a contraparte do contrato.
- **Tipo novo:** `relatorio_gerencial` (grupo comunicado), nas duas listas de tipos (Cadastro e Agenda).
- **Guardar documento no Histórico** (mesmo dia): o botão do Histórico sobe o documento já no fundo (`POST /task/agenda/documents`, `gerir_agenda`), com contraparte e vigência no contrato. O Cadastro segue guardando por `editar_cadastro`, sem contraparte (pendente, se for preciso).

### Agenda, histórico e documentos também na gestora e no ativo (17/12/2026)

- **Sujeito da agenda:** `obligation_series` passou a ter exatamente um entre `fund_id`, `manager_unit_id` (a gestora, unidade da organização) e `instrument_id` (CHECK `obligation_series_one_subject_check`; `class_id` só com o fundo). `manager_documents` e `instrument_documents` ganharam `occurrence_id` (a evidência de um vencimento). Migration `20261217133622_governance_manager_and_instrument`.
- **API:** `GET /task/agenda/history`, `GET /task/agenda/overview`, `GET`/`POST /task/agenda/series` e `POST /task/agenda/documents` aceitam `fundo_id`, `gestora_id` ou `ativo_id` (history e criação pedem exatamente um); a opção `tipos_documento_gestora` e `tipos_documento_ativo` lista os tipos de cada um. O arquivo e a retirada (`GET .../documents/:id/file`, `POST .../withdraw`) servem aos três tipos de documento; o arquivo da gestora pede `editar_cadastro` ou `gerir_agenda`.
- **Cadastro só com o vigente:** `GET /registration/managers/:id` e `GET /registration/instruments/:id/documents` aceitam `?exibir=vigentes|todos` (padrão `vigentes`), trazem a `situacao` de cada documento e `fora_de_vigencia` (vencidos, substituidos, retirados, comunicados).
- **Decisões:** gestora e ativo não têm modelos de obrigação; o documento deles exige arquivo; a gestora segue o escopo por gestora e o ativo não tem escopo (como no Cadastro de instrumentos). Ficam de fora, por ora, os contratos a vencer e as liquidações (só do fundo) e o alerta de validade de seguro e certidão na Agenda da gestora.

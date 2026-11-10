# Pedido de base — Atividades: Agenda, Aprovações, Solicitações e o que falta de Minhas tarefas

Escrito em 09/11/2026. Resposta esperada: o pacote de migração, a guardar em
`docs/migracao/pacotes/atividades.md`, com o código em `docs/migracao/pacotes/atividades/`.

O que já veio em pacotes anteriores, e por isso aqui só se pede o que falta:

- **Pacote filas-de-atividades:** as regras da fila e das atividades (`lib/tarefas-*`, §26), os
  13 testes e a esteira na fila. A Filas por área e as Pendências de dados já existem na
  plataforma nova.
- **Pacote dashboard-geral:** `statusVigencia` (`governanca-helpers`) com os 13 testes. As
  contagens: 1 obrigação em `fund_events` (Auditoria Anual do DAMA) e 0 em `fund_documents`.

```markdown
## Pedido de base — Atividades (Agenda, Aprovações, Solicitações e Minhas tarefas)

Estou construindo a seção **Atividades** na plataforma nova. As páginas
(docs/referencia/arquitetura-de-paginas.md) são todas sobre o mesmo objeto, a **atividade**:
ela tem dono ou fila, prazo e origem. O domínio é `task`.

| Página | Rota | Pergunta | Conteúdo | Ações |
| --- | --- | --- | --- | --- |
| Minhas tarefas | `/atividades` | O que é meu, e até quando? | Tudo atribuído à pessoa: tarefas, etapas da esteira, aprovações, pendências; lista ou quadro | Concluir, delegar, devolver à fila |
| Aprovações | `/atividades/aprovacoes` | O que espera o meu segundo olho? | Evento manual, preço manual, estorno, metodologia, operação dentro da alçada; com o antes, o depois e quem pediu | Aprovar, devolver com motivo |
| Agenda | `/atividades/agenda` | O que vence ou acontece nos próximos dias? | Obrigações regulatórias, assembleias, contratos a vencer, eventos de ativos, liquidações; calendário e lista | Nova obrigação; anexar evidência |
| Solicitações | `/atividades/solicitacoes` | O que outras áreas e pessoas de fora pediram? | Pedidos internos e externos com triagem, responsável e prazo | Nova solicitação; converter em tarefa |

Na plataforma nova já existem:

- **A fila:** o item tem origem tipada (pessoa, esteira, ingestão, cadastro, reconciliação),
  uma máquina de estados, um evento por mudança e prazo em dias úteis.
- **A esteira de operações:** cada etapa abre o seu item na fila.
- **O livro de transações:** o estorno existe, mas ainda sem segunda pessoa.
- **A organização** (áreas e mesas) e o **cadastro de fundos**.

Pelo mapa de módulos, o equivalente no Sistema Asset é:

- Agenda: `lib/governanca-*`, `tests/governanca.test.ts` (§25); a aba Governança do fundo;
  `fund_events`, `fund_documents`;
- Minhas tarefas: `lib/tarefas-*` (§26), já recebido. Falta a recorrência (regra 10).
- Aprovações e Solicitações: não achei no mapa. Diga se existe algo equivalente.

Preciso do pacote de migração deste tema, no modelo "Pacote de migração":

1. **Regras de negócio** que valem hoje, cada uma com a seção do AGENTS.md e o caso real.
2. **Funções puras e testes:** o código completo de `governanca-*` e dos testes; e o trecho de
   `tarefas-*` da recorrência, se não veio no pacote anterior.
3. **Modelo de dados atual e o que é dado manual**, com contagem:
   - `fund_events` (obrigações);
   - `fund_documents` (contratos e documentos);
   - assembleias, se houver;
   - o que mais a Agenda e a aba Governança usam.
4. **Fontes:** de onde vêm as obrigações (calendário CVM, ANBIMA, regulamento, digitadas) e os
   documentos.
5. **Números de aceitação:** as obrigações e os documentos reais, com datas e situação.
6. **Armadilhas.**
7. **O que NÃO trazer.**

Perguntas específicas desta funcionalidade:

- **Agenda e governança:**
  - que tipos de obrigação existem (regulatória CVM e ANBIMA, assembleia, auditoria, informe,
    contrato) e quem os define;
  - como é a recorrência (anual, mensal, por regulamento): a próxima ocorrência nasce de quê?
  - o que é "evidência" (arquivo, link, texto) e onde fica guardada;
  - como `statusVigencia` se aplica a contrato e a obrigação;
  - quem é o dono de cada obrigação, e se ela vira atividade com prazo;
  - se há alerta antes do vencimento, e com quantos dias;
  - assembleias: existe cadastro? Pauta, convocação, ata, quórum?
  - eventos de ativos e liquidações: aparecem hoje em alguma agenda? De onde vêm?
- **Aprovações (segundo olho):**
  - existe hoje alguma ação que pede uma segunda pessoa (estorno, preço manual, evento, carteira
    manual, metodologia)? Como funciona: pedido, aprovação, recusa, quem pode?
  - se não existe, o que quase deu errado por faltar.
- **Solicitações:**
  - existe hoje algum registro de pedido de outra área ou de fora (cotista, administrador,
    auditor, regulador)? Onde (e-mail, planilha, tarefa)?
  - o que se pede com mais frequência e quem atende.
- **Minhas tarefas:**
  - a regra completa da recorrência (regra 10 do pacote filas-de-atividades) e o código;
  - existe "delegar para uma pessoa" (não só devolver à fila)? Quem pode?
```

# 0003. Livro de transações (IBOR); o administrador é o ABOR

- Estado: substituída em parte pelo adendo de 14/12/2026 (o livro saiu do sistema)
- Data: 2026-11-03

## Contexto

No Sistema Asset, a posição é a foto que o administrador manda em D+1, e a operação é deduzida da variação de quantidade entre duas fotos. Os erros que isso causou:

- R$ 26 mi de vendas fantasmas no DAMA em agosto;
- lotes do mesmo CRI contados como compra e venda;
- amortizações invisíveis;
- um extrato que é dedução, não registro.

## Decisão

- A posição do **IBOR** (livro da gestora) é **calculada** a partir de três coisas: saldo inicial, transações (boletas, aplicações e resgates, despesas, provisões) e eventos aprovados. Ela nunca é editada nem deduzida.
- O livro **só recebe acréscimos**. Corrigir é estornar e lançar de novo, com motivo.
- O XML do administrador é o **ABOR**: entra pela ingestão e é **reconciliado** contra o IBOR, linha a linha. Quando bate, o dia ganha o carimbo de oficial. Quando não bate, abre uma **quebra** com dono e prazo.
- Uma operação que o administrador trouxe e o livro não conhece também é uma quebra: é o aviso de "operação fora da esteira".
- Antes da **data de corte** de cada fundo, o passado vem de fotos (XML e memória de cálculo) e é marcado como **reconstrução**.

## Consequências

- A mesa e o backoffice passam a lançar boletas e passivo no sistema. Sem isso a decisão não se sustenta, e esse é o maior risco do projeto.
- Para não redigitar, a boleta nasce da esteira e há importação da nota de corretagem e do arquivo da CETIP.
- O extrato do fundo é o próprio livro.
- A cota gerencial (shadow NAV) passa a existir e é comparada com a oficial todo dia.

## Adendo (2026-11-04) — como as carteiras passam a nascer

Decisão do usuário, depois de comparar as alternativas (fotos com mais fontes; livro com cota
gerencial; híbrido):

- **O livro da gestora é o caminho para todos os fundos.** A carteira diária deixa de ser
  montada pelo backoffice, seja por XML, memória de cálculo ou carteira manual: ela é
  calculada a partir de:
  - saldo inicial;
  - boletas;
  - eventos aprovados;
  - aplicações e resgates;
  - provisões;
  - preços.
- **A cota calculada é gerencial.** Ela vira oficial quando confere com a cota do
  administrador, por qualquer uma das duas fontes:
  - o XML ANBIMA, quando o administrador manda;
  - o informe diário da CVM (dados abertos), que todo fundo tem, inclusive os que só
    tinham memória.
- **Data de corte por fundo:** o último dia da reconstrução que concilia. Antes dele, as
  carteiras são reconstrução (pacote carteiras-reconstrucao); a partir dele, o livro. O
  saldo inicial é uma foto, a única permitida: cada linha da carteira do corte vira um
  lançamento de saldo inicial, marcado como reconstrução.
- **A carteira manual vira lançamento de ajuste com aprovação**, nunca carteira digitada.
- **A memória de cálculo deixa de existir** para o fundo que entra no livro.
- **Piloto: DAMA FII.** Tem XML regular do BTG para conferir, poucas operações, memória até
  24/09/2026 e o caso real do ajuste de liquidação.

## Adendo de 19/11/2026 — carteira paralela da Gestão Diária

A projeção parte da última carteira publicada anterior à data e aplica a variação
dos lançamentos conhecidos no livro. O XML e essa projeção são os dois lados da
comparação. A publicação do consolidado revisado segue a aprovação do ADR 0007.

## Adendo de 11/12/2026 — o livro de toda classe está aberto

O livro de toda classe vale desde **01/12/2026**, sem exigir carga de saldo inicial para ler:
o extrato e a posição do livro de uma classe sem corte próprio abrem vazios, em vez de errar
com `LIVRO_NAO_ABERTO`. A classe que teve o saldo inicial carregado (piloto DAMA, corte de
24/09/2026) segue o corte dela. Lançar boleta e calcular a cota gerencial continuam pedindo o
saldo inicial carregado, porque sem ele o livro não tem posição para vender nem valorizar.

## Adendo de 14/12/2026 — o livro de transações e a carteira paralela saíram do sistema

Decisão do usuário: o livro (IBOR) e a carteira paralela eram complicados demais para o estágio
manual do projeto, que ainda não tem a sofisticação que os justificaria. **Fica valendo só o que
vem do administrador**: a carteira que sobe pelo XML, com a validação, os ajustes justificados do
analista, a carteira manual e a publicação direta (ADR 0007, adendos de 13 e 14/12/2026).

O que **sai**: lançamentos, pernas, corte e saldo inicial do livro; a cota gerencial e a
hierarquia de preços que a avaliava; a carteira paralela e a comparação com o XML; a
Conciliação (execuções, quebras e investigação), que só comparava o livro com o administrador; e
a postagem de eventos de cota e de ativo no livro. As tabelas foram removidas por migration
(os dados do livro, que só existiam no banco local, foram descartados).

O que **fica**, com outra forma:

- **Boleta** (`boletas`): o registro de uma compra ou venda de ativo, com documento de origem,
  que o backoffice lança. Não move carteira nem caixa. Fica `registrada` até a carteira do XML
  mostrar a operação, `cumprida` quando uma movimentação a confirma e `cancelada` (com motivo)
  se foi lançada por engano. Aplicação e resgate de cotistas seguem pelos fluxos de capital.
- **Movimentação realizada** (`fund_movements`): a compra ou venda que o analista **confirma ao
  subir a carteira**. A leitura do XML apenas **sugere** ("Sugestão de Leitura de Movimentação
  Realizada"): se a quantidade de um ativo subiu ou caiu desde a carteira publicada anterior,
  provavelmente houve compra ou venda. O analista decide, para cada sugestão, se foi movimentação
  (entra no histórico em Fundos › Movimentações e pode cumprir uma boleta, ou registrar a que
  faltava) ou **evento** (vencimento, amortização, bonificação, grupamento, desdobramento ou
  outro), que fica guardado com o tipo e os detalhes em `position_events` (ADR 0007, adendo de
  15/12/2026).
  Nenhuma sugestão passa sem decisão. A movimentação não se apaga: anula-se, com motivo, e a
  boleta que ela cumpriu volta a ficar registrada. Anular a carteira publicada anula as
  movimentações que ela confirmou.
- **Aviso de boletas na análise**: ao subir a carteira, as boletas registradas da classe desde a
  carteira anterior aparecem com o cruzamento (a carteira mostra a operação, em outra quantidade,
  ou não mostra) para o analista validar se se cumpriram.
- Eventos de cota e de ativo continuam como registro aprovado, sem lançar em livro nenhum.

Isto revisa a regra de dado "nunca deduzir operação da diferença entre duas fotos": a diferença
entre fotos continua **não** criando operação sozinha. Ela é só uma **sugestão**, e a operação
nasce da decisão registrada do analista, com autor e data (AGENTS.md, regra de dado 1).

## Adendo de 15/12/2026: boleta editável

A boleta _registrada_ pode ser corrigida (`PATCH /investment/movements/boletas/:id`, capacidade
`lancar_boleta`, motivo obrigatório). A boleta continua sem exclusão física: a correção atualiza o
registro e acrescenta uma linha em `boleta_revisions` (antes e depois só dos campos mudados, motivo,
autor e hora). Boleta cumprida por uma movimentação ou cancelada não se edita (cancela-se ou
anula-se, como antes), e a boleta ligada a uma operação da esteira não muda tipo, classe nem ativo,
porque a conferência já os leu.

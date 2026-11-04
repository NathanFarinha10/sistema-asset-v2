# 0003. Livro de transações (IBOR); o administrador é o ABOR

- Estado: aceita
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

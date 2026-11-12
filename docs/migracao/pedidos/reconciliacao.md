# Pedido de base — Reconciliação do livro com o administrador

Escrito em 11/11/2026. Resposta esperada: o pacote de migração, a guardar em
`docs/migracao/pacotes/reconciliacao.md`, com o código em `docs/migracao/pacotes/reconciliacao/`.

O que já veio em pacotes anteriores, e por isso aqui só se pede o que falta:

- **Pacote ingestao-xml-anbima:** o leitor do XML, a carteira do administrador guardada como
  chegou e a regra de que a diferença entre dois XMLs é quebra, não operação.
- **Pacote livro-e-cota-gerencial:** o livro aberto para o DAMA no corte de 24/09/2026, a
  boleta, o estorno, a hierarquia de preços e a cota gerencial com selo (confere com a
  oficial dentro de 1 pb, ou é quebra). As quatro decisões pendentes daquele pacote continuam
  abertas.
- **Pacote carteiras-reconstrucao:** as 5.303 movimentações detectadas (`asset_trades`) não
  foram trazidas: são dedução por foto.

```markdown
## Pedido de base — Reconciliação (livro da gestora × carteira do administrador)

Estou construindo a página **Operação › Backoffice › Reconciliação**
(`/operacao/backoffice/reconciliacao`, domínio `investment`, módulo `reconciliation`) na
plataforma nova. A pergunta da página é "O nosso livro bate com o do administrador?", e o
conteúdo são as quebras por fundo, linha e valor, com idade e causa. As ações são resolver,
justificar e abrir chamado ao administrador.

Na plataforma nova já existem:

- **O livro de transações** (só de acréscimo), aberto para o DAMA FII com saldo inicial em
  24/09/2026; boleta de compra, venda, aplicação e resgate; estorno com aprovação.
- **A carteira do administrador** (XML ANBIMA e memória de cálculo), guardada como chegou,
  bitemporal, com cada linha ligada ao instrumento do cadastro.
- **A cota gerencial**, calculada do livro com a hierarquia de preços, com o selo "oficial"
  quando confere com a cota do XML dentro de 1 pb e "quebra" acima disso.
- **A fila de pendências** com dono, e o cadastro com correspondência de códigos por fonte.

O que falta, e é o que este pedido cobre: comparar o livro com a carteira do administrador
**linha a linha** (posição, quantidade, preço, valor, caixa, provisões, a pagar e a receber,
cotas emitidas, PL), dar a cada diferença uma **causa** e tratá-la como pendência.

A regra que não se quebra na plataforma nova: **operação não se deduz da diferença entre duas
fotos**. A diferença é uma quebra a investigar; quem cria o lançamento é uma pessoa, com
documento.

Pelo mapa de módulos, o equivalente no Sistema Asset é:

- `lib/carteira-comparacao.ts` (comparação D-1);
- `lib/asset-trades-*` e `tests/asset-trades.test.ts` (§27): a detecção de negociações, que
  aqui sobrevive só como **verificação** (sugerir a causa de uma quebra);
- Trading › Conferência da carteira (operações "fora da esteira");
- `lib/fechamento-types.ts`, `components/fechamento-do-dia.tsx`, `tests/fechamento.test.ts`:
  o que o fechamento considerava "conciliado".

Preciso do pacote de migração deste tema, no modelo "Pacote de migração":

1. **Regras de negócio** que valem hoje, cada uma com a seção do AGENTS.md e o caso real que a
   motivou.
2. **Funções puras com teste** que valem portar, com o teste junto. Do que não tem teste,
   descreva a regra em palavras.
3. **Modelo de dados** envolvido e quantas linhas há em cada tabela.
4. **Dados lançados à mão** que só existem aí (justificativas, conferências, observações).
5. **Dados derivados** que não se importam.
6. **Números de aceitação:** casos reais, com fundo, data, linha e valores dos dois lados.
7. **O que não trazer**, e por quê.

Perguntas específicas:

1. **O que `carteira-comparacao` compara?** Quais campos (quantidade, PU, valor, taxa), com
   que chave casa a linha de um dia com a do outro (ISIN, código, nome, chave provisória) e o
   que faz com a linha que só existe de um lado.
2. **Há tolerância?** Em quantidade, em PU, em valor; absoluta ou relativa; por tipo de ativo.
   De onde saíram os números.
3. **Que causas de diferença o sistema conhece?** Compra, venda, vencimento, amortização,
   juros, evento de cota, marcação, troca de código, grupamento, liquidação em trânsito,
   erro do administrador. Para cada uma, como `asset-trades` a distinguia das outras e em
   que casos errava. Preciso dos casos reais de falso positivo e de falso negativo.
4. **O par mínimo de uma negociação detectada:** que evidência o detector usava (variação de
   quantidade com PU estável, caixa que se move no valor certo) e o que ele não conseguia
   ver.
5. **Caixa, a pagar e a receber:** como o sistema conferia o caixa de um dia com o do dia
   anterior mais as movimentações? Existe essa conta em algum lugar, ou só a posição era
   comparada?
6. **Provisões e despesas:** como apareciam na comparação (taxa de administração, gestão,
   custódia, auditoria)? A provisão que cresce todo dia era tratada como diferença?
7. **Fundo da casa dentro de fundo da casa** (a Senior V e a Mezanino I do FII HIGH no DAMA,
   a linha "a receber" da MZ no XML do BTG): como a comparação tratava a cota que vem com
   ISIN de preenchimento ou como provisão em vez de posição?
8. **Dias sem carteira e carteiras fora de ordem:** o que a comparação fazia quando faltava
   um dia, quando chegavam duas carteiras do mesmo dia (XML e memória) ou quando uma carteira
   antiga era reimportada?
9. **Conferência da carteira (operações fora da esteira):** qual era a regra para dizer que
   uma operação detectada correspondia a uma operação da esteira (ativo, data, quantidade,
   valor, janela de dias)? Quantas ficaram sem par, e por quê?
10. **Fechamento:** o que exatamente `montarFechamento` exigia para dar o dia como
    conciliado, e quais itens do checklist dependiam de pessoa.
11. **Casos reais para o conjunto-ouro:** três a cinco dias de um fundo (de preferência o
    DAMA, entre julho e setembro de 2026) em que a carteira mudou por motivos diferentes
    (uma compra, uma venda, um rendimento, uma amortização, só marcação), com as duas
    carteiras e o que de fato aconteceu.
12. **Armadilhas conhecidas** da comparação e da detecção, além das já registradas (§27).
```

Cole este pedido no chat do Claude Code aberto no repositório **Sistema Asset** e traga a
resposta (o pacote de migração) para o chat da plataforma nova.

## O que depende de fora do sistema anterior

A reconciliação só roda com dado real quando houver carteira do administrador depois do corte.
Hoje não há carteira do DAMA depois de 24/09/2026 na plataforma nova, e as decisões pendentes
do pacote livro-e-cota-gerencial seguem abertas (de onde vêm as notas e quem lança; taxas e
base no regulamento; rendimentos de julho a setembro; a classificação da MZ no XML do BTG).
Os pedidos externos estão em `docs/migracao/pacotes/livro-e-cota-gerencial/pedidos-externos.md`.

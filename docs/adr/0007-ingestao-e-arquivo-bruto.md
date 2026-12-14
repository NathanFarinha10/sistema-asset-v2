# 0007. Ingestão por pipeline e arquivo bruto imutável

- Estado: aceita
- Data: 2026-11-03

## Contexto

No Sistema Asset, cada fonte entrava do seu jeito: o XML por uma action, a memória de cálculo lida no navegador, o painel de CCIs por conversor próprio. Os problemas:

- PDFs e fotos ficavam dentro do banco;
- um leiaute novo virava erro na tela, ou dado errado em silêncio;
- a memória de 43 MB travava o navegador.

## Decisão

- Toda fonte passa pelo mesmo pipeline:
  1. receber;
  2. **guardar o bruto** (armazenamento de objetos, com hash; o repetido é descartado);
  3. ler com o **parser da fonte e do leiaute** (versionado);
  4. normalizar para o modelo comum;
  5. **validar**;
  6. **casar com o cadastro**;
  7. publicar no núcleo;
  8. disparar os recálculos.
- O processamento é **assíncrono**, numa fila com reexecução e idempotência. A tela nunca espera um parser.
- O que não fecha (leiaute novo, regra violada, sem par) vira **pendência** em Atividades › Pendências de dados, com dono e SLA. Resolvido, o mesmo arquivo bruto é reprocessado.
- Cada fonte tem um **contrato**: o que traz, quando deve chegar, quem é o dono e qual leiaute. Arquivo atrasado gera alerta.
- As regras sobre dado de entrada aprendidas no sistema anterior viram **validações**, cada uma com teste e com o arquivo que a provocou.

## Consequências

- Reprocessar é barato e seguro, e o histórico de cada número aponta para o arquivo de origem.
- O armazenamento de objetos é obrigatório desde o começo (o HighSDK já traz Azure Blob).
- Documentos (laudos, contratos, fotos) usam o mesmo armazenamento, com metadados no banco.

## Adendo de 19/11/2026 — primeira etapa de Carteiras

- A faixa de Operação › Carteiras oferece **Arquivos de Carteira**. O usuário consulta o
  histórico ou usa **Nova carteira**, escolhe o XML ANBIMA, revisa os resultados e decide
  se quer salvar. A validação mostra os valores declarados e calculados no próprio XML.
- A prévia não grava. A confirmação preserva o bruto, a origem e as versões já existentes.
  Uma recusa pode ser registrada como arquivo, sem gerar carteira. Divergências internas e
  problemas de cadastro continuam identificados no histórico e geram pendências conforme o
  pipeline existente.
- A aba Carteira do fundo mostra as posições históricas por classe e data. Livro, transações
  e reconciliação saem da navegação do fluxo. Os registros, as APIs e os endereços diretos
  desses módulos são preservados para os vínculos existentes.

## Adendo de 19/11/2026 — Gestão Diária e publicação com aprovação

- A operação escolhe fundo, classe e data. Os dias úteis posteriores à base histórica
  e os dias com XML em revisão permanecem na fila enquanto não forem publicados. A data explícita permite
  consultar outros dias ou iniciar uma classe sem histórico.
- A prévia de Gestão Diária associa o XML a uma classe e data, guarda o original e
  congela a leitura em uma revisão. As posições publicadas da classe continuam disponíveis
  durante a conferência.
- A carteira paralela usa a última posição publicada anterior à data e a variação dos
  lançamentos do livro até o dia, incluindo efeitos de registros e estornos conhecidos
  depois da versão-base. Os preços seguem a hierarquia existente. A projeção exclui os
  preços do XML do administrador da própria data comparada.
- A decisão do usuário é partir do XML para o consolidado. Ajustes de posição, valor
  e saldo exigem motivo. O motor calcula PL e cota e aplica as verificações existentes.
  A diferença entre as fontes não gera transação. Sem posição anterior, a tela identifica
  a primeira carteira e permite validar o XML e encaminhá-lo com justificativa.
- Um pedido de publicação guarda entradas da comparação, versão dos métodos, valores
  propostos e ajustes. A outra pessoa aprova em Atividades › Aprovações. A aprovação
  revalida a versão e publica no histórico em transação, com autoria e data. Se o XML
  ou as entradas da projeção mudaram, o pedido precisa ser revisto. A versão anterior
  permanece disponível pela data de conhecimento.

## Adendo de 13/12/2026 — Nova Carteira: data do XML, lote histórico, carteira manual e publicação direta

- **A data vem do XML.** O analista sobe o arquivo, o sistema lê a data e ele só a confirma. O
  modo normal recusa o XML cuja data difere da confirmada.
- **Publicação sem aprovação de terceiro.** Quem revisa publica (`POST /daily/reviews/:id/publish`).
  A revalidação da versão e as verificações obrigatórias do consolidado continuam. O retrato do
  que foi revisado (ajustes, consolidado, comparação e demonstrativo) fica guardado na própria
  revisão (`input.publicacao`), no lugar do payload do pedido de aprovação. Os pedidos antigos
  ainda pendentes continuam sendo executados pelo mesmo executor. **A anulação de carteira
  publicada continua exigindo aprovação de outra pessoa.**
- **Lote histórico** (`POST /daily/historical`, um arquivo por chamada): vale o XML do
  administrador, sem carteira paralela nem ajustes. Não publica carteira que não fecha, de data
  futura, com pendência de leitura ou de dia já publicado pela Nova Carteira; a versão que já
  estava no histórico do dia fica como anterior. Não emite `ingestao.execucao_concluida`, para não
  reavaliar os controles a cada arquivo antigo.
- **Carteira manual** (`modo=manual`): o XML de qualquer data vale para a data escolhida, marcado
  por um aviso `carteira_manual` e por `manual` no rascunho (arquivo e data de origem). Ajuste
  novo `novo` inclui um ativo do cadastro com quantidade, preço e valor. Sem migration: a marca
  mora no JSON do rascunho.
- **Demonstrativo da consolidação**: motor puro `consolidationStatement` (ADR 0008), com a ponte
  `PL1 − PL0 = q0·(c1 − c0) + (q1 − q0)·c1` (resultado do dia e captação líquida implícita). As
  métricas estão no catálogo.

## Adendo de 14/12/2026 — sem carteira paralela; leitura de movimentações e boletas na análise

O livro de transações e a carteira paralela saíram do sistema (ADR 0003, adendo de 14/12/2026).
A análise da carteira do dia compara o XML **só com a carteira publicada anterior**: o
demonstrativo perde a coluna "Paralela", e a revisão perde as diferenças com o livro, a lista de
ativos sem identificação para a paralela e o ajuste "incluir da paralela". Ficam a validação do
XML, os ajustes justificados (`linha`, `retirar`, `novo`, `saldo`), a carteira manual, o lote
histórico e a publicação direta.

Entram duas leituras na análise, sem mexer na carteira:

- **Sugestão de Leitura de Movimentação Realizada.** Para cada ativo (fora o caixa) cuja
  quantidade mudou desde a carteira anterior, o motor puro `movementSuggestions` (v1.0.0) sugere
  compra (a quantidade subiu) ou venda (caiu), com o preço de referência e o valor estimado.
  Sem carteira anterior não há sugestão. O analista decide cada uma: **movimentação** (vai para o
  histórico do fundo e pode cumprir uma boleta ou registrar a que faltava) ou **ajuste**. A
  publicação exige uma decisão para toda sugestão (`MOVIMENTACAO_SEM_DECISAO`), grava as
  movimentações na mesma transação que a carteira e guarda as decisões no retrato da publicação.
  O lote histórico e o executor do pedido antigo não leem movimentações.
- **Aviso de boletas.** As boletas `registrada` da classe entre a carteira anterior e o dia
  aparecem com o cruzamento (mesmo ativo e sentido): confere, quantidade diferente ou sem
  movimentação no XML. A versão que trava a submissão passa a incluir essas boletas.

## Adendo de 15/12/2026 — eventos tipados, lote histórico sem fechar e ajuste posterior

- **Evento de posição.** A decisão do analista sobre a variação de quantidade que o XML sugeriu é
  `movimentacao` (compra ou venda) ou `evento`, e o evento é de um tipo: `vencimento`,
  `amortizacao`, `bonificacao`, `grupamento`, `desdobramento` ou `outro`. Um tipo não vale pelo
  outro, porque cada um mexe de um jeito na rentabilidade do ativo (o vencimento encerra a
  posição, a bonificação cria quantidade sem custo, o grupamento e o desdobramento só refazem a
  escala). O servidor confere o sentido da quantidade (`EVENTO_INCOMPATIVEL`), o fator do
  grupamento e do desdobramento contra a quantidade lida (`FATOR_OBRIGATORIO`, `FATOR_INCOERENTE`),
  a posição anterior (`EVENTO_SEM_POSICAO`) e a nota de "outro" (`EVENTO_SEM_NOTA`). A regra
  mora em `shared/domain/positionEvents.ts` e em `movementDecisions.ts`.
- **`position_events`** (migration `add_position_events`): fundo, classe, ativo, rótulo, tipo,
  dia da carteira, quantidade antes e depois, fator, valor, nota, a carteira que mostrou o evento
  e a anterior, e a sugestão como foi lida. Grava-se na mesma transação da publicação; só se
  acrescenta, e a anulação da carteira anula os eventos dela (com motivo). A carteira publicada
  antes deste adendo guarda a decisão antiga `ajuste`, lida como evento sem tipo.
- **Lote histórico sem fechar.** A carteira que não fecha consigo mesma é publicada (marca
  `fecha: false` no retrato), em vez de recusada. Recusam-se só a sem cotas, a de data futura, a com
  pendência e o dia já publicado pela Nova Carteira.
- **Ajuste posterior.** A carteira do lote publicada sem fechar (`ajustavel` na revisão) pode ser
  revisada de novo e publicada com ajustes: `publishReview` a aceita, não lê movimentações (como o
  lote) e `publishDailyPortfolio(..., reopen)` fecha o conhecimento da versão anterior e cria a
  nova (ADR 0004). Depois de fechar, a carteira deixa de ser ajustável.
- **Lista de carteiras.** `recentes` na fila (`GET /daily/classes`) traz todas as carteiras da
  classe, sem o corte de 30.

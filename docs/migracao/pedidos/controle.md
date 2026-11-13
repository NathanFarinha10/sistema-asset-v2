# Pedido de base — Controle: Enquadramento, Liquidez e Risco

Escrito em 13/11/2026. Resposta esperada: o pacote de migração, a guardar em
`docs/migracao/pacotes/controle.md`, com o código em `docs/migracao/pacotes/controle/`.

Um pedido só para as três páginas, porque elas leem as mesmas entradas (a carteira do dia, o
cadastro de instrumentos e emissores, o passivo programado). A construção sai em três entregas,
nesta ordem: Enquadramento, Liquidez, Risco.

O que já veio em pacotes anteriores, e por isso aqui só se pede o que falta:

- **Pacote esteira-e-comite:** `compliance-types` e `compliance-helpers` (os modelos de regra e
  a avaliação), `pretrade-*` e os 40 testes. Na plataforma nova, o pré-trade já está portado
  (`investment/trading`): `ruleTemplates`, `evaluateRules`, `portfolioMetrics`,
  `simulatePretrade`, com cinco tipos de regra (mínimo e máximo por segmento, máximo por
  emissor, por indexador e por ativo) e quatro fontes (CVM 175, ANBIMA, regulamento, interno).
  O pacote informou que `compliance_rules` tem **zero** regras de regulamento cadastradas.
- **Ficou pendente daquele pacote:** as funções de concentração interna, de liquidez (D+30,
  ilíquidos) e de cobertura do resgate "são do pacote de risco" e não vieram. Por isso 5 dos 40
  testes do pré-trade (resgate × liquidez) estão parados. Este pedido é o pacote de risco.
- **Pacote dashboard-geral:** a regra de que o painel mostra os desenquadramentos do
  compliance, sem o cálculo.

```markdown
## Pedido de base — Controle: Enquadramento, Liquidez e Risco

Estou construindo as três páginas de **Operação › Controle** que faltam na plataforma nova
(domínio `investment`):

| Onde                     | Rota                               | Pergunta                       | Conteúdo                                                                                             |
| ------------------------ | ---------------------------------- | ------------------------------ | ---------------------------------------------------------------------------------------------------- |
| Controle › Enquadramento | `/operacao/controle/enquadramento` | Alguém está fora das regras?   | Violações ativas e alertas por fundo, regra e severidade; regras CVM, ANBIMA, regulamento e internas |
| Controle › Liquidez      | `/operacao/controle/liquidez`      | Pagamos os resgates?           | Escada de liquidez contra o passivo programado, por fundo; fundos sob pressão                        |
| Controle › Risco         | `/operacao/controle/risco`         | Quanto podemos perder, e onde? | VaR e stress por fundo e mesa; maiores contribuições; cenários                                       |
| Fundo › Risco            | `/operacao/fundos/:id/risco`       | O que pode dar errado?         | Sub-abas Indicadores, Liquidez e Enquadramento do fundo                                              |

Na plataforma nova já existem:

- **A carteira de cada classe em cada dia**, reconciliada com o administrador, com o cadastro
  mestre de instrumentos e emissores (um identificador por coisa) e a mesa de cada ativo.
- **O pré-trade portado do pacote da esteira:** `ruleTemplates(perfil)`, `evaluateRules`,
  `portfolioMetrics` e `simulatePreTrade`, com os tipos de regra `segment_min`, `segment_max`,
  `issuer_max`, `indexador_max` e `asset_max`, a tolerância de 0,1 p.p. e os modelos (emissor
  até 20%, ativo até 20%, FIDC com 50% em crédito).
- **A cota ajustada por eventos e o motor de performance** (retorno por janela, volatilidade
  anualizada por 252, drawdown máximo, benchmark com vigência).
- **As séries de mercado** (CDI, Selic, IPCA, IGP-M, INCC, dólar, euro) e o calendário de dias
  úteis com feriados.
- **A fila de pendências com dono:** o que não fecha vira pendência, com causa, histórico e
  justificativa aprovada por uma segunda pessoa.
- **O catálogo de métricas:** todo número de tela tem nome, fórmula, unidade, fonte e dono.

A regra da plataforma nova: cada motor é função pura, com metodologia versionada, que grava as
entradas, a versão e a saída. A tela só lê o resultado. O enquadramento do dia, o do pré-trade
e o do simulador têm de ser a **mesma** função.

Pelo mapa de módulos, o equivalente no Sistema Asset é `lib/compliance-*` (§11),
`lib/liquidez-*` e `lib/resgates-*` com `tests/resgates*.test.ts` (§12), e
`lib/relatorio-risco-*` com a aba de risco do fundo.

Preciso do pacote de migração deste tema, no modelo "Pacote de migração":

1. **Regras de negócio** que valem hoje, cada uma com a seção do AGENTS.md e o caso real que a
   motivou.
2. **Funções puras com teste**, com o código e o teste juntos e completos. Em especial:
   - o que `lib/compliance-*` tem além do que já veio (`compliance-actions` e qualquer helper
     novo desde o pacote da esteira);
   - `lib/liquidez-*` inteiro;
   - `lib/resgates-*` inteiro e `tests/resgates*.test.ts`;
   - `lib/relatorio-risco-*` inteiro e o que a aba de risco do fundo calcula;
   - as funções de **concentração interna, liquidez D+30, ilíquidos e cobertura do resgate**
     que o pré-trade chama e que não vieram no pacote da esteira.
3. **Modelo de dados** envolvido (`compliance_rules`, exceções, resgates programados,
   parâmetros de liquidez por ativo ou por tipo, cenários de stress, limites) e quantas linhas
   há em cada tabela.
4. **Dados lançados à mão** que só existem aí: regras de regulamento, limites internos, prazo
   de liquidez por ativo, resgates programados, prazos de cotização e de pagamento por fundo,
   cenários. Com a exportação em JSON.
5. **Dados derivados** que não se importam.
6. **Números de aceitação**, com a data de referência: para cada fundo, as regras avaliadas e o
   resultado de cada uma; a escada de liquidez e a cobertura do resgate; os indicadores de
   risco.
7. **O que não trazer**, e por quê. O mapa já aponta "duas definições de caixa de hoje" na
   liquidez: quais são, onde cada uma é usada e qual é a certa.

Perguntas específicas — Enquadramento:

1. **Quais regras existem de fato?** Além dos três modelos do código, há limite por grupo
   econômico, por tipo de ativo, por partes relacionadas, por fundo investido, por crédito
   privado, por exterior, por derivativo? Mande a lista completa por perfil de fundo (FII, FIDC,
   FIM, FIP, FIAGRO), com a origem de cada limite (artigo da CVM 175 e do anexo, código da
   ANBIMA, regulamento).
2. **O denominador de cada regra:** PL da classe, PL do fundo, ativo total ou carteira sem
   caixa? Para o fundo com várias classes (FII HIGH), a regra vale por classe ou no fundo?
3. **Como o ativo é classificado para a regra** (segmento, emissor, indexador): de que campo
   vem, e o que acontece com o ativo sem emissor ou sem classificação? Conta como violação,
   como alerta ou fica fora?
4. **Look-through:** a cota de fundo investido conta como um ativo do emissor "fundo" ou a
   regra abre a carteira do fundo investido? E a cota de fundo da própria casa?
5. **Severidade e estados:** o que distingue alerta de bloqueante fora do pré-trade? Existe
   "em aproximação" (perto do limite)? Com que margem?
6. **Desenquadramento passivo e ativo:** o sistema distingue o que veio de variação de preço
   ou de resgate do que veio de uma operação? Há prazo de reenquadramento, contagem de dias
   fora, comunicação ao administrador?
7. **Exceção justificada:** a lista `EXCECOES` completa, quem pode justificar, por quanto tempo
   vale e se a justificativa cai quando o número muda.
8. **Histórico:** o enquadramento é recalculado a cada leitura ou fica gravado por dia? Dá para
   saber desde quando um fundo está fora?
9. **Regras do regulamento:** `compliance_rules` estava vazia. Existe em algum lugar (planilha,
   PDF, anotação) o resumo dos limites do regulamento de cada fundo? Se não existe, diga, para
   eu abrir a pendência com o dono certo em vez de inventar limite.

Perguntas específicas — Liquidez:

10. **Prazo de liquidez de cada ativo:** de onde vem (campo do ativo, regra por tipo, volume
    negociado, vencimento)? Qual é a tabela padrão por tipo de ativo? O que é "ilíquido"?
11. **A escada:** quais são os degraus (D+0, D+1, D+5, D+30, D+60, acima), e o ativo entra
    inteiro no degrau do prazo dele ou é fatiado por volume diário negociável?
12. **Caixa de hoje:** as duas definições, com a fórmula de cada uma (disponível, compromissada,
    títulos públicos, cota de fundo de liquidez diária, valores a receber e a pagar,
    provisões).
13. **O passivo:** o que entra do lado das saídas (resgate programado, amortização aprovada,
    rendimento a distribuir, taxas a pagar, chamada de capital a integralizar)? Como o prazo de
    cotização e o de pagamento de cada fundo entram na conta?
14. **Fundo fechado:** o que a liquidez mostra para FII e FIDC sem resgate? Só as obrigações
    conhecidas?
15. **"Fundo sob pressão":** qual é o critério (cobertura abaixo de 1, abaixo de uma folga,
    concentração de cotistas)?
16. **Cenário de resgate:** existe stress de passivo (resgate do maior cotista, de x% do PL)?
    Com que regra?
17. **A regra travada por teste** "a liquidez que paga o resgate não desconta o próprio
    resgate": qual foi o caso real?

Perguntas específicas — Risco:

18. **O que o relatório de risco calcula de fato?** Liste cada indicador com a fórmula:
    volatilidade, VaR (paramétrico, histórico, nível de confiança, horizonte, janela), stress,
    duration, sensibilidade a juros e a inflação, concentração (os 5 e os 10 maiores, HHI),
    exposição por indexador, por emissor, por mesa, por rating, por vencimento.
19. **Sobre que série o risco é medido:** a cota do fundo (ajustada por eventos) ou as posições
    com fatores de risco? Se existe VaR por posição, de onde vêm as volatilidades e as
    correlações?
20. **Cenários de stress:** quais são (choque de juros em pontos-base, de inflação, de câmbio,
    de spread de crédito, de preço de imóvel, de inadimplência), com que valores e quem define.
21. **Crédito:** como entram rating, PDD e inadimplência no risco do fundo? Há perda esperada
    por fundo?
22. **Limites de risco:** existe limite da casa ou do fundo para VaR, concentração ou
    alavancagem? Se não existe, diga.
23. **"Maiores contribuições":** existe contribuição de cada ativo para o risco? Com que
    método?
24. **O que não existe:** se VaR, stress ou sensibilidade não são calculados hoje e só aparecem
    como texto no relatório, diga, para eu marcar como construção nova e não como migração.

Armadilhas:

25. Casos em que o enquadramento, a liquidez ou o risco saíram errados e por quê (ativo
    duplicado por chave, emissor sem CNPJ, caixa contado duas vezes, cota de classe trocada, PL
    zerado, carteira defasada de um fundo no consolidado).
```

Cole este pedido no chat do Claude Code aberto no repositório **Sistema Asset** e traga a
resposta (o pacote de migração) para o chat da plataforma nova.

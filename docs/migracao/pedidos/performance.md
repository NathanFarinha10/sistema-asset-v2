# Pedido de base — Performance e benchmark

Escrito em 12/11/2026. Resposta esperada: o pacote de migração, a guardar em
`docs/migracao/pacotes/performance.md`, com o código em `docs/migracao/pacotes/performance/`.

O que já veio em pacotes anteriores, e por isso aqui só se pede o que falta:

- **Pacote carteiras-reconstrucao:** os eventos de cota (87) e os testes de
  `ajustarCotaPorEventos`. Na plataforma nova, a cota ajustada já existe
  (`investment/events`), e o grupamento passou a ser evento registrado.
- **Pacote dashboard-geral:** `indexReturn` (retorno de um índice entre duas datas, com o pro
  rata die da inflação e o produto da taxa diária) e a regra 15, da janela comparável. Os dois
  já estão portados em `registration/market-references`, com as séries do BCB.

```markdown
## Pedido de base — Performance e benchmark

Estou construindo o **motor de performance** da plataforma nova e as telas que o leem:

| Onde | Rota | Pergunta | Conteúdo |
| --- | --- | --- | --- |
| Controle › Performance | `/operacao/controle/performance` | Quem rendeu quanto contra o benchmark? | Ranking de fundos por janela; atribuição por mesa e por classe de ativo |
| Fundo › Resultados | `/operacao/fundos/:id/resultados` | Quanto rendeu? | Performance contra o benchmark na janela comum; atribuição |

Na plataforma nova já existem:

- **A série de cota de cada classe** (carteira do administrador, XML e memória de cálculo,
  bitemporal), com a quantidade de cotas e o PL de cada dia.
- **Os eventos de cota registrados** (amortização, rendimento, grupamento) e a **cota
  ajustada** por eventos: o passado vai para a escala de hoje. O retorno da série inteira já
  confere com os números que vocês mandaram (HGI ATIV +8,4% para +83,5%; DAMA −18,0% para
  −7,4%; B2C −25,7% para +20,2%; HGAG11 −79,2% para −14,5%).
- **As séries de mercado** (CDI, Selic, IPCA, IGP-M, INCC, dólar, euro), com o retorno de um
  índice entre duas datas e a regra da janela comparável.
- **O catálogo de métricas:** todo número de tela tem nome, fórmula, unidade, fonte e dono.

A regra da plataforma nova: o motor é função pura, com metodologia versionada, e a tela só lê o
resultado. Não há uma segunda definição do mesmo número em outro lugar.

Pelo mapa de módulos, o equivalente no Sistema Asset é `lib/performance-*`,
`janelaComparavel` e `retornoEntre` em `carteiras-helpers`, `computeReturnStats` (usado nos
testes de eventos de cota) e `tests/performance*.test.ts` (§23).

Preciso do pacote de migração deste tema, no modelo "Pacote de migração":

1. **Regras de negócio** que valem hoje, cada uma com a seção do AGENTS.md e o caso real que a
   motivou.
2. **Funções puras com teste**, com o código e o teste juntos. Em especial o **corpo** de
   `computeReturnStats`, `retornoEntre`, `janelaComparavel` e do que mais `lib/performance-*`
   exporta. No pacote de eventos vieram só os testes de `ajustarCotaPorEventos`, sem o corpo;
   aqui preciso dos dois.
3. **Modelo de dados** envolvido (benchmark por fundo, configurações) e quantas linhas há.
4. **Dados lançados à mão** que só existem aí: o benchmark de cada fundo, metas, spreads,
   datas de início de cada série.
5. **Dados derivados** que não se importam.
6. **Números de aceitação:** para cada fundo, o retorno em cada janela e contra o benchmark,
   com a data de referência usada.
7. **O que não trazer**, e por quê.

Perguntas específicas:

1. **Qual é a definição de retorno?** Cota final sobre cota inicial, com a cota ajustada por
   eventos? A "cota inicial" de uma janela é a do último dia antes dela ou a do primeiro dia
   dela? O que acontece quando não há carteira no dia exato (anterior, seguinte, interpola)?
2. **Quais janelas existem** (dia, mês, ano, 12 meses, 24, 36, desde o início, períodos
   fechados) e como cada uma acha a data de início e a de fim? Mês corrente ou mês fechado?
   Dias úteis ou corridos?
3. **Benchmark de cada fundo:** qual é (CDI, IPCA + x%, IFIX, % do CDI), onde está cadastrado
   e desde quando vale. Mande a lista, fundo a fundo e classe a classe. Há fundo sem benchmark?
4. **Benchmark composto:** como se calcula "IPCA + 6% a.a." e "110% do CDI" numa janela (base
   252 ou 365, capitalização diária, pro rata do IPCA do mês em curso, defasagem do IPCA)?
5. **Janela comparável:** quando a série do fundo começa depois ou termina antes da do
   benchmark (ou o contrário), o que a tela mostra? O retorno do fundo na janela dele e o do
   benchmark na dele, ou os dois na interseção?
6. **Estatísticas:** quais são calculadas (volatilidade, drawdown máximo, melhor e pior dia,
   meses positivos, Sharpe, índice de acerto) e com que fórmula: retorno diário simples ou
   log, anualização por 252, período do drawdown.
7. **Lacunas na série:** o que o cálculo faz com um buraco de dias ou de meses (BTowers, de
   2014 a 2017)? Conta como um retorno só, corta a série, avisa?
8. **Classes:** o retorno é por classe. Como se mostra o fundo com várias classes (FII HIGH:
   Subordinada, Mezanino I, Senior I a V)? E a classe encerrada?
9. **Atribuição:** existe atribuição de resultado por ativo, por mesa ou por classe de ativo?
   Se existe, com que método (contribuição = peso × retorno, efeito de quantidade e de preço)?
   Se não existe, diga, para eu não inventar equivalência.
10. **Retorno ponderado e consolidado da casa:** existe retorno da gestora ou de um portfólio
    (vários fundos)? O mapa diz que o consolidado soma fluxos mês a mês e não métricas: qual é
    a regra exata?
11. **Rentabilidade em tabela** (a "lâmina": mês a mês por ano, com o acumulado e o % do
    benchmark): existe? Com que regra para o mês incompleto e para o primeiro mês do fundo?
12. **Armadilhas conhecidas:** casos em que o retorno saiu errado e por quê (evento faltando,
    troca de fonte no meio da série, cota de classe trocada, PL zerado).
```

Cole este pedido no chat do Claude Code aberto no repositório **Sistema Asset** e traga a
resposta (o pacote de migração) para o chat da plataforma nova.

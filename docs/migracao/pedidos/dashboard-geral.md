# Pedido de base — Dashboard Geral

Escrito em 09/11/2026. Resposta esperada: o pacote de migração, a guardar em
`docs/migracao/pacotes/dashboard-geral.md`, com o código em `docs/migracao/pacotes/dashboard-geral/`.

O que já veio em pacotes anteriores, e por isso aqui só se pede o que falta:

- **Pacote livro-e-cota-gerencial:** o fechamento do dia (`montarFechamento`, `diasEntre`,
  `fechamento.test` com 13 testes), a comparação de cota e as taxas (`feeEngine`).
- **Pacote filas-de-atividades:** as pendências de dados e o que o fechamento joga na fila.
- **Pacote carteiras-reconstrucao:** as carteiras por fonte (XML e memória) desde 2021.
- **Pacote esteira-e-comite:** a esteira e o comitê.

```markdown
## Pedido de base — Dashboard Geral

Estou construindo o **Dashboard Geral** na plataforma nova: quatro páginas para acompanhar,
sem operar. Não tem domínio próprio: é composição no frontend, lendo os contratos públicos dos
outros módulos (ADR 0006). Os números vêm de motores puros com metodologia versionada e de um
catálogo de métricas (ADR 0008: nome, fórmula, unidade, fonte, dono).

| Página | Rota | Pergunta | Conteúdo |
| --- | --- | --- | --- |
| Visão da gestora | `/inicio` | Como está a casa hoje, e o que mudou desde ontem? | AUM total e por gestora, mesa e tipo de fundo; receita de gestão; captação líquida; maiores variações do dia; contadores de pendência |
| Mercado | `/inicio/mercado` | O que o mercado fez e espera? | Curvas DI, pré e IPCA; CDI, Selic, IPCA, câmbio; Focus; calendário macro da semana |
| Dia da operação | `/inicio/dia` | O dia fechou? | Arquivos recebidos contra esperados, por fundo e hora; cota oficial contra gerencial; quebras abertas; eventos, liquidações e resgates do dia |
| Painéis salvos | `/inicio/paineis` | O que eu acompanho? | Painéis montados pela pessoa a partir do catálogo de métricas |

Na plataforma nova já existem:

- **Cadastro:** fundos, classes, ativos e emissores, com identidade única (ADR 0005).
- **Carteiras do administrador** (XML ANBIMA e memória de cálculo), bitemporais.
- **Livro de transações e cota gerencial:** o livro só existe no DAMA, por enquanto.
- **Organização e classificação:** gestoras, mesas e classe de ativo de cada posição.
- **Filas de Atividades e esteira de operações.**

Pelo mapa de módulos, o equivalente no Sistema Asset é:

- Big Numbers: `receitaDeGestao`, `captacaoLiquidaMensal` e `gestorasDosFundos` em
  `lib/carteiras-helpers.ts`; `tests/receita-gestao.test.ts`, `tests/gestoras.test.ts` (§24);
- Consolidado: `lib/carteiras-*`, `tests/ativos-consolidados.test.ts` (§18, §23, §24);
- Mercado: `lib/market-*` (índices, Focus, curvas);
- Operacional (fechamento, contratos a vencer, filas, esteira): o painel operacional e
  `components/fechamento-do-dia.tsx`.

Preciso do pacote de migração deste tema, no modelo "Pacote de migração":

1. **Regras de negócio** que valem hoje, cada uma com a seção do AGENTS.md e o caso real.
2. **Funções puras e testes:** o código completo dos helpers e dos testes que os travam.
3. **Modelo de dados atual e o que é dado manual**, com contagem de registros. Inclua as
   séries de mercado guardadas, se houver.
4. **Fontes:** de onde vem cada número de mercado (BCB, ANBIMA, B3, Focus), com a URL ou o
   arquivo, a frequência e um exemplo real.
5. **Números de aceitação:** os Big Numbers reais de uma data de referência, com a entrada
   que os produziu.
6. **Armadilhas.**
7. **O que NÃO trazer.**

Perguntas específicas desta funcionalidade:

- **AUM:**
  - qual é a definição exata?
  - soma o PL de quais fundos e classes?
  - como trata a cota de fundo da casa dentro de outro fundo da casa (dupla contagem)?
  - que data usa quando os fundos estão em dias diferentes?
  - usa o XML ou a memória?
  - como quebra por gestora, por mesa e por tipo de fundo, e de onde vem o "tipo"?
- **Receita de gestão:**
  - a fórmula de `receitaDeGestao`: taxa de quê, sobre qual base, em que período;
  - entra a taxa de performance?
  - é a receita da gestora ou do fundo, e como divide entre gestoras do grupo?
- **Captação líquida:**
  - de onde vem `captacaoLiquidaMensal`: do passivo, da variação de cotas ou da movimentação
    do XML?
  - como trata amortização, rendimento distribuído e evento de cota?
- **Gestoras:** a regra de `gestorasDosFundos` e o caso de fundo com mais de uma gestora.
- **Maiores variações do dia:** existe hoje? É variação de cota, de PL ou de posição? Contra
  o dia útil anterior?
- **Mercado:**
  - quais séries existem (CDI, Selic, IPCA, câmbio, Focus, curvas DI, pré e IPCA)?
  - de onde vem cada uma, em que horário e com que atraso?
  - se é guardada ou buscada na hora, e o que acontece quando a fonte falha;
  - se há calendário macro e de onde vem;
  - se as curvas são interpoladas, e como (vértices, base 252, flat-forward);
  - quais séries a carteira já usa, como o CDI no carrego e a correção pelo IPCA.
- **Dia da operação** (o que não veio no pacote livro-e-cota-gerencial):
  - existe a noção de **arquivo esperado** por fundo, administrador e horário? Quem define?
  - como se cobra um arquivo atrasado, e de quem?
  - quais **eventos, liquidações e resgates do dia** aparecem hoje, e de onde vêm?
  - os **contratos a vencer** do painel operacional: de onde vêm?
- **Painéis salvos e catálogo de métricas:**
  - existe hoje um painel configurável pelo usuário, ou uma lista de métricas com definição?
  - se existe, que métricas têm nome, fórmula e dono;
  - se não, diga quais números o sistema anterior mostra em mais de um lugar com definições
    diferentes (para o catálogo nascer com uma definição por número).
```

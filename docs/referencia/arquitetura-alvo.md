# Plataforma de investimentos multiativos — arquitetura-alvo

Nov 3, 2026 · @Nathan

> **Revisão de 14/12/2026 — o livro de transações saiu.** O usuário decidiu tirar do sistema o livro
> (IBOR), a carteira paralela, a cota gerencial e a Reconciliação: eram complicados demais para um
> sistema que ainda se opera à mão. Onde este documento fala de _livro_, _IBOR_, _ABOR × IBOR_,
> _cota gerencial_, _quebra de reconciliação_ ou _data de corte_, vale o ADR 0003 (adendo de
> 14/12/2026): **a posição é a carteira do administrador**, com a validação e os ajustes
> justificados do analista; a **movimentação** (compra ou venda) é a sugestão que a leitura do XML
> faz e o analista confirma ao subir a carteira; e a **boleta** é um registro de conferência, sem
> efeito na carteira nem no caixa. Os demais pilares (cadastro mestre, tempo duplo, uma definição
> por número, motores puros) seguem valendo. O restante do texto fica como história da decisão.

## Resumo

A plataforma deixa de ser um leitor de arquivos do administrador e passa a ser o **livro de investimentos da própria gestora**. A verdade nasce das transações e dos eventos que a gestora conhece. O XML do administrador vira o que ele é no mercado, uma fonte de **reconciliação**.

Cinco decisões estruturam tudo:

1. **Transação antes de posição.** Posição é calculada a partir de boletas, eventos e saldos iniciais; nunca é deduzida da diferença entre duas fotos.
2. **Um cadastro mestre para tudo que tem nome.** Ativo, emissor, fundo, classe, pessoa, índice: cada um com uma identidade estável e um mapa de identificadores por fonte.
3. **Dado bitemporal.** Todo registro guarda _quando valeu_ e _quando o sistema soube_. Corrigir não apaga; a ata do comitê de março reabre com os números de março.
4. **Uma definição por número.** PL, caixa, exposição e retorno têm uma fórmula só, num catálogo, e toda tela lê dele.
5. **Todo número se explica.** Clicar num valor mostra de onde ele veio: fonte, arquivo, regra, quem corrigiu.

O que se mantém do sistema atual é a organização macro da barra lateral: Dashboard, Atividades, Cadastro, Oportunidades, Operação e Gestão. Dentro dela, o desenho é de uma plataforma multiativos, sem pressupor que crédito privado e real estate sejam o centro.

## Diagnóstico do motor atual

O sistema de hoje funciona porque cada armadilha do dado real ganhou uma regra. São mais de 20 seções de regras no AGENTS.md. O problema é de origem: o sistema foi construído sobre **fotos de carteira** e tenta reconstruir a história a partir delas. Cada regra nova remenda uma consequência dessa escolha.

| Sintoma                         | Caso real                                                                                                                                                       | Causa de fundo                                                                                 |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Negociação inventada ou perdida | R$ 26 mi de vendas fantasmas no DAMA em agosto; lotes do mesmo CRI contados como compra e venda                                                                 | Operação deduzida da variação de quantidade entre duas fotos. A boleta nunca entra no sistema. |
| Ativo sem identidade            | ISIN `BR0000000000`; o código 210100 vale para toda LFT; "FIDC HIGH" eram dois fundos diferentes                                                                | Não havia cadastro mestre; a chave do ativo era o campo que viesse preenchido.                 |
| Retorno errado                  | B2C de −25,7% para +20,2% depois de registrar duas amortizações; grupamento 20:1 do BTowers virou +1.900% num dia                                               | Eventos de cota não chegam no XML; são lançados à mão ou deduzidos.                            |
| O mesmo número com dois valores | Monitor de crédito com R$ 37,7 mi contra R$ 135,4 mi; R$ 90,9 mi sumindo por escolher a carteira por CNPJ e não por classe                                      | Cada tela fazia a própria conta.                                                               |
| Histórico remendado             | Memória de cálculo com leiaute diferente por fundo, fórmula arrastada até a linha 1.048.576, cota negativa de 2014 a 2017, emenda memória/XML com regra própria | A planilha é a única fonte do passado e entra como se fosse arquivo do administrador.          |
| Alimentação instável            | XML que chega dias depois; classe nova sem aviso; nome truncado ("FIM B2C WAREHOUS"); `coupom` que às vezes é juro em reais                                     | Uma fonte só, de terceiros, sem contrato de qualidade e sem fila de exceções.                  |
| Módulos que não conversam       | 28 CCIs da servicer sem par em nenhuma posição; PE imobiliário com projeção própria; imóveis ligados ao fundo e não ao ativo                                    | Cada especialidade criou seu modelo; não há grafo de participação comum.                       |
| Correção que apaga              | Reimportar sobrescreve; o campo só é protegido via `manualKeys`; a exclusão é física                                                                            | Sem bitemporalidade: o dado tem uma versão só.                                                 |
| Leitura cara                    | Cada consolidado lê \~116 mil posições e refaz a conta a cada requisição                                                                                        | Sem modelo de leitura pré-calculado.                                                           |

Nada disso é descuido. É o que se consegue sem livro de transações, sem cadastro mestre e sem tempo duplo. A arquitetura-alvo resolve as três causas, e as regras que hoje vivem espalhadas viram **validações da ingestão**, em vez de exceções dentro do cálculo.

## Princípios

1. **Dois livros, uma reconciliação.** O _IBOR_ é o livro da gestora, atualizado na hora da boleta. O _ABOR_ é o livro oficial do administrador, que chega em D+1. A diferença entre os dois é uma _quebra_, com dono e prazo, e nunca é corrigida em silêncio.
2. **Arquivo bruto é imutável.** Todo XML, planilha, PDF e CSV é guardado como chegou, com hash. Reprocessar é rodar o parser de novo sobre o mesmo arquivo; nunca é pedir o arquivo outra vez.
3. **Fonte declarada, precedência explícita.** Cada campo de cada entidade sabe de onde veio. Quando duas fontes divergem, uma regra por campo decide quem vence (por exemplo, nome do cadastro sobre o nome do XML; saldo da servicer sobre o digitado). A divergência vira exceção quando passa da tolerância.
4. **Tempo duplo em tudo que muda.** Posição, preço, cadastro e cálculo têm data de referência e data de conhecimento. "Como estávamos em 30/06, segundo o que sabíamos em 05/07" é uma consulta, não uma arqueologia.
5. **Cálculo puro, versionado e reproduzível.** Motor de cálculo não lê banco: recebe dados e metodologia e devolve resultado. Cada execução grava entradas, versão da metodologia e saída.
6. **Ler é barato.** Posição diária, PL, exposição e risco ficam pré-calculados em tabelas de leitura, atualizadas por evento. A tela nunca soma 100 mil linhas.
7. **Exceção é trabalho.** O que não fecha vira item numa fila, com responsável, prazo e SLA. Ninguém descobre um problema abrindo uma tela.
8. **Especialidade é módulo sobre o núcleo, nunca um núcleo paralelo.** CCIs, incorporação e derivativos estendem o modelo comum de instrumento, posição e evento. Nenhum deles cria uma carteira própria.

## Visão geral

Seis camadas, e o dado só sobe. A tela nunca fala com a fonte nem com o banco transacional: ela lê o modelo de leitura, e cada número carrega a sua proveniência.

```mermaid
flowchart TB
  F["Fontes: administradores (XML ANBIMA) · B3, CETIP, SELIC · ANBIMA, BCB, CVM · servicer e planilhas · boletas da mesa e do passivo"]
  I["Ingestão: arquivo bruto imutável → parser por fonte → normalização → validação → casamento com o cadastro · fila de exceções"]
  N["Núcleo bitemporal: cadastro mestre · livro de transações · eventos · preços e mercado · grafo de participação · livro do administrador (ABOR)"]
  M["Motores (cálculo puro): posição e valor · cota gerencial · performance · risco · liquidez · crédito · enquadramento · projeção de caixa · receita da gestora"]
  L["Leitura (pré-calculado): posições e PL materializados · catálogo de métricas · proveniência de cada número"]
  E["Experiência: Dashboard · Atividades · Cadastro · Oportunidades · Operação · Gestão · API para portal do cotista, BI e integrações"]
  F --> I --> N --> M --> L --> E
```

_O dado sobe por seis camadas; a tela só lê o que os motores já calcularam. O arquivo do administrador entra como fonte e é conferido contra o livro da gestora (ABOR × IBOR)._

O núcleo é a única camada que guarda verdade. Abaixo dele, tudo é transporte e conferência; acima, tudo é cálculo reproduzível e apresentação. Fluxos de trabalho (esteira, filas, aprovações) atravessam as camadas: a exceção da ingestão, a quebra de reconciliação e o limite estourado viram atividades da mesma fila.

## Ingestão

A Gestão Diária recebe e valida o XML em revisão. O comparativo usa a carteira publicada
anterior; a diferença de quantidade vira a Sugestão de Leitura de Movimentação Realizada, e as
boletas registradas do período aparecem para conferência. O consolidado parte do XML e o
analista o publica na carteira da classe (só a anulação da publicada passa por outra pessoa). O histórico preserva suas fontes e versões
(adendo do ADR 0007).

Toda fonte entra pelo mesmo caminho, e cada fonte tem um **contrato**: o que traz, quando deve chegar, quem responde por ela e quais campos manda. A fonte é tratada como fornecedora, não como verdade.

```mermaid
flowchart TB
  A[Arquivo chega<br/>XML, planilha, PDF, API; com horário esperado] --> B[Guarda o arquivo bruto<br/>hash e versão; repetido é descartado]
  B --> C[Lê com o parser da fonte<br/>um leitor por fonte e leiaute, versionado]
  C --> D[Normaliza<br/>modelo comum: instrumento, quantidade, preço]
  D --> V[Valida<br/>PL fecha, ISIN real, datas]
  V --> K[Casa com o cadastro mestre<br/>identificador por fonte]
  K --> P[Publica no núcleo<br/>registro bitemporal, com proveniência]
  P --> R[Recalcula e reconcilia<br/>motores por evento; IBOR × ABOR]
  C -. leiaute novo .-> X[Fila de exceções<br/>com dono, prazo e SLA]
  V -. regra violada .-> X
  K -. sem par .-> X
  X --> S[Responsável resolve<br/>mapeia código, aprova evento, corrige]
  S -. reprocessa do arquivo bruto .-> B
```

O desvio é a parte mais importante. Hoje, um XML que não fecha, um código sem par ou uma planilha com leiaute novo viram erro na tela ou, pior, dado errado em silêncio. No alvo, viram um item de fila com dono. Depois de resolvido, o mesmo arquivo bruto é reprocessado sem ninguém pedir nada a ninguém.

| Fonte                                                        | Traz                                            | Quando           | Papel no alvo                                                                |
| ------------------------------------------------------------ | ----------------------------------------------- | ---------------- | ---------------------------------------------------------------------------- |
| XML ANBIMA do administrador                                  | Carteira, PL, cota, provisões, despesas         | D+1, com atrasos | ABOR: conferência e carimbo de oficial, não origem da posição                |
| Boletas da mesa (esteira, nota de corretagem, arquivo CETIP) | Operação executada                              | No dia           | Origem da posição no IBOR                                                    |
| Passivo (escriturador, administrador)                        | Aplicação, resgate, cotistas                    | D+0 a D+1        | Livro de cotistas e liquidez                                                 |
| B3, CETIP, SELIC                                             | Preços, proventos, eventos, custódia            | Diário           | Preços e eventos de listados; conferência de custódia                        |
| ANBIMA                                                       | Preços de títulos públicos e debêntures, curvas | Diário           | Hierarquia de preços de renda fixa                                           |
| BCB                                                          | CDI, Selic, IPCA, Focus, câmbio                 | Diário e semanal | Índices e cenários                                                           |
| CVM (dados abertos)                                          | Informe diário, cadastro de fundos, CDA mensal  | Diário e mensal  | Cota de fundos de terceiros e look-through pela CDA; conferência de cadastro |
| Servicer de crédito (painel exportado)                       | Saldo, atraso, parcelas, garantias              | Mensal           | Dados do lastro, com precedência sobre o digitado                            |
| Planilhas de projeto (incorporação)                          | Fluxo mensal, obra, vendas                      | Mensal           | Projeção de caixa do ativo real                                              |
| Memória de cálculo                                           | Histórico de cota e carteira                    | Uma vez          | Saldo inicial e passado, marcado como reconstrução                           |
| Laudos, regulamentos, atas, contratos                        | Documento                                       | Quando houver    | Arquivo com metadados, ligado à entidade                                     |

Três regras da ingestão, todas aprendidas com o dado real:

- **Coluna se acha pelo nome, nunca pela posição.** O parser declara o leiaute que conhece. Leiaute desconhecido é exceção, não tentativa.
- **Campo vazio não apaga campo preenchido.** A precedência por campo decide quem vence. O branco de uma fonte nunca vence.
- **Identificador de preenchimento não identifica.** `BR0000000000`, o código de tipo de título público e o nome igual de dois fundos são tratados como ausência de identificador.

## Núcleo de dados

Seis domínios formam o núcleo. Todo o resto (telas, relatórios, módulos de especialidade) lê deles e escreve neles pelas mesmas portas.

| Domínio                   | O que guarda                                                                                                                     | Regra que não se negocia                                                                                                                                                                |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Cadastro mestre**       | Instrumento, emissor, pessoa (PF/PJ), fundo, classe e subclasse, índice, curva, contraparte, prestador                           | Uma identidade por coisa. Os identificadores de cada fonte (ISIN, CETIP, ticker, CNPJ, código do administrador, código da servicer) ficam numa tabela de correspondência, com vigência. |
| **Livro de transações**   | Boleta, alocação, liquidação, aplicação e resgate de cotista, despesa, provisão, transferência                                   | Só se acrescenta. Corrigir é lançar o estorno e o lançamento certo, com motivo.                                                                                                         |
| **Eventos**               | Juros, amortização, vencimento, rendimento, desdobramento, grupamento, conversão, incorporação, chamada de capital, distribuição | Evento é registrado e aprovado, nunca deduzido de uma queda de cota. A fonte (B3, agente fiduciário, administrador, escriturador) fica gravada.                                         |
| **Preços e mercado**      | PU, cota, cotação, taxa, curva, índice (CDI, IPCA, Focus), câmbio, laudo de avaliação                                            | Cada preço tem fonte, data e hierarquia (por exemplo: ANBIMA, depois administrador, depois modelo interno, depois manual aprovado).                                                     |
| **Posições e saldos**     | Quantidade, custo, valor, PL e caixa por carteira e por dia                                                                      | Derivados: são função de transações, eventos e preços. Ficam materializados para leitura, mas nunca são editados.                                                                       |
| **Grafo de participação** | Quem detém quem: fundo → classe → ativo → lastro, fundo → fundo, ativo → garantia, SPE → empreendimento → unidade                | Cada ligação tem tipo, percentual opcional e vigência. A exposição é o produto dos percentuais ao longo do caminho, somada entre caminhos.                                              |

Três consequências práticas:

- **O extrato do fundo deixa de ser dedução.** Ele é o próprio livro de transações, com saldo de caixa de verdade.
- **A carteira do administrador vira uma versão paralela do mesmo dia.** Ela é comparada com a do IBOR, linha a linha. Quando bate, ganha o carimbo de oficial; quando não bate, abre uma quebra.
- **O passado sem boletas é importado como saldo inicial.** A memória de cálculo e os XMLs antigos entram assim, marcados como reconstrução. A partir da data de corte, vale o livro de transações.

## Classes de ativos

O instrumento não é classificado pelo nome, e sim pelo **molde econômico**. O molde define quatro coisas: como o instrumento gera caixa, como é precificado, que eventos sofre e a que fatores de risco responde. Seis moldes cobrem tudo, de LFT a incorporação. A categoria de mercado (CRI, debênture, FII) é um rótulo por cima do molde.

| Molde                     | Exemplos                                                                       | Gera caixa por                                   | Preço vem de                                          | Eventos típicos                                                 | Fatores de risco                                            |
| ------------------------- | ------------------------------------------------------------------------------ | ------------------------------------------------ | ----------------------------------------------------- | --------------------------------------------------------------- | ----------------------------------------------------------- |
| **Fluxo programado**      | Título público, debênture, CRI, CRA, CCB, CCI, nota comercial, CDB, empréstimo | Cronograma de juros e amortização, indexado      | ANBIMA; curva + spread; modelo interno; administrador | Juros, amortização, repactuação, vencimento antecipado, default | Juros, inflação, spread de crédito, pré-pagamento           |
| **Participação listada**  | Ação, BDR, ETF, FII listado, recibo, direito de subscrição                     | Dividendo, rendimento                            | Bolsa (fechamento, VWAP)                              | Provento, desdobramento, grupamento, subscrição, incorporação   | Beta, setor, liquidez de bolsa                              |
| **Cota de fundo**         | FIDC, FII, multimercado, FIC, fundo de caixa, fundo exterior                   | Resgate, amortização, rendimento                 | Cota divulgada (administrador, CVM)                   | Amortização, rendimento, mudança de classe, incorporação        | Os do fundo, por look-through quando a carteira é conhecida |
| **Derivativo**            | Futuro, opção, swap, termo, NDF                                                | Ajuste diário, exercício, liquidação             | B3 e modelo (Black, curva)                            | Vencimento, exercício, rolagem                                  | Delta, gama, vega, juros, câmbio                            |
| **Ativo real e privado**  | Imóvel, participação em SPE, empresa fechada, projeto de incorporação          | Aluguel, venda, distribuição, chamada de capital | Laudo, DCF, transação recente, custo                  | Aporte, distribuição, reavaliação, venda de unidade             | Valor do ativo, vacância, obra, vendas, alavancagem         |
| **Caixa e financiamento** | Conta corrente, compromissada, aluguel de ativo, margem, empréstimo tomado     | Juros sobre saldo                                | Taxa contratada                                       | Vencimento, renovação                                           | Juros, contraparte                                          |

O que muda em relação a hoje:

- **Compromissada é operação de caixa com garantia, não posição no título-lastro.** O lastro que troca todo dia vira atributo da operação. Hoje ele gera ativos de um dia e emendas erradas.
- **Lastro é ligação no grafo, não outro sistema.** A CCI é um instrumento do molde _fluxo programado_, ligado ao CRI ou ao FIDC que a carrega, com os dados da servicer como fonte. A incorporação é um _ativo real_ ligado à participação na SPE, e as unidades são filhas dela.
- **Cota de fundo da casa abre por look-through automático.** A carteira do fundo investido já está no sistema. Para fundo de terceiros, o look-through vem da CDA mensal da CVM, com a data marcada.
- **Classe nova não exige código novo.** Cripto, crédito de carbono ou precatório entram como categoria nova sobre um molde existente.

## Motores de cálculo

Cada motor é uma função pura com metodologia versionada. Roda por evento (chegou preço, entrou boleta, fechou o dia) ou sob demanda (simulação). Grava o resultado com o identificador da execução. A tela lê o resultado; não recalcula.

| Motor                  | Responde                                          | Entradas                                                            | Observação de desenho                                                                                                                                       |
| ---------------------- | ------------------------------------------------- | ------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Posição e valor**    | Quanto temos de cada coisa, a quanto, em cada dia | Transações, eventos, preços                                         | Custo médio e custo por lote; marcação pela hierarquia de preços. É a base de todos os outros.                                                              |
| **Cota gerencial**     | PL, cota e caixa do fundo antes do administrador  | Posição, provisões, taxas, passivo                                  | O _shadow NAV_. É comparado com a cota oficial todo dia, com tolerância em pontos-base.                                                                     |
| **Performance**        | Quanto rendeu, contra o quê, por quê              | Cotas, eventos, fluxos, benchmarks                                  | TWR por classe com amortização e rendimento devolvidos; MWR/TIR para ativo privado; atribuição por classe de ativo e emissor; janela comum com o benchmark. |
| **Risco de mercado**   | Quanto podemos perder                             | Posição, fatores, curvas, histórico                                 | VaR paramétrico e histórico, stress por cenário, sensibilidades (DV01, delta). Look-through até onde a carteira é conhecida.                                |
| **Liquidez**           | Pagamos os resgates?                              | Ativos com prazo de liquidação, passivo programado                  | Escada de liquidez por dia; o mesmo "caixa de hoje" para todas as telas.                                                                                    |
| **Crédito**            | Qual a perda esperada                             | Fluxo do papel, garantia, comportamento de pagamento, rating        | Rating interno, PDD, LTV de mercado e de venda forçada, estágios de execução. Vale para qualquer instrumento de fluxo programado, não só para CCI.          |
| **Enquadramento**      | Estamos dentro das regras?                        | Posição, cadastro, regras CVM/ANBIMA, regulamento, limites internos | Pré-operação (simula a carteira projetada) e pós-operação (D+0 e D+1). A mesma regra roda nos dois.                                                         |
| **Projeção de caixa**  | O que vai entrar e sair                           | Cronogramas, chamadas de capital, curva de obra, vendas, passivo    | Serve a incorporação, o fundo e a gestora. O consolidado soma fluxos mês a mês, nunca métricas.                                                             |
| **Receita da gestora** | Quanto a casa ganha                               | PL diário, taxas por classe, rebates                                | Apropriação diária; confere com o que o administrador cobrou.                                                                                               |

Duas regras atravessam todos os motores:

- **Catálogo de métricas.** Cada número exibido tem nome, fórmula, unidade, fonte e dono. "Caixa de hoje", "PL" e "exposição a crédito" existem uma vez só, e duas telas não podem divergir.
- **Metodologia é dado.** Pesos de rating, faixas de PDD, cenários de stress e limites ficam versionados, com aprovação. Mudar a metodologia gera uma execução nova; nunca reescreve a antiga.

## Fluxo de investimento

Hoje a esteira descobre depois, pela carteira, se a operação passou por ela. No alvo, a operação **nasce** na plataforma e a carteira do administrador só confirma o que já se sabe.

1. **Ideia e tese.** Registrada contra o instrumento do cadastro, ou contra um instrumento novo em prospecção.
2. **Análise.** O parecer da mesa e, quando a política exige, o do risco de crédito. A análise usa o motor de crédito e a ficha do emissor.
3. **Pré-operação.** Enquadramento e risco sobre a carteira projetada. Bloqueio duro impede seguir; alerta exige justificativa.
4. **Aprovação.** Quem solicita decide se ela vai ao comitê (não há alçada, desde 15/12/2026); indo, a ata congela o impacto que o comitê viu. O gestor pode ser chamado a dar parecer, um documento livre que só ele assina.
5. **Ordem.** A boleta é enviada à corretora ou ao balcão. Para quem gere vários fundos, existe uma ordem-mãe e um **rateio** entre os fundos, com regra registrada (pro rata, por PL, por estratégia).
6. **Execução e alocação.** Preço e quantidade executados entram no livro de transações: é aqui que a posição do IBOR muda.
7. **Liquidação.** Confirmação com a contraparte e o custodiante (CETIP, B3, SELIC).
8. **Reconciliação com o administrador.** A carteira do dia seguinte precisa conter a operação. Se não contiver, é uma quebra. Se contiver uma operação que o livro não conhece, é **operação fora da esteira**, o aviso que hoje sai da comparação entre fotos.

Cada etapa vira uma atividade na fila da área responsável, como hoje. A diferença é que o motor de fluxo é genérico: o mesmo motor serve para resgate de cotista, onboarding de cotista (KYC), cadastro de instrumento novo e aprovação de metodologia. Cada fluxo é configuração, não código.

## UX e UI

O usuário é profissional e passa o dia na ferramenta. A interface precisa ser densa sem ser confusa, rápida, previsível e honesta sobre a qualidade do dado. A referência é um terminal de mercado com a clareza de um bom produto de consumo, não um painel de BI.

### Princípios

1. **Toda entidade tem a mesma página.** Gestora, fundo, classe, ativo, lastro, emissor e pessoa usam o mesmo esqueleto: cabeçalho com identidade e estado, faixa de números-chave e as sete abas (Panorama, Carteira, Análise, Resultados, Risco, Governança, Cadastro). Aba sem conteúdo não aparece. Quem aprende a ler um fundo lê uma debênture.
2. **Navega-se pelos números.** Todo valor agregado é clicável e abre o que o compõe: o PL abre a carteira, a linha da carteira abre o ativo, o ativo abre o lastro. Para cima, "detido por". O caminho aparece no topo (Gestora › Fundo › Ativo › Lastro).
3. **Data de referência dentro da página.** Nas páginas em que ela muda o que se vê (carteiras), um controle da própria página define "em que dia estou olhando" (`?data=`), e uma marca discreta avisa quando não é hoje. Não há mais controle global na faixa (23/11/2026). Comparar duas datas é escolher a segunda, não abrir outra tela.
4. **Qualidade do dado à vista.** Cada número mostra seu estado com um sinal pequeno e consistente: oficial (reconciliado com o administrador), gerencial (só IBOR), estimado, manual ou com quebra aberta. Passar o mouse mostra fonte e hora. Esconder isso melhora a tela no papel e piora a decisão.
5. **Exceção primeiro.** Cada seção abre no que precisa de ação: quebras, eventos a aprovar, limites estourados, arquivos atrasados. O dashboard mostra o que mudou e o que está fora, não só o que está bem.
6. **Teclado e busca.** Ctrl+K encontra qualquer entidade por nome, ISIN, CNPJ ou ticker e executa ações ("nova boleta", "abrir quebras do HGAG11"). As tabelas aceitam setas, Enter e atalhos.
7. **Visões salvas.** Filtro, colunas e agrupamento ficam salvos por pessoa e compartilháveis por link.
8. **Uma ação principal por tela.** As demais ficam em `outline` ou no menu da entidade. Destrutivo só com confirmação na própria tela.

### Padrões de tela

| Padrão                 | Para quê                      | Elementos                                                                                                  |
| ---------------------- | ----------------------------- | ---------------------------------------------------------------------------------------------------------- |
| **Página de entidade** | Entender uma coisa            | Cabeçalho, números-chave, sete abas, painel lateral de contexto (quem detém, eventos próximos, pendências) |
| **Lista-grade**        | Comparar muitas coisas        | Tabela densa com agrupamento, totais por grupo, colunas escolhidas, exportação, linha que abre a entidade  |
| **Caixa de trabalho**  | Resolver pendências           | Fila por área com prioridade, prazo e SLA; o item abre ao lado, com a ação e o histórico                   |
| **Fluxo guiado**       | Fazer uma operação com etapas | Passos à esquerda, conteúdo ao centro, validação em tempo real (enquadramento ao digitar a quantidade)     |
| **Painel**             | Acompanhar                    | Poucos números grandes, gráficos com escala honesta, o que mudou desde ontem                               |

### Identidade visual

A linguagem visual segue a gramática do design da Stripe com a paleta institucional da Highpar, e está especificada em `docs/design/DESIGN.md` (tokens, tipografia, componentes e regras). As adaptações que mais pesam:

- **Um CTA preenchido, em pílula, no azul institucional** `#1B365D`. O dourado `#CE8B42` é acento (item ativo, seleção, faixa atmosférica), e não botão: com texto branco, ele reprova no contraste AA. Quando o dourado é texto, usa-se `#9A6328`.
- **Manrope no lugar da Söhne.** Display em 300 com tracking negativo; corpo em 400, porque o 300 da Stripe cansa numa tabela densa. Lora fica para documento e PDF.
- **`tnum` em todo número**, como na Stripe, e um selo de estado do dado (oficial, gerencial, estimado, manual, quebra) que a Stripe não tem e uma gestora precisa.
- **Paleta semântica própria:** sucesso em verde, alerta e atraso em terracota, vermelho só para erro e exclusão. Retorno negativo é sinal, não cor.
- **Faixa atmosférica** (o gradient mesh da Stripe, em navy, Asset, Wealth, sunset e dourado) só no login e no topo do Dashboard, nunca atrás de dado.
- **Tema escuro** como a pista escura da Stripe: fundo `#0E1D33`, barra lateral e cartões em navy 900.

## Mapa da barra lateral

As seis seções macro ficam como estão. Dentro de cada uma, a faixa da seção no topo da tela organiza as páginas em grupos. Duas seções mudam de papel:

- **Cadastro**, hoje vazia, passa a ser a casa do cadastro mestre.
- **Operação** passa a se organizar pela cadeia Gestora › Fundo › Ativo, e não por módulo.

| Seção             | Grupos e páginas                                                                                                                                                                                                                                     | Abre em                                                        |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| **Dashboard**     | Gestora (AUM, receita, captação, por classe de ativo e por gestora) · Mercado (curvas, índices, Focus) · Operação do dia (arquivos recebidos, quebras, cota oficial × gerencial, eventos do dia)                                                     | O que mudou desde ontem                                        |
| **Atividades**    | Minhas tarefas · Filas por área (com as pendências de dados como tarefas) · Aprovações · Agenda regulatória                                                                                                                                          | Minhas pendências, por prazo                                   |
| **Cadastro**      | Instrumentos (com moldes e identificadores) · Emissores e grupos econômicos · Pessoas (cotistas, devedores, contrapartes, prestadores, PF e PJ) · Fundos, classes e subclasses · Índices, curvas e calendários · Fontes e correspondências de código | Cadastros com pendência (sem identificador, conflito de fonte) |
| **Oportunidades** | Funil comercial (Investment Solutions, Fundos Discricionários) · Estruturação e viabilidade de novos produtos · Prospecção de ativos (antes de virar operação) · Investor relations (relatórios a cotistas, portal)                                  | Funil, por etapa                                               |
| **Operação**      | _Carteiras:_ Gestora, Fundos, Ativos, Lastros · _Trading:_ esteira, boletas, simulador, comitê · _Controle:_ risco, enquadramento, liquidez, performance · _Backoffice:_ ingestão, reconciliação, eventos, preços, fechamento do dia, passivo        | Gestora e data de referência                                   |
| **Gestão**        | Usuários, papéis e escopos · Organização · Auditoria (a metodologia mora onde se aplica; relatórios e BI ficam para depois)                                                                                                                          | Usuários                                                       |

Duas regras evitam que a barra volte a inchar:

- **Especialidade não ganha item de menu.** Ela ganha ferramentas dentro da mesa e abas extras na página da entidade. Uma CCI é um lastro, aberto pela página de lastro, com a aba de execução 9.514 que só ela tem.
- **Página sem conteúdo não entra na faixa.** Ela só aparece quando tiver algo a mostrar.

## Plataforma técnica

O desenho escolhe o menor número de peças que resolve o problema de uma gestora de médio porte, com espaço para crescer. Ele não copia a infraestrutura de uma BlackRock: copia as **ideias** dela (livro único, cadastro único, risco sobre o mesmo dado).

| Peça                     | Escolha                                                                                                               | Por quê                                                                                                               |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Banco transacional       | PostgreSQL, com tabelas bitemporais (`valid_from/valid_to`, `known_from/known_to`)                                    | Um banco só, maduro, que a equipe já opera. Bitemporalidade se resolve com modelagem, sem produto exótico.            |
| Arquivos                 | Armazenamento de objetos (S3 ou equivalente), com hash e versionamento                                                | Hoje o PDF e a foto ficam dentro do banco; o arquivo bruto da ingestão precisa ser imutável e barato.                 |
| Processamento assíncrono | Fila de tarefas com reexecução e idempotência (pg-boss ou Temporal)                                                   | Ingestão, recálculos e relatórios saem da requisição da tela. Hoje uma memória de 43 MB trava o navegador.            |
| Motores de cálculo       | TypeScript para regras de negócio e Python para risco e quant (curvas, VaR, otimização), atrás de uma interface única | Cada linguagem onde ela é forte. Os helpers puros de hoje migram quase sem mudança.                                   |
| Leitura analítica        | Tabelas materializadas no Postgres; DuckDB ou ClickHouse quando o histórico passar de dezenas de milhões de linhas    | Não adiantar complexidade. O modelo de leitura já nasce separado, e a troca de motor não afeta as telas.              |
| API                      | Camada de serviço tipada e versionada, com as telas como primeiro cliente                                             | Server actions servem para uma tela; integrações (administrador, portal do cotista, BI) precisam de contrato estável. |
| Front-end                | Next.js, com o design system da casa e uma grade de dados de alto desempenho (virtualizada)                           | Mantém o conhecimento da equipe; o ganho de UX vem dos padrões de tela, não da troca de framework.                    |

### Segurança e controle

- **Permissão por capacidade e por escopo.** O que a pessoa pode fazer (aprovar, lançar, importar) combinado com sobre o que pode (quais fundos). A matriz papel × capacidade de hoje continua, acrescida do escopo.
- **Quatro olhos** em tudo que muda número oficial: evento manual, preço manual, metodologia, estorno.
- **Auditoria completa por construção.** Livro só de acréscimo e dado bitemporal já são a trilha. O `logAudit` deixa de ser a única memória e vira registro de acesso e de ação.
- **Exclusão lógica resolvida:** nada se apaga do livro, e o cadastro tem vigência. A pendência de soft delete desaparece.
- **Segredos e conformidade:** cofre de segredos, CSP com nonce, LGPD (dado de cotista separado e mascarado por escopo), backup com restauração testada.

### Observabilidade

Cada execução de ingestão e de motor tem um registro próprio, com:

- arquivo de entrada e versão do parser;
- duração e linhas lidas, aceitas e rejeitadas;
- exceções geradas.

Isso aparece para o usuário em Operação › Backoffice, e não só no log do servidor. Alertas saem de SLA: "carteira do FII HIGH não chegou até 10h".

## Como começar do zero

A recomendação tem quatro partes:

- **Repositório novo**, sobre o padrão da casa (o HighSDK, com API separada da tela).
- **Sistema atual congelado** como referência e como fonte somente leitura.
- **Construção por fatias verticais** num fundo de cada vez.
- **O conhecimento acumulado vem como teste, não como código.** O que o sistema atual tem de mais valioso não é o código: são as respostas certas que ele levou meses para acertar.

### Por que não evoluir o repositório atual

Os vícios não estão nas telas; estão nas fundações:

- posição como foto;
- chave do ativo pelo campo que vier preenchido;
- server action fazendo as vezes de API;
- arquivo dentro do banco;
- cálculo dentro da leitura.

Trocar fundação com o prédio em uso custa mais que construir ao lado. O AGENTS.md atual documenta a própria divergência com o HighSDK, e o sistema novo não precisa nascer com ela.

### O que trazer, e como

| Trazer                                                                                                                                         | Como entra no sistema novo                                                                   |
| ---------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| As regras aprendidas no dado real (AGENTS.md §11 a §28)                                                                                        | Viram casos de teste da ingestão e dos motores, cada um com o arquivo que o provocou         |
| Os arquivos brutos (XMLs, memórias de cálculo, export do painel de CCIs, planilhas de projeto)                                                 | São reingeridos pelo pipeline novo; nenhuma tabela é copiada                                 |
| O que foi lançado à mão (fichas, análise e rating das CCIs, eventos de cota, operações da esteira, mapeamentos da memória, cadastro de ativos) | Exportado como entrada manual com autor, data e a proveniência "sistema anterior"            |
| Funções puras e testadas (ajuste de cota por eventos, rating e PDD, projeção e consolidação do PE, enquadramento, liquidez)                    | Portadas uma a uma, com revisão e com os testes junto. A que não tem teste não vem           |
| Os leitores de arquivo (parser ANBIMA, leitor da memória, conversor do painel)                                                                 | Viram adaptadores da ingestão; o que neles é regra de negócio sai para a camada de validação |

**O que fica para trás:**

- dedução de negociação pela variação entre fotos;
- tabelas de "ficha" por tela (`credit_asset_tags`, `invested_fund_tags`), que o cadastro mestre substitui;
- consolidado calculado na requisição;
- exclusão física;
- helpers duplicados;
- telas que montam o próprio cabeçalho.

### Os primeiros noventa dias

1. **Semanas 1 e 2 — fundação.**
   - Repositório a partir do HighSDK, com CI rodando lint e testes.
   - ADRs das decisões estruturais: livro de transações, bitemporalidade e o mapa entre as seis seções da barra e os domínios do código. O HighSDK tem quatro domínios, e Operação precisa ser um quinto, registrado.
   - O `DESIGN.md` e uma vitrine dos componentes base (botão, campo, tabela de dados, cartão de números, selo de estado do dado, barra lateral, faixa da seção, busca), antes de qualquer tela.
2. **Semanas 3 a 6 — fatia vertical num fundo.** Um fundo de classe única, com XML regular, atravessa tudo: cadastro mestre, ingestão do XML como ABOR, posição de leitura, página do fundo (Panorama e Carteira) e fila de exceções. _Pronto quando_ o PL bate com o sistema atual em todos os dias do período e cada número abre a própria origem.
3. **Semanas 7 a 10 — livro e eventos no mesmo fundo.** Saldo inicial na data de corte, boletas a partir dela, eventos de cota, cota gerencial contra a oficial. _Pronto quando_ a cota gerencial fica dentro da tolerância por 20 dias úteis seguidos.
4. **Semanas 11 a 13 — conjunto-ouro e o segundo caso difícil.**
   - Os números que o sistema atual levou meses para acertar viram testes de aceitação: B2C com +20,2% no período depois das amortizações; BTowers com 39,5% depois do grupamento; HGI CI FII com +83,5% com os rendimentos; R$ 467,8 mi de ativos em setembro/2026; pico de capital do Palme Book de R$ 52,6 mi.
   - Depois, entra um fundo de várias classes (FII HIGH) e um ativo de crédito com lastro.

Depois dos noventa dias, a ordem segue a tabela de Migração abaixo, agora como ordem de construção do sistema novo. Cada seção da barra só é desligada no sistema atual quando a nova bate com ela.

### Regras que impedem o vício de voltar

- **Paridade antes de desligar.** Os dois sistemas rodam em paralelo, e a tela antiga só sai quando o conjunto-ouro passa no novo.
- **Regra nova de dado vira validação na ingestão**, com teste e com o arquivo que a provocou, e não um `if` dentro do cálculo.
- **Nenhuma tela soma linhas.** Se a tela precisa de um número que não existe no modelo de leitura, o que falta é o número no catálogo de métricas, e não uma conta na tela.
- **Componente nasce na vitrine** do design system antes de ser usado numa tela.
- **Decisão estrutural vira ADR.** O AGENTS.md atual mistura regra e história; no sistema novo, regra mora no AGENTS.md e história, nos ADRs.
- **Revisão de arquitetura a cada fatia:** o que divergiu deste documento, e por quê.

## Migração

Não há virada de uma noite. O sistema novo cresce ao lado do atual, domínio por domínio, e cada etapa entrega valor sozinha. Os helpers puros e testados de hoje (consolidação, eventos de cota, crédito, enquadramento, projeção) são reaproveitados. As regras do AGENTS.md viram a primeira bateria de validações da ingestão.

| Etapa                             | Entrega                                                                                             | Pronto quando                                                                     | Aproveita do atual                                                |
| --------------------------------- | --------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| 1. Ingestão com arquivo bruto     | Toda fonte entra pelo pipeline; arquivo guardado; exceções em fila                                  | O XML que falha vira item na fila de Backoffice, não um erro na tela              | Parser ANBIMA, leitor da memória, conversor do painel de CCIs     |
| 2. Cadastro mestre completo       | Instrumento, emissor, pessoa, fundo e classe com correspondência de códigos e precedência por campo | Nenhuma posição sem instrumento; nenhum "FIDC HIGH" ambíguo                       | Cadastro de ativos da fase 1 (414 ativos)                         |
| 3. Eventos e preços               | Calendário de eventos com fonte e aprovação; hierarquia de preços                                   | Amortização e rendimento chegam da fonte, não da planilha                         | Eventos de cota, séries de índices, Focus                         |
| 4. Livro de transações            | Boletas e passivo lançados; saldo inicial por fundo na data de corte; posição calculada             | IBOR e carteira do administrador batem em 95% das linhas por 20 dias seguidos     | Esteira (vira a origem da boleta), resgates programados, cotistas |
| 5. Reconciliação e cota gerencial | Quebras linha a linha; shadow NAV                                                                   | A diferença de cota fica dentro da tolerância, ou a quebra está aberta e tem dono | Validações do XML, fechamento do dia                              |
| 6. Grafo e lastros                | Ligações com percentual; CCIs, SPEs e unidades como lastro                                          | A PDD das CCIs aparece no fundo; o book de PE é um portfólio                      | Motor de rating/PDD, projeções do PE, organograma                 |
| 7. Motores e catálogo de métricas | Execuções versionadas; uma definição por número                                                     | Nenhuma tela calcula; todas leem resultado                                        | Performance, risco, liquidez, enquadramento                       |
| 8. Telas novas por seção          | Página de entidade, listas-grade, caixas de trabalho, data global                                   | Cada seção da barra migrada e a antiga desligada                                  | Faixa da seção, página do ativo, filas                            |

A etapa 4 é a que muda o jogo, e também a mais cara: exige que a mesa e o backoffice lancem boletas e passivo no sistema. Sem isso, a plataforma continua sendo um leitor de fotos com um bom cadastro, e os problemas da seção de diagnóstico voltam.

## Riscos e decisões em aberto

### Riscos

| Risco                                  | Por que importa                                             | Mitigação                                                                                                               |
| -------------------------------------- | ----------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| A mesa não lança a boleta              | Sem boleta não há IBOR, e o sistema volta a deduzir da foto | A boleta nasce da esteira, que a mesa já usa; importação da nota de corretagem e do arquivo da CETIP para não redigitar |
| Histórico não reconstruível            | Antes da data de corte, só há fotos                         | Saldo inicial marcado como reconstrução; o passado continua consultável, sem fingir que é livro                         |
| Bitemporalidade complica consultas     | Toda leitura precisa de duas datas                          | Funções de leitura prontas ("vigente em X, conhecido em Y") e tabelas de leitura do "agora"                             |
| Escopo cresce mais rápido que a equipe | Plataforma multiativos é grande                             | A ordem da migração é por valor; classe de ativo sem posição na casa não ganha motor antes de ter posição               |
| Dependência de fontes externas         | Administrador, B3 e CVM mudam leiaute e atrasam             | Adaptador por fonte com testes de contrato; arquivo bruto guardado para reprocessar                                     |

### Decisões em aberto

- [ ] **Data de corte do livro de transações.** É a partir dela que a boleta vira obrigatória, por fundo ou para todos de uma vez.
- [ ] **Tolerâncias de reconciliação.** Em pontos-base de cota e em reais por linha, por tipo de fundo.
- [ ] **Hierarquia de preços por molde.** Quando o preço da gestora diverge do administrador, qual vale para o relatório gerencial?
- [ ] **Escopo de dados por pessoa.** A mesa vê todos os fundos, ou só os que opera?
- [ ] **Python para risco desde o início**, ou só quando o VaR histórico entrar.
- [ ] **Portal do cotista** dentro da plataforma, ou separado, consumindo a API.
- [x] **Quem é dono do cadastro mestre.** Decidido em 04/11/2026 (Nathan Farinha): o **backoffice**. As pendências do cadastro (cota sem CNPJ, emissor sem nome, união a decidir, taxas a confirmar e as demais) caem numa fila só, a do backoffice.

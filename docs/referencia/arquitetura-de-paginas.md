# Plataforma de investimentos — arquitetura de páginas

Nov 3, 2026 · @Nathan

## Resumo

A plataforma tem **6 seções, 58 páginas de lista ou painel, 7 tipos de página de entidade e 12 fluxos guiados**. A barra lateral mostra só as seções. Cada seção abre as suas páginas numa faixa no topo da tela.

A profundidade não vem do menu, e sim da **página de entidade**: gestora, fundo, ativo e lastro usam o mesmo esqueleto de sete abas, e navegar é descer pelos números. Este documento complementa a [arquitetura-alvo](https://claude.ai/artifact/6prKGJTAwA6kYopNHGggWk) e segue o `docs/design/DESIGN.md`.

### Convenções

- **Rota em português, sem acento**, porque o endereço é lido por quem usa: `/operacao/fundos/:id/carteira`. A API continua em inglês, como manda o padrão.
- **A aba é parte do endereço.** Um link para "a aba Risco do FII HIGH" abre exatamente ela.
- **O contexto viaja na consulta da URL:** `?data=2026-09-30` (data de referência). Copiar o link reproduz o que a pessoa via.
- **Rota curta para entidade:** `/f/:id`, `/a/:id` e `/l/:id` redirecionam para fundo, ativo e lastro. São os links que vão em e-mail e em relatório.
- Nas tabelas abaixo, **"Abre em"** é o que a seção mostra primeiro, e **"Pergunta"** é o que a página responde. Página que não responde a uma pergunta não entra.

## A casca de toda tela

Toda tela tem as mesmas cinco faixas, sempre no mesmo lugar:

- **Barra lateral** com as seis seções e a busca, recolhida por padrão (ícones), e o **círculo do usuário** no canto superior direito.
- **Cabeçalho** com as notificações.
- **Faixa da seção** só com as páginas agrupadas. Não há seletor de data na faixa (23/11/2026); a mesa saiu do sistema (09/12/2026).
- **Conteúdo.**
- **Painel de contexto**, só nas páginas de entidade e em tela larga.

```text
┌──────────────────┬────────────────────────────────────────────────────────────────────┐
│ HIGHPAR          │ Cabeçalho                                          Notificações    │
│ [Buscar · Ctrl K]├────────────────────────────────────────────────────────────────────┤
│                  │ Operação                          (Data 30/09/2026)│
│ Dashboard  │ Gestoras · Fundos · Backoffice · Ativos · Monitoramento  ← faixa       │
│ Atividades       ├────────────────────────────────────────────────────────────────────┤
│ Cadastro         │ Gestora › FII HIGH › CRI X › CCI 123                               │
│ Oportunidades    │ CRI X                                          (Ação principal)    │
│▌Operação         │ CRI · Crédito Privado · Oficial                                    │
│ Gestão           │ ┌─ Faixa de números-chave (PL, cota, retorno…) ─┐ ┌─ Contexto ──┐ │
│                  │ └────────────────────────────────────────────────┘ │ quem detém  │ │
│                  │ Panorama  Carteira  Análise  Resultados  Risco …   │ eventos     │ │
│                  │ ┌─ Conteúdo da aba: listas-grade, gráficos ─────┐ │ pendências  │ │
│                  │ └────────────────────────────────────────────────┘ └─────────────┘ │
│ Usuário · conta  │                                                                    │
└──────────────────┴────────────────────────────────────────────────────────────────────┘
```

A faixa da seção é o que mantém a barra lateral curta. Clicar em "Operação" leva à página de entrada da seção, e é a faixa que mostra os cinco grupos e as páginas de cada um. Seção com grupos nomeados tem a faixa em **dois níveis**: os grupos em cima e, embaixo, só as páginas do grupo ativo; seção sem grupos tem uma linha só. A faixa não tem seletor de mesa nem de data: a data fica dentro das páginas em que ela muda o que se vê.

## Mapa do site

As seis seções na ordem da barra lateral. Nas seções pequenas, cada caixa é uma página; em Operação, é um grupo, com o número de páginas entre parênteses. As páginas de entidade ficam um nível abaixo das listas de Operação e são alcançadas também pela busca e por links de qualquer outra seção.

```mermaid
flowchart LR
  D[Dashboard · 3] --- D1[Asset · Mercado · Operações]
  A[Atividades · 4] --- A1[Minhas Tarefas · Filas por Área · Aprovações · Agenda]
  C[Cadastro · 4] --- C1[Gestoras · Fundos · Ativos · Prestadores]
  O[Oportunidades · 4] --- O1[Investment Solutions · Fundos Discricionários · Novos Ativos · Relações com Investidores]
  P[Operação · 9 na faixa] --- P1[Gestoras 1 · Fundos 2 · Backoffice 2 · Ativos 1 · Monitoramento 3]
  P1 --> E[Entidades, sete abas cada: Gestora · Fundo · Classe · Ativo · Lastro · Portfólio · Cotista]
  G[Gestão · 3] --- G1[Usuários e Acessos · Auditoria · Organização]
```

Operação concentra metade das páginas porque é onde a gestora trabalha. A faixa mostra 16 páginas, com até cinco por grupo. As **visões** de uma página da faixa (`dentroDe` no `navegacao.json`) acendem a página-mãe e são trocadas por pílulas no topo do conteúdo (Fundos · Gestoras; Esteira · Simulador · Boletas · Comitê; Dashboard (na faixa, Imóveis) · Estoque · Propostas; Real Estate Equity · Empreendimentos · Books · Organograma).

## Página de entidade

Sete tipos de entidade usam o mesmo esqueleto, sempre na mesma ordem:

1. Caminho na cadeia (Gestora › Fundo › Ativo › Lastro).
2. Cabeçalho com nome, selos (categoria, estado do dado) e a ação principal.
3. Faixa de números-chave.
4. As sete abas.
5. Painel lateral de contexto, em tela larga.

Rota: `/<seção>/<entidade>/:id/<aba>`. Aba sem conteúdo para aquela entidade não aparece. Aba exclusiva de um tipo (a execução 9.514 da CCI, a subordinação do FIDC) entra como **sub-aba** dentro de uma das sete, nunca como oitava aba.

### Os quatro níveis da cadeia

| Aba e pergunta                       | Gestora                                                                             | Fundo e classe                                                                                                                                                    | Ativo                                                                        | Lastro                                                                                   |
| ------------------------------------ | ----------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| **Panorama** · como está agora?      | AUM, receita, captação, AUM por classe de ativo e por tipo; o que mudou desde ontem | PL, cota oficial, retorno no mês, no ano e em 12 meses, liquidez, alertas                                                                                         | Posição total, fundos que detêm, taxa, vencimento, PDD, exposição no tempo   | Saldo, atraso, LTV, etapa de cobrança; no imóvel, obra e vendas                          |
| **Carteira** · o que tem dentro?     | Fundos e classes com PL; matriz de exposição fundo × classe de ativo                | Da carteira escolhida por data: posição do dia, comparação com a anterior, provisões por código, previsão de taxas e movimentações (compras e vendas confirmadas) | Detido por (para cima), Lastros (para baixo), Negociações                    | Unidades dentro do imóvel; extrato do colateral; quem carrega este lastro                |
| **Análise** · o que pensamos?        | Alocação por classe de ativo, categoria e portfólio contra a política               | Composição, vencimentos, concentração por emissor; sub-aba Look-through                                                                                           | Tese, ficha da emissão ou do fundo, critérios, parecer                       | Rating e critérios; DSCR; laudo e fotos                                                  |
| **Resultados** · quanto rendeu?      | Receita da gestora; retorno ponderado; atribuição por classe de ativo               | Performance contra o benchmark na janela comum; atribuição; sub-abas Performance e Demonstrações                                                                  | PU e carrego; retorno com fluxos pagos                                       | Fluxo pago contra o previsto; no imóvel, TIR, DCF e curva de obra                        |
| **Risco** · o que pode dar errado?   | Concentração por emissor e classe de ativo entre fundos; limites da casa            | VaR, stress, sensibilidades, liquidez contra o passivo; sub-aba Enquadramento                                                                                     | Peso no PL de cada fundo, emissor, garantia, prazo                           | Inadimplência, comportamento de pagamento, PDD, simulador de PDD; sub-aba Execução 9.514 |
| **Governança** · o que foi decidido? | Políticas, comitês, contratos da gestora                                            | Regulamento, comunicados, documentos, agenda, atas                                                                                                                | Operações da esteira, atas do comitê, correções manuais, documentos do papel | Matrícula, certidão, IPTU, contrato, laudo, marcos da cobrança                           |
| **Cadastro** · quem é?               | CNPJ, prestadores, pessoas                                                          | Ficha, classes e subclasses, taxas, prazos, contas, prestadores                                                                                                   | Identificadores, emissor, molde, categoria; ligações                         | Devedor, ficha do imóvel, dados da servicer e campos protegidos                          |

A **página do fundo é de uma classe por vez** (pacote pagina-fundo, regra 1):

- com mais de uma classe viva, uma barra de classes sob o cabeçalho troca a classe de todas as abas pelo `?classe=`;
- a página abre na classe que **carrega a carteira**, a viva com linhas de ativo e a carteira mais recente, e não na de maior PL;
- classe encerrada fica fora da barra;
- os números-chave são os da classe, com o PL do fundo inteiro como contexto.

No **Panorama do fundo** (17/11/2026, como no sistema anterior) ficam:

- a evolução do PL da classe, com **eixo único** (10/12/2026): a cota patrimonial anda junto do PL e aparece só na dica, ao passar o mouse numa data; a classe vem do `?classe=` quando há mais de uma;
- a **exposição por classe de ativo ao longo do tempo**, só do fundo (mês a mês, via `/investment/assets/asset-classes/evolution?fundos=`): soma de posições, não de PL, então não bate com o PL do gráfico acima;
- o retorno acumulado da série inteira, sobre a cota ajustada; vira "retorno total" quando houve pagamento ao cotista;
- a estrutura de classes, com mais de uma classe viva: índice de subordinação, razão sênior, sobrecolateralização e colchão, cada classe na sua última carteira;
- as classes no dia;
- a ficha do fundo, só para leitura, com o link "Editar no Cadastro".

A linha da cota mostra a cota **como divulgada**. A nota abaixo dele conta os pagamentos ao cotista do período, e a rentabilidade usa a cota ajustada (pacote performance, regras 1, 2 e 4). Embaixo do PL fica quantos dias vêm do administrador (oficial) e quantos da memória de cálculo (manual).

Na **Carteira do fundo** (17/11/2026), ao lado das carteiras recebidas pela classe, fica a carteira escolhida:

- seis números **em uma linha**, em fonte menor (9/12/2026): PL, cota, quantidade de cotas, total de ativos, a receber e a pagar; o PL traz a **variação contra a carteira anterior** da classe, em % (muda também com aporte e resgate; não é retorno);
- a composição do PL (ativos + a receber − a pagar = PL, com a diferença quando não fecha);
- as linhas, com o **tipo do ativo** (a classe de ativo do Cadastro, ADR 0012), indexador e taxa, vencimento, % do PL e PDD (em % e em R$), **do maior valor para o menor**, e a tabela se estende enquanto houver ativos, sem rolagem própria;
- as provisões, também do maior valor para o menor, com a **identificação** que o analista deu ao código (a variação delas contra a anterior está em Carteira › Provisões);
- o botão **Exportar Excel**, com as abas Ativos e Provisões (esta com a identificação do código). Número sai como número e data como data.

Em **Carteira › Comparação Diária** (10/12/2026), a carteira contra a anterior da classe:

- na mesma linha, os filtros (Todas as Alterações, Entradas, Saídas, Variações e Todos) e, à direita, o "Comparativo com a carteira de" dd/mm e a **Variação Total** em destaque (a soma das linhas; não inclui a receber e a pagar, então não é a variação do PL);
- as linhas do maior valor para o menor, numa tabela que se estende enquanto houver ativos; ao rolar para o lado, a coluna do ativo fica travada à esquerda, e os títulos das colunas não quebram de linha;
- a situação de cada linha traz, na mesma coluna, as etiquetas do que mudou (quantidade, preço, valor);
- o **Δ PU** e a **variação do valor** trazem o percentual pequeno depois do número (o PU só varia quando os dois lados têm PU; o que entrou não tem % de valor);
- o botão **Exportar Excel** leva a visão escolhida, na ordem da tela, com o contexto em cima (fundo, classe, as duas datas e a Variação Total).

Em **Carteira › Provisões** (10/12/2026), as provisões do XML contra as da carteira anterior da classe:

- na mesma linha, o "Comparativo com a carteira de" dd/mm e, em destaque, a **Variação a pagar** e a **Variação a receber** (somas por sentido; não são a variação do PL). Sem carteira anterior, a tela só avisa e mostra as provisões do dia;
- a tabela **por código e sentido** (a pagar antes de a receber, do maior valor para o menor), com a situação (Entrou, Saiu, Alterado, Igual), as linhas, o total anterior, o total e a variação, com o percentual pequeno depois do número, como na Comparação Diária. O código que não existe mais fica na lista como "Saiu";
- a tabela **linha a linha**, com os filtros da Comparação Diária (Todas as Alterações, Entradas, Saídas, Variações, Todos). A linha casa pela chave código + sentido + vencimento e, na mesma chave, pelo valor mais próximo. A provisão que sumiu aparece como **Saiu**, sem dizer que foi pagamento: o arquivo não traz a causa (pacote taxas-provisoes-extrato, regra 11);
- a **identificação do código**: o código tem outro significado em cada administrador, então quem pode editar o Cadastro (`editar_cadastro`) dá, troca ou limpa o nome do código (até 60 caracteres, um lápis ao lado). A identificação vale para o código dentro do fundo, **em todas as datas** (regra 14), e aparece também na posição do dia e no Excel. Trocar guarda o anterior (quem e quando); nada se apaga.

Em **Carteira › Previsão de Taxas** (10/12/2026, antes "Taxas") fica só a **simulação**: administração e gestão apropriadas na competência, pela taxa cadastrada × o PL do dia anterior ÷ a base (252, 360 ou 365). Não é valor cobrado nem pago, e a aba não lê provisão nem extrato: quem compara com o que o administrador provisionou é o analista, na aba Provisões (a conferência da taxa implícita por código saiu daqui; o código só ganha categoria quando houver a tabela por administrador).

- o selo **Estimado**, ao lado da escolha da base; os quatro números do mês (administração, gestão, total e custo efetivo anual);
- a tabela da **apropriação diária**: data, PL de base, administração, **administração acumulada**, gestão, **gestão acumulada** e total acumulado. Nas bases 360 e 365, o fim do mês só é apropriado se há PL até perto dele (até 4 dias corridos); mês com a carteira cortada no meio não apropria os dias sem PL (feeEngine 1.1.1).

Em **Carteira › Movimentações** (26/11/2026) fica a **captação registrada** do fundo: o dinheiro que entrou e saiu de fato, lançado à mão (aporte e resgate, por classe, com **data de solicitação** e **data de liquidação**, valor, uma **identificação** livre de a que o lançamento se refere e, se souber, as cotas), e uma **ficha** por lançamento (clique na linha): ela mostra tudo e, para quem gerencia o passivo, **Editar** (corrige qualquer campo, menos o tipo: grava o lançamento certo, ligado ao antigo, que fica marcado como **corrigido**, com o motivo) e **Excluir** (motivo obrigatório; o lançamento sai da captação e fica no histórico, marcado como excluído). Nada se apaga fisicamente. A liquidação pode ser **futura** (11/12/2026): o lançamento a liquidar entra na análise de liquidez e aparece na tabela **A liquidar**, separada da de **Realizados**, que abre nos **últimos 30 dias**, só com as ativas, e se amplia por período (30 dias, 90 dias, ano, tudo), tipo e situação ("Somente Ativas" ou "Todas", com as excluídas) para a tabela não crescer sem fim (os totais da faixa seguem somando tudo); só vira captação do dashboard quando a data chega. A solicitação é obrigatória no resgate e nunca é futura. O **condomínio** do Cadastro decide o que se lança: o fundo **fechado** capta só em nova oferta (aporte com a oferta identificada; sem resgate); o **aberto**, em aplicação e resgate; sem condomínio, o painel pede a classificação em Cadastro › Fundos. Lançar e excluir pedem `gerir_passivo`. A captação do Dashboard soma estes lançamentos; fundo sem lançamento é "sem registro", e não captação zero.

Na mesma sub-aba, abaixo da captação, entram três seções. **Movimentações realizadas** (14/12/2026) é o histórico das compras e vendas que o analista confirmou ao subir a carteira, a partir da **Sugestão de Leitura de Movimentação Realizada** da Nova Carteira: data, ativo, sentido, quantidade, preço, valor, a boleta que cumpriu (ou "sem boleta") e a situação; filtra por período e sentido e mostra as anuladas se pedido. **Anular** (capacidade `reconciliar`) pede o motivo, não apaga nada e devolve a boleta cumprida a "registrada". **Boletas do fundo** (12/12/2026) é o quadro de Operação › Trading › Boletas já filtrado pelo fundo: as boletas registradas dos últimos 30 dias (período e vínculo se escolhem ali, sem mexer na URL da página), com a classe, o tipo, o ativo e o documento, a quantidade, o valor líquido, a liquidação e o vínculo com a esteira (ligada, sem operação, cancelada). Só lê: a boleta se registra em Trading › Boletas. **Rendimentos e amortizações** traz os eventos de cota da **classe da página** (a mesma série da cota): o retorno do arquivo contra o retorno ajustado, a cota do arquivo e a cota ajustada com os dias de evento marcados, os candidatos que a série sugere (uma queda de cota com a quantidade de cotas parada; nunca viram evento sozinhos, e podem ser perda), a tabela de eventos (amortização, rendimento distribuído e grupamento, vigentes ou anulados) e o que ficou fora do ajuste. **Lançar evento** (uma data, uma lista colada ou um grupamento) e **Anular** pedem a capacidade `lancar_evento` e abrem um pedido que **outra pessoa aprova** em Atividades › Aprovações. Aprovado, o evento passa a valer na cota ajustada, que alimenta o retorno da Performance, o risco e a evolução do fundo; a cota do arquivo não muda. O evento só ajusta a cota: não há livro de transações onde lançá-lo (ADR 0003, adendo de 14/12/2026).

Na **Análise do fundo** (17/11/2026), a classe da página tem duas sub-abas:

- **Composição:** **segue o que a carteira tem** (10/12/2026). O segmento que passa de metade dos ativos (crédito, fundos, imóveis, renda variável ou liquidez; senão, mista) escolhe os quatro números que abrem a página e a seção que vem primeiro: no **crédito**, o crédito privado, a PDD estimada, o maior devedor e o prazo médio; em **fundos** (o DAMA, só com cotas de outros FIIs), os fundos investidos, as cotas listadas, a maior posição e a liquidez imediata; em **imóveis**, as unidades, a área e o maior empreendimento. As seções específicas só aparecem se a carteira tem o segmento:
  - **Crédito:** os **maiores devedores** (o devedor da ficha de cada ativo no Cadastro; o que está sem devedor é contado à parte, com o aviso de onde preencher), o **Relatório de PDD** (valor × % de provisão do XML; o emissor em coluna própria) e o rating, quando a ficha tem nota;
  - **Fundos investidos:** as posições, listadas e não listadas, e o agrupamento por gestor e por segmento quando a ficha do cadastro tem o dado;
  - **Imóveis:** por empreendimento, com as unidades, a área e as cidades do cadastro.

  Valem para qualquer carteira a **concentração por ativo** (top 1, 5 e 10, HHI e o número efetivo de ativos), a **liquidez imediata** (caixa, títulos públicos e o que se vende em bolsa, contra o a pagar), o **por tipo de ativo**, o segmento, o indexador (se a carteira traz), os maiores emissores e, quando há, vendidos, opções e aluguel, com a exposição bruta sem caixa e sem aluguel. A tela não repete a fonte, a data e o motor da carteira.

- **Vencimentos:** prazo médio ponderado, taxa média por família de indexador (a taxa implausível fica fora e é listada), faixas, próximos vencimentos e provisões datadas.

Os números saem do motor `fundAnalysis`. Quando o arquivo não traz o dado (a memória de cálculo não tem vencimento, taxa nem PDD), a tela diz por quê.

A aba Cadastro da entidade é um **resumo de leitura** com o botão "Editar no Cadastro". Quem altera dado mestre faz isso na seção Cadastro, onde ficam a procedência por campo, o histórico e a união de cadastros.

### As outras três entidades

| Entidade                    | Rota                                               | Abas que existem                                                                       | Particularidade                                                                           |
| --------------------------- | -------------------------------------------------- | -------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| **Portfólio** (tese, book)  | `/operacao/portfolios/:id`                         | Panorama, Carteira, Resultados, Risco, Governança                                      | Lista escolhida à mão; o consolidado soma fluxos mês a mês, não métricas                  |
| **Cotista**                 | `/operacao/cotistas/:id`                           | Panorama, Carteira (posição por fundo e classe), Resultados, Governança, Cadastro      | Dado pessoal mascarado fora do escopo de quem vê                                          |
| **Empreendimento** (Equity) | `/operacao/real-estate-equity/empreendimentos/:id` | Panorama, Carteira, Análise, Resultados, Cadastro (Risco e Governança só com conteúdo) | NAV a 100% do projeto; capital modelado, não caixa; detalhado em Operação › Monitoramento |

## Dashboard

Três páginas para acompanhar, sem operar. Abre em **Asset**, com a faixa atmosférica no topo, único lugar da plataforma em que ela aparece além do login.

| Página    | Rota              | Pergunta                                                                               | Conteúdo principal                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | Ações                                                                              |
| --------- | ----------------- | -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Asset     | `/inicio`         | Como está a casa hoje, e o que mudou desde ontem? (no topo, um resumo do dia em frase) | AUM total, número de fundos e variações (sem selo de estado nos números do AUM); **evolução do AUM** em gráfico de área e **exposição por classe de ativo ao longo do tempo** em área empilhada (mês a mês, a mesma conta do cartão do dia; soma de posições, não de PL); **captação líquida registrada** (a lançada nos fundos, nunca deduzida do PL) em gráfico de barras, com a tabela mensal ao lado; maiores variações de cota (a composição por gestora, classe de ativo, tipo de fundo e administrador e a receita de gestão estimada moram em Operação › Gestoras, desde 9/12/2026) (as filas e a esteira moram em Operações) | Trocar gestora e data; exportar                                                    |
| Mercado   | `/inicio/mercado` | O que o mercado fez e espera?                                                          | Curvas DI, pré e IPCA; CDI, Selic, IPCA, câmbio; Focus; séries no tempo (Selic meta, CDI, IPCA, IGP-M e INCC em 12 meses, dólar e euro, juro real esperado e realizado, com o Focus); juro real esperado no topo; variação mensal de CDI, INCC, IPCA e IGP-M (quadro de ano por mês); calendário macro da semana                                                                                                                                                                                                                                                                                                                      | Escolher o período dos gráficos (12 meses, 3 anos, tudo)                           |
| Operações | `/inicio/dia`     | O dia fechou?                                                                          | Arquivos recebidos contra esperados, por fundo e hora; carteiras recebidas e fechadas; eventos, liquidações e resgates do dia; filas por área (tabela: na fila, com alguém, atrasados e espera) e a esteira de operações                                                                                                                                                                                                                                                                                                                                                                                                              | Abrir a pendência; cobrar o arquivo atrasado; escolher a data (na linha do título) |

## Atividades

Seis páginas, todas sobre o mesmo objeto: a **atividade**, que tem dono ou fila, prazo e origem. A pendência de dados, a aprovação e a etapa da esteira são atividades de origens diferentes, e por isso cabem nas mesmas listas. Abre em **Minhas tarefas**, ordenada por prazo.

| Página         | Rota                     | Pergunta                                   | Conteúdo principal                                                                                                                                                                                                                                                                                             | Ações                                                    |
| -------------- | ------------------------ | ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| Minhas Tarefas | `/atividades`            | O que é meu, e até quando?                 | Tudo atribuído à pessoa: tarefas, etapas da esteira, aprovações, pendências; lista ou quadro                                                                                                                                                                                                                   | Concluir, delegar, devolver à fila                       |
| Filas por Área | `/atividades/filas`      | O que está esperando alguém pegar?         | Uma fila por área de equipe (Análise, Monitoramento, Gestão e Backoffice; toda atividade cai numa delas); a mesa saiu do sistema (09/12/2026); as pendências de dados (exceções de ingestão, quebras, cadastros sem par, conflitos de fonte) entram aqui como tarefas; SLA; cada tarefa leva documentos anexos | Puxar; redistribuir (gestor); anexar e retirar documento |
| Aprovações     | `/atividades/aprovacoes` | O que espera o meu segundo olho?           | Evento manual, preço manual, estorno, metodologia, operação dentro da alçada; com o antes, o depois e quem pediu                                                                                                                                                                                               | Aprovar, devolver com motivo                             |
| Agenda         | `/atividades/agenda`     | O que vence ou acontece nos próximos dias? | Eventos regulatórios, assembleias, contratos a vencer, eventos de ativos, liquidações; calendário e lista (a visão "Eventos" lista os cadastrados)                                                                                                                                                             | Novo evento; anexar evidência                            |

## Cadastro

A bancada do dado mestre. Quatro páginas, na ordem **Gestoras · Fundos · Ativos · Prestadores** (reorganização de 27/11/2026: a seção abre em Gestoras; Fundos e Classes virou Fundos, Instrumentos virou Ativos; **Pessoas saiu** do Cadastro. Em 4/12/2026 **Entidades e Emissores saiu** — a rota `/cadastro/emissores` deixou de existir; o emissor seguiu em Operação › Emissores até 11/12/2026, quando essa visão também saiu e nenhuma tela passou a listar ou editar emissores — e **Prestadores** foi construída). As rotas das páginas antigas ficaram (`/cadastro/fundos`, `/cadastro/instrumentos`): só o nome mudou. Classificações, Índices e Fontes foram para o Painel de Desenvolvimento em 16/11/2026. Cada registro tem a mesma ficha:

- **Campos:** cada campo mostra a fonte, e a precedência entre fontes é editável por campo.
- **Identificadores:** o código de cada fonte, com vigência.
- **Histórico:** o dado bitemporal, quem mudou o quê e quando.
- **União e separação:** juntar dois cadastros do mesmo papel ou separar um cadastro que juntou dois.
- **Onde é usado:** quantas posições e operações apontam para o registro.

Ativos abre com **todos** os registros (pedido do usuário de 16/11/2026). Os filtros de pendência (sem identificador, conflito de fonte, sem categoria) ficam ao lado, para o analista usar depois.

A **ficha da gestora** (Cadastro › Gestoras, 27/11/2026) abre num painel com um resumo fixo no topo (CNPJ, situação, número de fundos geridos e diretor de gestão; sem etiquetas de pendência) e abas na URL (`?ficha=`). São as abas que se aplicam a uma gestora; as sete abas de análise (Panorama, Carteira, Análise, Resultados, Risco, Governança) ficam na página da gestora em Operação › Gestoras, e esta é a aba Cadastro dela:

- **Resumo:** identificação (o nome e o CNPJ são da organização, em Gestão › Organização), o regulatório (categoria na CVM, código CVM e ANBIMA, ato de autorização e data, início das atividades), contato e endereço.
- **Responsáveis:** os quatro diretores que a CVM exige (gestão, compliance, risco e PLD; um por cargo, vigente) e, na opção "Outro", qualquer outro cargo, digitado (27/11/2026; os contatos operacional e comercial saíram da lista). Cada um tem vigência. "Novo responsável" e "Anexar documento" ficam só nas abas deles; o rodapé do painel tem só "Editar ficha".
- **Fundos geridos:** os fundos do Cadastro que têm a gestora (pelo CNPJ), com as classes ativas; é leitura, a gestora de cada fundo se edita na ficha do fundo.
- **Documentos:** contrato social, ato declaratório da CVM, adesão à ANBIMA, formulário de referência, políticas, código de ética, seguro e certidões, com validade; vencido e a vencer (30 dias) viram pendência. Retira-se com motivo, nunca se apaga.
- **Histórico:** as versões da ficha, com desde quando valiam e quem registrou (bitemporal, ADR 0004).

**A lista** tem as colunas Gestora, CNPJ, Categoria na CVM, Diretor de gestão, Fundos (só o número), PL e Situação. O PL é o da visão da casa (o mesmo de Operação › Gestoras, na data de referência da URL); a casca junta os dois módulos, e a tela só mostra. **Não há busca, filtro, coluna de pendência nem de código CVM** (pedidos do usuário de 27/11/2026: são sempre poucas gestoras). A API calcula as pendências (sem código CVM, sem diretor de gestão, de compliance ou de risco, documento vencido e documento a vencer) e devolve em `pendencias`, mas a tela não as mostra por ora. A API (`/registration/managers`) segue aceitando `busca`, `situacao` e `pendencia`, e a busca global (Ctrl+K) acha a gestora pelo nome.

A ficha do instrumento abre num painel com as etiquetas de pendência no topo e abas na URL (`?ficha=`):

- **Resumo:** primeiro as **informações gerais** (categoria, emissor com nome e CNPJ, identificadores e observações) e depois as **informações específicas do tipo**: só o essencial de cada categoria (no crédito, emissão, vencimento, indexador, taxa, periodicidade, amortização, devedor e rating; na ação, espécie, segmento de listagem, bolsa, moeda e setor; na cota de fundo, o CNPJ do fundo, a classe ou classificação, os prestadores, os prazos de cotização e as taxas…). O que falta aparece como "—", com a contagem e o atalho para Características.
- **Características:** a ficha por tipo completa, com os campos próprios de **toda** categoria (crédito, título bancário e público, cotas de FII, FIDC e outros fundos, ação, opção, derivativo, caixa, imóvel e participação societária); é onde se preenche e se edita. O que alimenta cálculo tem formato padrão (taxa e prazo em número, rating e indexador em lista), o campo que não se aplica some (sem "% do indexador" no prefixado) e o formulário mostra "Lê-se: IPCA + 7,25% a.a." na remuneração. O que o XML do administrador (ou a servicer, na CCI) já informa entra sozinho como a primeira versão da ficha, só na primeira vez, e a origem fica no histórico, sem etiqueta na tela. A pessoa corrige o que veio errado e o que ela salva prevalece: as carteiras seguintes não alteram a ficha.
- **Participação:** só para a participação societária (holding, SPE, empreendimento). Mostra quem detém o instrumento e quanto (o quadro societário, com vigência), o que ele detém (a cadeia para baixo, com a participação direta e a efetiva de cada nível) e o histórico das trocas do quadro. Percentual ausente aparece como "não informado" e deixa a efetiva "incompleta", nunca zero.
- **Documentos:** termo de securitização, escrituras, contratos, laudos e rating. O documento se retira, nunca se apaga.
- **Identificadores:** os identificadores, as propostas de união e as uniões.
- **Histórico:** as versões do cadastro, com desde quando valiam e quem registrou.

**A lista de Fundos** (27/11/2026) tem as colunas Fundo, **Tipo** (FII, Multimercado, Renda fixa...: a classe ANBIMA da ficha, que se escolhe em "Tipo do fundo" no formulário; vazia quando ninguém informou, sem adivinhar pelo código ANBIMA), CNPJ, Gestora, Administrador, Classes (só as ativas) e PL. O nome do fundo vai sempre em maiúsculas, na lista, na ficha e na gravação. **Não há busca, filtro nem coluna de pendência.** O PL é o da visão da casa (o mesmo de Operação › Fundos, na data de referência da URL): a casca junta os dois módulos, e a tela só mostra.

A ficha do fundo segue o mesmo desenho. O resumo fixo mostra o CNPJ, o número de classes **ativas** (as encerradas ficam na aba Classes), a gestora e o administrador. O rodapé do painel tem só "Editar"; "Nova classe" fica na aba Classes. As abas, também em `?ficha=`, são:

- **Resumo:** o cadastro (tipo do fundo, tipo ANBIMA, **listagem**, ticker, condomínio e o **gestor, que é um usuário do sistema**) e os prestadores. Além dos seis fixos (gestora, administrador, custodiante, auditor, escriturador e distribuidor), **"Adicionar prestador"** registra qualquer outro (consultor, assessor jurídico, agente fiduciário...): o cargo é digitado, o prestador se identifica pelo CNPJ, tem vigência e se encerra, nunca se apaga. A listagem diz onde o fundo é listado: bolsa (B3), balcão organizado (CETIP), balcão não organizado ou não listado; qualquer uma, menos "não listado", aceita ticker.
- **Classes:** um cartão por classe, com as vigentes primeiro e as encerradas por filtro; "Nova classe" fica aqui.
- **Taxas e prazos:** o **cronograma de taxas** e os prazos. Cada taxa tem tipo, taxa % a.a., base (cota patrimonial ou a mercado), mínimo mensal em R$, condições dos primeiros meses **em degraus** (por exemplo, 0,5% até o mês 6 e 1% até o mês 12; depois vale a taxa normal; até 10 degraus, o mês contado do começo da taxa) e vigência, no fundo todo ou numa classe. Os **tipos de taxa são um catálogo que se amplia** (administração, gestão, custódia, performance, distribuição, escrituração, controladoria, ingresso e saída; mais os que a pessoa criar, que se renomeiam e se inativam). **O formulário do fundo não tem campo de taxa**: as taxas se cadastram só aqui. A taxa normal de gestão, administração e custódia do fundo é **espelhada** na ficha (de onde os cálculos de receita ainda leem); só o que veio da carga ou da estruturação e ainda não está no cronograma aparece em "Taxas fora do cronograma".
- **Ficha completa** e **Contas**, como antes.
- **Documentos** (no lugar de Fontes, que saiu): regulamento, contratos, atas, comunicados, políticas e laudos, com validade (vencido e a vencer em 30 dias ficam marcados); retira-se com motivo.
- **Histórico.**

| Página      | Rota                     | Pergunta                          | Conteúdo principal                                                                                                                                                                                                                                                                                                                                                                                                                                       | Ações                                                                       |
| ----------- | ------------------------ | --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| Gestoras    | `/cadastro/gestoras`     | Quem gere os fundos da casa?      | As gestoras dos fundos internos do grupo: razão social, categoria e códigos na CVM e na ANBIMA, ato de autorização, responsáveis (diretores e contatos), fundos geridos, documentos com validade e histórico; pendências por ficha                                                                                                                                                                                                                       | Editar ficha; novo responsável; anexar documento                            |
| Fundos      | `/cadastro/fundos`       | Como cada fundo está estruturado? | Fundo, classes e subclasses da 175; prestadores; taxas; prazos de cotização e liquidação; gestora. Na ficha do fundo, as abas Ficha completa (performance com régua, periodicidade e método; taxa máxima e de saída; classe ANBIMA, público-alvo e tributação; agência de rating; mínimos; ficha de cada classe por cima da do fundo) e Contas (com vigência; uma principal); cronograma de taxas e documentos                                           | Novo fundo; nova classe; nova taxa; anexar documento                        |
| Ativos      | `/cadastro/instrumentos` | O que é cada papel?               | Instrumentos por molde e categoria, com identificadores, emissor e qualidade do cadastro                                                                                                                                                                                                                                                                                                                                                                 | Novo Ativo; unir; separar                                                   |
| Prestadores | `/cadastro/prestadores`  | Quem presta serviço aos fundos?   | Administradores, custodiantes, auditores, escrituradores, distribuidores e agências de rating, pelo CNPJ: funções e fundos atendidos (lidos dos fundos), ficha cadastral (razão social, códigos, situação, contato, site), contatos com vigência, contratos com vigência e nível de serviço (vigente, a vencer, vencido, rescindido) e documentos. Ficha em seis abas: Resumo, Contatos, Contratos, Fundos atendidos, Documentos e Histórico (4/12/2026) | Novo prestador; editar ficha; novo contato; novo contrato; anexar documento |

## Oportunidades

Quatro páginas de tudo que ainda não é carteira: cliente que ainda não investiu, fundo que ainda não existe, ativo que ainda não foi comprado. Também fica aqui o que a gestora mostra para fora. Abre no **funil de Investment Solutions**.

| Página                    | Rota                                  | Pergunta                               | Conteúdo principal                                                                                                                                            | Ações                                                                  |
| ------------------------- | ------------------------------------- | -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Investment Solutions      | `/oportunidades/investment-solutions` | Que fundos novos estamos desenhando?   | Funil de Fundos (originação à conclusão, com a viabilidade na análise) e estruturação                                                                         | Nova oportunidade de fundo                                             |
| Fundos Discricionários    | `/oportunidades/discricionarios`      | Que fundos novos estamos desenhando?   | O mesmo de Investment Solutions, tocado por outra área                                                                                                        | Nova oportunidade de fundo                                             |
| Novos Ativos              | `/oportunidades/novos-ativos`         | O que estamos analisando para comprar? | Um fluxo único para todas as classes de ativo, com pareceres obrigatórios, até a aprovação                                                                    | Novo ativo em análise                                                  |
| Relações com Investidores | `/oportunidades/investidores`         | —                                      | Painel, prospecção (o funil), cadastro de parceiros e cadastro de investidores; depois, relatórios mensais, cartas, informes de rendimento, portal do cotista | Nova prospecção; novo parceiro; novo investidor; mover etapa; inativar |

Em uso desde 16/11/2026 (pacote oportunidades):

- **Investment Solutions e Fundos Discricionários** são idênticas (17/11/2026): abas `?aba=`
  Funil de Fundos e Estruturação (a aba Fundos operados saiu em 17/11/2026).
  - **O funil de fundos (7/12/2026)** é Originação > Análise e Viabilidade > Comitê de Produtos >
    Termos e Proposta > Estruturação > Conclusão, com uma coluna por etapa aberta; as encerradas
    (Conclusão e Reprovada, antes Aprovada e Descartada) aparecem por filtro, sem nada recolhido.
  - **Cada etapa pede até três coisas (7/12/2026):** as **informações necessárias**, as
    **aprovações** e, só onde faz sentido, um **checklist** de tarefas. Em 8/12/2026 saíram os
    checklists da Originação (que não pede nada), do Comitê de Produtos (só a aprovação) e de Termos
    e Proposta; o checklist ficou na Conclusão. "Requisitos da etapa", no painel, mostra as
    aprovações e o checklist da etapa atual, sem contagem de pendências das etapas anteriores, e
    **nem aparece** quando a etapa não tem aprovação nem checklist (Originação e Análise e
    Viabilidade); as informações necessárias aparecem só ao mudar de etapa, para não repetir.
  - **A aprovação é direcionada a um usuário (7/12/2026):** "Pedir aprovação" escolhe quem decide
    (qualquer usuário, inclusive quem criou a oportunidade) e abre um pedido em **Atividades ›
    Aprovações** dele, só dele. Ao aprovar, a aprovação da etapa é gravada em nome dele e, estando
    dadas todas as aprovações da etapa e cumprido o resto que ela pede, a oportunidade **avança
    sozinha para a próxima etapa**; se faltar algo, fica onde está e o pedido registra a pendência.
    Devolver pede motivo; quem pediu cancela.
    Bloqueiam a saída da etapa as informações (o estudo anexado e a viabilidade registrada; a
    proposta ou o term sheet) e **todas as aprovações**: decisão do Comitê de Produtos; aprovação
    interna da proposta e aceite do cliente; jurídico, compliance e risco, na Estruturação. **O
    parecer da viabilidade pode ser negativo e a oportunidade ainda vai ao Comitê**, que decide. A
    Análise e Viabilidade não tem checklist: apresentar o estudo basta. O checklist que
    sobra só registra (quem marcou e quando). Pular etapas pede os requisitos de todas as
    puladas; voltar e reprovar não pedem nada. Revogar uma aprovação pede o motivo e fica no
    histórico. A definição de cada etapa mora em `FUND_STAGE_SPECS` (backend).
  - **A ficha da oportunidade de fundo (7/12/2026):** o campo principal é o **Nome da
    Oportunidade**; o cliente ou parceiro é um texto obrigatório, sem busca no cadastro de
    pessoas; não há probabilidade, nem "Ponderado", nem "Como o funil anda" (o funil de
    investidores os mantém); a previsão chama-se Previsão de Início; ao criar, o Responsável é Eu ou
    a fila de **Análise** (só ela), nunca um usuário específico; e as observações são Observações e
    Descrição da Estrutura do Fundo. A fila abre um item em Atividades › Filas por Área (origem
    Oportunidade de fundo): quem o puxa passa a responder pela oportunidade, e concluí-la ou
    reprová-la fecha o item.
  - **O responsável acompanha a etapa (7/12/2026):** cada etapa pode ser de uma área, então a
    ficha tem, ao lado do Responsável, o botão **Atribuir**. Ele leva a oportunidade a uma pessoa
    ou à fila de qualquer área (Análise, Monitoramento, Gestão, Backoffice), com uma nota. A
    atividade de quem respondia é cancelada, com o motivo "Atribuída de X para Y por Z", e abre
    uma nova: nas Minhas Tarefas da pessoa, ou na fila da área para alguém puxar.
  - A oportunidade abre num painel com os dados, a mudança de etapa e o histórico.
  - A **Viabilidade** (17/11/2026; ampliada em 7/12/2026), com o estudo anexado e os números-chave
    digitados, vive no painel da oportunidade, que tem também Documentos e Participantes. Além do
    PL-alvo, do retorno, das taxas e do prazo, registra a **estrutura de classes** (nome, tipo —
    única, sênior, mezanino, subordinada ou outra —, PL-alvo e retorno esperado de cada uma), o
    público-alvo, as taxas de administração e de performance, a subordinação mínima, a captação
    mínima, a liquidez e o resgate, e o lastro e as garantias. Cada registro é um acréscimo; o
    anterior fica no histórico.
  - **A aba Estruturação (7/12/2026) não tem botão de novo fundo:** o fundo entra sozinho quando a
    oportunidade chega à etapa Estruturação (e volta, com o checklist que tinha, se a oportunidade
    retornar a ela). Quem passa da etapa, por conclusão, reprovação ou volta a uma etapa anterior,
    vai para o **Histórico** da página, que tem uma **barra de busca** (nome, tipo, responsável ou desfecho); a situação do fundo segue a etapa, não se edita à mão. O
    painel do fundo não explica a origem nem pede o CNPJ em texto: traz só o campo Fundo no
    Cadastro e, enquanto o fundo não existe, o link "cadastre o fundo".
  - O fundo em estruturação abre o checklist das 6 fases, uma fase por vez. A atividade com
    responsável e prazo vira tarefa em Atividades; o painel tem Participantes e Documentos e leva
    ao Novo fundo do Cadastro, preenchido e ligado de volta.
- **Novos Ativos** (antes Prospecção de Ativos, 17/11/2026) é um quadro só, com um **fluxo único**
  para todas as classes de ativo (desde 8/12/2026): Originação › Análise do Ativo e Viabilidade ›
  Due Diligence › Análise Final › Conclusão, e dali Aprovado ou Reprovado. O desenho é o do funil
  de fundos: números-chave compactos, filtro (Em análise, Aprovados, Reprovados) e o botão Novo
  ativo em análise na mesma linha, e coluna vazia sem texto. **A classe se escolhe no Novo ativo
  em análise** (Renda fixa, Crédito privado, Ações, Ativos reais, Private equity, Multiestratégia,
  Caixa, Derivativos) e define as categorias, os rótulos e a **ficha própria**: o crédito pede
  securitizadora, lastro, garantias e amortização; as ações, o setor, o preço-alvo e o volume
  médio; os ativos reais, a cidade, a área, a taxa de capitalização e a vacância; o private
  equity, a natureza, a participação e o valuation, e assim por diante. Depois
  de criada, a classe não muda; os campos da ficha ficam guardados no próprio ativo. **Não há
  checklist.** Os **pareceres** de Análise do Ativo e Viabilidade, Due Diligence e Análise Final
  são obrigatórios: entrar numa etapa pede o parecer das anteriores. O parecer tem resultado
  (favorável, favorável com ressalvas ou desfavorável) e texto; o resultado não trava o fluxo,
  mas ele precisa existir, e corrigi-lo acrescenta um novo, sem apagar o antigo. **Aprovar** pede
  também a contraparte, o valor, o que a classe exige (indexador, taxa e vencimento no crédito e
  na renda fixa, por exemplo) e a recomendação escrita; **reprovar** pede o motivo. O botão
  **Atribuir**, ao lado do Responsável, leva o ativo a uma pessoa ou à fila de uma área, com
  uma nota, e abre a atividade do novo responsável, como no funil de fundos; aprovar ou reprovar
  fecha o item da fila. **Este processo não se liga ao Cadastro nem à esteira de Trading** (a
  seção "Cadastro e esteira" saiu do painel em 8/12/2026): aprovar é o fim do processo. Os
  aprovados e os reprovados têm uma **barra de busca** (nome, classe, contraparte, responsável
  ou motivo).
- **Relações com Investidores** (8/12/2026; reorganizada em 9/12/2026) tem quatro abas:
  **Painel** (números da prospecção, funil por etapa, quantos há em cada cadastro, distribuições
  e relações paradas), **Prospecção** (o funil de investidores **e** de parceiros: quadro por
  etapa, com arrastar e soltar, ou lista), **Cadastro de Parceiros** (distribuidores, prestadores
  e originadores) e **Cadastro de Investidores**. Os cadastros controlam quem está na base, se
  está **ativo ou inativo** (inativar pede o motivo e nada se apaga) e o relacionamento
  (classificação, responsável, contatos, última interação), com busca, filtros, CSV e Excel.
  Fechar uma prospecção **leva a relação ao cadastro do seu tipo**, como ativa (investidor vai para
  Investidores; os demais, para Parceiros); quem já é relacionamento da casa entra **direto** no
  cadastro, sem etapa de funil. Quem já está no cadastro não volta ao funil. A aba **Tarefas**
  saiu: tinha o mesmo fluxo da prospecção. A tabela `ir_tasks` fica guardada no banco, sem uso, e
  os itens de Atividades abertos por ela foram cancelados na migration. A relação tem Pessoa
  opcional: o lead sem CPF/CNPJ existe. A página não tem pergunta no cabeçalho. A aba
  **Negócios** (o funil de investidores, com valores) saiu antes, pedido do usuário: a página
  gerencia investidores e parceiros, não valores financeiros. O ticket estimado também saiu (tela,
  API, motor e exportação); a coluna `estimated_ticket` fica no banco, sem uso. A API do funil de
  negócios continua, sem tela. Os relatórios aos cotistas ainda não foram feitos.- **Novos Produtos** saiu da barra em 17/11/2026: cada fundo tem estrutura e tese próprias, e a
  viabilidade virou etapa do funil de fundos. O motor e as simulações ficam no backend, sem tela.

## Operação

A maior seção: 27 páginas em cinco grupos, 9 delas na faixa e as demais como visões, mais as páginas de entidade. A faixa não tem seletor de data: a data de referência fica dentro das páginas em que ela muda o que se vê (Fundos, Gestoras, Ativos e a página do fundo). Abre em **Gestoras**.

A faixa é de dois níveis (reorganização de 17/11/2026): Gestoras · Fundos · Backoffice · Ativos · Monitoramento em cima e as páginas do grupo ativo embaixo. Página que é visão de outra não ocupa lugar na faixa; a troca de visão fica no topo do conteúdo.

Reorganização de 23/11/2026, sem mudar rotas: **Gestoras** (a página Gestoras, que era visão de Fundos); **Fundos** (Fundos e Risco, e Risco reúne como subabas Enquadramento, Liquidez e Performance, as páginas do antigo Controle); **Backoffice** em terceiro (Nova Carteira, a antiga Gestão Diária, e Trading, que reúne como subabas Esteira, Ideias, Simulador, Boletas e Rateio e Comitê); **Ativos** (com Emissores como visão); **Monitoramento** (Imóveis, e desde 24/11/2026 Real Estate Equity e CCIs, que era a visão Lastros de Ativos; a Visão das Mesas e as cinco mesas saíram). Os grupos Controle, Trading e Mesas deixaram de existir (as páginas de Enquadramento, Liquidez e Performance saíram da faixa em 11/12/2026: ficam só dentro de cada fundo), e Portfólios, Cotistas, Fechamento do Dia, Eventos, Preços e Passivo saíram do mapa por ora (as telas de Eventos, Preços e Passivo foram removidas; os módulos e as regras continuam).

### Nova Carteira (em Backoffice)

**Nova Carteira** (antiga Gestão Diária, `/operacao/carteiras/gestao-diaria`) reúne fundo e classe,
três jeitos de começar e o botão **Histórico de Carteiras** (15/12/2026), que abre a lista de todas
as carteiras da classe (publicadas ou em revisão) em vez de uma fileira de botões na tela. **A data
não se escolhe: vem do XML** (13/12/2026). A tela não traz texto explicativo antes do formulário.

- **Upload de Carteira:** o analista escolhe o arquivo (botão **Escolher Arquivo**, com o nome do
  que foi escolhido ao lado), o sistema lê a data (com PL, cota e se fecha) e ele só confirma que a
  carteira é daquele dia. Segue a revisão com ajustes justificados, a validação do consolidado e a
  **publicação feita pelo próprio analista, sem aprovação de outra pessoa**. Só a anulação de
  carteira já publicada continua passando por **Atividades → Aprovações**. Não há troca de arquivo
  no meio da revisão: para outro arquivo, anula-se a carteira e envia-se um novo XML.
- **Revisão da carteira** (cartões, 15/12/2026): _Carteira Proposta_, a seção **Adicionar Ajuste
  Manual** (sempre à vista, não recolhida), os ajustes registrados e **Revisão e Publicação**
  (_Validar carteira e ajustes_, _Atualizar Carteira_, _Publicar carteira_). O demonstrativo tem as
  seções _Leitura do dia_, _Cálculo_, _Composição do PL_ (a antiga ponte, sem a coluna "Como se
  lê"), _Posições_, _Composição_ e _Provisões_.
- **Subir Lote Histórico:** vários XMLs de uma vez, publicados como o administrador os traz, sem
  leitura de movimentações nem ajustes. Os arquivos vão um a um, com o resultado de cada um na tela
  (publicada, ignorada ou recusada, com o motivo). **A carteira que não fecha também é publicada**
  (15/12/2026), marcada como _Publicada · não fecha_; o ajuste vem depois, abrindo o dia pelo
  Histórico de Carteiras: a tela reabre a revisão (sem movimentações), e a publicação do ajuste
  cria uma versão nova do dia, com a anterior guardada. Ficam de fora a carteira sem cotas, a de
  data futura, a com pendência de leitura e o dia já publicado pela Nova Carteira. Não reavalia os
  controles.
- **Carteira manual:** o analista sobe um XML de qualquer data, escolhe a data a que a carteira se
  aplica e carrega as posições para ajustar à mão (inclusive incluir ativos do cadastro). A
  carteira fica marcada como manual, com o arquivo e a data de origem.
- **Demonstrativo da consolidação** (motor `consolidationStatement`, metodologia 1.0.0): leitura do
  dia em frases, balanço (ativos por classe, caixa, a receber, a pagar, cotas em trânsito, PL pela
  conta × informado, cotas e cota; colunas anterior, consolidada, variação e peso), ponte
  do PL (resultado do dia + captação líquida implícita + arredondamento), variação por conta,
  posição a posição com efeito de quantidade e de preço, composição por classe e provisões.

**Histórico de arquivos** abre `/operacao/backoffice/ingestao` para consulta.
As posições publicadas ficam em **Fundos → Carteira**, por classe e data.

As listas que levam às páginas de entidade. Todas são listas-grade com agrupamento, totais e colunas escolhidas, e todas obedecem à data. Na faixa ficam Fundos, Ativos, Portfólios e Cotistas; Gestoras é visão de Fundos (Emissores era visão de Ativos e saiu em 11/12/2026); a CCI tem página própria em Monitoramento (abaixo). As páginas de entidade das sete continuam iguais.

| Página     | Rota da lista          | Rota da entidade                                                                     | Pergunta da lista                                                     |
| ---------- | ---------------------- | ------------------------------------------------------------------------------------ | --------------------------------------------------------------------- |
| Gestoras   | `/operacao/gestoras`   | `/operacao/gestoras/:id/<aba>`                                                       | — (sem pergunta no cabeçalho)                                         |
| Fundos     | `/operacao/fundos`     | `/operacao/fundos/:id/<aba>`; classe em `/operacao/fundos/:id/classes/:classe/<aba>` | Como está cada fundo hoje (PL, cota, retorno, estado do dia)?         |
| Ativos     | `/operacao/ativos`     | `/operacao/ativos/:id/<aba>`                                                         | O que os fundos têm, por classe de ativo, categoria e emissor?        |
| CCIs       | `/operacao/ccis`       | `/operacao/ccis/:id/<aba>`                                                           | Como estão as CCIs que os fundos carregam e o que precisa de atenção? |
| Portfólios | `/operacao/portfolios` | `/operacao/portfolios/:id/<aba>`                                                     | Como vão as teses e os books?                                         |
| Cotistas   | `/operacao/cotistas`   | `/operacao/cotistas/:id/<aba>`                                                       | Quem investe em quê, e quanto?                                        |

**Gestoras** (9/12/2026): a lista mostra o AUM Total, o número de gestoras e de fundos, e cada gestora com nome, CNPJ (coluna própria), fundos, AUM e % do AUM Total (sem selo de estado, sem a data da posição e sem o número de classes). A lista também mostra a variação de cada gestora **em 12 meses** e, no topo, a **maior gestora** (em % do AUM Total) e a **taxa de gestão média** (com a receita estimada ao ano). Abaixo dela, o que é contínuo e estratégico: o crescimento do AUM no ano e em 12 meses, a concentração em poucos fundos (maior fundo e os três maiores), o gráfico de **AUM por gestora** (área empilhada, mês a mês; as sete maiores e "Outras gestoras") e a **exposição por classe de ativo ao longo do tempo**; depois a **composição do AUM Total**: por tipo de fundo, por administrador e a exposição por classe de ativo do dia. O Dashboard Geral fica com o que se olha no dia (números do AUM, evolução, captação, maiores variações de cota, fundos e carteiras). A linha abre a página da gestora, que é chave por CNPJ (ou `nao_informada`, o agrupamento dos fundos sem gestora no cadastro). A página reaproveita o motor dos Big Numbers da casa filtrado pela gestora (`/investment/funds/house?gestora=`): o cabeçalho traz o AUM, a fatia no AUM Total, os fundos e a última carteira. **Panorama** (crescimento no ano e em 12 meses e a concentração em poucos fundos; a **evolução do AUM** da gestora em área, via `/investment/funds/house/evolution?gestora=`; a **exposição por classe de ativo ao longo do tempo** só dos fundos dela, via `/investment/assets/asset-classes/evolution?fundos=`; **a composição do AUM da gestora**: tipo de fundo, administrador e a exposição por classe de ativo do dia; o movimento do dia, como variações de cota e captação, fica no Dashboard), **Fundos Geridos** (a aba Carteira do modelo: os fundos que ela gere, com PL, última carteira e % do AUM, cada um abrindo a página do fundo), **Documentos** (a aba Governança do modelo, com o nome que a gestora lê: os documentos do Cadastro, com baixar, retirar e anexar novos para quem edita o cadastro) e **Cadastro** (a ficha resumida; responsáveis e histórico ficam em Cadastro › Gestoras). Análise, Resultados e Risco só aparecem quando houver o que mostrar. Os nomes das abas valem só para a gestora; as outras entidades seguem os nomes do modelo de sete abas.
ao_informada, o agrupamento dos fundos sem gestora no cadastro). A página reaproveita o motor dos Big Numbers da casa filtrado pela gestora (/investment/funds/house?gestora=): o cabeçalho traz o AUM, a fatia no AUM Total, os fundos e a última carteira. **Panorama** (variações em 30 dias, no ano e em 12 meses; receita de gestão estimada; captação registrada; AUM por tipo de fundo e por administrador; maiores variações de cota), **Carteira** (os fundos que ela gere, com PL, última carteira e % do AUM, cada um abrindo a página do fundo) e **Cadastro** (a ficha resumida; responsáveis, documentos e histórico ficam em Cadastro › Gestoras). Análise, Resultados, Risco e Governança só aparecem quando houver o que mostrar.

**Ativos** (11/12/2026): a lista fecha só com o número de ativos. A página do ativo tem quatro abas: **Panorama**, **Posições** (a aba Carteira do modelo, com o nome que o ativo lê, sem pergunta nem "Detido por" no título), **Documentos** (a aba Governança do modelo, com o nome que o ativo lê) e **Cadastro**. O título de cada aba vem sozinho, sem a pergunta embaixo; o número "Posição total" não traz mais a janela de carteiras. **Panorama** lê a evolução da posição (`/investment/assets/:id/evolution`, motor `positionEvolution`, métrica `evolucao_da_posicao_do_ativo`): resumo (PU médio, variação do último mês e desde a primeira posição, dividida em efeito da quantidade e efeito do preço), o gráfico do valor mês a mês e a tabela mensal com valor, quantidade, PU médio e variação. **Documentos** é a seção do Cadastro do instrumento (baixar, retirar e anexar para quem tem `editar_cadastro`). **Posições** lista fundo, classe (colunas separadas), data da posição, quantidade, PU e valor, sem selo de estado e sem a descrição na carteira nem a exposição (a participação intra-fundo continua marcada no valor). **Cadastro** traz a ficha com "Editar no Cadastro" na linha do título e os identificadores.

### CCIs: aba de Monitoramento (17/11 a 24/11/2026)

**CCIs é uma aba de Operação › Monitoramento**, ao lado de Imóveis e Real Estate Equity (decisão de 24/11/2026; saiu de Ativos, onde era a visão Lastros). A lista (`/operacao/ccis`) é a das CCIs que os fundos carregam, e a página da CCI (`/operacao/ccis/:id/<aba>`, atalho `/l/:id`) usa o esqueleto de abas. Ela lê o resultado do motor de crédito e **não refaz conta** (ADR 0008); onde a aba ainda não tem conteúdo, ela **não aparece**:

- **Aviso de boletas do período** (14/12/2026): ao subir a carteira, as boletas `registrada` da classe
  entre a carteira publicada anterior e o dia aparecem com o cruzamento (mesmo ativo e sentido):
  _confere_, _quantidade diferente_ ou _sem movimentação no XML_. O analista valida se a operação
  se cumpriu. A boleta cancelada não entra.
- **Sugestão de Leitura de Movimentação Realizada** (14/12/2026, motor `movementSuggestions`
  1.0.0): para cada ativo cuja quantidade subiu ou caiu desde a carteira anterior (o caixa não
  entra), um cartão com o ícone do sentido, a quantidade (de → para), o preço de referência e o
  valor estimado. **Toda sugestão exige uma decisão** em **Determinar Evento**, antes de publicar:
  _Compra/Venda_ (entra em Fundos › Carteira › Movimentações; a boleta é _Não registrar boleta_,
  uma das registradas ou _Registrar Boleta_, com o preço) ou _Evento_ (15/12/2026): o analista diz
  **qual evento foi** (vencimento, amortização, bonificação, grupamento, desdobramento ou outro),
  e a tela só oferece os que cabem na variação lida (vencimento não aumenta a quantidade; posição
  nova só admite "outro"). Grupamento e desdobramento pedem o fator (sugerido pelas quantidades,
  e conferido pelo servidor); vencimento e amortização aceitam o valor recebido; "outro" exige a
  nota. Cada evento fica guardado com tipo, quantidades antes e depois, fator e valor
  (`position_events`), para corrigir depois a rentabilidade da posição. Sem carteira anterior
  publicada não há sugestão.
- **Lista:** números-chave (saldo, provisão, LTV da carteira e só das CCIs com garantia, saldo acima de 90 dias, valor vencido, elegíveis, concentração, execução 9.514), a faixa "A olhar" (CCI sem confirmar, sem garantia, rating preliminar), a série mensal de inadimplência, busca, filtro por veículo e a tabela com rating (com a marca de **preliminar**), nota, provisão e etapa.
- **Lista › recebimentos e rastro (10/12/2026):** abaixo da série de inadimplência, o **recebido por mês** (com a média dos últimos 12 meses apurados), o **rastro de inadimplência por safra de vencimento** (pago × em aberto) e a **cobertura do histórico** por veículo, com filtro de veículo. O mês sem dado aparece como lacuna (`*`), nunca como zero. A tela lê as séries do motor (`creditCashSeries`), que nascem do **arquivo de pagamentos** enviado.
- **Enviar arquivo (`enviar_arquivo`, 10/12/2026):** botão único na lista, que abre um painel lateral de três passos (escolher, conferir, pronto) para dois arquivos: o **mensal da servicer** (o que atualiza as CCIs) e o de **pagamentos** (por parcela, ou mensal por veículo). Ler não grava: a prévia reconhece o formato pelos nomes das colunas, sugere ou lembra o mapeamento, mostra o que mudaria e os achados; só depois de conferir é que grava. O bruto fica guardado pelo hash, o mesmo arquivo duas vezes não muda nada e o veículo que o cadastro não conhece não é criado por arquivo de pagamento.- **Panorama:** saldo, atraso, LTV, rating e etapa, o que olhar e as condições da CCI (com o documento do devedor, só para quem tem `gerir_credito`).
- **Carteira:** **Extrato do colateral** (o colateral retido, o necessário para o LTV-alvo, o excedente liberável, o extrato de repasses com estorno, os parâmetros e os dados do imóvel e do laudo) e **Quem carrega** (o veículo e o fundo da plataforma).
- **Análise:** o rating (calculado, publicado, do comitê), a cobertura, os tetos e a nota por pilar e critério (o critério sem nota aparece como "sem nota", nunca zero) e as **decisões do analista**: DSCR, nota de cada critério qualitativo, rating do comitê, elegibilidade manual, default declarado e em recuperação, com o histórico (autor, aprovador, motivo).
- **Risco:** **Inadimplência e PDD**, **Simulador de PDD** (move o devedor de faixa, sem gravar) e **Execução 9.514** (as etapas, os dias e a meta; registrar a etapa).
- **Governança:** pendências abertas na fila de Monitoramento, correções do analista (fixar e soltar) e marcos da execução (estornar). **Cadastro:** identificadores, dados da servicer e o histórico dos fatos.
- **Quem escreve e como:** só o papel com `gerir_credito` vê os botões. DSCR, nota qualitativa, etapa, correção, colateral e repasse **entram na hora** (com motivo, autor e data) e o motor reexecuta; as decisões que mudam o que se publica (**rating do comitê, elegibilidade manual, default declarado e em recuperação**) abrem um pedido em Atividades › Aprovações, e **quem pede não aprova**. Tudo só se acrescenta: o erro se corrige por estorno ou por nova decisão.
- **Aba Metodologia:** a metodologia de crédito vigente (cobertura mínima, elegibilidade, arrasto, régua de provisão), que mora aqui, onde se aplica (Gestão não tem tela de metodologias), as versões e a **proposta de versão nova**, que também passa pelo segundo olho. Pesos, pilares, curvas e tetos mudam por revisão da metodologia, não por este caminho.
- **Ainda sem conteúdo (não aparecem):** Resultados, Carteira › Unidades, as fotos, a lâmina em PDF e a ligação com a Prospecção de ativos.

### Monitoramento: Imóveis e Real Estate Equity

**Sem Visão das Mesas (decisão de 24/11/2026).** A página Visão das Mesas e as páginas de mesa em `/operacao/mesas/:mesa` (Crédito Privado, Real Estate, Renda Fixa e Caixa, Renda Variável e Fundos, Derivativos, todas rascunho, menos a de Real Estate) saíram do mapa; não se quer trabalhar por esse caminho. A mesa saiu do sistema em 09/12/2026 (adendo do ADR 0012): nem dado ela é mais. O grupo Monitoramento ficou com **Imóveis** e **Real Estate Equity**, lado a lado na faixa.

**Real Estate Equity (24/11/2026).** Página própria ao lado de Imóveis, em `/operacao/real-estate-equity`, com as visões **Empreendimentos** (`/empreendimentos`), **Books** (`/books`) e **Organograma** (`/organograma`), trocadas no topo do conteúdo como as de Imóveis. A página inicial é o dashboard do Equity, sem pergunta sob o título e enxuto (11/12/2026): VGV, unidades, capital exigido e payback consolidados, o caixa consolidado projetado e o track record dos empreendimentos (os quadros de MOIC, DPI, TIR e dos dois números da posição e o desempenho por safra saíram da tela). **Empreendimentos** (11/12/2026) lista um por linha, sem pergunta sob o título, e abre a página do empreendimento: o nome divide a linha com a data de referência (sem o caminho "Real Estate Equity › Empreendimentos") e a cidade, o VGV e as unidades vêm em cartões pequenos antes das abas. As abas são Panorama, **Quadro Societário** (a aba Carteira do modelo, com o nome que ela lê), Análise e Cadastro; a aba Resultados saiu. O **Panorama** traz os oito números sem textos de apoio e os mesmos gráficos do book, só do projeto: o caixa acumulado com o cronograma, a obra prevista e realizada com o cursor de mês e o fluxo financeiro mensal. A **Análise** traz a obra (total, janela, pico, executado e a curva), os marcos, a projeção nos dois cenários e o **Fluxo do Projeto** (a grade mensal por rubrica); as medições de obra e o financiamento à produção deixaram de ter quadro próprio. Logo abaixo vem a **Planilha do projeto** (12/12/2026, ADR 0013): o fluxo mensal por rubrica, em quatro grupos (vendas, receita, custos e financiamento), onde quem tem a capacidade `ajustar_fluxos_equity` clica numa célula, informa o valor e o motivo, e o ajuste vale por cima da planilha com o selo "manual"; o quadro **Ajustes do analista** lista cada um (valor, planilha hoje, motivo, autor e data) e avisa "mudou" quando a planilha trouxe outro valor depois do ajuste. Soltar o ajuste devolve a célula à planilha, e o histórico fica. A projeção, os books e a obra recalculam a partir da série ajustada. **Books** são cenários de alocação sobre fluxos, salvos com vigência (11/12/2026: sem pergunta sob o título, sem seletor de cenário, sempre com o financiamento à produção, e sem textos de apoio nos números). A lista de Books mostra um cartão por book, e cada um **abre na sua própria página** (/books/:id, com a voltar para a lista), para os gráficos ocuparem a largura toda. O book aberto mostra o **caixa consolidado** com os indicadores em cartões ao lado (exposição máxima e o mês dela, payback pelo trimestre, TIR, resultado projetado e VGV alocado) e, no mesmo eixo de tempo, o **cronograma** dos empreendimentos: lançamento, obra, entrega e o crédito (liberações e amortização), com as faixas do ciclo de obras e das entregas e o pico de exposição; o cursor cruza o caixa do mês com quem está em obra. **Obra: previsto e realizado** desenha, por empreendimento, a curva de custo da planilha (previsto) e as medições físicas lançadas (realizado), com um cursor de mês que se toca como filme; o desvio é o da última medição, calculado pela API (desvio_da_obra), e a tela diz que previsto e realizado medem coisas diferentes. Abaixo da obra, o **fluxo financeiro dos projetos** desenha o fluxo mensal de cada empreendimento na fatia alocada (entradas em azul, saídas em dourado, todos na mesma escala) e, no fim, o fluxo do book, que é a soma deles; o cursor lê o mês em todas as linhas. A tabela da linha do tempo saiu: o cronograma carrega as mesmas datas. **Organograma** é a cadeia de participação desenhada do Cadastro, na horizontal (da holding do topo, à esquerda, para o que ela detém, à direita), sem pergunta sob o título e sem aviso de degraus sem percentual: o que falta aparece no próprio cartão ("não informada", "incompleta"). Os aportes e as distribuições são capital **modelado** pela planilha, não caixa, e o NAV é a 100% do projeto; as telas dizem isso. Imóveis (estoque e comercial) é a página ao lado e não faz parte do Equity.

**Imóveis (decisão de 23/11/2026; ajustes de 10/12/2026).** Os imóveis não moram dentro do Real Estate Equity: têm página própria em Operação › Monitoramento, **Imóveis** na faixa (`/operacao/imoveis`), com as visões **Dashboard** (a página inicial: imóveis, quantos estão na carteira, valor na carteira e por empreendimento; sem a pergunta no cabeçalho e sem a faixa "A olhar"), **Estoque** (`/operacao/imoveis/estoque`, um imóvel por linha) e **Propostas** (`/operacao/imoveis/propostas`, o funil). O imóvel abre num painel lateral com cinco abas: **Resumo** (ficha, ações e propostas), **Financeiro** (12/12/2026, do sistema anterior: as premissas — datas e valores de aquisição, contábil e de mercado, preço pedido, comissão, líquido do fundo, entrada em estoque, desligamento e retomado —, as despesas recorrentes com a periodicidade e quem paga, os débitos com a situação, as **demandas judiciais** (execução, cobrança, despejo, reintegração de posse, adjudicação, embargos, recurso ou processo, com o número, a vara, o valor da causa, a posição do fundo e a situação, que muda por fato novo), o fluxo a receber (um plano de **parcelas de mesmo valor de uma vez só**: primeiro vencimento, valor, quantidade e periodicidade; é um fato, e o estorno desfaz o plano inteiro) e as métricas que a API calcula: líquido do fundo, ROI, lucro projetado, excedente, custo total, dias em estoque, carrego mensal e débitos em aberto; sem preço ou sem custo a métrica fica em branco, nunca −100% nem lucro zero), **Fluxo de Caixa** (a antiga aba Despesas, 12/12/2026; o realizado do imóvel: lança-se despesa, custo ou receita com data, categoria, valor e nota; o fluxo de caixa por mês, com os meses sem lançamento zerados, e a saída média mensal; errou, estorna e lança de novo, nunca se edita nem se apaga; só o realizado, sem projeção) **Documentos** (matrícula, certidão de ônus, IPTU, contrato de compra e venda, laudo e outros; anexa-se e retira-se com motivo, e o arquivo fica na ficha do instrumento, sem cópia) e **Linha do Tempo** (12/12/2026; tudo o que aconteceu com o imóvel, do mais novo ao mais antigo: propostas, venda, bloqueio, locação, premissas, despesas e custos lançados, débitos, demandas judiciais, parcelas e anotações entram sozinhos, e a entrada e a saída da carteira vêm da própria carteira, sem estorno; o analista acrescenta o que quiser em **Adicionar evento**, uma anotação com o tipo: jurídico, obra e reforma, comercial, financeiro, documental, vistoria ou outro). O botão **Editar cadastro** do painel leva à ficha do instrumento em Cadastro › Instrumentos, na aba Características. O **cadastro** do imóvel (matrícula, cartório, ficha) fica em Cadastro › Instrumentos; **toda edição que não seja cadastral** (proposta, venda, bloqueio, anotação, lançamento de despesa, demanda judicial, estorno) é feita em Imóveis, nunca no cadastro. O valor e a situação vêm da carteira; o status comercial (12/12/2026; as colunas Última carteira e Variação saíram da lista) deriva dos fatos e da carteira, nesta ordem: **Vendido** (venda registrada, ou saiu da última carteira, e a ficha diz qual das duas; a venda ainda se registra para completar data, preço e comprador), **Bloqueado**, **Em negociação** (proposta em curso), **Alugado** (locação em vigor: Registrar locação e Encerrar locação, direto, com estorno) e **Disponível** (na última carteira). O analista pode **alterar o status à mão** (Alterar status, na ficha: Disponível, Em negociação, Alugado ou Vendido, com a justificativa): o fato vale por cima de todos os de cima, o último vence, e **Voltar ao automático** o estorna. Não apaga a locação, a venda nem as propostas, e Vendido à mão não é uma venda (sem preço, comprador nem aprovação; a venda se registra à parte); Bloqueado se escolhe em Bloquear. Aprovar proposta e registrar ou estornar venda pedem a aprovação de outra pessoa (capacidade `gerir_imoveis`).

Pelo adendo de 09/12/2026 do ADR 0012, a mesa saiu do sistema: não é dado, taxonomia nem escopo. A classificação é a classe de ativo. Se uma equipe voltar a ter ferramentas próprias, entra como página do grupo Monitoramento, pelo protocolo de migração.

### Trading

Na faixa ficam Esteira, Boletas e Comitê. O Simulador é visão da Esteira: ele testa a operação antes de ela entrar. A subaba Ideias saiu (12/12/2026): a tese nasce na própria solicitação da operação.

**Boletas (12/12/2026).** A boleta é registrada aqui (ação primária **Registrar boleta**, fluxo guiado em painel lateral: operação, documento e conferir; compra ou venda de um ativo do cadastro, sem efeito na carteira nem no caixa) e a operação a liga na conferência da esteira. O quadro lê as boletas registradas, cumpridas e canceladas. A página junta as boletas de **todos os fundos** num período (abre nos últimos 30 dias; de/até, fundo e vínculo são filtros na URL), com a data da operação, o fundo e a classe, a boleta (tipo, ativo e documento), a quantidade, o valor líquido (os custos entram), a liquidação e o **vínculo com a esteira**: _ligada_ (abre a operação), _sem operação_ (compra ou venda que nenhuma operação explica: o controle "boleta sem operação", em terracota, a investigar) e _cancelada_ (com motivo; não conta nos alertas). Aplicação e resgate de cotista não são boleta: seguem pelos fluxos de capital. A liquidação vem da data: liquidada quando a data chegou, a liquidar antes disso; o sistema não guarda uma confirmação à parte (o documento é a evidência). Três números no topo, do catálogo: boletas no período, sem operação e a liquidar. **Não construído, por decisão:** ordem-mãe, rateio entre fundos e importação de nota de corretagem. O sistema anterior não tinha rateio (a operação da esteira é de um fundo e uma classe) e não há regra de rateio nem arquivo de nota para migrar; se a gestora passar a operar o mesmo ativo em vários fundos de uma vez, entra pelo protocolo de migração.

| Página    | Rota                          | Pergunta                                              | Conteúdo principal                                                                                                                                                                        | Ações                                      |
| --------- | ----------------------------- | ----------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| Esteira   | `/operacao/trading/esteira`   | Onde está cada operação?                              | Operações por etapa (análise, pré-operação, aprovação, ordem, execução, liquidação, reconciliação), com quem está e há quanto tempo. A operação abre em `/operacao/trading/operacoes/:id` | Nova operação; registrar etapa             |
| Boletas   | `/operacao/trading/boletas`   | O que foi executado, e para qual fundo?               | As boletas registradas de todos os fundos, com a liquidação e a operação da esteira que cada uma executou; compra ou venda sem operação aparece como quebra                               | Registrar boleta                           |
| Simulador | `/operacao/trading/simulador` | Se eu fizer isto, o fundo continua dentro das regras? | Carteira projetada; enquadramento, risco e liquidez antes e depois                                                                                                                        | Simular; salvar cenário; levar à esteira   |
| Comitê    | `/operacao/trading/comite`    | O que o comitê decidiu?                               | Reuniões, pautas e atas com o impacto congelado. A ata abre em `/operacao/trading/comite/:id`                                                                                             | Nova reunião; registrar decisão; gerar PDF |

### Controle

Não há mais páginas de controle (11/12/2026). Risco, Enquadramento, Liquidez e Performance não são páginas transversais: cada um mora só na página de cada fundo, onde a visão é a do fundo.

| Onde (na página do fundo)  | Conteúdo                                                                                                                                                                                                                                                                                       |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Risco › Indicadores        | Risco do fundo, com **Avaliar agora** só daquele fundo                                                                                                                                                                                                                                         |
| Risco › Liquidez           | Escada e cobertura do fundo, política de caixa, giro e prazo das cotas e ações que ele detém (lidos do cadastro do instrumento; o ajuste manual cobre só o que falta lá), o **% do giro diário** a considerar e **Avaliar agora**; a fila de resgates é a captação de Carteira › Movimentações |
| Risco › Enquadramento      | Situação (bases avaliadas e rompimentos), regras do fundo (nova e encerrar), base e perfil da avaliação e **Avaliar agora**; o pedido de exceção abre o rompimento no fundo                                                                                                                    |
| Resultados › Performance   | Desempenho de cada classe contra o benchmark e o cadastro dos benchmarks do fundo (cadastrar e encerrar)                                                                                                                                                                                       |
| Resultados › Demonstrações | DRE, fluxo de caixa e balanço da classe apurados por competência (iniciar, editar, recalcular sugestões, fechar e reabrir), o consolidado mensal, trimestral, semestral e anual dos meses fechados, e os modelos (copiar, editar e atribuir à classe)                                          |

O que só existia nas páginas transversais e deixou de existir: os cartões-resumo da casa, o ranking de fundos por janela e a lista de todas as regras e perfis de todos os fundos.

### Backoffice

Na faixa ficam Nova Carteira e Trading. O Livro de Transações e a Reconciliação saíram do sistema (14/12/2026, ADR 0003, adendo): a carteira é a do administrador, e o que ela mostra de movimentação o analista confirma na Nova Carteira. Fechamento do Dia, Eventos, Preços e Passivo saíram por ora (23/11/2026): o usuário vai pensar em outro mecanismo para cada um.
A Nova Carteira reúne ingestão, validação, leitura de movimentações e boletas e publicação da carteira.

## Gestão

Três páginas que governam o acesso, fiscalizam o uso e organizam a própria gestora. Abre em **Usuários e acessos**.

| Página             | Rota                  | Pergunta | Conteúdo principal                                                                                                                                                                                                                                                                                                                                                                                     | Ações                                                   |
| ------------------ | --------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------- |
| Usuários e Acessos | `/gestao/usuarios`    | —        | Abas **Pessoas** (usuários, papéis, áreas das filas e exceções de permissão por pessoa: conceder ou retirar uma capacidade, com motivo), **Edição por papel** (o que cada papel pode editar, uma capacidade por linha) e **Visualização por papel** (quais páginas cada papel vê). Só o Administrador abre; o que muda vale na hora e fica na Auditoria; Administrador e Desenvolvimento não se editam | Convidar; mudar papel; editar permissões; abrir exceção |
| Auditoria          | `/gestao/auditoria`   | —        | Trilha só de acréscimo: as escritas (criar, alterar, aprovar, excluir) e os acessos (entrada, saída, senha) de cada pessoa, com o resultado e a origem, sem guardar o conteúdo enviado; filtrável por pessoa, tipo, área, resultado e período. Só o Administrador e o Diretor de risco e compliance veem (`ver_auditoria`)                                                                             | Exportar (Excel e CSV)                                  |
| Organização        | `/gestao/organizacao` | —        | Organograma do grupo: gestoras, áreas, cargos e pessoas (uma pessoa pode estar em várias) (ADR 0012)                                                                                                                                                                                                                                                                                                   | Editar estrutura                                        |

A conta da própria pessoa (senha, preferências, tema, densidade das tabelas) fica em `/conta`, aberta pelo menu do usuário (o círculo no canto superior direito), e não é uma página de seção.

## Painel de Desenvolvimento

Fica fora das seis seções e da barra lateral (ADR 0009, adendo de 16/11/2026). Abre pelo menu do círculo do usuário, no canto superior direito (desde 26/11/2026); a entrada só aparece para quem tem o papel **Desenvolvimento**. Quem chegar pela rota sem o papel vê "Você não tem permissão de acesso". Quem entra vê uma faixa própria com as três páginas, que também aparecem na busca. A rota `/desenvolvimento` abre em Classificações.

As três páginas saíram do Cadastro e guardam as réguas e a ligação com as fontes, que quem mantém a plataforma ajusta.

| Página                        | Rota                              | Pergunta                                                   | Conteúdo principal                                                                                                                                                                                                                                                              | Ações                                                      |
| ----------------------------- | --------------------------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| Classificações                | `/desenvolvimento/classificacoes` | Em que classe de ativo cada coisa entra?                   | Classes de ativo e subclasses, versionadas; estratégia, listagem, indexador, setor e região; padrão por categoria e exceção por ativo; mandato do fundo ao lado da classificação ANBIMA e CVM (ADR 0012). "Classe de ativo" é sempre por extenso: "classe" sozinha é a do fundo | Nova versão; classificar ativo                             |
| Índices, Curvas e Calendários | `/desenvolvimento/mercado`        | Com que réguas o sistema calcula?                          | Índices (CDI, IPCA, IGP-M), curvas, feriados por praça, convenções de contagem                                                                                                                                                                                                  | Nova série; corrigir ponto (com aprovação); lançar feriado |
| Fontes e Correspondências     | `/desenvolvimento/fontes`         | De onde vem cada dado, e como cada fonte chama cada coisa? | Contrato de cada fonte (o que traz, quando, dono, leiaute, precedência), com a saúde ao vivo; tabela de correspondência de códigos; linhas de carteira sem par                                                                                                                  | Nova correspondência; ligar linha sem par                  |

Dentro do painel, as ações continuam pelas capacidades do papel ativo (`editar_classificacao`, `editar_cadastro`, `coletar_mercado`, `enviar_arquivo`). A API não muda: o Dashboard › Mercado e a Operação continuam lendo índices, classificação e fontes.

## Fluxos guiados e elementos globais

### Fluxos guiados

Fluxo guiado é o que muda número oficial ou tem mais de uma etapa. Ele abre como **painel lateral** sobre a página em que a pessoa está, ou seja, sem trocar de tela. Os passos ficam no topo, e a validação é feita a cada campo (o enquadramento recalcula enquanto se digita a quantidade). Cada fluxo tem rota própria (`?fluxo=nova-boleta`), para poder ser aberto por link de uma pendência.

| Fluxo                      | Abre a partir de                                | Passos                                                                                        | Termina em                                                      |
| -------------------------- | ----------------------------------------------- | --------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| Nova Operação              | Prospecção, página do ativo, Ctrl+K             | Instrumento · fundo e classe · lado e tamanho · tese · pré-operação                           | Operação na esteira e atividade na fila da análise              |
| Boleta                     | Trading › Boletas                               | Fundo e classe · ativo ou cotas · datas e valores · documento                                 | Boleta registrada; cumprida quando uma movimentação a confirma  |
| Lançar Evento              | Eventos, página do ativo ou do fundo, pendência | Tipo · data e valor · fonte e evidência · impacto na cota                                     | Evento aguardando aprovação                                     |
| Aplicação ou Resgate       | Passivo, página do fundo, página do cotista     | Cotista · classe · valor ou cotas · datas de cotização e liquidação                           | Lançamento e efeito na escada de liquidez                       |
| Novo Instrumento           | Cadastro, Nova operação, pendência "sem par"    | Molde · identificadores · emissor · características do molde (cronograma, indexador)          | Instrumento no cadastro; a pendência que o pediu é reprocessada |
| Nova Carteira              | Operação › Backoffice › Nova Carteira           | Fundo · classe · XML (data lida e confirmada) · comparação · revisão e validação · publicação | Carteira publicada pelo próprio analista                        |
| Resolver Quebra            | Pendências, selo de quebra em qualquer número   | Pendência com dono · causa · ação (corrigir na Nova Carteira, chamar o administrador)         | Quebra fechada com causa, ou aberta com dono                    |
| Aprovar                    | Aprovações, notificação                         | Antes e depois · evidência · decisão                                                          | Registro aprovado ou devolvido com motivo                       |
| Nova Versão de Metodologia | CCIs › Metodologia                              | Parâmetros · simulação do impacto na carteira inteira · justificativa                         | Versão aguardando aprovação; vigora a partir da data escolhida  |
| Decisão de Comitê          | Comitê, etapa de aprovação da esteira           | Pauta · impacto congelado · votos · decisão                                                   | Ata e PDF; etapa da esteira concluída                           |
| Unir ou Separar Cadastros  | Cadastro, pendência de conflito                 | Os dois registros lado a lado · campo a campo · o que muda nas posições                       | Cadastro único (ou dois), com histórico                         |
| Fechar o Dia               | Fechamento do dia, Operações                    | Checklist do fundo · pendências que impedem · confirmação                                     | Dia fechado quando a carteira da classe foi publicada           |

### Elementos globais

Presentes em toda tela, sempre no mesmo lugar.

| Elemento           | Onde fica                                                        | O que faz                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ------------------ | ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Busca (Ctrl+K)     | Barra lateral, no topo                                           | Encontra tela e, nos dados do Cadastro, fundo, ativo, CCI, emissor e pessoa por nome, CNPJ ou identificador; executa ações ("nova boleta", "quebras do HGAG11")                                                                                                                                                                                                                                                                                                                  |
| Data de referência | Dentro das páginas de carteira (Fundos, Gestoras, Ativos, fundo) | Define o dia em que tudo é lido. Fora de hoje, uma marca dourada avisa. Mostra os números oficiais do dia, sem visão retroativa ("como sabíamos em" saiu em 23/11/2026)                                                                                                                                                                                                                                                                                                          |
| Seletor de mesa    | Removido em 23/11/2026; a mesa saiu em 09/12/2026                | Não se filtra por mesa                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Proveniência       | Gaveta aberta ao clicar em qualquer número com o selo de estado  | Mostra de onde veio o número: fonte, arquivo, hora, regra, cálculo, quem corrigiu. Inclui atalho para a pendência, se houver                                                                                                                                                                                                                                                                                                                                                     |
| Painel de contexto | Lateral direita da página de entidade, em tela larga             | Quem detém, eventos próximos, pendências abertas, últimas operações                                                                                                                                                                                                                                                                                                                                                                                                              |
| Notificações       | Cabeçalho, à direita (o sino)                                    | Os alertas de quem está logado, calculados na hora (`/task/alerts`): tarefa e evento da Agenda com prazo vencido, hoje ou nos próximos 5 dias úteis, que estão com a pessoa ou que ela criou à mão; pedido de aprovação que espera a decisão dela; pedido dela já decidido (7 dias). Cada um leva à tela certa; o número é o de não lidos (o "lido" fica no navegador); some sozinho quando a pendência se resolve. Quebra nova e arquivo atrasado ainda não entram (27/11/2026) |
| Comparar datas     | Ao lado da data de referência                                    | Escolhe uma segunda data; listas e números-chave mostram as duas e a variação                                                                                                                                                                                                                                                                                                                                                                                                    |
| Exportar           | Menu da lista-grade                                              | Planilha com as colunas visíveis e a data de referência no cabeçalho                                                                                                                                                                                                                                                                                                                                                                                                             |

## Estados, acesso e celular

### Estados de toda página

| Estado            | O que a tela mostra                                                                                   |
| ----------------- | ----------------------------------------------------------------------------------------------------- |
| Carregando        | Esqueleto com o desenho da página, nunca uma tela branca com "Carregando…"                            |
| Vazio             | O que vai aparecer ali e como fazer aparecer ("nenhum fundo nesta gestora; troque a gestora no topo") |
| Dado parcial      | A tela abre com o que há, e uma faixa creme diz o que falta ("3 fundos sem carteira em 30/09")        |
| Data fora de hoje | Marca dourada na data e no título; ações que mudam dado ficam desativadas, com o motivo               |
| Sem permissão     | A página diz o que falta e quem concede; nunca um erro genérico                                       |
| Erro              | O que deu errado e o que fazer, com o código do erro para o suporte                                   |

### Acesso

A página aparece para quem pode **ver**. A ação aparece para quem pode **fazer**. O escopo (fundos) filtra o conteúdo das duas.

| Seção         | Quem vê                                                                                                                                                           | Quem altera                                                |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| Dashboard     | Todos                                                                                                                                                             | —                                                          |
| Atividades    | Todos (o que é seu e da sua área; o gestor vê tudo)                                                                                                               | O dono da atividade; o aprovador                           |
| Cadastro      | Todos                                                                                                                                                             | Backoffice e dados                                         |
| Oportunidades | Comercial, gestão (prospecção)                                                                                                                                    | Comercial; gestão na prospecção                            |
| Operação      | Todos, dentro do escopo                                                                                                                                           | Por capacidade: gestão, risco e compliance, backoffice     |
| Gestão        | Por página: Usuários e Acessos, o Administrador; Auditoria, o Administrador e o Diretor de risco e compliance; Organização, o Administrador e o Diretor de gestão | Administradores (e o que a capacidade de cada tela disser) |

**O Administrador ajusta o acesso (Gestão › Usuários e Acessos).** O padrão mora no código; o Administrador guarda só o que muda, e "restaurar" apaga o ajuste.

- **Edição por papel:** cada capacidade de escrita liga ou desliga para cada papel. Vale na hora, na API e na tela.
- **Visualização por papel:** cada página liga ou desliga para cada papel. A página escondida some da faixa, do menu e da busca e abre como restrita. Vale só na tela: a API de leitura não muda, e o escopo continua filtrando o conteúdo.
- **Exceção por pessoa:** concede ou retira uma capacidade só de uma pessoa, por cima dos papéis, com motivo. Só de edição.
- **Travados:** Administrador e Desenvolvimento sempre têm tudo o que o código dá e não se editam.
- **Rastro:** toda mudança entra na Auditoria.
  O Painel de Desenvolvimento, fora das seções, é só do papel Desenvolvimento.

### Celular

No celular a plataforma serve para **consultar e aprovar**, não para operar.

- **O que existe:** Asset; Operações; Minhas tarefas; Aprovações; Panorama de qualquer entidade; busca.
- **Como fica:** as listas viram cartões por linha, e a barra lateral vira gaveta.
- **O que não existe:** fluxos que lançam número (boleta, evento, resgate). Eles mostram "abra no computador", com o link.

## Onde foi parar cada tela do sistema atual

Nenhuma função de hoje fica sem lugar. A coluna da direita diz a página nova, e a aba ou ferramenta quando for o caso.

| Hoje                                                                                                                                                                                                                                                                                                         | Na plataforma nova                                                                                                                                                                                        |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Big Numbers                                                                                                                                                                                                                                                                                                  | Dashboard › Asset; e a página da gestora, aba Panorama                                                                                                                                                    |
| Painel Macro                                                                                                                                                                                                                                                                                                 | Dashboard › Mercado                                                                                                                                                                                       |
| Operacional (fechamento, contratos a vencer, filas, esteira)                                                                                                                                                                                                                                                 | Dashboard › Operações; contratos em Atividades › Agenda                                                                                                                                                   |
| Atividades › Quadro e Filas                                                                                                                                                                                                                                                                                  | Atividades › Minhas tarefas e Filas por área                                                                                                                                                              |
| Solicitações internas e externas                                                                                                                                                                                                                                                                             | Sem página própria (a aba saiu em 27/11/2026); a solicitação vira tarefa nas filas                                                                                                                        |
| Cadastro › Pessoa Física e Jurídica                                                                                                                                                                                                                                                                          | Sem página própria (a aba Pessoas saiu do Cadastro em 27/11/2026); o cadastro de pessoas segue na API                                                                                                     |
| Oportunidades › Investment Solutions e Fundos Discricionários                                                                                                                                                                                                                                                | Oportunidades, mesmas páginas                                                                                                                                                                             |
| Analysis › Produtos                                                                                                                                                                                                                                                                                          | Oportunidades › Novos produtos                                                                                                                                                                            |
| Investor Relations                                                                                                                                                                                                                                                                                           | Oportunidades › Relações com investidores                                                                                                                                                                 |
| Fundos (lista)                                                                                                                                                                                                                                                                                               | Operação › Fundos                                                                                                                                                                                         |
| Fundo › Panorama, Carteira (posição do dia, comparação, provisões, previsão de taxas, movimentações), Análise (composição, liquidez, vencimentos, resgates programados), Resultados (performance, contábil, gerencial), Risco (indicadores, liquidez, enquadramento), Governança, Cadastro (ficha, cotistas) | Página do fundo, mesmas sete abas. O histórico vira as Movimentações realizadas; resgates programados vão para a aba Risco (liquidez contra o passivo); cotistas vão para a sub-aba Passivo               |
| Upload de carteira, memória de cálculo, carteira manual                                                                                                                                                                                                                                                      | Operação › Backoffice › Ingestão (fluxo Enviar arquivo). A carteira manual é a da Nova Carteira, marcada como manual                                                                                      |
| Eventos de cota (amortização, rendimento)                                                                                                                                                                                                                                                                    | Operação › Backoffice › Eventos (fluxo Lançar evento, com aprovação)                                                                                                                                      |
| Correções de PU, taxa e quantidade                                                                                                                                                                                                                                                                           | Fluxo Resolver quebra, ou preço manual em Backoffice › Preços; histórico na aba Governança do ativo                                                                                                       |
| Ativos (posições e cadastro) e página do ativo                                                                                                                                                                                                                                                               | Operação › Ativos e página do ativo; o cadastro vai para Cadastro › Instrumentos                                                                                                                          |
| Trading › Esteira, Pré-Trading, Comitê                                                                                                                                                                                                                                                                       | Operação › Trading › Esteira, Simulador e Comitê                                                                                                                                                          |
| Trading › Conferência da carteira (operações fora da esteira)                                                                                                                                                                                                                                                | Operação › Backoffice › Nova Carteira: a Sugestão de Leitura de Movimentação Realizada mostra a operação que o XML revela, e o analista a confirma                                                        |
| Private Credit                                                                                                                                                                                                                                                                                               | Operação › Ativos com a mesa de crédito; ficha na página do ativo (aba Análise)                                                                                                                           |
| CCIs › Visão geral, Carteira, Arquivadas                                                                                                                                                                                                                                                                     | Operação › Monitoramento › CCIs; Panorama da mesa de crédito                                                                                                                                              |
| CCIs › ficha (critérios, análise, rating, PDD, simulador, colateral, fotos)                                                                                                                                                                                                                                  | Página do lastro: Análise, Risco (com sub-aba Execução 9.514), Carteira (extrato do colateral)                                                                                                            |
| CCIs › Prospecção                                                                                                                                                                                                                                                                                            | Oportunidades › Prospecção de ativos                                                                                                                                                                      |
| CCIs › Veículos                                                                                                                                                                                                                                                                                              | Ligações do lastro (aba Carteira, "quem carrega")                                                                                                                                                         |
| CCIs › Metodologia                                                                                                                                                                                                                                                                                           | Mesa de crédito › Rating e PDD; a aba Metodologia em Operação › CCIs guarda as versões                                                                                                                    |
| CCIs › importação do painel                                                                                                                                                                                                                                                                                  | Mesa de crédito › Base da servicer (via Ingestão)                                                                                                                                                         |
| Real Estate Equity › Dashboard e Empreendimentos (oito abas)                                                                                                                                                                                                                                                 | Real Estate Equity (o dashboard) e Empreendimentos; a página do empreendimento usa as abas de entidade (Panorama, Carteira, Análise, Resultados, Cadastro; Risco e Governança só quando tiverem conteúdo) |
| Real Estate Equity › Books                                                                                                                                                                                                                                                                                   | Real Estate Equity › Books: o book é um cenário de alocação sobre fluxos, não um portfólio nem uma posição (decisão de 24/11/2026; difere do que o mapa previa)                                           |
| Real Estate Equity › Organograma                                                                                                                                                                                                                                                                             | Real Estate Equity › Organograma: a cadeia desenhada do quadro societário do Cadastro, não uma prancha livre (decisão de 24/11/2026)                                                                      |
| Real Estate Assets › Dashboard, Estoque, Pipeline comercial, documentos, linha do tempo                                                                                                                                                                                                                      | Monitoramento › Imóveis (dashboard, Estoque, Propostas); a ficha fica no cadastro do instrumento                                                                                                          |
| Fundos Investidos                                                                                                                                                                                                                                                                                            | Mesa de renda variável e fundos › Fundos investidos; a cota é um ativo com look-through                                                                                                                   |
| Relatório FIDC (código sem tela hoje)                                                                                                                                                                                                                                                                        | Página do fundo FIDC, aba Risco, sub-aba Subordinação e covenants                                                                                                                                         |
| Research (fora do ar)                                                                                                                                                                                                                                                                                        | Ficha do emissor (aba Análise) e Mercado; o acervo de notas volta como sub-aba quando o módulo voltar                                                                                                     |
| Compliance & Legal                                                                                                                                                                                                                                                                                           | Operação › Controle › Enquadramento; Agenda regulatória em Atividades; políticas na Governança da gestora                                                                                                 |
| Gestão de Usuários                                                                                                                                                                                                                                                                                           | Gestão › Usuários e acessos                                                                                                                                                                               |
| Relatórios e BI                                                                                                                                                                                                                                                                                              | Fica para depois: sem tela em Gestão por ora; o catálogo de métricas segue no código e vira explicação no ponto de uso                                                                                    |
| Gestão de Pessoas                                                                                                                                                                                                                                                                                            | Gestão › Organização                                                                                                                                                                                      |
| Configurações (minha conta)                                                                                                                                                                                                                                                                                  | `/conta`, pelo menu do usuário                                                                                                                                                                            |

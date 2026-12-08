# Pacote de migração: reconciliação (livro da gestora × carteira do administrador)

O que o sistema anterior sabe sobre conferir carteira, para a página
**Operação › Backoffice › Reconciliação** (`/operacao/backoffice/reconciliacao`,
domínio `investment`, módulo `reconciliation`).

- **Origem:** Sistema Asset em 11/11/2026, branch `main` sobre o commit `71a611b`.
  A árvore de trabalho tem mudanças não commitadas.
- **Números conferidos no banco de produção** em 11/11/2026, com scripts que só
  leem. Nada foi gravado.
- **Testes:** os 63 dos módulos envolvidos passam:
  - `carteira-comparacao.test.ts`: 16 (8 da comparação e 8 de taxas);
  - `asset-trades.test.ts`: 24;
  - `fechamento.test.ts`: 13;
  - `extrato.test.ts`: 10.

## Resumo honesto

**O sistema anterior nunca comparou livro com administrador. Ele não tinha
livro.** O que ele fazia:

1. **Conferia a carteira do administrador consigo mesma** (`validatePosition`):
   PL = cota × quantidade, PL = ativos + a receber − a pagar, ativos = soma das
   linhas.
2. **Comparava a carteira do administrador com a do dia anterior**
   (`compararCarteiras`), linha a linha, para o analista caçar erro de alocação.
3. **Deduzia operação da diferença de quantidade entre duas fotos**
   (`detectarMovimentacoes`, 5.303 negociações detectadas). É exatamente o que a
   plataforma nova proíbe.

Três números resumem o estado:

| O quê                                                               | Número           |
| ------------------------------------------------------------------- | ---------------- |
| Carteiras validadas por uma pessoa, desde sempre                    | **2**, de 11.923 |
| Dias em que o fechamento mostrou todos os fundos "validados"        | **Nenhum**       |
| Negociações detectadas que alguém complementou com PU ou observação | **0**, de 5.303  |

**O achado que mais importa para a página nova:** em **19/08/2026** o XML do
DAMA fecha consigo mesmo (`reconciled = true`), mas o PL do dia está
**R$ 817.815,12 abaixo**:

- é a liquidação D+2 das vendas de 17/08;
- esse valor saiu do "a receber" e não entrou em linha nenhuma;
- no dia seguinte, ele volta como aplicação no Tesouro Selic FI e subscrição da
  Senior V.

Conciliação interna não é reconciliação: é a quebra que a página nova tem de
pegar (seção 6, caso 4).

Arquivos (pasta `reconciliacao/`):

| Arquivo                                                           | O que é                                                                                                                                                                                     |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `codigo/carteira-comparacao.ts.txt` + `.test`                     | Comparação D0 × D-1, casada pela chave do ativo                                                                                                                                             |
| `codigo/asset-trades-helpers.ts.txt` + `.test`                    | A detecção: `detectarMovimentacoes`, `unificarIdentidades`, `descartarMovimentosDeEmenda`, `resumirNegociacoes`                                                                             |
| `codigo/asset-trades-actions.ts.txt`, `asset-trades-types.ts.txt` | Como a detecção monta a série (chave, lotes, classe) e grava. **Referência, não modelo**                                                                                                    |
| `codigo/fechamento-types.ts.txt` + `.test`                        | `montarFechamento`: ausente, divergente, a validar, validada                                                                                                                                |
| `codigo/extrato-helpers.ts.txt`, `extrato-types.ts.txt` + `.test` | Provisão baixada, fluxo de cotistas e o extrato deduzido (§27)                                                                                                                              |
| `codigo/carteiras-helpers-trecho.ts.txt`                          | `validatePosition` (a conciliação do XML), a tolerância, `assetIdKey` e `isinReal`                                                                                                          |
| `codigo/carteiras-actions-trecho.ts.txt`                          | Onde o fechamento, a comparação, a correção de posição e a conciliação da importação são montados                                                                                           |
| `codigo/memoria-calculo-conferencia-trecho.ts.txt`                | O que "conciliada" quer dizer numa carteira de memória, e o a receber/a pagar por diferença                                                                                                 |
| `codigo/carteira-manual-conferir-trecho.ts.txt`                   | A conferência da carteira manual (§13)                                                                                                                                                      |
| `codigo/esteira-classificar-trecho.ts.txt`                        | `classificarMovimentos`: a conferência da carteira contra a esteira                                                                                                                         |
| `codigo/exportar-reconciliacao-plataforma.ts.txt`                 | O script que gerou a exportação                                                                                                                                                             |
| `exportacao/contagens.json`                                       | Linhas por tabela, carteiras por origem × conciliada × validada, auditoria                                                                                                                  |
| `exportacao/manuais.json`                                         | Tudo que alguém digitou: correções de posição e histórico, validações, eventos de cota por fonte                                                                                            |
| `exportacao/nao-conciliadas.json`                                 | As 59 carteiras que não fecharam consigo mesmas, com as contas refeitas                                                                                                                     |
| `exportacao/deteccao.json`                                        | Onde a detecção erra: troca de origem, começo de série, ida e volta, lotes com a mesma chave                                                                                                |
| `exportacao/dias.json`                                            | **DAMA, 39 pares de carteiras vizinhas de 31/07 a 24/09/2026**: o que mudou linha a linha, efeito de quantidade e de preço, provisões novas e baixadas, negociações detectadas, ponte do PL |
| `exportacao/fechamento.json`                                      | `montarFechamento` em 25/08, 24/09 e 28/09/2026                                                                                                                                             |
| `exportacao/resumo.json`                                          | As contagens                                                                                                                                                                                |

```bash
npx tsx --env-file=.env scripts/exportar-reconciliacao-plataforma.ts docs/plataforma/pacotes/reconciliacao/exportacao
```

O script aceita outro fundo e outra janela: `... <pasta> <cnpj> <de> <ate>`.
O pacote `livro-piloto-dama` tem as carteiras completas nas pontas, o
`movimentos.csv` e o `provisoes.csv` da mesma janela. Este pacote não os repete.

---

## 1. Regras de negócio

As regras abaixo valem hoje. A coluna "Vem?" diz o que sobrevive na plataforma
nova.

| #   | Regra                                                                                                                                                                                                                                                                                                              | Seção          | Caso real                                                                                                                                                     | Vem?                                                                                                                                        |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **A carteira do administrador é conferida contra ela mesma antes de tudo** (`validatePosition`). São erros: PL ≠ cota × quantidade; PL ≠ ativos + a receber − a pagar ± cotas em trânsito; ativos ≠ soma das linhas. São alertas: a receber ≠ provisões C; a pagar ≠ provisões D. Passou nos erros = `reconciled`. | §20, carteiras | "Regras verificadas nos arquivos reais (diferença zero)". Sem os termos de cotas a emitir e a resgatar, fundo com movimentação pendente não fechava           | Sim, como **pré-condição**: carteira que não fecha consigo mesma não entra na reconciliação. Vira quebra do tipo "arquivo inconsistente"    |
| 2   | **Tolerância do XML: R$ 1,00 ou 0,05% do valor esperado, o que for maior.**                                                                                                                                                                                                                                        | carteiras      | —                                                                                                                                                             | Sim, como parâmetro com dono (seção "Decisões")                                                                                             |
| 3   | **Na memória de cálculo, só a soma dos ativos contra o PL bruto é erro** (R$ 0,05). Passivo e cota × quantidade são alertas (R$ 1,00).                                                                                                                                                                             | §20            | A planilha nem sempre abre o resgate em coluna própria. Cota em 8 casas sobre milhões de cotas passa de centavos sem erro                                     | Não: na plataforma nova a memória é fonte de carteira do administrador, e a conferência dela é a mesma da regra 1                           |
| 4   | **Na carteira manual, PL = ativos + a receber − a pagar trava (R$ 0,01); cota × quantidade é alerta.**                                                                                                                                                                                                             | §13            | Classe, cota de fechamento e arredondamento                                                                                                                   | Não: o livro calcula a carteira                                                                                                             |
| 5   | **XML prevalece sobre memória e manual no mesmo dia.** O XML troca a origem para `xml` e apaga as negociações detectadas daquele dia. A memória só preenche dia sem carteira.                                                                                                                                      | §20            | Antes, a reimportação seguinte da memória apagava o XML                                                                                                       | Sim, como **precedência de fonte** na carteira do administrador (bitemporal: a versão do XML substitui a da memória na leitura, sem apagar) |
| 6   | **A comparação é contra a carteira anterior que existe**, não contra D-1 do calendário. A data comparada volta na resposta.                                                                                                                                                                                        | carteiras      | Entre sexta e segunda não há nada no meio                                                                                                                     | Sim, com alerta de lacuna (armadilha 9)                                                                                                     |
| 7   | **A linha casa pela chave do ativo** (`assetIdKey`): ISIN real; senão código; senão CNPJ do emissor; senão descrição. O ISIN de preenchimento (`BR0000000000`, zeros, vazio) não identifica.                                                                                                                       | §18, §27, §29  | O emissor entrou na chave porque, sem ele, o RECD11 e o FII HIGH caíam na descrição "BR0000000000"                                                            | **Não**: na plataforma nova casa pelo **instrumento do cadastro** (correspondência de códigos por fonte, ADR 0005)                          |
| 8   | **O que está só de um lado também aparece.** "Entrou" (só em D0) e "saiu" (só em D-1) vêm primeiro, depois o resto pelo tamanho da diferença. O idêntico fica na lista: some-lo esconderia o denominador.                                                                                                          | carteiras      | —                                                                                                                                                             | Sim                                                                                                                                         |
| 9   | **Detecção: dentro de uma classe, sumir é saída total.** A série tem uma linha por carteira da classe, com quantidade nula quando o ativo não estava lá.                                                                                                                                                           | §27            | Sem isso não há como separar "vendeu" de "não importaram aquele dia"                                                                                          | Sim, só como **verificação** (sugerir causa)                                                                                                |
| 10  | **Lotes do mesmo papel somam** antes de comparar.                                                                                                                                                                                                                                                                  | §27            | BOVA11 do Xeque-Mate (até 13 linhas no dia), CRI 22G0893940 do HGI ATIV, CCIs do FIDC HIGH                                                                    | Sim                                                                                                                                         |
| 11  | **Troca de origem não é negócio** (`descartarMovimentosDeEmenda`). Na borda memória ↔ XML não conta quem aparece ou some de um lado só. Também não conta variação de quantidade até 10⁻⁶ da posição, nem quantidade que muda com o valor parado (até 0,1%).                                                        | §20            | 0,008 de 543 mil cotas; HIGH Desenvolvimento com 76,0 mi de quotas na memória e 65,6 mi no XML, os dois a R$ 135,3 mi                                         | Sim, como "troca de fonte" no sugeridor de causa                                                                                            |
| 12  | **Mesmo ativo com duas identidades se unifica só no caso estreito** (`unificarIdentidades`): uma fraca (ISIN de preenchimento sem código) com uma de ISIN real, que nunca dividem um dia, trocam de lugar com a mesma quantidade (10⁻⁶) e o mesmo PU (10%), entre dois dias da mesma origem, e o par é único.      | §27            | RECD11 do DAMA: 280.470 cotas ida e volta, R$ 1,8 mi. A regra frouxa juntava rolagem de opção no Xeque-Mate, e Senior V com Mezanino do FII HIGH (mesmo CNPJ) | Não: o cadastro resolve a identidade. O caso vira teste de aceitação do cadastro                                                            |
| 13  | **A primeira carteira em que o ativo aparece vira "entrada" pela posição inteira**, com `tipo` distinguindo entrada de aumento.                                                                                                                                                                                    | §27            | É onde o PU de aquisição interessa                                                                                                                            | Não: começo de série é saldo inicial do livro                                                                                               |
| 14  | **Provisão baixada = estava na véspera e não está no dia** (`provisoesBaixadas`). A chave é código + sentido + vencimento. Linhas de mesma chave casam pelo valor mais próximo. A que continua com outro valor é a mesma provisão acumulando.                                                                      | §27            | A taxa provisionada cresce todo dia (R$ 11.541 para R$ 12.503) e isso não é pagamento                                                                         | Não como está (armadilhas 4 e 5). Vem a ideia: provisão é linha com identidade, e a baixa é evento                                          |
| 15  | **Fluxo de cotistas = variação de quantidade de cotas × cota do dia**, fora grupamento e troca de origem, acima de 10⁻⁶.                                                                                                                                                                                           | §24, §27       | Mezanino I para Senior V do FII HIGH em 10/07/2026, compensado por fundo e dia                                                                                | Sim, como verificação de "cotas emitidas"                                                                                                   |
| 16  | **Fechamento por classe já vista:** ausente, divergente (não conciliou), a validar (conciliou e ninguém conferiu), validada. Pendente é tudo menos validada. A ordem é de urgência e, entre ausentes, o mais parado primeiro.                                                                                      | fechamento     | Fundo que nunca teve carteira não aparece: não há como saber que falta                                                                                        | Muda de sentido (seção 7)                                                                                                                   |
| 17  | **Validar é um clique de quem tem `validate_portfolio`** (gestor, operacional), com quem e quando. É reversível.                                                                                                                                                                                                   | fechamento     | 2 validações em toda a base                                                                                                                                   | Sim, como "resolver" da quebra, com motivo                                                                                                  |
| 18  | **A conferência contra a esteira** (`classificarMovimentos`) diz se uma operação explica a movimentação detectada: mesmo fundo e sentido; ativo igual ou nome parecido (Jaccard ≥ 0,34); operação aprovada e não reprovada; negócio até 60 dias depois da aprovação. Compromissada e ativos de caixa são isentos.  | §28            | —                                                                                                                                                             | Não: na plataforma nova, a boleta é a operação                                                                                              |
| 19  | **Correção manual de posição** (`position_overrides`) muda taxa, PU ou quantidade na leitura. O valor de mercado só muda quando alguém "sincroniza", e então a conciliação com o arquivo pode quebrar de propósito.                                                                                                | carteiras      | 1 sincronização: Tesouro Selic do DAMA a 5,20 em 31/08 (o log registra "PL de 30.726.513,79 para 30.508.314,06")                                              | **Não** (armadilha 11)                                                                                                                      |

---

## 2. Funções puras com teste

| Função                                 | Arquivo                   | Testes                                        | Portar?                                                                                                                                          |
| -------------------------------------- | ------------------------- | --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `compararCarteiras`                    | `carteira-comparacao`     | 8                                             | **Sim, com duas mudanças:** casar por instrumento do cadastro, e somar lotes antes do `Map` (armadilha 1). A ordenação e o "idêntico fica" valem |
| `detectarMovimentacoes`                | `asset-trades-helpers`    | 11                                            | **Só como sugeridor de causa.** Nunca grava lançamento                                                                                           |
| `descartarMovimentosDeEmenda`          | idem                      | (no bloco de identidade)                      | Sim, no sugeridor: "troca de fonte, não negócio"                                                                                                 |
| `unificarIdentidades`                  | idem                      | 10                                            | Não: o cadastro resolve. Os 10 testes viram aceitação da correspondência de códigos                                                              |
| `resumirNegociacoes`                   | idem                      | 4                                             | Não                                                                                                                                              |
| `montarFechamento`, `diasEntre`        | `fechamento-types`        | 13                                            | A estrutura sim (universo de classes conhecidas, ausente, ordem de urgência). O critério muda (seção 7)                                          |
| `provisoesBaixadas`, `chaveDeProvisao` | `extrato-helpers`         | 5                                             | **Não**: erra no DAMA real (armadilhas 4 e 5). Os testes ficam como casos do que a provisão com identidade tem de resolver                       |
| `fluxoDeCotistas`                      | idem                      | 2                                             | Sim, para conferir cotas emitidas do livro contra a quantidade do administrador                                                                  |
| `montarExtrato`                        | idem                      | 3                                             | Não                                                                                                                                              |
| `validatePosition`                     | `carteiras-helpers`       | (testes do parser XML, pacote `ingestao-xml`) | Sim, como pré-condição                                                                                                                           |
| `conferirDia`, `conferirDiaDeClasse`   | `memoria-calculo-helpers` | (pacote `carteiras-reconstrucao`)             | Já entregue                                                                                                                                      |
| `classificarMovimentos`                | `esteira-helpers`         | 10 (pacote `esteira-operacoes`)               | Não                                                                                                                                              |

**Do que não tem teste, a regra em palavras:**

- **`calcularNegociacoes` (action), como a série é montada:**
  1. agrupa as carteiras por fundo + classe;
  2. soma os lotes de mesma chave no dia;
  3. a identidade é **fraca** quando não há código e o ISIN é de preenchimento;
  4. aplica `unificarIdentidades` na classe;
  5. para cada chave que já apareceu, monta uma linha por carteira da classe,
     com quantidade nula quando o ativo não estava lá;
  6. o rótulo é o do dia mais recente, preferindo o que não é "Emissor …".
- **`detectAssetTrades` (action) só acrescenta** (`skipDuplicates` na chave
  fundo + classe + ativo + data). Refazer é `redetectFundTrades`, que recusa se
  houver PU ou observação do operador.
- **`fetchComparacaoCarteira` (action):**
  - compara a carteira em exibição com a anterior da **mesma classe**;
  - as duas passam por `applyPositionOverrides` antes de comparar, então a tela
    compara a carteira **corrigida**, não a do arquivo.

---

## 3. Modelo de dados e linhas

| Tabela                      | Linhas  | O que é                                                                                                                                        | Na reconciliação nova                                                |
| --------------------------- | ------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| `portfolio_snapshots`       | 11.923  | Uma carteira por fundo × classe × dia: 11.422 de memória, 501 de XML, 0 manuais. Guarda `reconciled`, `validated`, `validated_by/at`, `origin` | Carteira do administrador (já existe na plataforma nova)             |
| `portfolio_positions`       | 116.448 | As linhas de ativo, com `raw` (inclui `nome_memoria`)                                                                                          | Idem                                                                 |
| `portfolio_provisions`      | 6.391   | Provisões do XML: código, C/D, vencimento, valor. A memória não tem provisão                                                                   | Idem. A reconciliação compara com as provisões do livro              |
| `asset_trades`              | 5.303   | **Todas detectadas**, de 05/06/2017 a 28/09/2026. 0 manuais, 0 com PU do operador, 0 com observação                                            | **Não migra** (derivado)                                             |
| `position_overrides`        | 4       | Correção por fundo + ativo, **sem data**                                                                                                       | Não migra (armadilha 11)                                             |
| `position_override_history` | 5       | O antes e depois de cada correção de PU                                                                                                        | Não migra; fica como evidência                                       |
| `fund_quota_events`         | 87      | Amortizações e rendimentos (§21)                                                                                                               | Já migrado em outro pacote; aqui é causa conhecida de quebra de cota |
| `esteira_vinculos`          | 0       | —                                                                                                                                              | —                                                                    |
| `trade_operations`          | 1       | Teste cancelado (pacote `esteira-operacoes`)                                                                                                   | —                                                                    |

**Estado das carteiras** (`contagens.json`):

| Origem  | Conciliada | Validada | Carteiras | Fundos |
| ------- | ---------- | -------- | --------- | ------ |
| memória | sim        | não      | 11.421    | 8      |
| memória | não        | não      | 1         | 1      |
| XML     | sim        | não      | 441       | 5      |
| XML     | sim        | **sim**  | **2**     | 2      |
| XML     | não        | não      | 58        | 3      |

**As 59 não conciliadas** (`nao-conciliadas.json`, contas refeitas pelo cabeçalho
gravado):

| Fundo           | Origem  | Carteiras | Período            | O que não fecha                                                                                                                                                                                                                                                     |
| --------------- | ------- | --------- | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| FII HIGH SUB    | XML     | 20        | 04/05 a 27/08/2026 | Ativos + a receber − a pagar fica **R$ 39,7 mi a R$ 90,9 mi acima do PL**. O XML da subordinada traz os ativos do fundo inteiro e o PL de uma classe só; o PL das outras classes não está no a pagar. Em 04/05, a diferença (R$ 90.896.526,23) é o PL da Mezanino I |
| FII HGI ATIV    | XML     | 19        | 01 a 26/06/2026    | Ativos + a receber − a pagar fica **R$ 12.510.112,28 abaixo do PL**, constante. São os imóveis: não estão nem nas posições nem no a receber. O §20 diz "a receber", e os números dizem que não                                                                      |
| XEQUE-MATE FIMM | XML     | 19        | 12/08 a 24/11/2025 | Ativos × soma das linhas difere de −R$ 25.110 a +R$ 14.292. PL × ativos, até R$ 96.058. Causa não apurada                                                                                                                                                           |
| FII HIGH SUB    | memória | 1         | 04/11/2022         | O cabeçalho fecha. Falha a conta entre abas (soma dos ativos × PL bruto), que não dá para refazer pelo que foi gravado                                                                                                                                              |

---

## 4. Dados lançados à mão

| O quê                                | Registros                                                                                                           | Detalhe                                                                                                                                                                                                                                                                                                    | Migra?                                                                                                                                                |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Validação de carteira                | **2** (5 eventos na auditoria, com idas e voltas)                                                                   | FII HIGH MZ, XML de 04/05/2026, validada em 10/08. DAMA, XML de 24/08/2026, validada em 28/08. Ambas por Nathan Farinha                                                                                                                                                                                    | Sim, como "conferido" naquela data e versão, se a carteira migrar                                                                                     |
| Correção de posição                  | 4                                                                                                                   | HGI ATIV, três CRIs, em 23/07 e 31/08/2026: BRASTECRI1O6 com taxa 167,75, PU 885,4701 e custo R$ 400 mil; BRIMWLCRICW3 (CRI YES Jundiaí II) com taxa 12,68 e PU de 1.002,7786 para 990; BRTSSACRI331 com taxa 107,40, PU 454,0393 e custo R$ 450 mil. DAMA: Tesouro Selic FI com PU 5,20, **sincronizada** | **Não** como correção. Os PUs, se forem marcação da casa, entram como preço com fonte "casa" e data; o custo de aquisição, como dado do lote no livro |
| Histórico das correções              | 5                                                                                                                   | 4 do Selic do DAMA em 28/08 (5,54, depois 2,00, depois 5,647, depois 5,20) e 1 do CRI YES. As taxas e custos do HGI ATIV de 23/07 **não têm histórico**: são anteriores à tabela                                                                                                                           | Evidência apenas                                                                                                                                      |
| Negociação lançada ou complementada  | **0**                                                                                                               | Nenhum PU de aquisição, nenhuma observação, nenhum lançamento manual                                                                                                                                                                                                                                       | —                                                                                                                                                     |
| Justificativa de movimento (esteira) | 0 (1 criada e apagada direto no banco em 23/09: BRZAGHCTF007)                                                       | —                                                                                                                                                                                                                                                                                                          | —                                                                                                                                                     |
| Eventos de cota lançados             | 79 manuais: 66 rendimentos do HGI ATIV (R$ 22,5 mi) e 13 do DAMA (R$ 5,5 mi). Mais 8 amortizações vindas da memória | —                                                                                                                                                                                                                                                                                                          | Já tratados no pacote de eventos; aqui são a causa "evento de cota"                                                                                   |
| Carteira manual                      | 0 (2 eventos `portfolio_manual` na auditoria, apagadas)                                                             | —                                                                                                                                                                                                                                                                                                          | —                                                                                                                                                     |

**Não há** em lugar nenhum: justificativa de quebra, chamado ao administrador,
observação por linha de carteira, conferência de caixa.

---

## 5. Dados derivados (não importar)

| Derivado                          | De onde sai                                                   | Por que não importar                                                                                           |
| --------------------------------- | ------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `asset_trades` (5.303)            | Diferença de quantidade entre duas fotos                      | Proibido por construção. 17,8% é giro de caixa (seção 6, falsos positivos)                                     |
| `reconciled`                      | `validatePosition` ou `conferirDia` na importação             | Recalcula-se da carteira do administrador                                                                      |
| Status do fechamento              | `montarFechamento` sobre `reconciled` e `validated`           | Muda de sentido                                                                                                |
| Extrato (`montarExtrato`)         | Negociações detectadas, provisões baixadas, fluxo de cotistas | É dedução, e erra (armadilhas 4 e 5)                                                                           |
| Comparação D-1                    | `compararCarteiras` na leitura                                | Tela, não dado                                                                                                 |
| A receber e a pagar da memória    | PL líquido − soma das linhas (`lacuna`)                       | É resíduo, não lançamento. No DAMA, R$ 301.965,08 em 24/09 sem causa (pacote `livro-piloto-dama`, armadilha 5) |
| `position_overrides.market_value` | Quantidade × PU corrigido, na sincronização                   | Recalcula a carteira do administrador, o que a plataforma nova não faz                                         |

---

## 6. Números de aceitação

### 6.1 Conjunto-ouro: cinco dias do DAMA FII (53.866.872/0001-01, classe BRDAMACTF007)

Todos os dias são de XML do BTG contra XML do BTG, com 5.537.031 cotas paradas.
Por isso, toda variação de PL é carteira, provisão ou taxa. As linhas completas
de cada dia estão em `dias.json`, e as carteiras inteiras de 03/08 e 25/08 no
pacote `livro-piloto-dama`.

O "efeito de quantidade" de uma linha é (quantidade D0 − quantidade D-1) × PU D0.
O "efeito de preço" é o resto da variação.

**Caso 1. 06/08/2026: só marcação, e quase toda ela é correção do administrador.**

|      | 05/08         | 06/08                                |
| ---- | ------------- | ------------------------------------ |
| PL   | 40.633.338,72 | 40.165.883,92 (Δ **−R$ 467.454,80**) |
| Cota | 7,3384705     | 7,2540471                            |

- Nenhuma quantidade muda. O efeito de quantidade é zero e não há provisão nova
  nem baixada.
- **Senior V do FII HIGH** (linha `BR0000000000` do emissor 41.778.415/0001-78):
  19.875,76 cotas, PU de **120,57435997 para 100,93911921**, um efeito de
  **−R$ 390.265,33**.
  - De 03/08 a 05/08, o BTG marcou a Senior V com a cota da Mezanino I (pacote
    `livro-piloto-dama`, armadilha 2). Em 06/08, corrigiu.
- O resto é bolsa: ARRI11 −R$ 76.119,90, VVCR11 −R$ 14.362,38, TGAR11
  +R$ 12.363,65 e outros.
- **O que de fato aconteceu:** erro de marcação do administrador corrigido, mais
  oscilação de mercado.
- **O que o sistema anterior viu:** um dia "alterado" sem negociação. A queda de
  84% do dia não tinha causa atribuída.
- **Causa esperada na plataforma nova:** "preço do administrador diverge do preço
  da casa" nos três dias anteriores. A cota da Senior V é a da memória do FII HIGH
  (100,94 em 03/08). A quebra é de **R$ 387 mil** em 03/08 e some em 06/08.

**Caso 2. 07/08/2026: taxa paga, rendimento recebido, troca de identidade e
aplicação de caixa.**

PL de 40.165.883,92 para 40.223.967,65 (Δ **+R$ 58.083,73**); cota de
7,2540471 para 7,2645372.

| Linha                              | D-1                                         | D0                             | Leitura                                                                                                                                                                     |
| ---------------------------------- | ------------------------------------------- | ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Provisões 34 (D), vencimento 07/08 | 21.319,13 + 20.198,11 + 5.329,78 + 3.847,26 | sobra 4.809,07                 | **Pagas R$ 46.847,02** (taxa de adm e gestão de julho, hipótese do pacote `livro-piloto-dama`). A linha de 3.847,26 é a que acumula R$ 961,81 por dia e continua (4.809,07) |
| Provisão 28 (C), sem vencimento    | 186.092,80                                  | 80.756,20                      | **Recebidos R$ 105.336,60** de rendimento dos FIIs investidos                                                                                                               |
| Tesouro Selic FI                   | 315.450,729832                              | 325.882,518322                 | **Aplicação**: +10.431,79 cotas × 5,61226678 = R$ 58.545,98                                                                                                                 |
| RECD11                             | `BR0000000000`, 280.470 a 6,688063          | `BRRECDCTF004`, 280.470 a 6,50 | **Troca de identidade e de critério de marcação**, sem negócio: −R$ 52.745,03 de preço                                                                                      |
| Bolsa                              | —                                           | —                              | ARRI11 +R$ 114.179,85, ZAGH11 +R$ 31.638,36, TGAR11 −R$ 31.177,90 e outros                                                                                                  |

- **Ponte de caixa, que o sistema anterior nunca fez:** entram R$ 105.336,60;
  saem R$ 46.847,02 + R$ 58.545,98 = R$ 105.393,00. **Resíduo −R$ 56,40.**
- **O que o sistema anterior viu:**
  - **comparação:** RECD11 "entrou" com +R$ 1.823.055 e `BR0000000000` "saiu"
    com −R$ 1.875.801. A troca de chave transforma marcação em quantidade;
  - **detecção:** só a aplicação no Selic, porque a unificação absorveu o RECD11.
    Correto;
  - **extrato:** pagamento de 21.319,13 + 20.198,11 + **3.847,26** = R$ 45.364,50.
    **Errado em R$ 1.482,52**: casou a linha que sobrou pelo valor mais próximo
    e deu como paga a linha que acumula. O recebimento de R$ 105.336,60 **não
    aparece** (armadilha 4).

**Caso 3. 17/08/2026: venda em bolsa.**

PL de 39.568.802,61 para 38.757.264,10 (Δ **−R$ 811.538,51**); cota de
7,1462129 para 6,9996473.

Nove papéis reduzidos ou zerados. Quantidade × PU do dia:

| Papel    | Quantidade      | PU         | Valor          |
| -------- | --------------- | ---------- | -------------- |
| SNFF11   | −8.449          | 70,00      | 591.430,00     |
| VVCR11   | −13.002         | 7,30       | 94.914,60      |
| ALZC11   | −5.984 (zerado) | 7,30       | 43.683,20      |
| RECD11   | −5.397          | 5,25       | 28.334,25      |
| TRXY11   | −2.991          | 7,41       | 22.163,31      |
| HABT11   | −300            | 66,93      | 20.079,00      |
| RECM11   | −1.300          | 7,56       | 9.828,00       |
| VVRI11   | −1.021          | 9,0288102  | 9.218,42       |
| ZAGH11   | −195            | 8,71389925 | 1.699,21       |
| **Soma** |                 |            | **821.349,99** |

- **O que o administrador registrou:** provisão nova **21 (C), R$ 817.815,12**,
  sem vencimento: a venda a liquidar. **Diferença: −R$ 3.534,87 (−0,43%).** É
  preço de execução contra fechamento, mais corretagem e emolumentos. O sistema
  anterior não tinha a nota para separar os dois.
- **Na plataforma nova:** a boleta traz quantidade e preço de execução. O livro
  calcula a venda a liquidar, que tem de bater com a provisão 21 do administrador
  no centavo, ou virar quebra.
- **RECD11 no mesmo dia:** a comparação mostra `BR0000000000` saindo com 280.470
  e RECD11 entrando com 275.073. A unificação deixa a venda real de 5.397 (teste
  "unificado, sobra só a venda real de 5.397 cotas em 17/08").

**Caso 4. 19/08 e 20/08/2026: liquidação D+2 e o dinheiro que some por um dia.**

|                                | 18/08         | 19/08             | 20/08         |
| ------------------------------ | ------------- | ----------------- | ------------- |
| PL                             | 38.692.938,70 | **38.071.387,39** | 38.556.363,94 |
| Cota                           | 6,98803       | **6,8757765**     | 6,9633643     |
| Ativos                         | 29.386.292,33 | 29.469.259,39     | 30.627.848,77 |
| A receber                      | 9.356.771,71  | 8.654.580,47      | 7.983.294,78  |
| Provisão 21 (venda a liquidar) | 2.194.598,40  | 1.456.120,86      | 808.176,50    |
| Linha de caixa                 | 0             | 0                 | 0             |

**Em 19/08:**

- liquidam as vendas de 17/08 (R$ 817.815,12) e entram as de 19/08 (R$ 79.337,58);
- o a receber cai R$ 702 mil, e **nenhum ativo sobe** (o Selic fica parado);
- **o dinheiro não está em linha nenhuma do XML**;
- PL e cota ficam R$ 817.815,12 (0,1477 por cota, ≈ 2,1%) abaixo, e o XML
  **fecha consigo mesmo**.

**Em 20/08, o dinheiro reaparece aplicado:**

| Entra                                           | Valor            | Sai                                                  | Valor            |
| ----------------------------------------------- | ---------------- | ---------------------------------------------------- | ---------------- |
| Liquidação de 17/08 (parada desde 19/08)        | 817.815,12       | Tesouro Selic FI (+286.953,20 cotas × 5,63845594)    | 1.617.972,99     |
| Liquidação de 18/08                             | 1.376.783,28     | Subscrição Senior V (+5.896,68 cotas × 101,81472723) | 600.368,79       |
| Provisão 28 recebida (74.949,97 para 51.686,59) | 23.263,38        |                                                      |                  |
| **Total**                                       | **2.217.861,78** | **Total**                                            | **2.218.341,78** |

Resíduo: **−R$ 480,00**.

- **O que de fato aconteceu:** liquidação em trânsito. A conta corrente do dia
  não está no arquivo do administrador.
- **O que o sistema anterior viu:** `reconciled = true` nos três dias; a cota caiu
  1,6% e subiu 1,3%; nenhuma negociação no Selic em 19/08; nenhum alerta.
- **Causa esperada na plataforma nova:** "caixa do livro ≠ caixa do
  administrador: liquidação em trânsito", com idade de 1 dia, resolvida em 20/08.
- **A confirmar com o administrador:** se a cota oficial de 19/08 (informe da
  CVM) é 6,8757765.

**A cadeia D+2 da provisão 21**, que o livro tem de reproduzir:

saldo do dia = saldo da véspera + vendas do dia − vendas de dois dias úteis antes.

| Dia   | Saldo da 21  | Vendas implícitas | Vendas detectadas × PU do dia | Diferença  |
| ----- | ------------ | ----------------- | ----------------------------- | ---------- |
| 17/08 | 817.815,12   | 817.815,12        | 821.349,99                    | −3.534,87  |
| 18/08 | 2.194.598,40 | 1.376.783,28      | 1.423.664,38                  | −46.881,10 |
| 19/08 | 1.456.120,86 | 79.337,58         | 80.684,07                     | −1.346,49  |
| 20/08 | 808.176,50   | 728.838,92        | 723.574,70                    | +5.264,22  |
| 21/08 | 1.659.591,22 | 930.752,30        | 930.106,27                    | +646,03    |
| 24/08 | 1.096.869,72 | 166.117,42        | 166.440,01                    | −322,59    |
| 25/08 | 187.575,89   | 21.458,47         | 21.446,55                     | +11,92     |

Em 24/08, a aplicação no Selic é **R$ 728.838,92**: exatamente a liquidação das
vendas de 20/08, no dia em que entra.

**Caso 5. 04/08/2026: resgate de caixa e aporte em fundo da casa que vira "a receber".**

PL de 40.553.120,71 para 40.569.684,72 (Δ **+R$ 16.564,01**).

| Linha                            | D-1            | D0             | Leitura                                                                                   |
| -------------------------------- | -------------- | -------------- | ----------------------------------------------------------------------------------------- |
| Tesouro Selic FI                 | 422.646,826529 | 315.450,729832 | **Resgate** −107.196,10 cotas × 5,60358913 = R$ 600.682,88                                |
| Provisão 999 (C), sem vencimento | 5.502.478,94   | 6.102.530,59   | **+R$ 600.051,65**: o aporte na Mezanino I do FII HIGH. No XML do BTG, a MZ não é posição |
| QTZD12 (direito de preferência)  | 164.514 a 0,01 | —              | Baixado: −R$ 1.645,14                                                                     |
| Bolsa e cotas                    | —              | —              | +R$ 21.245,46 de preço                                                                    |

- **O que o sistema anterior viu:**
  - **detecção:** um resgate no Selic e uma saída de QTZD12;
  - **comparação:** nada sobre a MZ, porque não é posição;
  - **extrato:** nem pagamento nem recebimento. A linha 999 continua, com outro
    valor, e a regra 14 a lê como "acumulando".
  - **O aporte de R$ 600 mil num fundo da casa é invisível** em todas as telas.
- **Diferença de R$ 631,23** entre o resgate e o aporte. Não apurada: pode ser
  despesa na mesma linha 999.

**Sem caso no DAMA nesta janela:**

- **amortização** (nenhuma);
- **rendimento distribuído** (os 13 registrados vão até 06/2026; julho a setembro
  faltam, pacote `livro-piloto-dama`);
- **vencimento**.

Para amortização, o caso de referência é o FII HIGH (§22), com 4 amortizações
registradas pela memória, R$ 15,9 mi.

### 6.2 Contagens que a página nova deve reproduzir se ler a mesma base

| Verificação                                    | Esperado                                                                                  |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Carteiras que não fecham consigo mesmas        | 59: SUB 20 (XML), HGI ATIV 19, Xeque-Mate 19, SUB 1 (memória)                             |
| Diferença constante do HGI ATIV em 06/2026     | −R$ 12.510.112,28                                                                         |
| Diferença do SUB em 04/05/2026                 | +R$ 90.896.526,23 (PL da Mezanino I)                                                      |
| Ponte do PL do DAMA, 39 pares de 31/07 a 24/09 | Variação das linhas + Δ a receber − Δ a pagar = ΔPL, resíduo até R$ 0,04 em todos os dias |
| Fechamento em 25/08/2026                       | 17 classes: 6 ausentes, 1 divergente (SUB), 10 a validar, **0 validadas**                 |
| Fechamento em 24/09/2026                       | 11 ausentes, 6 a validar, 0 validadas                                                     |
| Fechamento em 28/09/2026 (última data)         | 16 ausentes, 1 a validar (Xeque-Mate), 0 validadas                                        |

---

## 7. O que não trazer

| No sistema anterior                                                                                    | Por que existia                                                            | Na plataforma nova                                                                                                                                    |
| ------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Detecção que grava negociação** (`asset_trades`)                                                     | Não havia boleta                                                           | A diferença é **quebra**. O detector sobrevive só como sugeridor de causa ("parece venda de 13.002 VVCR11"), e quem lança é uma pessoa, com documento |
| Comparação **administrador × administrador** (D0 × D-1)                                                | Não havia livro                                                            | Comparação **livro × administrador, no mesmo dia**. O D0 × D-1 fica como ferramenta de investigação dentro da quebra                                  |
| Casar por `assetIdKey` (ISIN, código, emissor, descrição)                                              | Não havia cadastro                                                         | Casar por instrumento do cadastro, com a correspondência de códigos por fonte. Linha do administrador sem instrumento é quebra "não identificado"     |
| `unificarIdentidades`                                                                                  | O mesmo ativo chegava com duas chaves                                      | O cadastro resolve. Os testes viram aceitação da correspondência                                                                                      |
| `reconciled` como "conciliado"                                                                         | A carteira vinha de fora e só dava para conferir que fechava consigo mesma | É pré-condição. **Conciliado é livro = administrador** dentro da tolerância de cada campo                                                             |
| `validated` sem motivo                                                                                 | O analista clicava                                                         | Resolver uma quebra exige causa e, se for justificar, motivo. Validar o dia é consequência de não haver quebra aberta                                 |
| `position_overrides` (correção por fundo + ativo, sem data, que recalcula a carteira do administrador) | O PU do arquivo era ruim e não havia preço                                 | A carteira do administrador fica como chegou. Divergência de preço é quebra; o preço da casa é dado de mercado com fonte e data                       |
| `provisoesBaixadas` pela chave código + sentido + vencimento                                           | O XML não tem id de provisão                                               | Provisão do livro com identidade própria. A conferência é saldo de provisão por código contra o saldo do administrador, com a cadeia (caso 4)         |
| A receber e a pagar da memória por diferença                                                           | A planilha não abre o passivo                                              | Resíduo da memória é quebra "passivo sem causa", nunca saldo                                                                                          |
| Extrato deduzido                                                                                       | Não havia livro                                                            | O extrato é o livro                                                                                                                                   |
| Fechamento = "a carteira chegou e conciliou consigo mesma"                                             | —                                                                          | Fechamento = cota gerencial calculada, conferida com a do administrador (1 pb) e nenhuma quebra aberta acima da tolerância                            |

---

## Respostas às perguntas específicas

### 1. O que `carteira-comparacao` compara

**Campos:**

- quantidade, PU e valor de mercado, com a diferença absoluta e a percentual de
  PU e de valor;
- **taxa não entra**;
- caixa, provisões, a receber, a pagar, cotas e PL também não: são só as linhas
  de ativo.

**Chave:** `assetIdKey`, nesta ordem:

1. ISIN real;
2. código (`codativo` do XML ou nome do bloco da memória quando não há ISIN, §20);
3. CNPJ do emissor;
4. descrição.

Não há chave provisória na comparação. A `MEMORIA-SENIOR-V` é chave de
**classe**, não de ativo.

**Comparação na tela:**

- passa a carteira corrigida (com `position_overrides`), não a do arquivo;
- não soma lotes. O `Map` fica com o **último lote** de cada chave (armadilha 1).

**Linha de um lado só:**

- só em D0 é "entrou", com D-1 zerado; só em D-1 é "saiu", com D0 zerado;
- as duas vêm no topo da lista;
- a variação percentual de valor da que entrou é nula, para não dividir por zero.

### 2. Tolerâncias

Nenhuma é por tipo de ativo, e nenhuma tem dono de negócio. Todas foram postas
por quem desenvolveu, a partir de um caso.

| Onde                          | Campo                          | Tolerância                                                               | Origem                                                             |
| ----------------------------- | ------------------------------ | ------------------------------------------------------------------------ | ------------------------------------------------------------------ |
| `compararCarteiras`           | quantidade, PU, valor          | 10⁻⁶ absoluto, só para "igual × alterado"                                | Ponto flutuante                                                    |
| `detectarMovimentacoes`       | quantidade                     | 10⁻⁸ absoluto                                                            | Ponto flutuante                                                    |
| `descartarMovimentosDeEmenda` | quantidade                     | 10⁻⁶ relativo                                                            | 0,008 de 543 mil cotas na troca memória ↔ XML                      |
|                               | valor com quantidade mudando   | 0,1% relativo                                                            | HIGH Desenvolvimento: 76,0 mi × 1,78 contra 65,6 mi × 2,06         |
| `unificarIdentidades`         | quantidade                     | 10⁻⁶ relativo + 10⁻⁸                                                     | Cota é a digital da posição                                        |
|                               | PU                             | 10%                                                                      | Senior V (~101,8) não pode virar Mezanino (~120)                   |
| `validatePosition` (XML)      | PL, ativos, a receber, a pagar | máx(R$ 1,00; 0,05% do esperado)                                          | "Diferença zero nos arquivos reais"; a folga é para arredondamento |
| `conferirDia` (memória)       | soma dos ativos × PL bruto     | R$ 0,05                                                                  | Centavos da planilha                                               |
|                               | passivo, cota × quantidade     | R$ 1,00 (alerta)                                                         | Cota em 8 casas × milhões de cotas                                 |
| Carteira manual               | PL × ativos                    | R$ 0,01                                                                  | —                                                                  |
| `fluxoDeCotistas`             | quantidade de cotas            | 10⁻⁶ relativo                                                            | —                                                                  |
| `provisoesBaixadas`           | valor                          | R$ 0,005                                                                 | —                                                                  |
| `classificarMovimentos`       | —                              | Sem tolerância de quantidade ou valor; janela de 60 dias; Jaccard ≥ 0,34 | —                                                                  |
| `matchExecution` (ata)        | valor                          | 5%, janela de 45 dias                                                    | —                                                                  |

### 3. Causas que o sistema conhece, como a detecção distinguia e onde errava

**A detecção não distinguia causa.** Ela só vê variação de quantidade. O que não
é variação de quantidade não aparece, e toda variação de quantidade vira
negociação, salvo os filtros de identidade e de troca de origem.

| Causa                          | Como aparecia                                                                                               | Falso positivo (real)                                                                                                                                                                                                                                                                                                          | Falso negativo (real)                                                                                                      |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------- |
| Compra / venda                 | Δquantidade > 0 / < 0                                                                                       | Ver as linhas abaixo                                                                                                                                                                                                                                                                                                           | Negócio desfeito no mesmo dia, ou entre duas carteiras                                                                     |
| Vencimento                     | "saída" pela posição inteira, igual a venda. O `due_date` da posição não é olhado                           | Todo vencimento vira venda                                                                                                                                                                                                                                                                                                     | —                                                                                                                          |
| Amortização (de ativo)         | PU cai, quantidade parada: **não é movimento**; na comparação, "alterado" por preço                         | —                                                                                                                                                                                                                                                                                                                              | A amortização de CRI some como marcação. Só a da **cota do próprio fundo** é tratada (§21), e por evento registrado        |
| Juros, apropriação             | PU sobe: marcação                                                                                           | —                                                                                                                                                                                                                                                                                                                              | Invisível como fluxo                                                                                                       |
| Evento de cota                 | Só na série de cota do fundo (`eventosDeCota`, `fatoresDePagamento`). Em ativo investido, não há tratamento | Grupamento num FII investido viraria venda e compra                                                                                                                                                                                                                                                                            | —                                                                                                                          |
| Marcação                       | "alterado" só por PU                                                                                        | **Troca de critério** parece mercado: RECD11 de 6,688 para 6,50 e depois 5,40 (valor patrimonial para bolsa); VVRI11 de 9,0288102 para 8,64 em 20/08 (−R$ 225.483)                                                                                                                                                             | —                                                                                                                          |
| Troca de código                | `unificarIdentidades`, no caso estreito. Fora dele, venda total + compra                                    | Antes da regra: RECD11 280.470 ida e volta (R$ 1,8 mi). Antes de o emissor entrar na chave, RECD11 e FII HIGH viravam um ativo só: R$ 26 mi de vendas fantasmas em agosto no DAMA (§27)                                                                                                                                        | Rolagem real de opção (BOVAK156 para BOVAK146W2) **não** pode ser unificada, e não é                                       |
| Troca de fonte (memória ↔ XML) | `descartarMovimentosDeEmenda`                                                                               | Hoje sobram 5 detectadas em dia de troca (4 no DAMA, 1 no SUB), de 16 dias de troca                                                                                                                                                                                                                                            | —                                                                                                                          |
| Começo de série                | "entrada" pela posição inteira                                                                              | **96** detectadas no primeiro dia da série da classe (Xeque-Mate 43, FIDC HIGH 25, DAMA 20…)                                                                                                                                                                                                                                   | —                                                                                                                          |
| Liquidação em trânsito         | Invisível: não é posição                                                                                    | —                                                                                                                                                                                                                                                                                                                              | **19/08/2026 no DAMA**, R$ 817.815,12 (caso 4)                                                                             |
| Erro do administrador          | Invisível como movimento; aparece como marcação ou como provisão                                            | —                                                                                                                                                                                                                                                                                                                              | Senior V com o PU da MZ de 03 a 05/08 (caso 1); MZ como "a receber" (caso 5); imóveis do HGI ATIV fora do XML (R$ 12,5 mi) |
| Erro da planilha (memória)     | Linha que aparece e some                                                                                    | HGI ATIV em 31/05/2021: KNIP11 (3.100) e TGAR11 (311) existem **só** no dia 31, e MXRF11 entra e sai. É a linha de fim de mês da memória. **HGAG11: 5.388 cotas saem do HGI ATIV e entram no HIGH Multi em 31/10/2022 e voltam em 03/11/2022**, ao mesmo PU (103,58): suspeita de bloco copiado entre memórias, não confirmada | —                                                                                                                          |
| Giro de caixa                  | Cada aplicação e resgate do fundo de caixa vira negociação                                                  | **945 de 5.303 (17,8%)**: Tesouro Selic FI 505, Warren Cash 134, compromissadas 306. Compromissada da memória entra com quantidade 1 e sai, gerando "ida e volta" de ±1                                                                                                                                                        | —                                                                                                                          |
| Lotes                          | Somados por chave no dia (desde 27/10/2026)                                                                 | Antes: pegava o primeiro lote, que alternava                                                                                                                                                                                                                                                                                   | —                                                                                                                          |

**Ida e volta em até 5 carteiras** (movimento anulado por outro de sinal
contrário): **194 pares** na base. A maioria é compromissada e fundo de caixa;
o resto são os erros de planilha acima (`deteccao.json` traz 40 exemplos).

### 4. O par mínimo de uma negociação detectada

- **A única evidência é a quantidade do ativo mudar entre duas carteiras
  consecutivas da mesma classe**, com nulo quando o ativo não está.
- O PU do dia é guardado como referência e não é usado para decidir nada, salvo
  na unificação de identidades (PU dentro de 10%).
- **Não há conferência de caixa nem de PU estável.**

**O que o detector não vê:**

- preço de execução, corretagem, emolumentos;
- data de liquidação (a quantidade cai no dia do negócio e o dinheiro chega em
  D+2, na provisão 21);
- compra e venda no mesmo dia, ou entre duas carteiras quando falta um dia;
- transferência entre classes ou entre fundos (vira venda num e compra no outro);
- vencimento contra venda;
- o que não é posição: MZ no "a receber", caixa, conta corrente;
- a contraparte.

### 5. Caixa, a pagar e a receber: havia conta de caixa?

**Não.** Nenhum lugar do sistema faz caixa de hoje = caixa de ontem +
movimentações. O que existe:

1. **No XML:** PL = ativos + a receber − a pagar ± cotas em trânsito, no próprio
   dia. Confere a fotografia, não o movimento.
2. **Na memória:** soma dos ativos × PL bruto, e o a receber e o a pagar saem por
   diferença.
3. **No extrato** (§27): lista lançamentos deduzidos e declara "não há saldo".
   O caixa desses fundos fica em zero, e o giro mora no fundo de caixa ou em
   compromissada.
4. **No passivo** (§12): o caixa de hoje é o nível D0 da liquidez, para projetar
   resgates. Não é conferido contra nada.

**A conta é possível com o que o XML do BTG traz**, e o pacote mostra que ela
fecha em centavos ou centenas de reais:

| Dia   | Resíduo    |
| ----- | ---------- |
| 07/08 | −R$ 56,40  |
| 20/08 | −R$ 480,00 |
| 24/08 | R$ 0,00    |

Ela é a forma de pegar o caso 4. Na plataforma nova, ela vira **reconciliação do
caixa e das provisões do livro**, com a cadeia de liquidação explícita.

### 6. Provisões e despesas

- **Na comparação: não aparecem.** `compararCarteiras` só olha linhas de ativo.
- **Na conciliação interna:** a receber × provisões C e a pagar × provisões D
  são **alertas**, não erro.
- **No extrato,** a provisão que cresce todo dia não é tratada como diferença,
  quando tem vencimento: a taxa 34 com vencimento em 07/08 acumula R$ 961,81 por
  dia e não vira pagamento.
- **Mas a regra quebra em dois pontos reais do DAMA:**
  - **Provisão sem vencimento que é saldo corrente** (21 venda a liquidar, 28
    rendimento a receber, 999 MZ e outros) é uma linha só, cujo valor sobe e
    desce. Pela regra, é "a mesma acumulando", e **nunca baixa**:
    - os R$ 817.815,12 liquidados em 19/08 não aparecem;
    - os R$ 105.336,60 recebidos em 07/08 também não;
    - o aporte de R$ 600.051,65 na MZ em 04/08, idem.
  - **Linhas de mesma chave casam pelo valor mais próximo.** Em 07/08, a sobra
    de 4.809,07 casou com a de 5.329,78 (paga), e não com a de 3.847,26 (que
    acumula). O extrato deu R$ 45.364,50 de pagamento, contra os R$ 46.847,02
    reais.
- **Os códigos de provisão não têm mapa.** `provisaoLabel` só nomeia o 999
  ("Provisão a liquidar"). O significado dos códigos do BTG está inferido no
  pacote `livro-piloto-dama`:
  - 21: venda a liquidar;
  - 28: rendimento a receber;
  - 34: taxas;
  - 999: o resto.
- **Taxas:**
  - a de administração e a de gestão são **calculadas** por `taxas-fundo` (linear
    sobre o PL anterior, pacote `livro-piloto-dama`) e mostradas;
  - nunca são conferidas contra a provisão 34;
  - custódia e auditoria não são calculadas.
- **O campo `despesas` do snapshot** é o bloco de despesas do XML (`txadm`,
  `vltxperf`). A memória não o usa (§20).

### 7. Fundo da casa dentro de fundo da casa

| Caso                                       | O que acontece                                                                                                                                                                                                                                                 | Onde                               |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| Senior V no XML do BTG do DAMA             | Vem como `BR0000000000`, emissor 41.778.415/0001-78, sem código. A chave cai no CNPJ, a identidade é **fraca** e o rótulo vira "Emissor 41778415000178". A detecção grava a subscrição com esse rótulo (20, 21 e 25/08)                                        | `dias.json` 20/08                  |
| Senior V × Mezanino I, mesmo CNPJ          | `unificarIdentidades` **não** junta: PU de ~101,8 contra ~120. Antes do PU entrar na regra, juntava                                                                                                                                                            | teste "Senior V não vira Mezanino" |
| Senior V com o PU da MZ (03 a 05/08)       | Ninguém percebe: a comparação mostra "alterado" de preço no dia da correção                                                                                                                                                                                    | caso 1                             |
| Mezanino I como provisão 999 no XML do BTG | Não é posição. A comparação não a vê. Na borda memória → XML (03/08), ela "sai" da carteira, e a emenda descarta o movimento por ser troca de origem. Os aportes viram só variação do a receber (caso 5). **O ativo do XML fica R$ 7 mi abaixo do da memória** | `livro-piloto-dama`, armadilha 1   |
| XML da subordinada do FII HIGH             | Traz os ativos do fundo inteiro e o PL de uma classe só. **Nunca concilia**: 20 de 20 XMLs divergentes. A memória resolve com `outras_classes` (§22); o XML, não                                                                                               | seção 3                            |
| CCIs do FII HIGH MZ, XML de 04/05/2026     | **87 linhas** de título privado (CCI 09H00003977-) com o **mesmo ISIN** BR0E33CTF018. A detecção soma; a comparação fica com uma linha só                                                                                                                      | armadilha 1                        |

### 8. Dias sem carteira, duas carteiras no mesmo dia, reimportação

- **Dia faltando:**
  - a comparação usa a carteira anterior que existe, sem avisar que pulou;
  - a detecção junta os movimentos dos dois dias num só;
  - não há marca de lacuna;
  - na base atual não há lacuna de mais de 7 dias corridos dentro de uma classe.
- **Duas carteiras no mesmo dia:**
  - impossível: a chave única é fundo + classe + dia;
  - XML sobre memória ou manual **substitui**: troca a origem e apaga as
    detectadas do dia;
  - memória sobre XML **não** entra.
- **Reimportação de XML de um dia que já era XML:** substitui as posições e
  **não** apaga as detectadas do dia. A detecção seguinte só acrescenta. Se o
  arquivo novo mudou uma quantidade, a negociação velha fica com o delta velho.
- **Carteira que chega no meio** (um dia que faltava): a detecção calcula o delta
  certo para o dia novo, mas a negociação **já gravada no dia seguinte** fica com
  o delta antigo, porque `skipDuplicates` não atualiza. O mesmo movimento passa a
  ser contado duas vezes. Só `redetectFundTrades` conserta: no DAMA, Xeque-Mate,
  FIDC HIGH e HGI ATIV, foi de 2.430 para 2.288 negociações.
- **Apagar uma carteira** apaga as detectadas daquele dia (§13).

### 9. Conferência da carteira contra a esteira

**A regra** (`classificarMovimentos`):

- mesmo fundo e mesmo sentido;
- chave do ativo igual, **ou** nome parecido (Jaccard ≥ 0,34);
- operação aprovada, não reprovada nem cancelada;
- negócio entre a aprovação e 60 dias depois;
- **não confere quantidade nem valor.**

Negócio anterior à aprovação de uma operação que casa é "antes da aprovação".
Compromissada (pelo nome) e `ativos_caixa` configurados são isentos. A ata usa
outra função (`matchExecution`: 45 dias, valor em 5%), que no DAMA escolheu a
MEZ de R$ 600 mil em vez da Senior V de R$ 2,0 mi (pacote `esteira-operacoes`).

**Quantas ficaram sem par: nenhuma foi avaliada.** O controle começa em
27/10/2026, e a última negociação detectada é de 28/09/2026.

**Simulação só de leitura, com início em 01/07/2026:**

| Situação                                                                                         | Movimentos                                        |
| ------------------------------------------------------------------------------------------------ | ------------------------------------------------- |
| Isenta (compromissada)                                                                           | 125                                               |
| Fundo de caixa (Selic, Warren Cash): seria "fora", porque nenhum fundo configurou `ativos_caixa` | 54                                                |
| **Fora da esteira**                                                                              | **370**                                           |
| Casada ou vinculada                                                                              | 0 (há uma operação no banco, e é teste cancelado) |
| **Total**                                                                                        | **549**                                           |

Os 370 de "fora da esteira", por fundo: DAMA 129, Xeque-Mate 88, HIGH Multi 53,
B2C 30, FIDC HIGH 25, Real Estate Related FIDC 23, SUB 16, FIAGRO 3, HGI ATIV 3.

### 10. Fechamento: o que `montarFechamento` exigia

Para cada classe que já teve carteira alguma vez:

| Situação da classe na data                | Status                                                         |
| ----------------------------------------- | -------------------------------------------------------------- |
| Não há carteira                           | **ausente**, com a última data e os dias corridos sem carteira |
| Há carteira e `reconciled = false`        | **divergente**                                                 |
| `reconciled = true` e `validated = false` | **a validar**                                                  |
| `reconciled` e `validated`                | **validada**                                                   |

"Fechado" é validada. Não há outra exigência: ninguém confere caixa, provisão,
cota contra informe da CVM, nem negociação contra boleta.

**O que depende de pessoa:**

- **importar** (`import_portfolio`: gestor, operacional);
- **validar** (`validate_portfolio`: as mesmas pessoas, sem segregação).

A conciliação é automática. Uma carteira de **memória** conta como conciliada
quando a planilha fecha consigo mesma: o administrador não entra nessa conta.

**Na prática:**

- foram 2 validações em toda a base;
- **em nenhuma data o fechamento ficou sem pendência**;
- em 25/08/2026, último dia com XML do DAMA: 17 classes, 10 a validar,
  6 ausentes, 1 divergente (SUB).

### 11. Conjunto-ouro

Na seção 6.1 há cinco casos do DAMA, com as duas carteiras e o que aconteceu:

| Caso | Data          | O que aconteceu                                                                                                           |
| ---- | ------------- | ------------------------------------------------------------------------------------------------------------------------- |
| 1    | 06/08         | Só marcação, com correção do administrador (Senior V, −R$ 390 mil)                                                        |
| 2    | 07/08         | Taxa paga, rendimento recebido, troca de identidade com mudança de critério, aplicação de caixa. Ponte fecha em −R$ 56,40 |
| 3    | 17/08         | Venda em bolsa de nove papéis contra a provisão 21                                                                        |
| 4    | 19/08 e 20/08 | Liquidação em trânsito e subscrição da Senior V. Ponte fecha em −R$ 480,00                                                |
| 5    | 04/08         | Resgate de caixa e aporte na MZ como "a receber"                                                                          |

Não há amortização, rendimento distribuído nem vencimento do DAMA nesta janela.

### 12. Armadilhas

1. **A comparação perde lotes.** `compararCarteiras` monta um `Map` por chave e
   fica com o último lote. Afeta:
   - Xeque-Mate: LFT com 2 lotes em 321 carteiras; BOVA11 com até 13 linhas no
     dia em 300 carteiras; IVVB11, PETR4 e VALE3;
   - CRI YES Jundiaí II do HGI ATIV: 19 carteiras;
   - as 87 linhas de CCI do FII HIGH MZ em 04/05.

   O total do dia está certo, mas a linha mostra um lote só. A detecção soma
   lotes desde 27/10/2026; a comparação, não.

2. **"Conciliada" não quer dizer que bate com nada de fora.** No XML, quer dizer
   que o arquivo é coerente consigo mesmo. Na memória, que a planilha fecha. O
   caso 4 passa nas duas.
3. **Troca de chave transforma marcação em quantidade.** No RECD11 em 07/08, a
   mudança de PU de 6,688 para 6,50 (−R$ 52.745) aparece como "entrou/saiu" na
   comparação.
4. **Provisão sem vencimento nunca baixa** (resposta 6): 21, 28 e 999 são saldos
   correntes numa linha só.
5. **Casar provisão pelo valor mais próximo escolhe a linha errada** (07/08:
   R$ 1.482,52).
6. **A correção manual vale para todas as datas.** `position_overrides` é por
   fundo + ativo. O PU 5,20 do Selic do DAMA entra em toda leitura de toda
   carteira do fundo: comparação, exposição e o que mais chamar
   `applyPositionOverrides`. A comparação D-1 compara duas carteiras com o
   **mesmo** PU corrigido.
7. **A correção tem histórico incompleto.** As taxas e custos do HGI ATIV de
   23/07/2026 não estão em `position_override_history`, e o campo `quantity` da
   correção nem é registrado no histórico.
8. **Reimportação e carteira no meio deixam negociação com delta velho**
   (resposta 8).
9. **Lacuna não é sinalizada.** A comparação e a detecção atravessam um dia
   faltando como se fosse contíguo.
10. **Fundo de caixa e compromissada são 17,8% das detecções** e afogam o resto.
    A isenção existe só na esteira, e só para compromissada pelo nome. O fundo
    de caixa depende de configuração que ninguém fez.
11. **A sincronização da correção reescreve a carteira do administrador** na
    leitura. Em 31/08, o log registra "PL de 30.726.513,79 para 30.508.314,06"
    pela correção do Selic do DAMA. A linha de 25/08 está com o PU do XML
    (5,647), mas a correção (5,20) continua ativa.
12. **A memória tem fim de mês com linhas extras** (HGI ATIV, 31/05/2021) e
    possivelmente blocos copiados entre fundos (HGAG11, 31/10/2022). A detecção
    os transforma em negócio.
13. **O XML da subordinada do FII HIGH nunca concilia**, e o do HGI ATIV de
    junho/2026 também não (imóveis fora). Com "divergente" permanente, o status
    deixa de chamar atenção.
14. **Importar e validar são a mesma capacidade de fato** (gestor, operacional).
    Quem sobe o arquivo é quem diz que conferiu.
15. **O D+2 não aparece na posição.** A quantidade cai no dia do negócio, e o
    dinheiro fica dois dias úteis na provisão 21. Quem comparar caixa sem a
    provisão vê quebra de liquidação todo dia de venda.

---

## Decisões pendentes

1. **Tolerâncias por campo e por tipo de ativo:** quantidade, PU, valor, caixa,
   provisão e cota. Hoje são todas técnicas e sem dono. A cota já tem a sua na
   plataforma nova (1 pb); o resto, não.
2. **19/08/2026 no DAMA:** perguntar ao BTG se a cota oficial do dia é 6,8757765
   (com o dinheiro fora do arquivo) e por que o XML não traz a conta corrente.
   Isso define se a quebra é "liquidação em trânsito" (do livro) ou "erro do
   administrador".
3. **MZ como provisão 999 no XML do BTG** (já pendente no `livro-piloto-dama`):
   define se a reconciliação compara posição com posição ou posição com provisão.
4. **XML da subordinada do FII HIGH e imóveis do HGI ATIV fora do XML:** pedir ao
   administrador o desenho, ou aceitar como regra de leitura documentada (o PL
   das outras classes como passivo; os imóveis como linha a receber).
5. **As 4 correções de posição do HGI ATIV e do DAMA:** se os PUs são marcação
   da casa, entram como preço com fonte e data. Se eram teste (o Selic passou por
   2,00), não entram.
6. **As 2 validações:** migram como "conferido" daquela versão da carteira, ou
   ficam só como histórico do sistema anterior.

---

## Construção (11/11/2026)

Decisões do usuário:

1. **Escopo:** livro × administrador nas classes com livro aberto, mais a investigação entre
   duas carteiras do administrador para todos os fundos.
2. **Arquivo que não fecha consigo mesmo:** uma quebra por classe, e não uma por dia.
3. **Justificar pede aprovação:** quem pede não aprova. A quebra que some fecha sozinha.

O que foi construído (`investment/reconciliation`, versão `1.0.0`):

- **`reconcile`:** o livro é a cota gerencial do dia, já gravada. Casa por instrumento do
  cadastro e soma os lotes (armadilha 1). Tipos de quebra: linha sem instrumento, ativo só de
  um lado, quantidade, preço (só com a quantidade batendo), caixa, a receber, a pagar, cotas,
  PL e cota. A carteira que não fecha consigo mesma não entra (regra 1).
- **`investigate`:** `compararCarteiras` portada com as duas mudanças do pacote, o saldo das
  provisões por código e sentido (no lugar de `provisoesBaixadas`), a ponte do PL e as
  sugestões de causa. O detector de negociações não foi portado: a sugestão "parece venda" sai
  da própria comparação e nunca grava nada.
- **Quebra com causa, chamado, histórico e pendência na fila.** O chamado é só registro: a
  plataforma não envia nada ao administrador.

Aceitação com o dado real (banco local, 11/11/2026):

| Verificação                      | Esperado                                                            | Obtido                                                                   |
| -------------------------------- | ------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| Ponte do PL nos 39 pares do DAMA | resíduo até R$ 0,04                                                 | até R$ 0,05, em teste automático sobre `dias.json`                       |
| Caso 1, 06/08                    | Senior V, −R$ 390.265,33 de preço                                   | sugestão "marcação fora do padrão" com −R$ 390.265,33                    |
| Caso 4, 19/08                    | ponte 82.967,05 = −80.684,07 + 163.651,12; dinheiro fora do arquivo | os mesmos números; PL não explicado por preço de −R$ 785.202,43 e alerta |
| Caso 4, 20/08                    | o dinheiro volta                                                    | +R$ 818.067,89 e alerta                                                  |
| Carteiras que não fecham         | 59: SUB 20 + 1, HGI ATIV 19, Xeque-Mate 19                          | 59, em 3 quebras (uma por classe)                                        |
| Diferença do HGI ATIV            | −R$ 12.510.112,28                                                   | −R$ 12.510.112,28                                                        |
| DAMA no corte (24/09/2026)       | 0 quebras                                                           | 0 quebras                                                                |

### Divergências

- **A variação "não explicada por preço" não é a ponte de caixa do pacote.** O pacote separa
  taxa paga de taxa apropriada à mão (resíduos de −R$ 56,40 e −R$ 480,00). O arquivo não dá
  identidade à provisão, e a tela não finge que dá: mostra o saldo por código e a variação do
  PL que não é preço nem cotista. Em 19/08 isso dá −R$ 785.202,43, e não os R$ 817.815,12 da
  liquidação, porque inclui a despesa do dia e as vendas novas a preço de fechamento.
- **Troca de código (RECD11):** `unificarIdentidades` não foi portada. A tela sugere "troca de
  código" quando sai uma linha sem instrumento e entra outra do mesmo emissor (o emissor vem do
  cadastro quando o arquivo não traz) com preço até 25% diferente, e manda ligar a linha em
  Cadastro › Fontes. A faixa do pacote era 10%; no DAMA a troca veio junto da mudança de
  critério de marcação (6,69 para 5,25, −21,5%). Enquanto a linha não é ligada, a ponte desse
  dia mostra a queda de preço como quantidade, e o alerta de valor fora do arquivo é omitido.
- **Linha sem instrumento** entra na comparação pela chave bloco + emissor + descrição: duas
  cotas com ISIN de preenchimento de emissores diferentes não viram uma linha só.
- **Tolerâncias** (decisão pendente 1): valem as do pacote como ponto de partida, numa
  política versionada no código (quantidade 10⁻⁶ relativo; preço 1 pb; valores R$ 1,00 ou
  0,05%; cota 1 pb). Ainda não têm dono de negócio nem tela em a aba Metodologia (Operação › CCIs).
- **Capacidade `reconciliar`** (Administrador, Operações, Controller): matriz proposta, a
  confirmar.
- **Xeque-Mate:** a quebra de arquivo mostra diferença zero, porque a conta refeita é a do
  cabeçalho (ativos + a receber − a pagar − PL) e o que falha ali é ativos × soma das linhas.
- **Não migrados:** as 4 correções de posição e as 2 validações (decisões pendentes 5 e 6).

### O que falta

- Carteira do administrador do DAMA depois de 24/09/2026 e as notas do período: sem elas, a
  reconciliação só tem o dia do corte.
- Abrir o livro dos outros fundos.
- `fluxoDeCotistas` contra as cotas emitidas do livro (hoje a comparação é só do saldo de
  cotas).
- Rodar a reconciliação sozinha quando a carteira chega ou a cota é recalculada.

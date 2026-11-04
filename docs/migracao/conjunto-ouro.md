# Conjunto-ouro

Os números que o sistema anterior levou meses para acertar. Cada um travou um erro real. A plataforma nova só substitui uma tela do sistema anterior quando reproduz os números da sua área.

- **Cada linha vira teste de aceitação** quando a funcionalidade correspondente for construída.
- **Confira os valores no pacote de migração.** Eles foram registrados no `AGENTS.md` do Sistema Asset entre 09/2026 e 11/2026 e podem mudar com carteiras novas. A coluna "Seção" diz onde o número está documentado lá.
- **Quando a fonte mudar, o número muda com ela.** Ele é atualizado no pacote de migração, nunca afrouxado no teste.

## Carteira e consolidação

| Caso                                                    | Resultado esperado                                                      | Erro que trava                                                                                                              | Seção |
| ------------------------------------------------------- | ----------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | ----- |
| Total consolidado de ativos (09/2026)                   | R$ 467,8 mi                                                             | Escolher a carteira vigente por CNPJ em vez de por classe dava R$ 369,2 mi (sumiam R$ 90,9 mi da classe SUB do FII HIGH MZ) | §18   |
| Exposição de crédito no monitor contra a tela de Ativos | O mesmo valor nas duas telas                                            | Duas contas davam R$ 37,7 mi contra R$ 135,4 mi                                                                             | §18   |
| Caixa do dia no Big Numbers                             | +R$ 22,7 mil                                                            | O ajuste de liquidação gravado como caixa dava −R$ 267 mil (DAMA −R$ 242 mil, HGI CI FII −R$ 47,5 mil)                      | §20   |
| Migração de classe no FII HIGH em 10/07/2026            | R$ 64,7 mi da Mezanino I para a Senior V **não** é resgate nem captação | Contado por classe, virava resgate                                                                                          | §24   |
| Gestora do FII BTowers                                  | HIGH GESTAO, CNPJ 08.647.754/0001-40, tipo 1353                         | Sem CNPJ na memória, o fundo saía do filtro de gestora                                                                      | §24   |

## Cota e rentabilidade

| Caso                                       | Resultado esperado                                                     | Erro que trava                                               | Seção |
| ------------------------------------------ | ---------------------------------------------------------------------- | ------------------------------------------------------------ | ----- |
| B2C Warehouse FIM, no período              | +20,2% (duas amortizações, R$ 4,9 mi)                                  | Sem os eventos, −25,7%                                       | §21   |
| HGAG11, no período                         | −14,5% (R$ 19 mi amortizados em 05/01/2023)                            | Sem o evento, −79,2%                                         | §21   |
| HGI CI FII, no período                     | +83,5%, 108% do CDI (66 rendimentos, R$ 22,5 mi)                       | Sem os rendimentos, +8,4% (11% do CDI)                       | §21   |
| DAMA, no período                           | −7,4% (13 rendimentos de jun/2025 a jun/2026, R$ 5,5 mi)               | Sem os rendimentos, −18,0%                                   | §21   |
| FII BTowers, grupamento 20:1 em 30/12/2020 | Período de 39,5%; nenhum dia de +1.900%                                | Sem ajuste, +1.900% num dia e volatilidade de 624%           | §20   |
| FII BTowers contra o CDI                   | Retorno de 17,6% na janela comum (a série do CDI começa em 07/07/2021) | Comparar 39,5% com um CDI de 83,0% só dos últimos cinco anos | §23   |

## Memória de cálculo e classes

| Caso                             | Resultado esperado                                                                           | Erro que trava                                                                                                                                            | Seção |
| -------------------------------- | -------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| HIGH Multi (22.922.145/0001-82)  | 1.881 dias, de 04/2019 a 09/2026                                                             | Coluna lida por posição somava a quantidade de cotas no lugar do PL                                                                                       | §20   |
| FII BTowers (20.132.453/0001-89) | 2.337 dias, de 06/2017 a 09/2026                                                             | Cota negativa de 11/2014 a 06/2017 (fórmula quebrada); começar depois da lacuna                                                                           | §20   |
| HGAG11                           | A carteira fecha em todos os 1.093 dias                                                      | Contar só o bloco "CÓD" exato fechava 82 dias                                                                                                             | §20   |
| HGI CI FII                       | A carteira fecha em todos os 1.390 dias                                                      | Sem a aba "Imoveis", fechava 883 dias                                                                                                                     | §20   |
| FII HIGH (41.778.415/0001-78)    | 7 classes, 2.861 dias; a subordinada fecha no centavo em 973 de 976 dias                     | Ativos somados em mais de uma classe                                                                                                                      | §22   |
| Mezanino I do FII HIGH           | A aba "Mezanino I" é a classe BR0E33CTF067 (R$ 90.896.527 em 04/05/2026 na memória e no XML) | Reconhecer a classe pela quantidade: a subordinada tem 58.633 cotas na memória e 58.851 no XML, com o mesmo PL. A classe se reconhece pela cota e pelo PL | §22   |
| Memória do DAMA (43 MB)          | Abre em segundos, com 396 linhas úteis                                                       | Fórmula arrastada até a linha 1.048.576 estourava a memória                                                                                               | §20   |

## Identidade e negociações

| Caso                                  | Resultado esperado                                                                                                                   | Erro que trava                                                                                   | Seção |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------ | ----- |
| DAMA, agosto                          | Nenhuma venda fantasma                                                                                                               | ISIN `BR0000000000` sem emissor na chave juntava RECD11 e FII HIGH: R$ 26 mi de vendas fantasmas | §27   |
| CRI 22G0893940 (HGI ATIV)             | Um papel, mesmo vindo em dois lotes com o mesmo ISIN                                                                                 | Pegar só o primeiro lote do dia                                                                  | §27   |
| "FIDC HIGH"                           | O antigo FIDC HIGH (57.620.020/0001-82, hoje Real Estate Related FIDC), não o 66.940.344/0001-99                                     | Casar fundo investido só pelo nome                                                               | §20   |
| Cadastro mestre, primeira carga       | 414 ativos; 5 com duas chaves (HABT11, HGIC11, TGAR11 e dois CRIs); nenhum conflito                                                  | O código de tipo de título público (210100, 100000) virava identificador                         | §29   |
| HIGH Desenvolvimento Imobiliário      | Participação societária de R$ 155 mi, na mesa de real estate                                                                         | Classificada como ação de bolsa                                                                  | §29   |
| Identificadores de preenchimento      | Nenhum instrumento identificado por `BR0000000000`, `BRBPAC`, `BRISIN` ou pelo código SELIC do tipo (100000, 210100, 760199, 950199) | O código do tipo virou identificador e gerou 17 conflitos                                        | §29   |
| Títulos públicos                      | 16 ISINs da STN, um instrumento cada; nome gerado do tipo e do vencimento                                                            | Sete títulos diferentes chamados "100000 (compromissada)"                                        | §29   |
| Lotes IFCM1, VVRI12 e GFSA1           | Um instrumento por ISIN (4, 2 e 2), sem conflito                                                                                     | Tratar ISINs diferentes do mesmo código como conflito                                            | §29   |
| CRI "09H00003977-" no XML do FII HIGH | O ISIN `BR0E33CTF018` (classe SUB da casa) é suspeito e não identifica o CRI                                                         | A chave do CRI virava o ISIN da classe                                                           | §29   |
| Classes do FII HIGH                   | BR0E33CTF018 é a SUB; BR0E33CTF067 é a Mezanino I                                                                                    | A ficha antiga tinha os tipos invertidos                                                         | §22   |

## PE imobiliário

| Caso                        | Resultado esperado                                                             | Erro que trava                                               | Seção |
| --------------------------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------ | ----- |
| Palme Book, pico de capital | R$ 52,6 mi                                                                     | Somar os piores meses de cada projeto dava R$ 79 mi          | §15   |
| Palme Book, financiamento   | Poupa R$ 49,6 mi de capital no pior mês e custa R$ 38,3 mi de juros e encargos | Misturar os dois cenários                                    | §15   |
| Santuá, lucro               | R$ 15,3 mi (projeção importada)                                                | O motor de premissas dava R$ 10,7 mi, começando em outro ano | §15   |
| Santuá, curva de obra       | A obra acaba em 06/2028                                                        | Medir pelo custo cheio (assistência técnica até 11/2032)     | §15   |

## CCIs

| Caso                                   | Resultado esperado                                                                               | Erro que trava                                                   | Seção |
| -------------------------------------- | ------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------- | ----- |
| Casamento das 28 CCIs com as carteiras | Nenhuma casa hoje (os FIDCs que as detêm não têm carteira importada), e a tela avisa             | Somar a carteira de CCIs à exposição de crédito conta duas vezes | §19   |
| Importação do painel                   | Campo em branco no arquivo não apaga a classificação feita na tela; extrato e fotos não duplicam | Reimportar apagava a análise                                     | §14   |

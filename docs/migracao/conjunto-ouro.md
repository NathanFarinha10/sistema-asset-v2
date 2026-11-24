# Conjunto-ouro

Os números que o sistema anterior levou meses para acertar. Cada um travou um erro real. A plataforma nova só substitui uma tela do sistema anterior quando reproduz os números da sua área.

- **Cada linha vira teste de aceitação** quando a funcionalidade correspondente for construída.
- **Confira os valores no pacote de migração.** Eles foram registrados no `AGENTS.md` do Sistema Asset entre 09/2026 e 11/2026 e podem mudar com carteiras novas. A coluna "Seção" diz onde o número está documentado lá.
- **Quando a fonte mudar, o número muda com ela.** Ele é atualizado no pacote de migração, nunca afrouxado no teste.

## Carteira e consolidação

| Caso                                                    | Resultado esperado                                                                                                                                                                                                                                 | Erro que trava                                                                                                              | Seção |
| ------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | ----- |
| Total consolidado de ativos (09/2026)                   | R$ 467,8 mi no sistema anterior; na plataforma nova, cerca de R$ 376,9 mi, a conferir quando a carteira de 09/2026 entrar. Os R$ 90,9 mi da MZ do FII HIGH são participação na SUB e não contam duas vezes (pacote ingestao-xml-anbima, decisão 1) | Escolher a carteira vigente por CNPJ em vez de por classe dava R$ 369,2 mi (sumiam R$ 90,9 mi da classe SUB do FII HIGH MZ) | §18   |
| Exposição de crédito no monitor contra a tela de Ativos | O mesmo valor nas duas telas                                                                                                                                                                                                                       | Duas contas davam R$ 37,7 mi contra R$ 135,4 mi                                                                             | §18   |
| Caixa do dia no Big Numbers                             | +R$ 22,7 mil                                                                                                                                                                                                                                       | O ajuste de liquidação gravado como caixa dava −R$ 267 mil (DAMA −R$ 242 mil, HGI CI FII −R$ 47,5 mil)                      | §20   |
| Migração de classe no FII HIGH em 10/07/2026            | R$ 64,7 mi da Mezanino I para a Senior V **não** é resgate nem captação                                                                                                                                                                            | Contado por classe, virava resgate                                                                                          | §24   |
| AUM bruto em 28/09/2026 (Dashboard Geral)               | R$ 474.133.489,04 na plataforma nova (R$ 478.702.933,29 no sistema anterior, com a classe do BRAVE contada duas vezes); fim de 2025 R$ 442.721.924,31; 12 meses antes R$ 414.614.860,50 (pacote dashboard-geral)                                   | Escolher a carteira por CNPJ, ou contar a classe do BRAVE duas vezes                                                        | §18   |
| Captação líquida de 10/2025 a 09/2026 (Dashboard Geral) | 11 meses iguais ao sistema anterior ao centavo; 07/2026 com entradas de R$ 9.163.217,89 (sem a falsa emissão do BRAVE)                                                                                                                             | Grupamento, troca de fonte ou migração entre classes virarem fluxo                                                          | §24   |
| Gestora do FII BTowers                                  | HIGH GESTAO, CNPJ 08.647.754/0001-40, tipo 1353                                                                                                                                                                                                    | Sem CNPJ na memória, o fundo saía do filtro de gestora                                                                      | §24   |

## Ingestão do XML ANBIMA

Gabarito: `docs/migracao/pacotes/ingestao-xml-anbima/exportacao/xml-resumo.csv`.

| Caso                                    | Resultado esperado                                                                                                                                                                                          | Erro que trava                                             | Seção    |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- | -------- |
| Os 501 XMLs lidos pelo sistema anterior | Por fundo, classe e data: o mesmo PL, cota, quantidade, ativos, a receber, a pagar, linhas e soma por bloco; as conferências dão o mesmo resultado arquivo a arquivo (já travado sobre os números gravados) | Leitor novo com outra fórmula de valor ou outra tolerância | §13, §18 |
| Sinal da operação                       | Comprada 1.000, vendida 300, aluguel 500 → ativos 700                                                                                                                                                       | As três outras convenções dão 1.800, 800 e 1.200           | §18      |
| Conferências que falham de verdade      | Ativos × linhas falha em 19 dias do Xeque-Mate; PL × ativos falha nas 20 carteiras da SUB do FII HIGH e nos 19 dias do HGI CI FII; PL × cota fecha nos 501                                                  | "Consertar" o arquivo para fechar                          | §13      |
| Cotas em trânsito                       | Guardadas; sem elas, o Xeque-Mate falharia em 55 dias, não 19                                                                                                                                               | Ler para conferir e jogar fora                             | §13      |
| BRAVE com `BR0000000000`                | Os 26 dias de 29/05 a 08/07/2026 são a classe BR0SKGCTF003                                                                                                                                                  | Histórico da mesma classe partido em dois                  | §22      |
| MZ do FII HIGH, 04/05/2026              | 87 linhas com o ISIN da SUB, R$ 90.896.526,23: participação intra-fundo, fora da exposição                                                                                                                  | Contar R$ 90,9 mi duas vezes no consolidado                | §18      |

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

| Caso                              | Resultado esperado                                                                                                                                                                                                                                                                                                               | Erro que trava                                                        | Seção |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- | ----- |
| Palme Book, pico de capital       | R$ 52,6 mi                                                                                                                                                                                                                                                                                                                       | Somar os piores meses de cada projeto dava R$ 79 mi                   | §15   |
| Palme Book, financiamento         | Poupa R$ 49,6 mi de capital no pior mês e custa R$ 38,3 mi de juros e encargos                                                                                                                                                                                                                                                   | Misturar os dois cenários                                             | §15   |
| Santuá, resultado                 | R$ 4.955.377,56 depois do financiamento e R$ 10.683.234,68 antes (projeção importada; pacote real-estate-equity, caso 11, que corrige a linha anterior, que trazia os números do motor de premissas trocados)                                                                                                                    | O motor de premissas dava R$ 15,3 mi, começando em outro ano          | §15   |
| Santuá, curva de obra             | A obra acaba em 06/2028                                                                                                                                                                                                                                                                                                          | Medir pelo custo cheio (assistência técnica até 11/2032)              | §15   |
| Santuá, capital e TIR             | Capital exigido R$ 26.076.972,00 em 07/2027 (R$ 50.121.239,23 sem financiamento); TIR 8,63% depois e 12,54% antes; payback 06/2029                                                                                                                                                                                               | Cinco TIRs que divergiam; payback na primeira volta ao positivo       | §15   |
| Santuá, DCF a 15% a.a.            | VP de R$ 18.432.517,62 sobre R$ 24.431.362,08 nominais, 73 meses (data-base 24/11/2026)                                                                                                                                                                                                                                          | Dividir a taxa por doze; somar o fluxo passado                        | §15   |
| Santuá, controle de capital       | Chama R$ 26.076.972,00 e devolve R$ 31.032.349,56; TIR 8,3%                                                                                                                                                                                                                                                                      | Devolver caixa de que o projeto ainda precisa                         | §15   |
| Uniq e Santuá 2                   | Uniq: resultado R$ 5.194.921,75, capital R$ 7.614.985,22 (01/2026), TIR 18,51%; Santuá 2: resultado R$ 16.340.560,90, capital R$ 16.842.252,78, TIR 39,39%                                                                                                                                                                       | TIR de fluxo com várias trocas de sinal                               | §15   |
| Palme Book, consolidado           | Com financiamento: resultado R$ 33.663.762,96, capital R$ 52.634.322,92 em 03/2028, TIR 15,51%, payback 11/2029; sem: R$ 71.914.720,09, R$ 102.195.067,72 em 01/2029, TIR 16,85%                                                                                                                                                 | Somar métricas em vez de fluxos                                       | §15   |
| Rubricas × projeção               | As rubricas de Santuá reproduzem `antes_fin` e `apos_fin` nos 129 meses, com diferença máxima de R$ 0,03                                                                                                                                                                                                                         | Editar a grade sem refletir na projeção                               | §15   |
| Dashboard do Equity (29 projetos) | Aportado R$ 367.562.624,35, distribuído R$ 179.715.615,44 (modelados), NAV R$ 310.972.258 (a 100% dos projetos); DPI 0,49x, RVPI 0,85x, MOIC 1,33x; TIR agregada 13,5%; consolidado com capital exigido de R$ 261.260.744,57 em 09/2029, payback 02/2032 e TIR 15,83% (os totais derivados das rubricas diferem em alguns reais) | Somar métricas em vez de fluxos; contar o capital modelado como caixa | §15   |
| Importação do Equity              | 29 projetos, 4.651 meses (a linha-modelo de 2004 de 16 projetos fica fora), 1.008 movimentos, 26 marcações, 29 medições; reimportar os mesmos arquivos não muda nada, e arquivo novo fecha o conhecimento sem apagar                                                                                                             | Reimportar apagando e recriando; casar por nome em minúsculas         | §15   |
| TIR de safra pequena              | Não se reporta (sistema anterior: 16.781,8% na safra de 2026, com R$ 144.872,50 de capital chamado)                                                                                                                                                                                                                              | Denominador minúsculo com cara de TIR                                 | §15   |

## CCIs

| Caso                                   | Resultado esperado                                                                               | Erro que trava                                                   | Seção |
| -------------------------------------- | ------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------- | ----- |
| Casamento das 28 CCIs com as carteiras | Nenhuma casa hoje (os FIDCs que as detêm não têm carteira importada), e a tela avisa             | Somar a carteira de CCIs à exposição de crédito conta duas vezes | §19   |
| Importação do painel                   | Campo em branco no arquivo não apaga a classificação feita na tela; extrato e fotos não duplicam | Reimportar apagava a análise                                     | §14   |

## Enquadramento

Pacote `controle`, carteiras vigentes em 13/11/2026. Conferido pela API no banco local; as
regras do motor estão travadas em `shared/domain/complianceRules.test.ts` e em
`investment/compliance/tests/unit/assessment.test.ts`.

| Caso                              | Resultado esperado                                                            | Erro que trava                                                                                               | Seção                 |
| --------------------------------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | --------------------- |
| FII HIGH, base "fundo inteiro"    | Maior ativo em 100,2% da soma do PL das três classes                          | Medir a carteira do fundo sobre o PL só da Subordinada dava 419,6%, e as outras duas classes passavam com 0% | controle, armadilha 3 |
| DAMA, maior emissor               | 19,6% (a maior cota, por classe investida)                                    | Somar as classes do FII HIGH pelo CNPJ dava 36,5%                                                            | controle, armadilha 1 |
| FIDC HIGH (BRAVE), emissor        | 204,7%, com a marca de que o emissor medido é a securitizadora                | Ler o número como concentração no devedor                                                                    | controle, armadilha 4 |
| Real Estate Related FIDC, crédito | 86,6% do PL, acima do mínimo de 50%                                           | —                                                                                                            | controle, seção 6     |
| Lotes do mesmo papel              | Somam na regra por ativo                                                      | Pegar a maior linha deixava passar o CRI que vem em dois lotes                                               | controle, armadilha 6 |
| Classe com PL zero                | A regra não se aplica                                                         | Passar com 0%                                                                                                | controle, armadilha 8 |
| Ativo sem emissor                 | Fica fora da regra por emissor, e a execução avisa quantos são e quanto somam | Sumir da regra em silêncio (R$ 181 mi em três fundos)                                                        | controle, armadilha 2 |

## Liquidez

Pacote `controle`, carteiras vigentes em 13/11/2026. A curva e a projeção do caixa estão
travadas em `investment/liquidity/tests/unit/`.

| Caso                                | Resultado esperado                                                            | Erro que trava                            | Seção                   |
| ----------------------------------- | ----------------------------------------------------------------------------- | ----------------------------------------- | ----------------------- |
| FIDC HIGH, caixa de hoje            | R$ 3.859.750 (caixa + compromissada)                                          | Somar só o segmento caixa dava R$ 905     | controle, pergunta 12   |
| FII HIGH, participação HIGH DES IMO | Ilíquida (100% dos ativos)                                                    | Ler o bloco "ação" do XML a vendia em D+2 | controle, armadilha 11  |
| DAMA, cotas sem giro nem prazo      | 16 cotas em 30 dias, com aviso                                                | Entrar em qualquer horizonte em silêncio  | controle, armadilha 10  |
| Fundo sem condomínio no cadastro    | Cobertura "não avaliada" e pendência no backoffice                            | Tratar como fechado em silêncio           | controle, pergunta 14   |
| Projeção do caixa                   | Ordem pela liquidação; liquidado e cancelado fora; o mínimo inclui a abertura | Contar a mesma saída duas vezes           | controle, regras 7 a 11 |

## Risco

Pacote `controle`, carteiras vigentes em 13/11/2026. As fórmulas estão travadas em
`investment/risk/tests/unit/risk.test.ts`.

| Caso                                                 | Resultado esperado                      | Erro que trava                                                           | Seção                 |
| ---------------------------------------------------- | --------------------------------------- | ------------------------------------------------------------------------ | --------------------- |
| FII HIGH Subordinada, volatilidade                   | 103% na janela de 252 dias úteis        | A série inteira dava 3.548% pelos saltos antigos da planilha             | controle, pergunta 19 |
| Xeque-Mate, VaR histórico 95% de 1 dia               | 2,32%                                   | —                                                                        | controle, seção 6     |
| Retorno que atravessa lacuna de mais de 5 dias úteis | Fica de fora, contado                   | Meses de variação viravam uma observação diária                          | controle, pergunta 19 |
| Cenário que não choca uma categoria                  | O resultado diz quanto ficou sem choque | Um fundo de cotas de FII parecer seguro num cenário que só fala de ações | construção nova       |

## Novos Produtos (viabilidade)

Pacote `oportunidades`: simulação real "FIDC High Brave" (20/07/2026). Está travada em
`opportunity/products/tests/unit/viabilityEngine.test.ts` nas metodologias 1.0.0 e 1.1.0, que
dão o mesmo resultado neste caso.

| Caso                                       | Resultado esperado                                       | Erro que trava                                            | Seção                      |
| ------------------------------------------ | -------------------------------------------------------- | --------------------------------------------------------- | -------------------------- |
| FIDC High Brave, PL final e TIR do fundo   | R$ 56.279.314,53; 17,42% a.a.                            | —                                                         | oportunidades, seção 5     |
| FIDC High Brave, cotas finais              | Sênior 184,21; mezanino 190,61; subordinada 194,76       | Pagar a subordinada antes da meta da sênior               | oportunidades, regra 11    |
| FIDC High Brave, DRE do horizonte          | Resultado líquido R$ 26.279.314,53; perdas −3.124.158,40 | —                                                         | oportunidades, seção 5     |
| Sênior a CDI + 2,25 (16,5% a.a.), 12 meses | Cota 116,5                                               | Taxa mensal linear (anual ÷ 12)                           | oportunidades, regra 10    |
| Perda maior que a subordinada (1.1.0)      | Mezanino e sênior absorvem; nenhum PL negativo           | A 1.0.0 deixava a subordinada negativa e a sênior intacta | oportunidades, armadilha 7 |

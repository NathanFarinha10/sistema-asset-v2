# Pacote de migração: ingestão do XML ANBIMA

Carteira do administrador, leiaute `arquivoposicao_4_01`, da leitura do arquivo à
carteira gravada.

- **Origem:** Sistema Asset em 04/11/2026, branch `main` sobre o commit `71a611b`
  (o parser e a action não mudaram na árvore de trabalho desde então, salvo a
  chamada a `sincronizarCadastro` no fim da importação, do cadastro mestre).
- **Números conferidos no banco de produção** com scripts só de leitura, em
  04/11/2026. Nada foi gravado.
- **Os arquivos brutos não existem no sistema anterior.** Tudo o que segue foi
  medido sobre o que o parser gravou (`portfolio_snapshots`,
  `portfolio_positions`, `portfolio_provisions`). Onde a resposta depende do XML
  original, o pacote diz e pede o arquivo.

Arquivos que acompanham o pacote (pasta `ingestao-xml-anbima/`):

| Arquivo                                                                      | O que é                                                                                                                                                 |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `codigo/anbima-parser.ts.txt`, `codigo/anbima-types.ts.txt`                  | O parser inteiro (sem dependências) e os tipos que espelham o leiaute                                                                                   |
| `codigo/carteiras-helpers-trecho.ts.txt`                                     | `validatePosition` e a tolerância, `segmentForAssetClass`, `provisaoLabel`, `FUND_TYPE_LABELS`, `isinReal`, `assetIdKey`, `vigentesPorClasse`           |
| `codigo/import-position-xml-trecho.ts.txt`                                   | A action `importPositionXml`: upsert, substituição, emenda, detecção, sincronização                                                                     |
| `codigo/upload-dialog-trecho.tsx.txt`                                        | A leitura do arquivo no navegador (decodificação ISO-8859-1)                                                                                            |
| `codigo/carteira-sync.ts.txt`                                                | `valorComSinal`, a mesma convenção de sinal usada no recálculo                                                                                          |
| `codigo/anbima-parser.test.ts.txt`                                           | Os 11 testes do parser e da conciliação                                                                                                                 |
| `codigo/carteira-sync.test.ts.txt`, `codigo/ativos-consolidados.test.ts.txt` | Sinal da operação no recálculo; carteira vigente por classe                                                                                             |
| `codigo/exportar-xml-plataforma.ts.txt`                                      | O script que gerou a exportação; rode de novo perto da virada                                                                                           |
| `exportacao/xml-resumo.csv` / `.json`                                        | **Os 501 XMLs lidos**, um por linha: cabeçalho, linhas e soma por bloco, provisões, as três conferências recalculadas e o que o sistema anterior marcou |
| `exportacao/xml-resumo-fundos.json`                                          | Por fundo e classe: período, arquivos, administrador, gerador, falhas de cada conferência                                                               |
| `exportacao/xml-provisoes.csv`                                               | As 6.391 provisões, por arquivo                                                                                                                         |

---

## 1. Regras

| #   | Regra                                                                                                                                                                                                                                          | Seção           | Caso real                                                                                                                                                                                                   |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **Um `<fundo>` é uma classe.** O arquivo pode ter vários blocos `<fundo>`; cada um vira uma carteira, chaveada por CNPJ + ISIN do header + data.                                                                                               | §18             | Na prática, Vórtx e BTG mandam **um arquivo por classe**: nenhum dos 501 arquivos trouxe duas classes. O FII HIGH chega em dois arquivos do mesmo dia, `…_PosicaoFundo_5520.xml` (SUB) e `…_5525.xml` (MZ). |
| 2   | **A classe é o `<isin>` do header.** Não há outro campo de classe no 4.01.                                                                                                                                                                     | §18, §22        | O FIDC HIGH BRAVE chegou com `BR0000000000` de 29/05 a 08/07/2026 e com `BR0SKGCTF003` a partir de 09/07. Ver as respostas.                                                                                 |
| 3   | **Sinal da operação (`classeoperacao`): C positiva, V negativa, T fora dos ativos** (valor zero, face em `notional`). Sem `classeoperacao`, trata como comprada.                                                                               | teste do parser | A única das quatro combinações que fecha com `<valorativos>` do Xeque-Mate. Hoje: 2.929 linhas T (aluguel), 600 opções lançadas, 321 títulos públicos V.                                                    |
| 4   | **Valor da linha = `valorfindisp` + `valorfinemgar` − `tributos`** em título público, privado e ação; `valorfinanceiro` − `tributos` em opção; `qtdisponivel` × `puposicao` − `tributos` em cota; `saldo` no caixa; `valorcontabil` no imóvel. | parser          | Fecha com `<valorativos>`, dentro da tolerância, em 482 dos 501 arquivos.                                                                                                                                   |
| 5   | **PU é `puposicao`; quantidade é `qtdisponivel`.** A quantidade em garantia (`qtgarantia`) não soma na quantidade, mas o valor em garantia (`valorfinemgar`) soma no valor.                                                                    | parser          | —                                                                                                                                                                                                           |
| 6   | **PDD é `percprovcred`**, gravada em `provision_pct`.                                                                                                                                                                                          | §18             | 655 das 1.656 linhas de crédito trazem PDD diferente de zero; 20 linhas de ação também (a participação HIGH DES IMO).                                                                                       |
| 7   | **`coupom` não é taxa confiável.** Só entra em média o que passa em `taxaPlausivel`; a correção manual (`position_overrides`) vale sobre o arquivo.                                                                                            | §11, §18        | 1.508 das 1.655 linhas de crédito com `coupom` passam. O pior caso: "IPCA + 3.960,19%" (juro em reais no campo de taxa).                                                                                    |
| 8   | **PL = ativos + a receber − a pagar + cotas a emitir − cotas a resgatar.** É erro quando não fecha.                                                                                                                                            | §13, teste      | Sem os termos de trânsito, 36 dias do Xeque-Mate que fecham passariam por divergentes.                                                                                                                      |
| 9   | **PL = cota × quantidade** é erro quando não fecha, com a mesma tolerância.                                                                                                                                                                    | teste           | Fecha nos 501 arquivos; a maior diferença é R$ 0,25 (DAMA).                                                                                                                                                 |
| 10  | **Ativos = soma das linhas** é erro quando não fecha.                                                                                                                                                                                          | teste           | Falha em 19 dias do Xeque-Mate, com diferença de R$ 9 mil a R$ 25 mil (ver Armadilhas).                                                                                                                     |
| 11  | **A receber = provisões C, a pagar = provisões D** são **aviso**, não erro.                                                                                                                                                                    | teste           | 8 arquivos com aviso. Os códigos de provisão variam por administrador.                                                                                                                                      |
| 12  | **Tolerância: R$ 1,00 ou 0,05% do valor esperado, o maior.**                                                                                                                                                                                   | §13             | A mesma da carteira manual.                                                                                                                                                                                 |
| 13  | **Arquivo que não concilia entra, marcado** (`reconciled = false`). Recusar apagaria o dia de que o analista precisa para investigar.                                                                                                          | §13, §20        | 58 dos 501 estão gravados sem conciliar.                                                                                                                                                                    |
| 14  | **XML prevalece sobre memória e manual no mesmo dia.** O upsert troca a origem para `xml` e apaga as movimentações detectadas do dia.                                                                                                          | §20             | Antes, a origem ficava `memoria` e a reimportação seguinte da memória apagava o XML.                                                                                                                        |
| 15  | **Linha nenhuma é descartada nem somada pelo parser.** Lotes do mesmo papel e linhas iguais ficam como vieram; quem precisa somar soma depois.                                                                                                 | §20, §27        | 85 pares de linhas idênticas no Xeque-Mate são contratos de aluguel diferentes (vencimentos diferentes).                                                                                                    |
| 16  | **ISIN de preenchimento não identifica** (`isinReal`: `^BR0{6,}$`).                                                                                                                                                                            | §20, §27        | `BR0000000000` em 1.474 das 1.656 linhas de crédito, 51 cotas e 20 ações.                                                                                                                                   |
| 17  | **O arquivo é decodificado como ISO-8859-1**, sempre.                                                                                                                                                                                          | parser          | É o que os dois administradores declaram; sem isso, nomes com acento quebram.                                                                                                                               |
| 18  | **O fundo de várias classes se lê pela classe, não pelo CNPJ** (carteira vigente por fundo e classe).                                                                                                                                          | §18             | Ver a regra 12 do pacote do cadastro e a armadilha 2 deste.                                                                                                                                                 |

---

## 2. Funções puras e testes

| Função                                        | Arquivo             | O que faz                                                                                                                  | Testes                                      |
| --------------------------------------------- | ------------------- | -------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| `parseAnbimaPositions(xml)`                   | `anbima-parser`     | Tokeniza o XML (pilha de tags, sem dependência), acha a raiz `arquivoposicao*` e devolve um `ParsedPosition` por `<fundo>` | `anbima-parser.test` (múltiplas classes)    |
| `normalizeAssets(parsed)`                     | `anbima-parser`     | Achata os blocos em linhas uniformes, com o sinal da operação                                                              | `anbima-parser.test` (5 testes de sinal)    |
| `validatePosition(header, assets, provisoes)` | `carteiras-helpers` | As cinco conferências, três de erro e duas de aviso                                                                        | `anbima-parser.test` (5 testes)             |
| `segmentForAssetClass`                        | `carteiras-helpers` | Bloco do XML → segmento da visão da gestora                                                                                | —                                           |
| `provisaoLabel`                               | `carteiras-helpers` | Rótulo da provisão: só o 999 tem nome; o resto é "Provisão N (a pagar/receber)"                                            | —                                           |
| `isinReal`, `assetIdKey`                      | `carteiras-helpers` | ISIN que identifica; chave da linha (ISIN real → código → emissor → descrição)                                             | `cadastro-ativos.test` (pacote do cadastro) |
| `vigentesPorClasse`                           | `carteiras-helpers` | Carteira mais recente por fundo e classe                                                                                   | `ativos-consolidados.test`                  |
| `valorComSinal`                               | `carteira-sync`     | A mesma convenção C/V/T no recálculo depois de correção manual                                                             | `carteira-sync.test`                        |

O código completo está em `ingestao-xml-anbima/codigo/`. O que portar:

- **Portar como está:** a convenção de sinal, a fórmula do valor por bloco, as
  cinco conferências com a tolerância e os testes que as travam. Os testes montam
  um XML mínimo (`xml({...})`) e são o melhor ponto de partida para os testes do
  parser novo.
- **Portar com mudança:** o tokenizador. Ele funciona, mas **ignora em silêncio
  toda tag que não conhece** e aceita qualquer raiz que comece com
  `arquivoposicao` (ver Armadilhas 4 e 5).
- **Não portar:** a action (ver "Não trazer").

---

## 3. Modelo de dados atual

| Model                | Tabela                 | O que guarda                                                                                                                                                                                               | Registros (origin = xml)       |
| -------------------- | ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------ |
| `PortfolioSnapshot`  | `portfolio_snapshots`  | Um por fundo × classe × data: header (prestadores, cota, quantidade, PL, ativos, a receber, a pagar), `despesas` como JSON, `generator`, `source_file`, `origin`, `reconciled`, `validated`, `imported_by` | 501 (e mais 11.422 da memória) |
| `PortfolioPosition`  | `portfolio_positions`  | Uma por linha de ativo, já normalizada, com o bloco original em `raw` (só os campos que o parser conhece)                                                                                                  | 16.924                         |
| `PortfolioProvision` | `portfolio_provisions` | Uma por `<provisao>`: código, C/D, data, valor                                                                                                                                                             | 6.391                          |

O que o parser **lê e não grava**: `vlcotasemitir` e `vlcotasresgatar` (entram na
conferência e se perdem), `codanbid`, `outrasdespesas` e `corretagem`.

**Dado manual que precisa vir:**

| O quê                                         | Onde                                                                  | Registros                                                                           | Por quê                                                                                        |
| --------------------------------------------- | --------------------------------------------------------------------- | ----------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Validação manual do analista                  | `portfolio_snapshots.validated`, `validated_by`, `validated_at`       | 2 carteiras XML validadas (FII HIGH MZ 04/05 e uma do DAMA)                         | É a única conferência humana registrada sobre um XML                                           |
| Correções de taxa, PU e custo sobre o arquivo | `position_overrides` + `position_override_history`                    | 4 correções em 2 fundos (3 de taxa, 4 de PU, 2 de custo); 5 alterações no histórico | Na plataforma nova, viram dado de mercado ou de instrumento com autor, não remendo na carteira |
| Quem importou                                 | `portfolio_snapshots.imported_by` e `audit_logs` (`import_portfolio`) | 918 importações registradas de 07/07 a 29/09/2026, 382 delas substituindo um dia    | O nome do usuário é nulo no modo sem login                                                     |

O resto (snapshots, posições, provisões) **não é dado manual**: é derivado do
arquivo e deveria ser relido do bruto, que não existe (seção 4).

---

## 4. Fontes

| Administrador | CNPJ               | Fundos (classes)                                                                                                                   | Nome do arquivo                                                                   | Gerador (comentário)                                                              |
| ------------- | ------------------ | ---------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Vórtx DTVM    | 22.610.500/0001-88 | HGI CI FII, FII HIGH AGRO (HGAG11), FII HIGH (SUB e MZ), FIDC HIGH (Real Estate Related, 57.620.020), FIDC HIGH BRAVE (66.940.344) | `FD<cnpj>_<aaaammdd posição>_<aaaammddhhmm… geração>_PosicaoFundo[_<código>].xml` | `Gerado pelo Sinqia - Versao 10.2.6-hotfix.2` até `10.6.3-hotfix.7 - Base Diaria` |
| BTG Pactual   | 59.281.253/0001-23 | XEQUE-MATE FIMM, DAMA FII                                                                                                          | `FD<cnpj>_<aaaammdd>_<aaaammddhhmmss>_<NOME>.xml`                                 | Nenhum: o arquivo do BTG não tem o comentário                                     |

- **O BTG aparece com dois nomes** no mesmo CNPJ: "BTG PACTUAL SERVICOS
  FINANCEIROS S.A. DISTRIBUIDOR" (113 arquivos) e "… S/A DTVM" (245).
- **Metade dos arquivos foi renomeada à mão** antes do upload ("FIDC BRAVE -
  08 07 2026.xml", "DAMA FII - 24 08 2026.xml"): todos os do BRAVE, do DAMA, do
  HGAG11 e do FIDC HIGH. Nesses o nome não diz quando o arquivo foi gerado.
- **Exemplo real** (header do FII HIGH SUB, 27/08/2026, como gravado):
  CNPJ 41778415000178, ISIN BR0E33CTF018, nome "FII HIGH SUB", tipo 1353,
  cota 653,47337069, quantidade 58.851,009444, PL R$ 38.457.567,51,
  ativos R$ 153.102.388,79, a receber R$ 3.663,11, a pagar R$ 74.465.310,16;
  três linhas (HIGH DES IMO R$ 153.055.006,00, caixa e título público);
  onze provisões, a maior o código 25 (D) de R$ 74.145.513,67.
- **Onde estão os brutos:** não estão no sistema. Pelo nome, os do BTG vieram do
  portal ou do e-mail do administrador; os renomeados passaram pela mão de alguém
  do backoffice. Quem pode juntá-los: quem baixa os arquivos no backoffice.
  **Pedido:** antes da virada, juntar numa pasta os XMLs de 06/2025 em diante,
  sem renomear, e passar pela ingestão nova; o resumo exportado aqui é o gabarito.

---

## 5. Números de aceitação

O gabarito é `exportacao/xml-resumo.csv`: **501 arquivos, 9 classes de 7 fundos**,
de 23/06/2025 a 28/09/2026. A ingestão nova, lendo os mesmos arquivos, tem de dar
para cada fundo × classe × data o mesmo PL, cota, quantidade, ativos, a receber, a
pagar, número de linhas e soma por bloco.

| Fundo · classe                            | Arquivos | Período                 | Linhas por arquivo | PL × cota | PL × ativos                         | Ativos × linhas |
| ----------------------------------------- | -------- | ----------------------- | ------------------ | --------- | ----------------------------------- | --------------- |
| XEQUE-MATE FIMM · BR0AB2CTF003            | 321      | 23/06/2025 a 28/09/2026 | 27 a 65            | 0 falhas  | 19 falhas no sistema (com trânsito) | 19 falhas       |
| DAMA FII · BRDAMACTF007                   | 37       | 04/05 a 25/08/2026      | 16 a 23            | 0         | 0                                   | 0               |
| FIDC HIGH BRAVE · BR0000000000            | 26       | 29/05 a 08/07/2026      | 11 a 15            | 0         | 0                                   | 0               |
| FIDC HIGH BRAVE · BR0SKGCTF003            | 56       | 09/07 a 25/09/2026      | 15 a 27            | 0         | 0                                   | 0               |
| FII HIGH SUB · BR0E33CTF018               | 20       | 04/05 a 27/08/2026      | 3                  | 0         | **20 falhas**                       | 0               |
| FII HIGH MZ · BR0E33CTF067                | 1        | 04/05/2026              | 87                 | 0         | 0                                   | 0               |
| FII HGI ATIV (HGI CI FII) · BRHGICCTF009  | 19       | 01/06 a 26/06/2026      | 11 a 12            | 0         | **19 falhas**                       | 0               |
| FII HIGH AGRO · BRHGAGCTF007              | 20       | 01/06 a 29/06/2026      | 3 a 4              | 0         | 0                                   | 0               |
| FIDC HIGH SUB (57.620.020) · BR0P5JCTF002 | 1        | 17/09/2026              | 9                  | 0         | 0                                   | 0               |

Casos de conferência, um por regra:

| Caso                               | Entrada                                                                                              | Resultado esperado                                                                                                                                                        |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sinal C/V/T                        | Teste "as três outras convenções NÃO fecham"                                                         | Comprada 1.000, vendida 300, aluguel 500 → ativos 700                                                                                                                     |
| Aluguel                            | BOVA11 no Xeque-Mate, 28/09/2026                                                                     | 8 linhas T, valor 0 cada, face somada R$ 1.801.800,00                                                                                                                     |
| Compra e venda do mesmo título     | LFT 210100 (BRSTNCLF1RH3) no Xeque-Mate, 28/09/2026                                                  | Duas linhas de 64 títulos, uma C (+R$ 1.277.635,49) e outra V (−R$ 1.277.635,49), sem `<compromisso>`; soma zero. Acontece nos 321 dias.                                  |
| Cotas em trânsito                  | Teste "cotas em trânsito entram na identidade do PL"                                                 | PL 1.050 = 1.000 + 80 − 30                                                                                                                                                |
| Classe com ativos do fundo inteiro | FII HIGH SUB, 04/05/2026                                                                             | PL 44.736.727,11; ativos 135.859.533,36; diferença 90.896.526,23 = **PL da classe MZ no mesmo dia**                                                                       |
| Classe que detém a outra           | FII HIGH MZ, 04/05/2026                                                                              | 87 linhas `titprivado` com código `09H00003977-`, ISIN **BR0E33CTF018 (o da SUB)**, emissor o próprio FII HIGH, vencimento 31/12/2099, DI1; soma 90.896.526,23 = PL da MZ |
| Imóvel fora do arquivo             | HGI CI FII, 01/06/2026                                                                               | PL 51.215.547,04 − (ativos 36.710.635,74 + receber 2.094.239,46 − pagar 99.440,44) = R$ 12.510.112,28 sem linha nenhuma                                                   |
| ISIN de preenchimento na classe    | FIDC HIGH BRAVE, 08/07 → 09/07/2026                                                                  | Mesma quantidade (4.466,39443), cota 1.023,07 → 1.023,47, header muda de BR0000000000 para BR0SKGCTF003: **a mesma classe**                                               |
| Caixa negativo                     | FII HIGH SUB 21/08/2026 (`BRISIN`, −R$ 688.646,16); Xeque-Mate 6 dias (`BRBPAC`, até −R$ 176.740,74) | Entra como linha de caixa negativa; é saldo devedor, não erro                                                                                                             |

---

## 6. Armadilhas

1. **Num fundo de várias classes, o `valorativos` é do fundo e o `patliq` é da
   classe.** O XML da SUB do FII HIGH traz todos os ativos (R$ 135,9 mi em 04/05)
   e o PL só da SUB (R$ 44,7 mi). A diferença é o PL das outras classes, que em
   maio **não aparece em lugar nenhum do arquivo** e, a partir de agosto, aparece
   em parte como provisão código 25 (D) — R$ 74,1 mi em 27/08 — e ainda faltam
   R$ 40,2 mi. Resultado: as 20 carteiras da SUB estão gravadas como não
   conciliadas. A conferência do PL de uma classe precisa do PL das classes irmãs
   no mesmo dia (é o que a memória faz com `outras_classes`, §22).

2. **A classe MZ "detém" a SUB como se fosse um título.** As 87 linhas da MZ têm
   o ISIN da SUB e somam o PL da MZ. Somar a carteira da MZ com a da SUB no
   consolidado conta **R$ 90,9 mi duas vezes** (uma como "crédito" da MZ, outra
   dentro da HIGH DES IMO da SUB). O sistema anterior soma: §18 conta esses
   R$ 90,9 mi como crédito privado que "sumia". **Precisa da sua decisão** (ver
   divergências); na plataforma nova, a linha cujo ISIN é uma classe do mesmo
   fundo é participação intra-fundo e não entra em exposição.

3. **O mesmo identificador cobre linhas diferentes.** As 87 linhas da MZ têm o
   mesmo código e o mesmo ISIN; os lotes do BOVA11 chegam a 13 num dia; o CRI
   22G0893940 do HGI ATIV vem em dois lotes de mesmo ISIN; 85 pares de linhas
   são idênticas em tudo que o sistema grava. O arquivo **não tem id de linha**.
   Quem deduplicar por chave perde posição; quem somar sem olhar o bloco mistura
   aluguel com posição própria.

4. **Tag desconhecida some em silêncio.** O parser só lê os blocos que conhece;
   `swap`, `termo` e `futuro` estão declarados nos tipos **mas não têm leitor**.
   Nenhum dos 501 arquivos gravou linha desses blocos — o que pode significar que
   não vieram, ou que vieram e foram ignorados. O HGI CI FII é o candidato: os
   R$ 12,5 mi dos imóveis não estão nas linhas nem no a receber (o §20 diz que
   estão no a receber; os números dizem que não). **Pedido: o XML do HGI CI FII
   de 01/06/2026, para olhar a tag.**

5. **Qualquer raiz `arquivoposicao…` passa como 4.01.** Não há verificação de
   versão. Campo numérico ausente vira 0 na soma; data fora de `aaaammdd` passa
   como texto; só a primeira vírgula decimal é trocada. Leiaute novo entraria com
   números errados, sem erro.

6. **ISIN de preenchimento no header.** O BRAVE ficou 26 dias como classe
   `BR0000000000` e depois virou `BR0SKGCTF003`: o histórico da mesma classe está
   partido em duas, com a mesma quantidade de cotas na emenda.

7. **As cotas em trânsito são lidas e jogadas fora.** A conferência usa e o
   banco não guarda `vlcotasemitir` e `vlcotasresgatar`. Recalcular a
   conferência depois dá 55 falhas no Xeque-Mate onde o sistema marcou 19.

8. **Ativos ≠ soma das linhas em 19 dias do Xeque-Mate** (R$ 9 mil a R$ 25 mil,
   de 08 a 11/2025). Os dias têm opção lançada e aluguel; a causa não foi
   apurada. A ingestão nova deve marcá-los igual, não "consertá-los".

9. **Reimportar apaga a conferência humana.** O upsert zera `validated` porque os
   números mudaram, e não sabe se é o mesmo arquivo: só guarda o nome, que muitas
   vezes foi renomeado. 382 das 918 importações substituíram um dia existente; no
   BRAVE, 78 das 82 carteiras foram substituídas ao menos uma vez.

10. **Erros que não são contrato.** CNPJ ou data ausentes no header levantam
    `Error` comum, não `AppError`; falha da detecção de movimentações é engolida
    em silêncio (`catch {}`).

11. **"Ajuste de liquidação" não é do XML.** O caixa de −R$ 267 mil (DAMA
    −R$ 242 mil, HGI CI FII −R$ 47,5 mil) era a **memória de cálculo** gravando o
    bloco "AJUSTES" como caixa (§20). No XML, ajuste e liquidação a fazer chegam
    como `<provisao>` e o parser já os trata como a receber ou a pagar. Não há
    hoje nenhuma linha "ajuste" gravada como caixa.

12. **O nome do fundo no arquivo não é o nome do fundo.** Trunca ("DAMA FUNDO DE
    INVESTIMENTO IMOBILIARIO RESPONSABIL"), fica para trás na mudança de nome
    ("FIDC HIGH SUB" é o Real Estate Related FIDC) e duas classes chegam com nomes
    diferentes. O tipo 431 (DAMA) nem tem rótulo.

---

## 7. O que NÃO trazer

| No sistema anterior                                                                            | Por que existe                                                     | Na plataforma nova                                                                                                                     |
| ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| O XML **vira a carteira** do dia (upsert que substitui posições, PL e cota)                    | Não havia livro da gestora; o arquivo era a única verdade          | O XML é o ABOR, guardado como chegou e **reconciliado** contra o livro                                                                 |
| Substituição pelo par fundo × classe × data, sem hash                                          | Não se guardava o arquivo                                          | Bruto imutável com hash; reenvio do mesmo hash é no-op, hash novo para o mesmo dia é **versão**, com as duas guardadas                 |
| `detectAssetTrades` depois de cada importação (operação deduzida da diferença entre dois XMLs) | Não havia boleta                                                   | A operação vem da esteira; a diferença entre dois XMLs é **quebra de reconciliação**                                                   |
| `emendarMemoriaComXml` e `emendarMemoriaComXmlExistente`                                       | Memória e XML gravavam na mesma tabela e precisavam ser costurados | Memória é outra fonte, com outro parser; a costura é casamento com o cadastro, uma vez                                                 |
| `classKey = header.isin ?? ""` e `primaryClassKey`                                             | Classe era o que viesse no header                                  | A classe vem do cadastro (pacote cadastro mestre); o ISIN do header é só um identificador a casar, e o de preenchimento abre pendência |
| `sincronizarCadastro` no fim da importação                                                     | O cadastro nasceu depois das carteiras                             | O casamento com o cadastro é uma etapa do pipeline, antes de publicar; o que não casa é pendência                                      |
| `assetIdKey` como identidade da linha                                                          | Não havia cadastro                                                 | Identidade é o instrumento do cadastro; a chave fica só para casar o legado                                                            |
| `position_overrides` mudando a carteira importada                                              | Taxa e PU do arquivo eram ruins e não havia onde corrigir          | Taxa é dado do instrumento; PU é dado de mercado com fonte; o ABOR fica como veio                                                      |
| `origin` trocado de `memoria` para `xml` no mesmo registro                                     | Uma tabela para três fontes                                        | Cada fonte é uma série; a escolha de qual vale é regra de precedência, não sobrescrita                                                 |
| Rótulo de provisão por código fixo (`999` → "a liquidar")                                      | Ninguém mapeou os códigos                                          | Tabela de códigos por administrador e versão, versionada                                                                               |

---

## Respostas às perguntas específicas

### Leiaute e variações

- **Versão:** só `arquivoposicao_4_01`. Não há verificação: qualquer raiz que
  comece por `arquivoposicao` é lida como 4.01.
- **Administradores:** Vórtx (143 arquivos, 5 fundos, gerado pelo Sinqia,
  versões 10.2.6 a 10.6.3) e BTG Pactual (358 arquivos, 2 fundos, sem
  comentário de gerador).
- **O que muda entre eles** (no que dá para ver sem o bruto):
  - o BTG **não manda `<despesas>`** em 281 dos 358 arquivos; a Vórtx manda em todos;
  - os códigos de provisão são diferentes: o BTG usa 21 (C e D), 28, 31 e 999 no
    Xeque-Mate; a Vórtx usa 8, 25, 34 e 999;
  - o BTG troca o nome do administrador entre dois textos com o mesmo CNPJ;
  - ambos mandam um arquivo por classe e declaram ISO-8859-1.
- **Tags lidas por bloco** (o que não está aqui é ignorado):

| Bloco                                          | Tags                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `header`                                       | `isin`, `cnpj`, `nome`, `dtposicao`, `nomeadm`, `cnpjadm`, `nomegestor`, `cnpjgestor`, `nomecustodiante`, `cnpjcustodiante`, `valorcota`, `quantidade`, `patliq`, `valorativos`, `valorreceber`, `valorpagar`, `vlcotasemitir`, `vlcotasresgatar`, `codanbid`, `tipofundo`                                                                                                                                                                            |
| `titpublico`                                   | `isin`, `codativo`, `dtemissao`, `dtoperacao`, `dtvencimento`, `qtdisponivel`, `qtgarantia`, `pucompra`, `puvencimento`, `puposicao`, `puemissao`, `principal`, `tributos`, `valorfindisp`, `valorfinemgar`, `coupom`, `indexador`, `percindex`, `caracteristica`, `percprovcred`, `classeoperacao`, `idinternoativo`, `nivelrsc`, e o `compromisso` aninhado (`dtretorno`, `puretorno`, `indexadorcomp`, `perindexcomp`, `txoperacao`, `classecomp`) |
| `titprivado`                                   | As mesmas de `titpublico` + `cnpjemissor`                                                                                                                                                                                                                                                                                                                                                                                                             |
| `acoes`                                        | `isin`, `codativo`, `qtdisponivel`, `lote`, `qtgarantia`, `valorfindisp`, `valorfinemgar`, `tributos`, `puposicao`, `percprovcred`, `tpconta`, `classeoperacao`, `dtvencalug`, `txalug`, `cnpjinter`                                                                                                                                                                                                                                                  |
| `opcoesacoes`                                  | `isin`, `codativo`, `ativobase`, `qtdisponivel`, `valorfinanceiro`, `precoexercicio`, `dtvencimento`, `classeoperacao`, `tributos`, `puposicao`, `premio`, `percprovcred`, `tpconta`, `hedge`, `tphedge`                                                                                                                                                                                                                                              |
| `cotas`                                        | `isin`, `cnpjfundo`, `qtdisponivel`, `qtgarantia`, `puposicao`, `tributos`                                                                                                                                                                                                                                                                                                                                                                            |
| `caixa`                                        | `isininstituicao`, `tpconta`, `saldo`, `nivelrsc`                                                                                                                                                                                                                                                                                                                                                                                                     |
| `imoveis`                                      | `logradouro`, `numero`, `complemento`, `cidade`, `estado`, `cep`, `nomecomercial`, `percpart`, `valorcontabil`, `valoravaliacao`, `aluguelcontratado`, `aluguelatrasado`, `tipoimovel`, `tipouso`, `matricula`                                                                                                                                                                                                                                        |
| `despesas`                                     | `txadm`, `tributos`, `perctaxaadm`, `txperf`, `vltxperf`, `perctxperf`, `percindex`, `outtax`, `indexador`                                                                                                                                                                                                                                                                                                                                            |
| `provisao`                                     | `codprov`, `credeb`, `dt`, `valor`                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `outrasdespesas`, `corretagem`                 | Lidos e **não gravados**                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `swap`, `termo`, `futuro` e qualquer outra tag | **Ignorados**, sem aviso. Não foi decisão: os blocos nunca apareceram nos arquivos testados quando o parser foi escrito.                                                                                                                                                                                                                                                                                                                              |

- **Classe num fundo de várias classes:** um arquivo por classe, e a classe é o
  `<isin>` do header. O FII HIGH chega em `_5520` (SUB, BR0E33CTF018) e `_5525`
  (MZ, BR0E33CTF067), o número no fim sendo o código interno da Vórtx.
- **BRAVE `BR0000000000`:** sim, o header vinha com o ISIN de preenchimento e o
  nome "FIDC HIGH" de 29/05 a 08/07/2026 (26 arquivos). Em 09/07 o mesmo header
  passa a trazer `BR0SKGCTF003`, com a mesma quantidade de cotas (4.466,39443) e
  a cota contínua (1.023,07 para 1.023,47). É a mesma classe; o administrador
  cadastrou o ISIN depois. O sistema anterior guarda as duas como classes
  diferentes.

### Valores e campos

- **Valor e PU por bloco:** regras 4 e 5. Em cota, o valor é calculado
  (`qtdisponivel` × `puposicao` − `tributos`) porque o bloco não traz valor
  financeiro.
- **PDD:** `percprovcred`, em percentual, por linha.
- **Taxa e indexador:** o XML tem `indexador` (DI1, IAP = IPCA, IGM = IGP-M nos
  arquivos atuais), `percindex` (percentual do indexador) e `coupom`. O
  `indexador` e o `percindex` vieram em todas as 1.656 linhas de crédito; o
  `coupom`, em 1.655, mas 147 não são taxa. **Não há no XML fonte confiável da
  taxa contratada**: a fonte certa é o cadastro do instrumento (escritura, termo
  de securitização), com o `coupom` do arquivo como conferência.
- **Ajuste de liquidação:** ver a armadilha 11. No XML, é provisão.
- **Provisões, despesas, a pagar e a receber:** o header traz os totais
  (`valorreceber`, `valorpagar`) e cada `<provisao>` traz uma parcela com
  sentido C (a receber) ou D (a pagar). Os totais fecham o PL (regra 8); as
  provisões são conferência de aviso, porque os códigos variam por
  administrador. `<despesas>` é o resumo da taxa de administração e de
  performance, **não** entra no PL. Códigos vistos: Vórtx 2, 8, 12, 13, 14, 15,
  25, 34, 35, 36, 47, 999; BTG 2, 12, 13, 14, 16, 21, 27, 28, 31, 34, 35, 999. O
  significado de cada código não foi mapeado no sistema anterior; está tudo em
  `exportacao/xml-provisoes.csv`.

### Validações

- **PL × ativos − passivos:** sim, com tolerância de R$ 1 ou 0,05%, contando as
  cotas em trânsito. Não fechar reprova a conciliação, mas o dia entra.
- **Cota × quantidade:** sim, a mesma tolerância e o mesmo efeito. Fecha em
  todos os 501.
- **Duas linhas do mesmo papel:** o parser mantém as duas. O CRI 22G0893940 do
  HGI ATIV aparece em dois lotes de mesmo ISIN (BRIMWLCRICW3) nos 19 dias. Quem
  soma é o consolidado (`consolidarAtivos`) e a detecção de movimentações.
- **Linhas idênticas:** mantidas. Os 85 pares do Xeque-Mate são aluguéis com
  vencimentos diferentes (`dtvencalug` está no `raw`).
- **Leiaute desconhecido ou campo faltando:** só recusa sem raiz
  `arquivoposicao…`, sem `<fundo>`, sem `<header>`, sem CNPJ ou sem
  `dtposicao`. O resto entra como dado (campo ausente vira nulo e zero na soma).
- **Arquivo repetido:** substitui o dia inteiro (posições, provisões, header),
  apaga a validação manual e, se o dia era memória ou manual, as movimentações
  detectadas. Não há como saber se é o mesmo arquivo.

### Arquivos e histórico

- **Quantos:** 501 carteiras XML de 7 fundos e 9 classes, de 23/06/2025 a
  28/09/2026 (tabela da seção 5). 918 importações no log desde 07/07/2026.
- **Onde estão os brutos:** ver a seção 4.
- **Frequência e horário** (pela data de geração no nome do arquivo, onde ele não
  foi renomeado):
  - **BTG, Xeque-Mate:** gera até D+1 em 284 dos 292 arquivos datados, a
    maioria de madrugada (entre 23h e 5h); no máximo D+4.
  - **Vórtx, FII HIGH:** mediana de D+3 e máximo de 64 dias; 5 de 21 em D+1.
  - **Vórtx, HGI CI FII:** os 16 datados foram gerados de 5 a 24 dias depois, em
    lote, a pedido.
  - Os arquivos do BRAVE, DAMA, HGAG11 e FIDC HIGH foram renomeados e não
    dizem.
- **Quando atrasa:** o sistema não percebe chegada, só ausência. O
  **fechamento do dia** (`fetchFechamento`) lista as classes já vistas que não
  têm carteira na data e mostra "ausente"; não há alerta nem dono.
- **Arquivos conhecidos como quebrados:** os 19 dias do Xeque-Mate
  (armadilha 8), as 20 carteiras da SUB (armadilha 1) e as 19 do HGI CI FII
  (armadilha 4). Arquivo corrigido depois pelo administrador: não há registro,
  porque a substituição apaga o anterior.

### Exportação

`scripts/exportar-xml-plataforma.ts`, só leitura:

```bash
npx tsx --env-file=.env scripts/exportar-xml-plataforma.ts <pasta>
```

Gera o resumo por fundo, classe e data (PL, cota, quantidade, ativos, a receber,
a pagar, linhas e soma por bloco, provisões C e D, as três conferências e o que
o sistema anterior marcou), o resumo por classe e as provisões. A exportação de
04/11/2026 está em `exportacao/`.

---

## Divergências e decisões pendentes

1. **R$ 90,9 mi da MZ do FII HIGH contados duas vezes no consolidado** (armadilha
   2). O §18 do sistema anterior trata como correto. Decidir se a linha da MZ é
   exposição de crédito ou participação na própria SUB. Os números indicam a
   segunda.
2. **Os R$ 12,5 mi de imóveis do HGI CI FII** não estão no a receber, ao
   contrário do que diz o §20. Precisa do XML bruto de um dia de junho/2026.
3. **BRAVE em duas classes.** A carga nova deve tratar `BR0000000000` de
   29/05 a 08/07 como a classe `BR0SKGCTF003`. Confirmar.
4. **Brutos.** Sem os arquivos originais, a ingestão nova só pode ser conferida
   contra o resumo gravado, não relida. Juntar os XMLs com o backoffice.

---

## Decisões do usuário (04/11/2026)

1. **Linha cujo ISIN é uma classe do mesmo fundo é participação intra-fundo.** As 87
   linhas da MZ do FII HIGH (ISIN BR0E33CTF018, R$ 90,9 mi em 04/05/2026) ficam no ABOR
   como vieram, marcadas como participação na classe irmã, e não entram em exposição de
   crédito nem no consolidado. Diverge do §18 do sistema anterior, que as conta como
   crédito privado (divergência 1).
2. **O BRAVE de `BR0000000000` é a classe `BR0SKGCTF003`.** Os 26 dias de 29/05 a
   08/07/2026 pertencem à mesma classe. Regra geral: header com ISIN de preenchimento não
   escolhe classe sozinho; abre pendência para o backoffice, e este caso já fica decidido
   (divergência 3).
3. **Divergências 2 e 4 continuam abertas:** dependem dos XMLs brutos, que o backoffice
   vai juntar.

---

## Divergências da construção (04/11/2026)

O leitor novo está em `backend/src/modules/investment/ingestion/utils/anbima/`, versão
`1.0.0`. O que ficou diferente do sistema anterior, e por quê:

1. **Só a raiz `arquivoposicao_4_01` é lida.** Outra raiz, XML malformado (tag fechada fora
   de ordem) ou arquivo sem `<fundo>` são recusados com um achado. O arquivo bruto fica
   guardado e vira pendência (Armadilha 5).
2. **O leiaute é declarado campo a campo.** O que fica fora dele vira achado:
   - bloco desconhecido é **erro** e impede publicar o `<fundo>`;
   - `swap`, `termo` e `futuro` também são erro, como "bloco sem leitor";
   - campo desconhecido ou repetido é **aviso**.

   Os campos `cnpb` e `nivelrsc` do header são conhecidos e não usados. A lista de campos
   reais dos dois administradores só se fecha com os brutos (Armadilha 4).

3. **Valor inválido é erro, não zero nem texto solto.** Vale para número fora de
   `-123.45`/`-123,45`, data fora de `aaaammdd`, `classeoperacao` fora de C/V/T (o antigo
   tratava como comprada) e `credeb` fora de C/D.
4. **Header obrigatório:** `cnpj`, `dtposicao`, `valorcota`, `quantidade`, `patliq` e
   `valorativos`. O antigo exigia só CNPJ e data e somava zero no resto.
5. **Guardado, que o antigo jogava fora:**
   - as cotas a emitir e a resgatar;
   - outras despesas;
   - corretagem;
   - o texto original de cada campo, para conferência.
6. **Classe do header pelo cadastro** (`resolveHeaderClass`). Um ISIN real sem classe
   cadastrada vira pendência, não classe nova. O ISIN de preenchimento só casa por decisão
   registrada (`HEADER_CLASS_DECISIONS`, hoje só o BRAVE).
7. **Participação intra-fundo** (`lineExposure`) é marcada na linha. A linha não sai do
   ABOR.
8. **A conferência PL × ativos de uma classe ainda não considera as classes irmãs**
   (Armadilha 1). Ela reproduz as 20 falhas da SUB, como o gabarito pede. Somar o PL das
   irmãs não fecha em agosto (a provisão 25 já traz parte dele), e a regra só pode ser
   escrita com os XMLs brutos da SUB e da MZ do mesmo dia.
9. **Ação não tem vencimento na linha normalizada.** O `dtvencalug` do aluguel continua
   guardado no texto original, como no antigo.
10. **Gabarito automatizado:** as conferências portadas, aplicadas aos números gravados nos
    501 arquivos, dão o mesmo resultado que a exportação, arquivo a arquivo (teste
    `anbimaChecks.test.ts`). A releitura dos 501 arquivos espera os brutos.
11. **Conjunto-ouro:** o total consolidado de 09/2026 deixa de ser R$ 467,8 mi e passa a
    cerca de R$ 376,9 mi, por causa da decisão 1.

## Divergências do pipeline (04/11/2026)

O pipeline está em `backend/src/modules/investment/ingestion/services/ingestionService.ts`.
O que ficou diferente da action `importPositionXml` do sistema anterior, ou do ADR 0007:

1. **Bruto pelo hash.** O arquivo é guardado como chegou, com chave igual ao SHA-256 dos
   bytes. O mesmo conteúdo, mesmo renomeado, não é lido de novo. Um conteúdo novo para o
   mesmo dia e a mesma classe fecha o conhecimento da versão anterior; as duas ficam
   guardadas e a validação humana da anterior não se perde (Armadilha 9).
2. **Nenhuma operação é deduzida.** Não há `detectAssetTrades`, emenda com a memória nem
   sincronização do cadastro (seção 7).
3. **O cadastro é lido pelas tabelas, sem importar o módulo.** As regras de identidade
   (`identifiers`, `derive`, `matching`) foram promovidas para `shared/domain/identity`, e
   o cadastro e a ingestão usam as mesmas. A ingestão não grava na tabela de
   correspondência: identificador novo de um instrumento já casado é assunto do cadastro.
4. **Todo achado vira pendência; a severidade só diz se bloqueia.**
   - Bloqueiam a publicação: achado de erro, fundo sem cadastro e classe sem casamento. A
     carteira fica `pendente`.
   - Não bloqueiam: linha sem par ou em conflito e campo fora do leiaute. A carteira é
     publicada, e a linha fica sem instrumento.
   - A conversão para a fila (`task/data-pendencies/utils/fromIngestion.ts`) junta o mesmo
     problema visto em vários arquivos numa pendência só.
   - Gravar na fila espera o pacote das filas.
5. **Ainda síncrono.** O pipeline roda dentro da chamada. A fila assíncrona do ADR 0007
   entra com a infraestrutura de filas.
6. **O cadastro consultado é o de agora,** não o da data da posição. Isso basta enquanto
   nenhuma classe mudar de ISIN no meio do período carregado. O BRAVE está coberto pela
   decisão.
7. **Exemplo, não arquivo real.** O pipeline foi rodado no banco local com XMLs
   sintéticos (marcados no nome do fundo). A conferência contra os 501 arquivos espera os
   brutos.

## Tela e API (04/11/2026)

- **API:** `/investment/ingestion` (Swagger).
  - Leitura: arquivos, detalhe do arquivo com as execuções e as carteiras, e detalhe da
    carteira com linhas e provisões.
  - Escrita: prévia sem gravar, envio e reprocessamento.
- **Tela:** Operação › Backoffice › Ingestão (`/operacao/backoffice/ingestao`).
  - A lista de arquivos tem filtros por carteira pendente, achado, não concilia e recusado.
  - O painel do arquivo mostra o bruto, as carteiras com as conferências e os achados, e as
    execuções.
  - As linhas da carteira mostram o casamento com o cadastro e a participação intra-fundo.
  - O fluxo "Enviar arquivo" tem três passos: arquivo, prévia e resultado. A prévia não
    grava nada.
- **Pendente:**
  - **Permissão.** As rotas de escrita pedem só autenticação. O `authorize` atual exige
    todas as permissões listadas e não expressa "Backoffice ou Administrador". Restringir o
    envio ao backoffice entra com o modelo de permissões por área.
  - **Pendências na fila.** Gravar os achados como pendências na fila espera o pacote das
    filas.

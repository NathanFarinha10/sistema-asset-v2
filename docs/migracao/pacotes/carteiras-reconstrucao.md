# Pacote de migração: carteiras e memória de cálculo como reconstrução

Tudo o que o sistema anterior gravou em carteira, de todas as origens, exportado
como o arquivo bruto da fonte "sistema anterior". Inclui as correções manuais,
os eventos de cota e o que a memória de cálculo é e faz.

- **Origem:** Sistema Asset em 04/11/2026, branch `main` sobre o commit `71a611b`.
  A exportação saiu do banco de produção às 18h31 UTC de 04/11/2026, com script só
  de leitura. Nada foi gravado.
- **Dois zips:**
  - `pacote-carteiras-reconstrucao.zip`: este documento, o código e os arquivos
    pequenos da exportação (resumo, manifesto, correções, eventos, auditoria);
  - `pacote-carteiras-reconstrucao-dados.zip` (2,9 MB, 67 MB descompactado): as
    carteiras completas. **É este o "arquivo bruto"**; guarde-o com o sha256 do
    manifesto.

Arquivos (pasta `carteiras-reconstrucao/`):

| Arquivo                                                    | O que é                                                                                                                                                           |
| ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `exportacao/carteiras/<cnpj>.jsonl` (zip de dados)         | Uma carteira por linha, de todas as origens, com header, todas as linhas (com `raw`) e todas as provisões. Um arquivo por fundo: 10 arquivos, de 1,5 MB a 16,3 MB |
| `exportacao/correcoes.jsonl`, `correcoes-historico.jsonl`  | `position_overrides` (4) e o histórico (5), separados das carteiras                                                                                               |
| `exportacao/eventos-cota.jsonl`                            | Os 87 eventos de cota: 8 amortizações registradas na importação da memória e 79 rendimentos colados à mão                                                         |
| `exportacao/auditoria.jsonl`                               | O log de importação de XML, de memória e de emenda: é a única prova de quando cada coisa entrou                                                                   |
| `exportacao/resumo.json`                                   | Os números de aceitação: por fundo, por classe e por classe × origem                                                                                              |
| `exportacao/manifesto.json`                                | Tamanho, linhas e sha256 de cada arquivo da exportação                                                                                                            |
| `codigo/memoria-calculo-*.ts.txt`, `eventos-cota-*.ts.txt` | O leitor da memória e os eventos de cota, completos                                                                                                               |
| `codigo/memoria-*.test.ts.txt`, `eventos-*.test.ts.txt`    | 104 testes: leitura (47), classes (11), emenda (18), planilha grande (9), eventos (15 + 4)                                                                        |
| `codigo/exportar-carteiras-plataforma.ts.txt`              | O script que gerou a exportação                                                                                                                                   |

---

## O formato da exportação (`sistema-asset.carteiras`, versão 1)

Cada `.jsonl` começa com uma linha de cabeçalho:

```json
{
  "tipo": "cabecalho",
  "formato": "sistema-asset.carteiras",
  "versao": 1,
  "gerado_em": "2026-11-04T18:31:...Z",
  "fundo_cnpj": "41778415000178",
  "decimais": "texto"
}
```

**Decimais são texto**, exatamente como estão no banco (`"38457567.51"`,
`"653.47337069"`), para não passar por ponto flutuante. Datas de posição em
`AAAA-MM-DD`; instantes em ISO 8601 UTC.

Uma linha `carteira`:

| Campo                                          | Conteúdo                                                                                                                                                                                                    |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id_sistema_anterior`                          | O id em `portfolio_snapshots`                                                                                                                                                                               |
| `fundo_cnpj`, `classe_chave`                   | A chave de classe **como o sistema anterior a usou**: o ISIN do header, `""` (HIGH Multi, sem classe) ou `MEMORIA-…` (provisória)                                                                           |
| `classe_chave_provisoria`                      | `true` para `MEMORIA-…`                                                                                                                                                                                     |
| `isin_header`, `data`                          | O ISIN gravado no header e a data de posição                                                                                                                                                                |
| `origem`                                       | `xml`, `memoria` ou `manual`                                                                                                                                                                                |
| `arquivo_fonte`, `gerador`                     | Nome do arquivo (XML ou planilha) e o comentário de geração; na memória, `"Sistema Asset · memória de cálculo"`                                                                                             |
| `importada_em`, `alterada_em`, `importada_por` | Quando entrou, quando mudou por último, quem (id e nome)                                                                                                                                                    |
| `substituida_inferido`                         | `alterada_em` mais de 5 minutos depois de `importada_em`. É **inferência**: o sistema não guarda versão                                                                                                     |
| `na_borda_entre_origens`                       | A carteira vizinha da mesma classe é de outra origem. É onde a emenda memória × XML atua                                                                                                                    |
| `conciliada`                                   | No XML, as três conferências de erro; na memória, só a soma dos ativos contra o PL bruto (regra 7)                                                                                                          |
| `validada`                                     | `{por, em}` quando o analista validou; senão `null`                                                                                                                                                         |
| `manual`                                       | `{carteira_base_id, nota}` na carteira manual                                                                                                                                                               |
| `header`                                       | Nome no arquivo, tipo do fundo, administrador, gestor e custodiante (nome e CNPJ), cota, quantidade de cotas, PL, ativos, a receber, a pagar, `despesas` (bloco do XML)                                     |
| `linhas[]`                                     | `ordem`, `bloco` (classe ANBIMA), `segmento`, `codigo`, `isin`, `descricao`, `emissor`, `indexador`, `vencimento`, `quantidade`, `pu`, `valor`, `operacao`, `nocional`, `pdd_pct`, `nivel_risco`, **`raw`** |
| `provisoes[]`                                  | `ordem`, `codigo`, `credeb`, `data`, `valor` (só no XML)                                                                                                                                                    |

O `raw` muda de forma conforme a origem:

- **No XML**, é o bloco lido (só os campos que o parser conhece; ver o pacote
  ingestao-xml-anbima).
- **Na memória**, é o rastro da linha: `{origem:"memoria", linha:"ativo"|"caixa",
nome_memoria, arquivo}`. O **`nome_memoria`** é a identidade real da linha na
  planilha (regra 11).

**Tamanho:** 11.923 carteiras, 116.448 linhas de ativo e 6.391 provisões, em 67 MB.
Já está partido por fundo; o maior arquivo é o do HGI CI FII (16,3 MB, 1.390
carteiras). Para relê-lo de novo, perto da virada:

```bash
npx tsx --env-file=.env scripts/exportar-carteiras-plataforma.ts <pasta>
```

O sha256 muda a cada execução, porque `gerado_em` está no cabeçalho.

---

## 1. Regras

| #   | Regra                                                                                                                                                                                                                              | Seção | Caso real                                                                                                             |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- | --------------------------------------------------------------------------------------------------------------------- |
| 1   | **Cada dia da memória vira uma carteira completa**: linhas de ativo, uma linha de caixa e o header (PL, cota, quantidade, ativos, a receber, a pagar). Não é só PL e cota.                                                         | §20   | 11.422 carteiras de memória com 99.524 linhas (91.990 de ativo, 7.534 de caixa)                                       |
| 2   | **XML e manual prevalecem.** A memória só grava dia sem carteira de outra origem; reimportar a memória substitui só o que ela gravou.                                                                                              | §20   | Os 20 XMLs de junho do HGAG11 ficaram no meio dos 1.073 dias da memória                                               |
| 3   | **O que separa ativos e PL vira a receber ou a pagar, por diferença.** O passivo do dia (despesas provisionadas e resgate cotizado) entra como a pagar, ou a receber quando positivo. Não há provisão linha a linha.               | §20   | 5.666 dias de memória com a receber e 5.728 com a pagar; nenhuma provisão gravada                                     |
| 4   | **Ajuste de liquidação não é posição** ("AJUSTES", `fora_da_carteira`): sai das linhas e cai no a pagar ou a receber.                                                                                                              | §20   | Gravado como caixa, o do DAMA (−R$ 242 mil) e o do HGI CI FII (−R$ 47,5 mil) deixavam o caixa do dia em −R$ 267 mil   |
| 5   | **Coluna se acha pelo nome, nunca pela posição.** Cada memória tem colunas a mais.                                                                                                                                                 | §20   | Por posição, o HIGH Multi somava quantidade de cotas no lugar do PL em metade do histórico                            |
| 6   | **Bloco começa em "CÓD", "CÓD - …" ou num "Data" que não segue um CÓD**; bloco com Data vazia usa a data da linha.                                                                                                                 | §20   | Sem isso, o HGAG11 fechava em 82 de 1.093 dias                                                                        |
| 7   | **A conferência que decide é a que cruza abas**: soma dos ativos da aba "Ativos" contra o PL bruto da aba "Cota" (tolerância R$ 0,05). Passivo e cota × quantidade são alertas (tolerância R$ 1). Dia que não fecha entra marcado. | §20   | 1 dia não conciliado em 11.422 (FII HIGH SUB)                                                                         |
| 8   | **A aba "Imoveis" é mais uma aba de ativos**, com o nome da unidade vindo do rótulo ("Data - Bella Vista 101").                                                                                                                    | §20   | No HGI CI FII, a garantia da CCI de R$ 17,6 mi virou 45 unidades em 27/06/2024; sem a aba, fechavam 883 de 1.390 dias |
| 9   | **Uma aba por classe** ("Senior I" a "V", "Mezanino I"): cada uma é a série da sua classe, **sem linhas**, com o PL em "a receber"; os ativos ficam só na classe da aba "Cota". Ela se confere por cota × quantidade.              | §22   | FII HIGH: 7 classes, 2.861 dias                                                                                       |
| 10  | **O PL das outras classes fecha o passivo da que carrega a carteira** (`outras_classes`).                                                                                                                                          | §22   | No centavo em 973 de 976 dias da SUB                                                                                  |
| 11  | **Sem ISIN, o nome do bloco é o código.** A chave do ativo é ISIN → código → fundo investido; sem ISIN, `code = nome_memoria`.                                                                                                     | §20   | Senior V e Mezanino I do FII HIGH cairiam na mesma chave pelo CNPJ do emissor                                         |
| 12  | **A classe da aba se reconhece pela cota e pelo PL** (`classeQueCasa`), nunca pela quantidade. Sem ISIN conhecido, a chave é provisória (`MEMORIA-…`).                                                                             | §22   | A Mezanino I é a BR0E33CTF067: R$ 90.896.527 em 04/05/2026 dos dois lados                                             |
| 13  | **Classe zerada termina no dia do resgate total**, com PL e quantidade zero.                                                                                                                                                       | §22   | Seniores I a IV terminam em 07/02/2025, quando viraram a Mezanino I                                                   |
| 14  | **Lacuna de mais de 30 dias não se atravessa em silêncio** (`lacunasNaSerie`). A importação mostra a lacuna e a variação de cota que ela esconderia, e deixa começar depois dela.                                                  | §20   | BTowers: cota negativa de 21/11/2014 a 05/06/2017 (fórmula quebrada). A importação começou em 05/06/2017              |
| 15  | **A planilha segue meses à frente com fórmula arrastada**: o leitor para em hoje e descarta linha sem PL ou sem cota.                                                                                                              | §20   | O bloco do imóvel do BTowers ia até 2038                                                                              |
| 16  | **Amortização e rendimento são eventos registrados, nunca deduzidos.** A memória sugere candidatos (cota cai mais de 2% com a quantidade parada); quem confirma é o analista.                                                      | §21   | B2C: −25,7% para +20,2% no período com as duas amortizações; HGAG11: −79,2% para −14,5%                               |
| 17  | **Grupamento e desdobramento não são retorno** (`ajustarCotaPorEventos`).                                                                                                                                                          | §20   | BTowers, 20:1 em 30/12/2020: um dia de +1.900% sem o ajuste                                                           |
| 18  | **Datas da planilha são número serial**, lidas sem `cellDates`.                                                                                                                                                                    | §20   | Para não depender do fuso do navegador                                                                                |

---

## 2. Funções puras e testes

As principais estão em `memoria-calculo-helpers` (o arquivo inteiro está em `codigo/`):

| Função                                                                            | O que faz                                                                                                                                                     |
| --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `lerCadastro`                                                                     | Lâmina, "Carteirav2", "Carteira" e "carteira_vortx": CNPJ, nome, ISIN da classe, tipo, prestadores                                                            |
| `lerMemoriaCalculo`                                                               | Aba "Cota" + "Ativos" (+ "Imoveis"): um `MemoriaDia` por data (PL líquido e bruto, cota, quantidade, caixa, despesas acumuladas, resgate, posições por bloco) |
| `lerAbasDeClasse`, `ehAbaDeClasse`                                                | As abas por classe do FII HIGH                                                                                                                                |
| `extensaoPreenchida`, `abaUsadaPeloLeitor`                                        | Os tetos de linha e de aba que fizeram o DAMA (43 MB) abrir em 7 s                                                                                            |
| `chaveProvisoria`, `classeQueCasa`, `classeProvisoriaQueCasa`, `mesmoDiaDeClasse` | A classe da aba pela cota e pelo PL                                                                                                                           |
| `codigoCetip`, `sugerirMapeamento`, `mapeamentoInicial`, `tipoDoMapeamento`       | O nome do bloco vira código CETIP, tipo, ISIN e fundo investido, por sugestão                                                                                 |
| `montarCarteira`                                                                  | `MemoriaDia` + mapeamento: as linhas e o a receber ou a pagar por diferença                                                                                   |
| `conferirDia`, `conferirDiaDeClasse`, `resumirConferencia`                        | As conferências (regra 7)                                                                                                                                     |
| `dividirEmLotes`                                                                  | Lotes contíguos para gravar                                                                                                                                   |
| `lacunasNaSerie`, `amortizacoesCandidatas`                                        | Lacunas e candidatos a evento                                                                                                                                 |
| `casarAtivosNaEmenda`, `datasNaBorda`, `diasLivres`                               | A emenda com o XML (ver "Não trazer")                                                                                                                         |

Os eventos de cota (`eventos-cota-helpers`) têm `lerListaDeEventos` e
`quantidadeNoEvento`. `ajustarCotaPorEventos` mora em `carteiras-helpers` (pacote
ingestao-xml-anbima).

**O que portar:** `lerMemoriaCalculo` e as regras 5, 6, 8, 9, 15 e 18 valem para
o leitor novo da planilha, com os testes de leitura (47) e de planilha grande (9).
`conferirDia` e `conferirDiaDeClasse` são a conferência. `montarCarteira` só em
parte: a diferença vira a receber ou a pagar, mas na plataforma nova ela deve ser
guardada **como diferença**, não como provisão.

---

## 3. Modelo de dados atual

| Model                                          | Tabela                                             | Registros                                                     |
| ---------------------------------------------- | -------------------------------------------------- | ------------------------------------------------------------- |
| `PortfolioSnapshot`                            | `portfolio_snapshots`                              | 11.923: 11.422 de memória, 501 de XML, **0 manuais**          |
| `PortfolioPosition`                            | `portfolio_positions`                              | 116.448: 99.524 de memória, 16.924 de XML                     |
| `PortfolioProvision`                           | `portfolio_provisions`                             | 6.391, todas de XML                                           |
| `PositionOverride` / `PositionOverrideHistory` | `position_overrides` / `position_override_history` | 4 / 5                                                         |
| `FundQuotaEvent`                               | `fund_quota_events`                                | 87: 8 amortizações (origem memória) e 79 rendimentos (manual) |
| `AuditLog`                                     | `audit_logs`                                       | O que é de carteira está em `auditoria.jsonl`                 |

**O que não foi gravado da memória**, e por isso não está na exportação:

- PL bruto, despesas acumuladas, resgate do dia e PL das outras classes (só
  entram na conferência);
- os alertas de passivo e de cota (só o booleano `conciliada`);
- os blocos de ajuste de liquidação, que ficam fora das linhas.

Só relendo a planilha.

**Dado manual que precisa vir:**

| O quê                                             | Registros                                    | Como deve entrar                                                                                                                                                |
| ------------------------------------------------- | -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Correções de taxa, PU e custo (`correcoes.jsonl`) | 4, em 2 fundos                               | Dado de instrumento (taxa) ou de preço (PU), com autor; o custo de aquisição é do livro                                                                         |
| Histórico das correções                           | 5 alterações, todas de PU                    | Trilha das correções                                                                                                                                            |
| Eventos de cota (`eventos-cota.jsonl`)            | 87                                           | Evento corporativo da classe, com autor. Os 79 rendimentos foram colados à mão a partir das abas "Dados"/"Dados RGv1" das memórias                              |
| Mapeamento nome da memória → ativo                | 291 nomes distintos (fundo × `nome_memoria`) | Vem dentro das linhas: `raw.nome_memoria` com o `isin`, o `codigo` e o `emissor` que alguém escolheu. É a correspondência de fonte "memória" do cadastro mestre |
| Validação manual                                  | 2 carteiras (XML)                            | Junto da carteira                                                                                                                                               |

---

## 4. Fontes: as planilhas existem

As memórias originais estão nos dois OneDrives do backoffice e **continuam sendo
editadas**: as oito usadas foram salvas entre 30/10 e 04/11/2026. Elas são o
bruto certo para o leitor novo, mas **não são o arquivo que o sistema anterior
leu**: a importação foi em 25 a 29/09/2026, e as planilhas mudaram desde então.
A exportação é a única cópia do que foi lido.

| Fundo                                 | Planilha usada                        | Pasta                                                 | Tamanho hoje |
| ------------------------------------- | ------------------------------------- | ----------------------------------------------------- | ------------ |
| HIGH Multi (22.922.145)               | Memória de Cálculo HGI FICFIM.xlsb    | HIGH ASSET › HIGH Multi CP FIC FIM › 02. Operações    | 4,0 MB       |
| FII BTowers (20.132.453)              | Memória de Cálculo HGI Btowers.xlsm   | HGI CAPITAL › FII BTowers › 01. Operações             | 8,8 MB       |
| B2C Warehouse (43.961.015)            | Memória de Cálculo B2C WAREHOUSE.xlsb | HGI CAPITAL › B2C WAREHOUSE › 01. Operações           | 15,5 MB      |
| HGAG11 (40.343.867)                   | Memória de Cálculo HIGH FIAGRO.xlsb   | HIGH ASSET › HGAG11 › 02. Operações                   | 6,5 MB       |
| HGI CI FII (38.456.508)               | Memória de Cálculo HGI CI FII.xlsm    | HGI CAPITAL › HGI CI FII › 01. Operações              | 17,7 MB      |
| FII HIGH (41.778.415)                 | Memória de Cálculo FII HIGH.xlsb      | HIGH ASSET › FII HIGH › 02. Operações                 | 1,4 MB       |
| Real Estate Related FIDC (57.620.020) | Memória de Cálculo FIDC HIGH.xlsm     | HIGH ASSET › FIDC Real Estate Related › 02. Operações | 3,3 MB       |
| DAMA FII (53.866.872)                 | Memória de Cálculo DAMA.xlsm          | HGI CAPITAL › DAMA FII › 01. Operações                | 41,4 MB      |

As raízes são:

- `HIGH PARTNERS LTDA\HIGH ASSET-Back Office de Fundos HAM - Back Office de Fundos HAM\`;
- `HIGH PARTNERS LTDA\HGI CAPITAL-4. Backoffice de Fundos HGI - Documentos\4. Backoffice de Fundos HGI\`.

**Há memórias que nunca foram lidas:**

- FIDC HIGH BRAVE, Xeque-Mate (v2), FIM Gold, FII CrowTech, PI, FPR, HDR, FIC
  FIDC HIGH Private (HP), FIDC TAG e FII Futuro;
- nos arquivados: Catalyst, TG Real, BTerra, Platinum, HIGH FIM, TC FIM.

**Cuidado com as cópias** ("- Backup", "- Teste CRM", "(falha ao salvar)",
"-DESKTOP-…", "222", "v3"): há 44 arquivos com "Memória de Cálculo" no nome, e
só 8 são os usados.

**Exemplo real** (FII BTowers, primeira carteira): 05/06/2017, classe
BRBTWRCTF004, origem memória, PL R$ 38.190.231,74, cota 4,55905389 (antes do
grupamento de 20:1 de 30/12/2020).

---

## 5. Números de aceitação

**Por fundo** (soma de controle = PL somado em todas as datas, todas as origens):

| Fundo                                       | Carteiras  | Soma de controle do PL (R$) |
| ------------------------------------------- | ---------- | --------------------------- |
| 20.132.453/0001-89 FII BTowers              | 2.337      | 170.544.759.661,62          |
| 22.922.145/0001-82 HIGH Multi               | 1.881      | 64.425.691.735,67           |
| 38.456.508/0001-71 HGI CI FII               | 1.390      | 59.642.786.111,61           |
| 40.343.867/0001-64 HGAG11                   | 1.093      | 9.843.100.776,17            |
| 41.778.415/0001-78 FII HIGH                 | 2.882      | 71.825.692.341,14           |
| 43.049.803/0001-43 Xeque-Mate               | 321        | 3.925.475.974,43            |
| 43.961.015/0001-29 B2C Warehouse            | 1.151      | 19.506.874.639,18           |
| 53.866.872/0001-01 DAMA FII                 | 318        | 13.913.522.163,02           |
| 57.620.020/0001-82 Real Estate Related FIDC | 468        | 7.297.208.245,50            |
| 66.940.344/0001-99 FIDC HIGH BRAVE          | 82         | 441.025.971,23              |
| **Total**                                   | **11.923** |                             |

**Por classe e origem** (primeiro e último dia, com PL e cota):

| Fundo · classe                          | Origem  | Dias  | Primeiro (PL; cota)                       | Último (PL; cota)                         |
| --------------------------------------- | ------- | ----- | ----------------------------------------- | ----------------------------------------- |
| BTowers · BRBTWRCTF004                  | memória | 2.337 | 05/06/2017 (38.190.231,74; 4,55905389)    | 24/09/2026 (102.969.509,81; 127,23756793) |
| HIGH Multi · `""`                       | memória | 1.881 | 01/04/2019 (1.376.423,20; 1,50864247)     | 23/09/2026 (76.934.927,18; 4,47655671)    |
| HGI CI FII · BRHGICCTF009               | memória | 1.371 | 18/12/2020 (6.714.600,00; 100)            | 03/07/2026 (50.172.516,98; 108,43259572)  |
|                                         | XML     | 19    | 01/06/2026 (51.215.547,04; 110,68678716)  | 26/06/2026 (51.081.282,92; 110,39661621)  |
| HGAG11 · BRHGAGCTF007                   | memória | 1.073 | 02/05/2022 (24.825.200,00; 100)           | 03/09/2026 (5.153.080,79; 20,75745867)    |
|                                         | XML     | 20    | 01/06/2026 (5.833.321,87; 23,49758258)    | 29/06/2026 (5.865.657,03; 23,62783393)    |
| FII HIGH · BR0E33CTF018 (SUB)           | memória | 956   | 04/11/2022 (430.000,00; 100)              | 23/09/2026 (36.947.116,37; 627,70083991)  |
|                                         | XML     | 20    | 04/05/2026 (44.736.727,11; 760,16923979)  | 27/08/2026 (38.457.567,51; 653,47337069)  |
| FII HIGH · BR0E33CTF067 (Mezanino I)    | memória | 407   | 07/02/2025 (43.570.608,26; 100)           | 23/09/2026 (40.670.843,55; 123,35818214)  |
|                                         | XML     | 1     | 04/05/2026 (90.896.526,23; 115,24444153)  | —                                         |
| FII HIGH · BR0E33CTF000 (Senior I)      | memória | 569   | 04/11/2022 (3.870.000,00; 100)            | 07/02/2025 (0; 53,57980774)               |
| FII HIGH · BR0E33CTF026 (Senior II)     | memória | 407   | 29/06/2023 (1.509.749,50; 97,09)          | 07/02/2025 (0; 120,27720872)              |
| FII HIGH · BR0E33CTF034 (Senior III)    | memória | 295   | 08/12/2023 (300.000,00; 100)              | 07/02/2025 (0; 100,9062058)               |
| FII HIGH · BR0E33CTF042 (Senior IV)     | memória | 174   | 05/06/2024 (100.000,00; 100)              | 07/02/2025 (0; 109,23079968)              |
| FII HIGH · MEMORIA-SENIOR-V             | memória | 53    | 10/07/2026 (64.736.716,73; 100)           | 23/09/2026 (77.186.011,54; 103,26024038)  |
| B2C · BR0AGFCTF001                      | memória | 1.151 | 23/02/2022 (2.700.000,00; 1)              | 24/09/2026 (16.832.622,21; 0,74279169)    |
| DAMA · BRDAMACTF007                     | memória | 281   | 24/06/2025 (46.377.669,77; 8,3759094)     | 24/09/2026 (38.050.621,75; 6,87202617)    |
|                                         | XML     | 37    | 04/05/2026 (42.786.324,50; 7,7273045)     | 25/08/2026 (37.975.526,52; 6,8584638)     |
| Real Estate Related FIDC · BR0P5JCTF002 | memória | 467   | 13/11/2024 (4.000.000,00; 1)              | 25/09/2026 (10.609.941,71; 1,05603696)    |
|                                         | XML     | 1     | 17/09/2026 (10.626.509,47; 1,0587459)     | —                                         |
| Xeque-Mate · BR0AB2CTF003               | XML     | 321   | 23/06/2025 (12.092.764,81; 1,22008935)    | 28/09/2026 (11.773.351,50; 1,23676141)    |
| BRAVE · BR0000000000                    | XML     | 26    | 29/05/2026 (4.466.394,43; 1.000)          | 08/07/2026 (4.569.444,25; 1.023,07226144) |
| BRAVE · BR0SKGCTF003                    | XML     | 56    | 09/07/2026 (4.571.211,28; 1.023,46788929) | 25/09/2026 (6.832.945,65; 1.172,32452901) |

Os números do pedido batem:

- HIGH Multi 1.881 dias;
- BTowers 2.337;
- FII HIGH 2.861 dias de memória em 7 classes (2.882 com os 21 XMLs);
- HGAG11 1.093 (1.073 de memória e 20 de XML);
- HGI CI FII 1.390 (1.371 e 19).

**Como identificar cada caso na exportação:**

| Caso                      | Como achar                                                                                 | Hoje                                                                                                                                 |
| ------------------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| Lacuna de mais de 30 dias | `resumo.json` › `por_classe[].lacunas_mais_de_30_dias` (série da classe, todas as origens) | **Nenhuma**. Por origem há lacunas (a memória do HGI CI FII pula junho/2026, onde está o XML); somadas as origens, nenhuma           |
| Cota negativa             | `por_classe_e_origem[].cota_nao_positiva`                                                  | **Nenhuma**. O trecho negativo do BTowers (11/2014 a 06/2017) não foi importado: a série começa em 05/06/2017. Só relendo a planilha |
| Dia que não fecha         | `conciliada: false`                                                                        | 59 carteiras: 1 de memória (FII HIGH SUB) e 58 de XML (pacote ingestao-xml-anbima)                                                   |
| Classe provisória         | `classe_chave_provisoria: true`                                                            | Só `MEMORIA-SENIOR-V` (53 dias, 10/07 a 23/09/2026)                                                                                  |
| Classe zerada             | Último dia com `pl: "0"`                                                                   | Seniores I a IV em 07/02/2025                                                                                                        |
| Fundo sem classe          | `classe_chave: ""`                                                                         | HIGH Multi, as 1.881 carteiras                                                                                                       |

---

## 6. Armadilhas

1. **A emenda reescreveu o histórico da memória no lugar.** Quando casa um ativo,
   `ligarAtivosNaEmenda` grava o ISIN, o código e o emissor do XML **em todas as
   linhas daquele nome em toda a memória da classe**. O identificador que a linha
   tinha antes se perdeu; só o `raw.nome_memoria` ficou. Aconteceu em (auditoria):
   - HGAG11: 3 ativos casados;
   - HGI CI FII: 7 + 1;
   - DAMA: 23 + 4.

   No FII HIGH e no FIDC HIGH, 0. **Na reconstrução, a identidade de uma linha de
   memória é (fundo, classe, `nome_memoria`)**; `isin`, `codigo` e `emissor` são o
   mapeamento que o sistema anterior chegou a fazer, a usar como sugestão para o
   cadastro.

2. **A emenda que move a classe nunca rodou com dado real.** A auditoria só tem
   "memória movida para…" no fundo de teste 99.999.999/0001-91 (apagado). O HIGH
   Multi continua na classe `""` porque nenhum XML dele chegou.
3. **A Senior V está numa chave que não é ISIN** (`MEMORIA-SENIOR-V`), à espera
   de um XML que a reconheça por PL e cota. Na carga, ela entra como classe a
   identificar, nunca com cara de ISIN.
4. **A receber e a pagar da memória são diferença, não dado.** Somá-los a
   provisões de XML numa mesma análise de passivo mistura duas coisas.
5. **O caixa da memória é uma linha só**, e pode ser negativo: −R$ 1,2 mi no FIDC
   HIGH, −R$ 1,1 mi no HGAG11, −R$ 298 mil no FII HIGH.
6. **A memória das classes do FII HIGH não tem linhas.** Somar o PL das sete
   classes dá o fundo; somar as linhas dá só a SUB, porque os ativos estão todos
   nela.
7. **As planilhas mudaram depois da leitura.** Reler hoje dá outro número em dia
   já gravado (correção retroativa, linha nova). As duas versões existem e são
   bitemporais por natureza: a exportação é a versão de setembro, a planilha de
   hoje é outra.
8. **`substituida_inferido` é inferência.** O sistema não versiona. No XML, 382
   importações substituíram um dia (auditoria); na memória, a reimportação apaga e
   recria (`importada_em` novo), então a memória nunca aparece como substituída.
9. **O HIGH Multi deteve o FIDC HIGH errado por meses**, ligado ao 66.940.344 em
   vez do 57.620.020 até a correção de 28/09/2026 (§20). As linhas exportadas já
   estão religadas; a auditoria guarda a correção.
10. **Nome do arquivo de memória sem caminho.** `arquivo_fonte` é só o nome
    ("Memória de Cálculo FII HIGH.xlsb"); duas planilhas de nome igual em pastas
    diferentes (há duas "Memória de Cálculo B2C WAREHOUSE.xlsb") não se distinguem por ele.

---

## 7. O que NÃO trazer

**Derivado: recalcular nos motores, não importar.**

| Dado                                   | Onde está                                                                                 | Por quê                                                                                                                                                            |
| -------------------------------------- | ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Movimentações detectadas               | `asset_trades`, 5.303 linhas, todas `detectado`, nenhuma com PU ou observação do operador | Dedução por foto. Na plataforma nova a operação vem da esteira; a diferença entre carteiras é quebra de reconciliação                                              |
| Consolidado, look-through, exposição   | Calculado na leitura (`consolidarAtivos`, `historicoDeAtivos`)                            | É motor                                                                                                                                                            |
| Rentabilidade, cota ajustada, drawdown | Calculado na leitura (`ajustarCotaPorEventos`)                                            | É motor; os **eventos** vêm (são dado), o ajuste não                                                                                                               |
| Cadastro mestre de ativos              | `assets` / `asset_identifiers`                                                            | Já foi pelo pacote cadastro-mestre                                                                                                                                 |
| Candidatos a amortização não marcados  | Não gravados                                                                              | Só os 8 registrados existem em `fund_quota_events`; 4 deles (FII HIGH) foram marcados pela regra do resgate sem baixa de cotas e não tiveram confirmação explícita |

**Lógica que existe por causa da arquitetura antiga:**

- **Emenda memória × XML** (`emendarMemoriaComXml`, `emendarMemoriaComXmlExistente`,
  `casarAtivosNaEmenda`, `descartarMovimentosDeEmenda`, `moverClasseDaMemoria`):
  - existia porque memória e XML gravavam na mesma tabela e o histórico precisava
    de uma chave só;
  - na plataforma nova, memória e XML são fontes distintas e o casamento é com o
    cadastro;
  - a exportação marca `na_borda_entre_origens` para ninguém refazê-la.
- **`origin` trocado no mesmo registro** (memória vira XML no upsert): na
  plataforma nova, a versão XML entra por cima e a reconstruída fica guardada.
- **Reimportar apagando o intervalo** (`dividirEmLotes` contíguos, `deleteMany`
  por intervalo): sem bitemporalidade, era a única forma de corrigir.
- **Herdar a identidade da última carteira XML** na memória (tipo do fundo,
  prestadores, ISIN): na plataforma nova, isso é o cadastro de fundo e classe.
- **`code = nome_memoria`** como chave do ativo: era remendo da chave por campo
  preenchido. Fica como identificador da fonte "memória" no cadastro.

**Vem como regra:** a leitura da planilha (regras 5, 6, 8, 9, 15, 18), a
conferência (7, 9, 10), a classe por cota e PL (12), a classe zerada (13), as
lacunas (14) e os eventos de cota (16, 17).

---

## Respostas às perguntas específicas

### A exportação

- **Script:** `scripts/exportar-carteiras-plataforma.ts`, só leitura, no formato
  acima. JSON Lines, uma carteira por linha, cabeçalho com formato e versão.
- **Tamanho:** 67 MB, ou 2,9 MB zipado. **Já sai partido por fundo** (10
  arquivos); o maior tem 16,3 MB.
- **Campos por carteira:** `origem`, `arquivo_fonte`, `importada_em`,
  `importada_por`, `conciliada`, `validada` (por, em), `substituida_inferido`,
  `na_borda_entre_origens` e `classe_chave`, como o sistema anterior a usou.
  Emendada não há como marcar por carteira (armadilha 1); a auditoria diz quais
  fundos e classes passaram pela emenda.
- **Correções:** em `correcoes.jsonl` e `correcoes-historico.jsonl`, fora das
  carteiras.

### Memória de cálculo

- **Planilhas originais:** existem (seção 4). São 8 arquivos para os 8 fundos com
  memória importada, todos editados depois da leitura.
- **O que o leitor grava por dia:**
  - uma carteira com linhas de ativo, uma linha de caixa e o header;
  - o a receber e o a pagar saem por diferença;
  - nas abas de classe, só o header.
- **O que ele lê:**
  - abas "Cota", "Ativos" e "Imoveis";
  - as abas de classe ("Senior I" a "V", "Mezanino I");
  - para o cadastro: lâmina, "Carteirav2", "Carteira" e "carteira_vortx";
  - "AJUSTES" é lido, mas fica fora das linhas (regra 4);
  - as demais abas (DRE, aluguéis, fluxo, feriados, despesas) não são abertas.
- **Classe:**
  - aba de classe: pela cota e pelo PL (regra 12);
  - fundo de uma aba só: pelo ISIN da lâmina ou de "carteira_vortx", ou pela classe
    que o analista escolheu;
  - `outras_classes` é o PL das irmãs no dia, usado só para conferir o passivo da
    SUB (regra 10).
  - Provisória ainda existente: `MEMORIA-SENIOR-V`.
- **Lacunas, cota negativa, dias que fecham:** ver a tabela "Como identificar".
- **O que a emenda fazia:**
  - movia a memória sem classe para a classe do primeiro XML (fundo de uma classe
    só), ou a provisória para a classe que casasse por PL e cota;
  - casava os ativos do XML com os do dia vizinho da memória e gravava a
    identidade do XML em todo o histórico do ativo;
  - apagava e refazia as movimentações dos dias de borda.
  - Rodou de verdade (auditoria) no HGAG11, HGI CI FII, DAMA, FII HIGH e FIDC HIGH,
    só no modo "XML que já estava lá". Mover classe nunca aconteceu com dado real.

### Números de aceitação

Seção 5 e `resumo.json`.

### O que não trazer

Seção 7.

---

## Decisões pendentes

1. **A versão da memória que vale:** a exportação (o que foi lido em setembro) ou
   uma releitura das planilhas de hoje pelo leitor novo. A recomendação é guardar
   as duas: a exportação como reconstrução datada, as planilhas como bruto novo,
   com hash.
2. **Senior V:** registrar o ISIN real assim que o administrador o informar.
3. **Copiar as planilhas para o bruto:** os 8 arquivos usados, congelados com
   hash, antes que mudem de novo.

---

## Recebido na plataforma (04/11/2026)

- Este documento, o código e a exportação pequena estão em
  `docs/migracao/pacotes/carteiras-reconstrucao/`.
- **As carteiras (67 MB) não entram no git.** Elas são o arquivo bruto da reconstrução
  e vão para o armazenamento do bruto (ADR 0007) quando o leitor `sistema-asset.carteiras`
  existir. Até lá, ficam onde o sistema anterior as gerou:
  - arquivo: `Sistema Asset/docs/plataforma/pacotes/pacote-carteiras-reconstrucao-dados.zip`;
  - sha256 do zip: `29acc2f79d1191f3cf266a2165d1f5252aaadcd49606851e0ab601c143639be5`.
- **Conferência:** os 10 arquivos de carteira batem com o sha256 do `manifesto.json`.

## Decisões do usuário (04/11/2026)

1. **Guardar as duas versões da memória.** A exportação entra como reconstrução datada
   (o que o sistema anterior leu em setembro de 2026). As 8 planilhas usadas (seção 4)
   são copiadas agora, congeladas com hash, e lidas depois por um leitor próprio como
   versão nova. As duas ficam guardadas (bitemporal).
2. **Senior V:** a chave `MEMORIA-SENIOR-V` entra como classe a identificar, até o
   administrador informar o ISIN.

## Construção: leitor e ensaio (04/11/2026)

O leitor está em `backend/src/modules/investment/ingestion/utils/legacy/`, e a montagem das
carteiras em `legacyDraft.ts`.

**Conferência da exportação** (`npm run investment:check-legacy-export -- <exportacao>`):

- os 10 arquivos batem com o sha256 do manifesto;
- foram lidas 11.923 carteiras e 116.448 linhas;
- a soma de controle do PL bate no centavo nos 10 fundos (seção 5).

**Ensaio contra o cadastro gravado** (`npm run investment:plan-reconstruction -- <exportacao>`,
só leitura):

- **Classe:** as 11.923 carteiras acham a classe e nenhuma fica pendente:
  - 9.963 pelo ISIN;
  - 1.881 pela classe única do fundo (HIGH Multi, classe `""`);
  - 53 pela chave provisória (Senior V);
  - 26 pela decisão do BRAVE.
- **Linhas:** 103.557 casam com instrumento, 8.024 são caixa e as 87 da MZ ficam marcadas
  como participação intra-fundo.
- **Pendências:** só 1 papel, as 51 linhas do DAMA cujo nome na memória é "BR0000000000".

**Divergências:**

1. **O formato real difere do documentado em dois pontos**, e o leitor aceita os dois:
   - `validada.por` vem como `{ id, nome }`, não como texto;
   - PU muito pequeno vem em notação científica (`"2e-8"`, opção BEEFU521 do Xeque-Mate).
2. **A compromissada genérica da memória é tratada como operação de caixa.** São 4.816
   linhas ("Operação compromissada", "Compromissadas"), como o cadastro decidiu. Ela não
   casa com instrumento e não vira pendência.
3. **Conferências na reconstrução:**
   - **XML:** as cinco conferências são recalculadas. 50 dias diferem do que o sistema
     anterior marcou, porque a exportação não traz as cotas em trânsito (a Armadilha 7 do
     pacote ingestao-xml-anbima).
   - **Memória:** a conferência que decide cruza abas da planilha (regra 7) e não se
     refaz sem ela. Fica só cota × quantidade, como alerta: 11.421 de 11.422 dias
     concordam.
   - **"Concilia":** em ambos, vale o que o sistema anterior marcou.
4. **Cada fonte é uma série.** XML e memória do mesmo dia e da mesma classe convivem; a
   versão nova fecha só a anterior da mesma fonte. A reconstrução entra sabida desde
   `importada_em`; um XML lido agora para o mesmo dia vira a versão vigente.
5. **A classe encerrada continua achável.** A busca da classe usa todo identificador
   conhecido, de qualquer vigência: a carteira de 2022 da Senior I é da Senior I.

## Carga (04/11/2026)

`npm run investment:load-reconstruction -- <exportacao>` grava as carteiras. Cada arquivo
é conferido contra o sha256 do manifesto e guardado como bruto da fonte
`sistema_anterior`. A carga é idempotente pelo hash do arquivo e pelo `legacy_id` da
carteira.

**No banco local:**

- 11.923 carteiras e 116.448 linhas;
- a soma de controle do PL de cada fundo, recalculada no banco, bate no centavo com a
  seção 5;
- a primeira do BTowers é 05/06/2017, com PL R$ 38.190.231,74 e cota 4,55905389;
- vigentes: 11.422 da série memória e 498 da série XML reconstruída;
- a fila recebeu 1 pendência, as 51 linhas do DAMA "BR0000000000".

**Banco local recarregado do zero.** O banco local foi zerado e recarregado, sem os XMLs
sintéticos usados nos testes da ingestão:

- migrations e seed;
- cadastro mestre;
- reconstrução;
- sincronização da fila.

Resultado: 11.923 carteiras, todas vigentes; só os 10 arquivos da reconstrução; na fila,
76 pendências do cadastro e 1 da reconstrução.

---

## Eventos de cota: construção (12/11/2026)

Decisões do usuário: os eventos de cota vêm primeiro (fase A) e os de ativos, com o lançamento
no livro, depois (fase B); os 87 eventos do sistema anterior entram como registrados, com a
proveniência e marcados como "sem segundo olho"; os novos passam por aprovação.

O que foi construído (`investment/events`, versão `1.0.0`; tela Operação › Backoffice › Eventos):

- **Cota ajustada** (`adjustQuota`): o corpo de `ajustarCotaPorEventos` e de
  `fatoresDePagamento` não veio no pacote, só os testes. Foi reescrito a partir deles, e os
  testes de `eventos-de-cota.test.ts` e de `eventos-cota-lista.test.ts` foram portados.
- **Lançar e anular por pedido de aprovação** (`evento_de_cota`,
  `anulacao_de_evento_de_cota`). Um pedido leva de 1 a 1.000 eventos da mesma classe e do mesmo
  tipo, com o retorno da série antes e depois.
- **Lista colada** (`readEventList`), com a conferência de cada linha contra a série e os
  eventos da classe antes de pedir.
- **Candidatos** (`eventCandidates`): a queda de cota acima de 2% com a quantidade parada e o
  grupamento que a série deixa ver. São sugestão: nunca viram evento sozinhos.

Aceitação com o dado real (banco local, série inteira de cada classe):

| Classe                  | Pacote                                      | Obtido                                |
| ----------------------- | ------------------------------------------- | ------------------------------------- |
| FII HGI ATIV            | +8,4% para +83,5% com os 66 rendimentos     | +8,4% e +83,5%                        |
| DAMA FII                | −18,0% para −7,4% com os 13 rendimentos     | −18,0% e −7,4%                        |
| B2C Warehouse           | −25,7% para +20,2% com as duas amortizações | −25,7% e +20,2%                       |
| HIGH FIAGRO (HGAG11)    | −79,2% para −14,5%                          | −79,2% e −14,5%                       |
| Carga                   | 87 eventos                                  | 87 criados, 0 fora do ajuste          |
| FII BTowers, 30/12/2020 | grupamento 20:1                             | candidato a grupamento, fator 20,0000 |

### Divergências

- **Grupamento deixou de ser reconhecido sozinho.** No sistema anterior, `eventosDeCota` achava
  o grupamento na série e `ajustarCotaPorEventos` o aplicava sem ninguém registrar. Aqui ele é
  evento registrado e aprovado (regra de dado 8); o que a série acha é candidato. Efeito: o
  FII BTowers mostra +2.690,9% até o grupamento de 30/12/2020 ser lançado e aprovado.
- **O valor do candidato a pagamento é a queda do PL.** As colunas "Resgate" e "Despesas Ac."
  da memória, que o sistema anterior usava como evidência melhor, não estão na carteira
  guardada. O candidato não vem pré-marcado como amortização.
- **O retorno é o da série inteira,** da primeira à última carteira da classe. Retorno por
  janela é do motor de performance, que ainda não existe.
- **O evento gera lançamento no livro só na classe com livro aberto e depois do corte**
  (12/12/2026). Rendimento e amortização tiram o valor pago do caixa; grupamento muda as
  cotas; a anulação estorna. Para o DAMA, os 13 rendimentos são anteriores ao corte de
  24/09/2026 e não afetam o livro. A data do lançamento é a do evento (o dia em que a cota
  aparece reduzida): data com e data de pagamento seguem pendentes.
- **Capacidade `lancar_evento`** (Administrador, Operações, Controller): matriz proposta, a
  confirmar.

---

## Eventos de ativos: construção (15/11/2026)

O sistema anterior não tinha evento de ativo (pacote atividades: juros, amortização do papel e
eventos corporativos não existiam como evento). É construção nova, sem pedido de base.

Decisões do usuário: os tipos são rendimento, juros, amortização e vencimento; o evento é um
por ativo, e o livro de cada classe recebe os lançamentos na aprovação.

O que foi construído (`investment/events`, motor `assetEvents` versão `1.0.0`; tabela
`asset_events`, migration `20261115153845_investment_asset_events`):

- **Quem recebe é quem tem o ativo no fim da data com**, em cada livro aberto com corte até a
  data com (antes do corte, o evento já está no saldo inicial). A posição é lida das tabelas do
  livro, sem importar o módulo dele, com os estornos fora.
- **Rendimento e juros:** a receber na data ex (dia útil seguinte à data com) e caixa no
  pagamento (`evento` + `liquidacao`); pagamento até a data ex vira um lançamento só, no caixa.
- **Amortização:** o mesmo caixa, e o custo do ativo cai pelo principal devolvido, até o custo
  que o livro tem (perna de ativo com quantidade 0).
- **Vencimento:** a posição sai no dia do vencimento pela quantidade e pelo custo, e o valor de
  resgate fica a receber até o pagamento.
- **Lançar e anular por pedido de aprovação** (`evento_de_ativo`,
  `anulacao_de_evento_de_ativo`, capacidade `lancar_evento`). O pedido mostra a conta de cada
  livro (quantidade × valor por unidade) e o total; a aprovação confere de novo a posição e
  grava o evento e os lançamentos numa transação. Anular estorna cada lançamento do evento.
- **Recusas:** data com futura, pagamento antes da data com, o mesmo tipo na mesma data com,
  evento depois do vencimento, segundo vencimento, nenhum livro com o ativo na data com.
- Rotas `/investment/events/assets/{overview,preview,:id,:id/annul}`; tela na aba "Eventos de
  ativos" de Operação › Backoffice › Eventos.

Conferência com o dado real (banco local): TGAR11, rendimento de R$ 0,11 com data com em
30/10/2026 e pagamento em 13/11/2026. O DAMA tinha 53.755 cotas: R$ 5.913,05 a receber em
03/11 (02/11 é feriado) e no caixa em 13/11; o pedido repetido foi recusado; a anulação gerou os
dois estornos. O evento ficou no banco local como anulado, com a nota "TESTE
(desenvolvimento)".

### Divergências e pendências

- **Valor bruto.** Não há imposto retido nem taxa: o valor por unidade é o que entra no caixa.
- **O preço do ativo não é tocado.** A queda do preço depois da data ex vem da carteira e da
  hierarquia de preços; o evento só lança o dinheiro.
- **A distribuição do próprio fundo aos cotistas** (o evento de cota lançado no livro, em
  `a_pagar` e caixa) continua fora do livro.
- **A data ex é o dia útil seguinte à data com** pelo calendário nacional; ativo com outra
  convenção pede um ajuste no motor.

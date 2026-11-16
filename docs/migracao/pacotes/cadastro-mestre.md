# Pacote de migração: cadastro mestre

Instrumentos, emissores, fundos e classes, e a correspondência de códigos.

- **Origem:** Sistema Asset em 04/11/2026, branch `main` sobre o commit `71a611b`.
  - **O cadastro de ativos (fase 1, AGENTS.md §29) ainda não está commitado.** O código de referência vem da árvore de trabalho e está copiado em [`cadastro-mestre/codigo/`](cadastro-mestre/codigo/), com a extensão `.ts.txt` para não entrar na compilação de nenhum dos dois repositórios.
  - **Números conferidos no banco de produção**, com scripts só de leitura, em 04/11/2026.
- **Arquivos que acompanham o pacote** (pasta `cadastro-mestre/`):

| Arquivo                                                                                              | O que é                                                                                                                                                               |
| ---------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `codigo/ativos-types.ts.txt`, `ativos-helpers.ts.txt`, `ativos-sync.ts.txt`, `ativos-actions.ts.txt` | Cadastro mestre de ativos inteiro: tipos, regras puras, sincronização com as carteiras, actions                                                                       |
| `codigo/cadastro-ativos.test.ts.txt`                                                                 | Os 19 testes que travam as regras do cadastro                                                                                                                         |
| `codigo/carteiras-helpers-trecho.ts.txt`                                                             | `isinReal`, `assetIdKey`, `isFundLikeAsset`, `investedFundKey`, `vigentesPorClasse`, `gestorasDosFundos`, `inferClassKind`                                            |
| `codigo/memoria-calculo-helpers-trecho.ts.txt`                                                       | Reconhecimento de classe por cota e PL, chave provisória, `codigoCetip`, `sugerirMapeamento`, casamento do fundo investido                                            |
| `codigo/gestoras.test.ts.txt`, `codigo/memoria-classes.test.ts.txt`                                  | Testes da gestora por CNPJ e das classes da memória                                                                                                                   |
| `codigo/credito-monitor-types.ts.txt`, `codigo/fundos-monitor-types.ts.txt`                          | Campos e rótulos das fichas de crédito e de fundo investido                                                                                                           |
| `codigo/exportar-cadastro-plataforma.ts.txt`                                                         | O script que gerou a exportação (só leitura); rode de novo perto da virada                                                                                            |
| `exportacao/instrumentos.json`                                                                       | Os 414 ativos com os 964 identificadores e, para cada chave, **as formas em que o papel aparece em cada fonte** (descrição, ISIN, código, emissor, posições, período) |
| `exportacao/fundos.json`                                                                             | 10 fundos e 17 classes: nomes por fonte com período, prestadores da última carteira, ficha manual                                                                     |
| `exportacao/emissores.json`                                                                          | Os 15 CNPJs de emissor vistos nas posições e os papéis de cada um                                                                                                     |
| `exportacao/fichas.json`                                                                             | As fichas manuais de crédito e de fundo investido, com autor e data                                                                                                   |
| `exportacao/resumo.json`                                                                             | Contagens para conferir a carga do outro lado                                                                                                                         |

---

## 1. Regras

| #   | Regra                                                                                                                                                                                                                                    | Seção do AGENTS.md | Caso real                                                                                                                                                                                   |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **A chave de carteira de um ativo é o primeiro identificador que vier:** ISIN real → código (`codativo`) → emissor → descrição (`assetIdKey`). Correções, negociações e fichas usam essa chave.                                          | §18, §20           | É a regra que a plataforma nova **substitui** por identidade própria (ver "Não trazer"), mas é ela que explica todas as chaves exportadas.                                                  |
| 2   | **ISIN de preenchimento não identifica.** Regex `^BR0{6,}$`, `^0+$` ou vazio (`isinReal`).                                                                                                                                               | §20, §27           | Os mais comuns: `BR0000000000` em 1.474 das 1.656 posições de crédito do XML (89%), em 51 cotas e em 20 linhas de ação (a participação HIGH DES IMO).                                       |
| 3   | **Uma linha por papel no cadastro**, com três tipos de identificador: `chave`, `isin` e `codigo`. A posição acha o ativo pela chave, na leitura; o cadastro não grava nas posições.                                                      | §29                | 414 ativos e 964 identificadores: 419 chaves, 173 ISINs e 372 códigos.                                                                                                                      |
| 4   | **Chave nova de papel conhecido** entra pelo ISIN real ou, na falta dele, pelo código. A exceção é quando os dois lados têm ISIN, e ISINs diferentes: são lotes, não o mesmo papel, e isso **não** é conflito.                           | §29, §20           | Os 5 ativos com duas chaves (seção "Respostas"). Os lotes IFCM1 (4 ISINs), VVRI12 e GFSA1 (2 cada) continuam papéis separados.                                                              |
| 5   | **Caixa não casa** por ISIN nem por código.                                                                                                                                                                                              | §29                | O "ISIN" do caixa no XML é o `isininstituicao` (`BRBPAC`, `BRISIN`), que identifica o banco, não um papel.                                                                                  |
| 6   | **Título público não se identifica pelo código.** O `codativo` do título público é o código SELIC do **tipo** (100000 LTN, 210100 LFT, 760199 NTN-B, 950199 NTN-F), igual para todos os vencimentos.                                     | §29                | O 100000 aparece com 7 ISINs e o 210100 com 5. Na primeira carga eles viraram identificador e geraram 17 conflitos; foram removidos e a regra ficou no teste.                               |
| 7   | **Compromissada não tem identidade que dure.** O lastro troca quase todo dia, e o mapeamento salvo da memória nunca carrega ISIN nem código.                                                                                             | §20                | Casar a compromissada pôs anos de histórico numa NTN-F de um dia, no HGAG11.                                                                                                                |
| 8   | **Sincronizar não apaga nem move.** Cria o ativo que falta, acrescenta identificador sem dono, e o identificador que já é de outro ativo vira conflito para alguém olhar. **Ativo que já existe nunca é atualizado** pela sincronização. | §29                | É a forma que o "campo vazio não apaga campo preenchido" tomou no cadastro: o que alguém editou nunca é tocado pela carga.                                                                  |
| 9   | **Categoria de partida:** a ficha (crédito ou fundo investido) vale sobre o nome; ação sem ticker de bolsa é participação societária; nome com "IMOBIL" é FII.                                                                           | §29                | HIGH DES IMO (R$ 155 mi), Palme Book 1 e AFAC HDI eram "ação". "HIGH FUNDO DE INVEST IMOBIL MEZA" escapava da regra de FII porque o XML trunca o nome.                                      |
| 10  | **Mesa de partida vem da categoria** (`MESA_DA_CATEGORIA`) e é editável por ativo.                                                                                                                                                       | §29                | Ainda nenhum ativo teve a mesa trocada à mão.                                                                                                                                               |
| 11  | **Unir** move os identificadores da origem para o destino, que mantém nome, categoria e mesa; a origem sai. Só o ativo criado à mão pode ser excluído.                                                                                   | §29                | Ativo vindo da carteira voltaria na sincronização seguinte.                                                                                                                                 |
| 12  | **A classe é a unidade da carteira.** Vigente é a carteira mais recente de cada fundo e classe, não de cada CNPJ.                                                                                                                        | §18                | Escolher pelo CNPJ sumia com R$ 90,9 mi da classe irmã: R$ 369,2 mi em vez de R$ 467,8 mi.                                                                                                  |
| 13  | **Classe da memória se reconhece pela cota e pelo PL**, nunca pela quantidade. Sem ISIN conhecido, a chave é provisória (`MEMORIA-…`) até o primeiro XML da classe.                                                                      | §22                | A subordinada do FII HIGH tem 58.633 cotas na memória e 58.851 no XML, com o mesmo PL.                                                                                                      |
| 14  | **Fundo investido só se casa pelo nome exato** e se o fundo tiver carteira no período do bloco.                                                                                                                                          | §20                | "FIDC HIGH" de 2024–2026 é o 57.620.020/0001-82 (hoje Real Estate Related FIDC), não o 66.940.344/0001-99, que só existe desde 05/2026. "XEQUE-MATE FIM" contra "XEQUE-MATE FIMM" não casa. |
| 15  | **O nome do fundo que o sistema mostra é o do cadastro** (`fund_infos.fund_name`), não o do XML.                                                                                                                                         | §20                | O XML segue chegando como "FIDC HIGH SUB" depois da mudança de nome, e trunca ("FIM B2C WAREHOUS").                                                                                         |
| 16  | **A gestora se identifica pelo CNPJ.** A ficha manual vale sobre o arquivo; o nome só decide se casar com uma única gestora.                                                                                                             | §24                | HIGH GESTAO e HIGH GESTAO E INVESTIMENTOS LTDA têm o mesmo CNPJ 08.647.754/0001-40. O BTowers não tem cabeçalho na memória e foi resolvido pela ficha.                                      |
| 17  | **A ficha de fundo investido tem a chave do fundo:** CNPJ do emissor da cota, senão o código (ticker), senão o ISIN real (`investedFundKey`). A ficha de crédito tem a chave do papel (`assetIdKey`).                                    | §18, §19           | A ficha do fundo é compartilhada por todas as classes do mesmo CNPJ.                                                                                                                        |
| 18  | **Nome no cadastro de ativos:** `assets.name` vale sobre o apelido da ficha, que vale sobre a descrição do arquivo.                                                                                                                      | §29                | A descrição do XML de crédito é só o código ("22G0893940"); o nome de quem lê é "CRI YES Jundiaí II".                                                                                       |

## 2. Funções e testes

O código completo está em [`cadastro-mestre/codigo/`](cadastro-mestre/codigo/). O que cada um faz e o que vale portar:

| Arquivo                             | Funções                                                                           | Papel                                                                                           | Portar?                                                                                                                                   |
| ----------------------------------- | --------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `ativos-helpers.ts`                 | `inferirCategoria`                                                                | Categoria de partida a partir da classe ANBIMA, das fichas e do nome                            | **Sim**, como regra de sugestão do fluxo "Novo instrumento" e da carga inicial                                                            |
| `ativos-helpers.ts`                 | `planejarSincronizacao`                                                           | Decide o que criar e acrescentar a partir das formas vistas nas carteiras                       | **Parcialmente.** As regras 4 a 8 viram a lógica de **casamento com o cadastro** da ingestão. O formato (chave de carteira) não vem.      |
| `ativos-helpers.ts`                 | `unirPorCadastro`, `posicaoDoAtivo`                                               | Soma posições de chaves diferentes do mesmo ativo; monta detentores e série da página do ativo  | **Não.** No modelo novo a posição já aponta para o UUID, e a soma por ativo é do motor de posição.                                        |
| `ativos-types.ts`                   | `ATIVO_CATEGORIAS`, `MESA_DA_CATEGORIA`, rótulos, schemas                         | Vocabulário de categoria e mesa                                                                 | **Sim**, como lista inicial de categorias, a ser pendurada nos moldes                                                                     |
| `ativos-sync.ts`                    | `sincronizarCadastro`                                                             | Lê todas as formas distintas (`groupBy` em `portfolio_positions`) e aplica o plano              | **Não.** Vira o passo "casar com o cadastro" do pipeline.                                                                                 |
| `carteiras-helpers-trecho.ts`       | `isinReal`                                                                        | Reconhece ISIN de preenchimento                                                                 | **Sim**, como validação da ingestão, junto com a lista da seção "Respostas"                                                               |
| `carteiras-helpers-trecho.ts`       | `assetIdKey`, `isFundLikeAsset`, `investedFundKey`                                | Chave de carteira; cota disfarçada de ação; chave do fundo investido                            | **Só como referência** para ler a exportação. `isFundLikeAsset` (ISIN com "CTF" ou ticker terminado em 11) vale como heurística de molde. |
| `carteiras-helpers-trecho.ts`       | `vigentesPorClasse`                                                               | Carteira vigente por fundo e classe                                                             | **Sim, a regra.** No ABOR, a carteira do administrador é por classe.                                                                      |
| `carteiras-helpers-trecho.ts`       | `gestorasDosFundos`                                                               | Gestora por CNPJ, com ficha e casamento único pelo nome                                         | **Sim** (com `gestoras.test.ts`), na resolução da gestora do fundo                                                                        |
| `carteiras-helpers-trecho.ts`       | `inferClassKind`                                                                  | Tipo da classe pelo nome (SUB, MZ, SENIOR)                                                      | **Sim**, como sugestão. É palpite; quem confirma é o cadastro.                                                                            |
| `memoria-calculo-helpers-trecho.ts` | `mesmoDiaDeClasse`, `classeQueCasa`, `classeProvisoriaQueCasa`, `chaveProvisoria` | Reconhecem a classe pela cota e pelo PL; chave provisória                                       | **Sim** (com `memoria-classes.test.ts`), no adaptador da memória                                                                          |
| `memoria-calculo-helpers-trecho.ts` | `codigoCetip`, `sugerirMapeamento`, `mapeamentoInicial`                           | Código CETIP do nome do bloco; classificação sugerida; fundo investido por nome exato e período | **Sim**, no adaptador da memória                                                                                                          |
| `cadastro-ativos.test.ts`           | —                                                                                 | 19 testes                                                                                       | Os casos de "sincronização" e "categoria" viram testes do casamento e da sugestão                                                         |

## 3. Dados

| Tabela                            | O que é                                   | Registros                                                                                                                                                                                                 | Manual ou derivado                                                                                                                                                           | Como exportar                                                               |
| --------------------------------- | ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `assets`                          | Cadastro mestre de ativos                 | 414 (todos com `origem = carteira`, nenhum editado na tela)                                                                                                                                               | **Derivado** das carteiras pela sincronização. As exceções são 4 reclassificações por script, sem autor: 3 para participação societária e 1 para cota de FII, em 03/11/2026. | `instrumentos.json`                                                         |
| `asset_identifiers`               | Chaves, ISINs e códigos                   | 964 (419 / 173 / 372)                                                                                                                                                                                     | Derivado                                                                                                                                                                     | `instrumentos.json` (`identificadores` e `aparicoes`)                       |
| `credit_asset_tags`               | Ficha de crédito                          | **2**: "CRI YES Jundiaí II" (tipo CRI, chave BRIMWLCRICW3) e **"CRI Teste 1"** (chave BR0E33CTF018, **dado de teste**)                                                                                    | Manual; autor Nathan Farinha, julho/2026                                                                                                                                     | `fichas.json`                                                               |
| `invested_fund_tags`              | Ficha de fundo investido                  | **2**: FYTO11 (liquidez diária média de R$ 111.000) e 41.778.415/0001-78 (**vazia**, só salva)                                                                                                            | Manual; autor Nathan Farinha                                                                                                                                                 | `fichas.json`                                                               |
| `fund_infos`                      | Ficha do fundo                            | 7 fundos. Preenchidos: nome 7, taxa de gestão 3, taxa de administração 2, custódia 1, listado e ticker 2, condomínio 1, gestora e tipo 1 (BTowers). O XEQUE-MATE tem **ticker "TEST11"**: provável teste. | Manual, **sem autor**. A auditoria tem 9 gravações, todas em modo sem login (`user_name` vazio).                                                                             | `fundos.json` (`ficha_manual`)                                              |
| `fund_class_infos`                | Ficha da classe                           | 2, ambas do FII HIGH, só com o tipo, e **com o tipo invertido** (seção "Armadilhas")                                                                                                                      | Manual, com `updated_by`                                                                                                                                                     | `fundos.json` (`classes[].ficha_manual`)                                    |
| `fund_bank_accounts`              | Contas do fundo                           | 1                                                                                                                                                                                                         | Manual                                                                                                                                                                       | Fora deste pacote (dado bancário; vai no pacote de fundos e passivo)        |
| `portfolio_snapshots` (cabeçalho) | Fundo, classe, nome, prestadores por data | 10 fundos, 17 classes                                                                                                                                                                                     | Derivado do XML e da memória                                                                                                                                                 | `fundos.json` (`nomes_por_fonte`, `prestadores_ultima_carteira`, `classes`) |

**Autoria.**

- O cadastro de ativos guarda `created_by` e `updated_by`, mas a carga foi por script e saiu sem autor.
- As fichas de crédito e de fundo guardam `updated_by` (sem `created_by`), e a exportação já traz o nome.
- A ficha do fundo (`fund_infos`) não tem coluna de autor, e a auditoria correspondente está sem nome.

Para a proveniência:

- **Fichas e cadastro de classe:** importar com autor e data.
- **Ficha do fundo:** importar como "sistema anterior, autor desconhecido, data da última alteração".

## 4. Fontes

| Fonte                                   | Formato                           | Onde está                                                                                                                                                            | Identificadores que traz                                                                                                                                                                                                                                                                                                                                                                                                          | Confiabilidade                                                                                                               |
| --------------------------------------- | --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| XML ANBIMA de posição (administradores) | XML ANBIMA 4.01                   | Enviado pela tela; **o sistema anterior não guarda o arquivo bruto**, só o nome (`source_file`). Os arquivos estão com o backoffice e no e-mail dos administradores. | Título público: ISIN STN (real em 100%) + `codativo` = código SELIC do tipo. Título privado: `codativo` = código CETIP (100%), ISIN real em só 11% (`BR0000000000` no resto), `cnpjemissor`. Ações e opções: ISIN + `codativo` = ticker; sem emissor. Cotas: ISIN da classe (`BR0000000000` em 10%) + `cnpjfundo`, que vai para o campo de emissor; sem código. Caixa: `isininstituicao` (banco). Imóvel: `codativo` = matrícula. | ISIN de título público, ação e opção: alta. Código CETIP: alta. ISIN de crédito: baixa. Nome do fundo: truncado.             |
| Memória de cálculo                      | Planilha Excel por fundo          | OneDrives do backoffice (ver a memória `memoria-calculo-backoffice` do sistema anterior)                                                                             | Só o que o analista mapeou: ISIN em 8% das posições de crédito, 39% das cotas e 46% das ações; código = nome do bloco ou CETIP extraído do nome; emissor só quando mapeou o fundo investido. Título público e compromissada **sem ISIN**.                                                                                                                                                                                         | Baixa para identidade. O nome do bloco é texto livre e muda de fundo para fundo: o mesmo papel aparece com nomes diferentes. |
| Carteira manual                         | Digitada na tela                  | `portfolio_snapshots` com `origin = manual`                                                                                                                          | Copia os identificadores da carteira anterior                                                                                                                                                                                                                                                                                                                                                                                     | A mesma da carteira copiada                                                                                                  |
| Fichas de crédito e de fundo            | Tela                              | `credit_asset_tags`, `invested_fund_tags`                                                                                                                            | Chave de carteira; CNPJ do fundo                                                                                                                                                                                                                                                                                                                                                                                                  | Manual                                                                                                                       |
| Painel de CCIs (servicer)               | HTML com `localStorage` exportado | Ver a memória `cci-painel-origem`                                                                                                                                    | Código interno da servicer, sem chave comum com o XML (§19)                                                                                                                                                                                                                                                                                                                                                                       | Fora deste pacote: vai no pacote de lastros                                                                                  |

**Exemplo real** (`exportacao/instrumentos.json`, CRI YES Jundiaí II):

| Fonte              | Descrição      | ISIN         | Código     | Emissor            | Posições | Período           |
| ------------------ | -------------- | ------------ | ---------- | ------------------ | -------- | ----------------- |
| xml_anbima         | 22G0893940     | BRIMWLCRICW3 | 22G0893940 | 08.769.451/0001-08 | 38       | 06/2026           |
| memoria_de_calculo | CRI 22G0893940 | BRIMWLCRICW3 | 22G0893940 | 08.769.451/0001-08 | 922      | 07/2022 a 06/2026 |
| memoria_de_calculo | CRI 22G0893940 | —            | 22G0893940 | —                  | 144      | 06/2025 a 01/2026 |

## 5. Números de aceitação

| Caso                                         | Entrada                                                    | Resultado esperado                                                                                                                                                                                                          | Como conferir aqui                                                  |
| -------------------------------------------- | ---------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Carga de instrumentos                        | `instrumentos.json`                                        | 414 instrumentos; 964 identificadores                                                                                                                                                                                       | `resumo.json`                                                       |
| Papéis com duas chaves                       | HABT11, HGIC11, TGAR11, CRI 22J1206765, CRI YES Jundiaí II | Um instrumento cada, com o ISIN e o ticker ou código CETIP                                                                                                                                                                  | `resumo.json` → `instrumentos_com_mais_de_uma_chave`                |
| ISIN de preenchimento                        | Todo o histórico                                           | Nenhum instrumento identificado por `BR0000000000`, `BRBPAC` ou `BRISIN`                                                                                                                                                    | `exportacao/instrumentos.json`, campo `isin_real`                   |
| Títulos públicos                             | ISINs STN                                                  | 16 ISINs distintos, um instrumento cada; nenhum identificado por 100000, 210100, 760199 ou 950199                                                                                                                           | Cadastro: 16 títulos com ISIN e 5 chaves genéricas de compromissada |
| Lotes                                        | IFCM1 (4 ISINs), VVRI12 e GFSA1 (2 cada)                   | Um instrumento por ISIN; sem conflito                                                                                                                                                                                       | `instrumentos.json`                                                 |
| Emissores vistos                             | Posições                                                   | 15 CNPJs; nenhum com nome no sistema anterior                                                                                                                                                                               | `emissores.json`                                                    |
| Fundos e classes                             | Cabeçalhos                                                 | 10 fundos e 17 classes, incluindo a chave provisória `MEMORIA-SENIOR-V` do FII HIGH                                                                                                                                         | `fundos.json`                                                       |
| FII HIGH                                     | 7 classes                                                  | BR0E33CTF000 Senior I, BR0E33CTF026 Senior II, BR0E33CTF034 Senior III e BR0E33CTF042 Senior IV (todas zeradas em 07/02/2025); BR0E33CTF018 **SUB**; BR0E33CTF067 **MZ (Mezanino I)**; Senior V provisória desde 10/07/2026 | `fundos.json` → `41778415000178`                                    |
| Fundo investido "FIDC HIGH" (2024 a 04/2026) | Bloco da memória do HIGH Multi e do BTowers                | 57.620.020/0001-82                                                                                                                                                                                                          | §20                                                                 |
| Mudança de nome                              | Cabeçalhos por data                                        | 57.620.020/0001-82: "FIDC HIGH SUB" → "Real Estate Related FIDC". 40.343.867/0001-64: "FII HIGH AGRO" → "HIGH FUNDO DE INVESTIMENTO AGRO - FIAGRO - IMOBILIÁRIO"                                                            | `fundos.json` → `nomes_por_fonte`                                   |
| Gestora do BTowers                           | Ficha                                                      | HIGH GESTAO, 08.647.754/0001-40, tipo 1353                                                                                                                                                                                  | `fundos.json` → `20132453000189.ficha_manual`                       |

## 6. Armadilhas

1. **O tipo das classes do FII HIGH está invertido em `fund_class_infos`.** BR0E33CTF018 é a **SUB** (o XML a chama "FII HIGH SUB", ela carrega a carteira e tem os 976 dias), mas está marcada `senior`. BR0E33CTF067 é a **Mezanino I** ("FII HIGH MZ"), mas está marcada `subordinada`. Os nomes do XML e o §22 batem entre si; a ficha está errada. **Não importar o tipo como veio.**
2. **Há dados de teste no meio do real:**
   - a ficha de crédito "CRI Teste 1" (chave BR0E33CTF018);
   - a ficha de fundo vazia do FII HIGH;
   - o ticker "TEST11" do XEQUE-MATE (marcado como listado), cujas taxas (0,2% de administração, 1,8% de gestão, 0,05% de custódia) também podem ser de teste.

   Confirme com o usuário antes de importar.

3. **O XML do FII HIGH traz um CRI com o ISIN da própria classe.** A linha de título privado com `codativo` "09H00003977-" vem com ISIN `BR0E33CTF018`, que é a classe SUB. Pela regra 1, a chave desse CRI é o ISIN da classe. A plataforma nova precisa tratar como **ISIN suspeito** o ISIN de classe de fundo da casa que aparece em título privado.
4. **O mesmo papel tem nomes diferentes em cada memória**, e sem ISIN cada nome virou um ativo. As cotas do FII HIGH aparecem como:
   - "HIGH FII SR", "HIGH FII SR II" e "HIGH FII SR III" (no HGI ATIV);
   - "HIGH FII SRV" (no DAMA);
   - "HIGH FII – COTA SENIOR" (no B2C);
   - "FII HIGH - Senior 5" e "FII HIGH - Mezanino 1" (no HIGH Multi);
   - "HIGH FUNDO DE INVEST IMOBIL MEZA" (no BTowers).

   Todas têm o emissor 41.778.415/0001-78 e nenhum ISIN. "Warren Cash Clash" e "WARREN CASH CLASH" são dois cadastros por causa da caixa alta. A união precisa ser feita na carga (seção "Respostas").

5. **Cotas de fundo de terceiros sem CNPJ.** BRL Referenciado DI, ARX Soberano, TG Cyrela HGI, Beyond, FIDC TG Real (sênior, mezanino e sub), Catalyst, Riza Lotus e outros só têm o nome do bloco da memória. A identidade precisa vir da CVM (cadastro de fundos), não do nome.
6. **Compromissada da memória tem quatro grafias e nenhum ISIN.** "Operação Compromissada", "Compromissadas", "Operações Compromissadas" e "OPERAÇÃO COMPROMISSADA" viraram quatro cadastros de título público. "LFT REF 01/09/2026" traz o vencimento só no nome. No XML, sete títulos diferentes se chamam "100000 (compromissada)". **O nome do instrumento precisa ser gerado do tipo e do vencimento**, não copiado do arquivo.
7. **Não há nome de emissor em lugar nenhum.** O XML traz só o CNPJ (15 distintos), a memória quase nunca. O texto livre das fichas (devedor, securitizadora) não é emissor estruturado.
8. **Classe não tem CNPJ próprio no sistema anterior.** A classe é o ISIN da classe (ou vazio, ou provisório) dentro do CNPJ do fundo. Subclasse não existe.
9. **A sincronização nunca atualiza ativo existente.** Se a primeira forma vista tinha um nome ruim, ele fica até alguém editar. É por isso que há 7 cadastros chamados "100000 (compromissada)".
10. **O arquivo bruto não foi guardado.** Para reprocessar o histórico do XML na plataforma nova, os arquivos precisam ser recolhidos fora do sistema.

## 7. Não trazer

| O que                                                                                   | Por quê                                                                          | O que substitui na arquitetura nova                                                                                                                           |
| --------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `assetIdKey` como identidade (ISIN → código → emissor → descrição)                      | Mistura o que identifica o papel com o que é só um rótulo; muda conforme a fonte | UUID do instrumento + tabela de correspondência por fonte e tipo de código, com vigência (ADR 0005)                                                           |
| A sincronização que lê **todas** as posições e deduz o cadastro (`sincronizarCadastro`) | Só existe porque as posições não apontam para o ativo                            | Casamento com o cadastro **no pipeline de ingestão**, linha a linha, com pendência "sem par"                                                                  |
| `unirPorCadastro` (somar chaves na leitura)                                             | Remendo para duas chaves do mesmo papel                                          | A posição aponta para o UUID desde a ingestão                                                                                                                 |
| `credit_asset_tags` e `invested_fund_tags` como tabelas separadas                       | Ficha por tela, com chaves diferentes                                            | Campos do instrumento (crédito) e do fundo investido (fundo e classe), com fonte por campo                                                                    |
| O nome do bloco da memória como código                                                  | O texto livre muda de planilha para planilha                                     | Correspondência explícita por fonte (`fonte = memoria_de_calculo`, `codigo = "HIGH FII SR"`) apontando para o instrumento, criada uma vez na carga e revisada |
| O tipo de classe inferido pelo nome sem confirmação                                     | Já gerou a inversão do FII HIGH                                                  | Tipo da classe obrigatório no cadastro do fundo e da classe, com aprovação                                                                                    |
| Reclassificações por script sem autor                                                   | Sem proveniência                                                                 | Mudança de categoria e mesa pelo fluxo de cadastro, com autor e vigência                                                                                      |

---

## Respostas às perguntas específicas

### Identidade e correspondência

**Como os 414 ativos foram formados.**

1. Em 03/11/2026, `sincronizarCadastro` leu as 458 formas distintas de papel em `portfolio_positions` (agrupando por segmento, classe ANBIMA, ISIN, código, emissor e descrição) e as agrupou pela chave de carteira.
2. As formas com ISIN real foram processadas primeiro.
3. Cada chave sem dono virou um ativo, com os identificadores `chave`, `isin` (se real) e `codigo` (se houver; título público e caixa não ganham código).
4. Depois, um ajuste por script tirou 9 códigos de título público que tinham virado identificador e reclassificou 4 ativos.
5. Uma segunda rodada não criou nada.

**Os 5 com duas chaves**, todos pelo mesmo mecanismo: uma fonte trouxe o ISIN, e outra só o ticker ou o código CETIP.

| Ativo              | Chave 1 (com ISIN)               | Chave 2 (sem ISIN)                                            | Como foi resolvido                                                                             |
| ------------------ | -------------------------------- | ------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| HABT11             | BRHABTCTF001 (XML)               | HABT11 (memória: o bloco com o nome do ticker)                | O grupo com ISIN criou o ativo com o código HABT11; o grupo do ticker achou o dono pelo código |
| HGIC11             | BRHGICCTF009                     | HGIC11                                                        | Idem                                                                                           |
| TGAR11             | BRTGARCTF009                     | TGAR11                                                        | Idem                                                                                           |
| CRI 22J1206765     | BRASTECRI1O6 (XML)               | 22J1206765 (memória)                                          | Idem, pelo código CETIP                                                                        |
| CRI YES Jundiaí II | BRIMWLCRICW3 (XML e uma memória) | 22G0893940 (outra memória, 144 posições de 06/2025 a 01/2026) | Idem; o nome veio da ficha de crédito                                                          |

**Identificadores de preenchimento** (a lista completa encontrada):

| Valor                                                                                            | Onde aparece                                                 | Por quê não identifica                                                         |
| ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------ | ------------------------------------------------------------------------------ |
| `BR0000000000`                                                                                   | ISIN do XML em título privado (1.474), cota (51) e ação (20) | Preenchimento da ANBIMA                                                        |
| ISIN vazio ou só zeros                                                                           | Regex de `isinReal`                                          | Idem                                                                           |
| `BRBPAC`, `BRISIN`                                                                               | ISIN do caixa no XML (`isininstituicao`)                     | Identifica o banco, não um papel                                               |
| `100000`, `210100`, `760199`, `950199`                                                           | `codativo` de título público no XML                          | É o tipo do título (LTN, LFT, NTN-B, NTN-F), o mesmo para todos os vencimentos |
| "Caixa"                                                                                          | Descrição do caixa da memória (7.534 posições)               | Genérica                                                                       |
| "Operação Compromissada", "Compromissadas", "Operações Compromissadas", "OPERAÇÃO COMPROMISSADA" | Nome do bloco na memória                                     | Genéricas, com lastro que troca                                                |
| "Título público", "Título privado", "Ação/Cota listada", "Cota de fundo"                         | Descrição gerada pelo parser quando o XML não traz nada      | Genéricas (não apareceram nos dados atuais, mas o parser as gera)              |
| O ISIN de uma classe de fundo da casa em linha de título privado                                 | XML do FII HIGH: `BR0E33CTF018` no CRI "09H00003977-"        | É o ISIN da classe, não do CRI (Armadilha 3)                                   |
| Nome do bloco da memória                                                                         | Código de 9.963 cotas e 37.635 posições de crédito sem ISIN  | Texto livre, diferente em cada planilha (Armadilha 4)                          |

**Títulos públicos de mesmo tipo e vencimentos diferentes.**

- **No XML:** distinguem-se pelo **ISIN da STN** (BRSTN…), que já carrega o vencimento. São 16 ISINs, um por título, e todos os XMLs trazem o ISIN real. O `codativo` só diz o tipo. O vencimento também vem em `due_date`.
- **Na memória:** não há ISIN de título público nenhum (4.896 posições). As compromissadas ficam numa linha com nome genérico, e a única LFT nominal ("LFT REF 01/09/2026") tem o vencimento no texto.
- **Na plataforma nova:** a identidade do título público é o ISIN da STN, ou, na falta dele, a combinação tipo SELIC + vencimento. O nome é gerado ("LFT 01/09/2026").

**Troca de identificador ao longo do tempo.**

- **Ativos:** não há histórico explícito. As duas chaves dos 5 ativos acima são a única evidência, e todas foram gravadas em 03/11/2026. As datas de quando cada forma apareceu estão em `instrumentos.json` → `aparicoes[].desde/ate`.
- **Fundos:** as mudanças de nome estão nos cabeçalhos por data (`fundos.json` → `nomes_por_fonte`). São duas: o FIDC HIGH SUB, que virou Real Estate Related FIDC, e o FII HIGH AGRO, que virou o nome longo do FIAGRO.
- **Classe provisória:** a `MEMORIA-SENIOR-V` ainda espera o XML.

### Precedência entre fontes

| Campo                                                    | Quem vence hoje                                                                 | Observação                                                                                                                                                                                        |
| -------------------------------------------------------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Nome do ativo                                            | `assets.name` → ficha (`common_name`) → descrição do arquivo                    | Na criação, o nome sai da ficha ou da forma mais frequente. Depois disso, só a edição muda.                                                                                                       |
| Emissor                                                  | O CNPJ da forma mais frequente, na criação                                      | XML e memória concordam quando a memória tem emissor; o XML traz mais                                                                                                                             |
| Indexador, taxa, vencimento                              | **A aparição mais recente**, em qualquer carteira (`metaMaisRecente`)           | Código e ISIN só são substituídos quando o arquivo novo os traz. Caso: o mesmo CRI com "IPCA + 3.960,19%" numa tela e "IPCA + 19,93%" noutra (§18). O `coupom` do XML não é taxa confiável (§11). |
| Categoria                                                | Ficha → classe ANBIMA → nome, na criação; depois, a edição                      | —                                                                                                                                                                                                 |
| Mesa                                                     | Categoria, na criação; depois, a edição                                         | —                                                                                                                                                                                                 |
| Nome do fundo                                            | `fund_infos.fund_name` → lâmina da memória → XML                                | O XML trunca                                                                                                                                                                                      |
| Gestora e tipo do fundo                                  | Ficha manual → CNPJ da carteira mais recente → nome que casa com uma só gestora | §24                                                                                                                                                                                               |
| Identidade do fundo (tipo, prestadores, ISIN) na memória | Cabeçalho do administrador colado na memória → último XML → lâmina              | §20                                                                                                                                                                                               |
| Saldo e atraso de CCI                                    | Arquivo da servicer, salvo os campos em `manualKeys`                            | §14, fora deste pacote                                                                                                                                                                            |

**"Campo vazio não apaga campo preenchido."** O caso que provocou a regra foi a importação do painel de CCIs (§14). O painel exporta em branco todo campo que ninguém preencheu lá, e gravar esse branco apagava a classificação feita na tela.

- **No cadastro de ativos**, a regra é mais forte: a sincronização não atualiza nada de um ativo existente.
- **Campos corrigidos à mão:** nas CCIs são marcados em `manualKeys`. No cadastro de ativos, pelo `updated_by` preenchido (nenhum hoje).
- **Correções de taxa, PU e quantidade** ficam em `position_overrides`, com histórico em `position_override_history`. Há 11 gravações, todas de Nathan Farinha, de julho a agosto/2026. Elas são por fundo e ativo, não do cadastro, e vão no pacote de preços.

### Classificação

- **Categorias** (`ATIVO_CATEGORIAS`), com a quantidade de cada uma hoje:

  | Categoria               | Ativos                                       |
  | ----------------------- | -------------------------------------------- |
  | CRI                     | 42                                           |
  | CRA                     | 1                                            |
  | Debênture               | 0                                            |
  | CCB                     | 3                                            |
  | CCI                     | 53                                           |
  | Nota comercial          | 1                                            |
  | Título bancário         | 0                                            |
  | Outro crédito           | 23                                           |
  | Título público          | 21 (16 títulos + 5 compromissadas genéricas) |
  | Cota de FIDC            | 9                                            |
  | Cota de FII             | 15                                           |
  | Cota de fundo           | 79                                           |
  | Ação                    | 67                                           |
  | Participação societária | 3                                            |
  | Opção                   | 47                                           |
  | Derivativo              | 0                                            |
  | Imóvel                  | 47                                           |
  | Caixa                   | 3                                            |

  Compromissada não é categoria: ela entra como título público.

- **A regra de atribuição** é `inferirCategoria`, e a ordem importa:
  1. caixa;
  2. imóvel;
  3. título público;
  4. swap, termo e futuro (derivativo);
  5. opção;
  6. título privado pela ficha e depois pela sigla (CRI, CRA, CCB, CCI, DEB, NC, CDB/LF/LCI/LCA);
  7. cota pela ficha, depois FIDC, depois FII/IMOBIL;
  8. ação com ticker;
  9. o resto da classe "ação" é participação.
- **Mesa:**
  - **Hoje:** vem da categoria (`MESA_DA_CATEGORIA`), editável por ativo. Ainda não há mesa de derivativos no sistema anterior; opção e derivativo caem em renda variável.
  - **Na plataforma nova:** a mesa de derivativos existe, e opção, swap, termo e futuro vão para ela.

### Emissores e grupos

- **Como o emissor é identificado:** pelo CNPJ, que vem do `cnpjemissor` (título privado) e do `cnpjfundo` (cota), gravado em `portfolio_positions.issuer`. São 15 CNPJs, nenhum com nome no sistema.
- **Ação, opção e título público não têm emissor.** O emissor de título público é o Tesouro, implícito.
- **O mesmo emissor com nomes diferentes:** não se aplica, porque não há nome de emissor.
- **CNPJ que não é emissor do papel:** o caso do FII HIGH (41.778.415/0001-78), que aparece como emissor das suas cotas e, por erro do arquivo, de um CRI (Armadilha 3).
- **Grupo econômico:** não existe no sistema anterior.
- **Rating público, setor ou ficha do emissor:** não existem. O rating que há é o interno das CCIs, que é do lastro e não do emissor, e vai no pacote de lastros.

### Fundos, classes e fundo investido

- **Modelo de fundo e classe:**
  - O fundo é o CNPJ (`portfolio_snapshots.fund_cnpj`, `fund_infos`).
  - A classe é `class_key`: o ISIN da classe, vazio quando o fundo tem classe única, ou `MEMORIA-…` (provisória).
  - Classe não tem CNPJ, e subclasse não existe.
  - A ficha da classe (`fund_class_infos`) é opcional, com tipo, senioridade, apelido e taxas que sobrepõem as do fundo.
- **FII HIGH:** um CNPJ e 7 classes (tabela da seção 5).
  - A SUB (BR0E33CTF018) carrega todos os ativos.
  - As outras classes entram sem posição, com o PL no "a receber", e o PL delas fecha o passivo da SUB (§22).
  - As seniores I a IV foram zeradas em 07/02/2025, quando viraram Mezanino I.
- **Dado manual de fundo:** os 7 registros de `fund_infos` (contagem por campo na seção 3).
  - Prestadores não são manuais: administrador, gestor e custodiante (nome e CNPJ) vêm do cabeçalho de cada carteira (`fundos.json` → `prestadores_ultima_carteira`).
  - Auditor, escriturador e distribuidor têm campo na ficha, todos vazios.
  - Prazos de cotização e liquidação: vazios em todos.
  - Gestora manual: só o BTowers.
- **Casamento da cota de fundo investido:**
  - **No XML**, pelo `cnpjfundo`, que é confiável.
  - **Na memória**, pelo nome exato do bloco contra o nome de um fundo do sistema, e só se o fundo tem carteira no período do bloco (`mapeamentoInicial`).
  - Foi a condição de período que resolveu o "FIDC HIGH". Antes dela, o nome casava com o 66.940.344/0001-99, que só existe desde 05/2026.
  - **Fundo que mudou de nome:** não tem história além dos cabeçalhos datados (resposta acima).

### Fichas

- **`credit_asset_tags`:**
  - Campos: tipo, apelido (`common_name`), devedor, securitizadora, servicer, agente fiduciário, emissão/série, data, montante e quantidade emitidos, remuneração, garantias, observações e `watchlist`/`note` (sem uso).
  - São 2 registros: só apelido (2) e tipo (1).
  - **Do instrumento:** todos os campos, salvo devedor e securitizadora. **Do emissor ou contraparte:** devedor e securitizadora, que são texto livre, sem CNPJ.
- **`invested_fund_tags`:**
  - Campos: tipo, apelido, gestor, administrador, benchmark, liquidez diária média, taxas, público-alvo, cotização, liquidação e observações.
  - São 2 registros: um com só a liquidez e um vazio.
  - **Da classe ou fundo investido:** tudo.
- **Autor e data:** `updated_by` e `updated_at` nas duas tabelas, sem `created_by`. A exportação traz o nome do autor.

### Exportação

Já está feita, em [`cadastro-mestre/exportacao/`](cadastro-mestre/exportacao/), por `scripts/exportar-cadastro-plataforma.ts`. O script é só de leitura e deve ser rodado de novo perto da virada:

```bash
npx tsx --env-file=.env scripts/exportar-cadastro-plataforma.ts <pasta-de-saída>
```

Cada instrumento traz a lista `aparicoes`, com uma linha por forma distinta do papel em cada fonte: descrição, ISIN, `isin_real`, código, emissor, número de posições e período. É dela que a plataforma nova monta a tabela de correspondência por fonte e tipo de código, sem precisar da chave de carteira.

---

## Divergências conhecidas com a arquitetura nova

1. **O sistema anterior não tem moldes econômicos.** As 18 categorias precisam ser penduradas nos seis moldes do ADR 0005:
   - **Fluxo programado:** CRI, CRA, debênture, CCB, CCI, nota comercial, título bancário, outro crédito, título público.
   - **Participação listada:** ação.
   - **Cota de fundo:** FIDC, FII, fundo.
   - **Derivativo:** opção, derivativo.
   - **Ativo real e privado:** imóvel, participação societária.
   - **Caixa e financiamento:** caixa e compromissada. A compromissada vira operação de caixa, não título.
2. **A correspondência de códigos do sistema anterior não tem fonte nem vigência.** A da plataforma nova tem; a exportação dá a fonte e o período de cada forma.
3. **Emissor, grupo econômico e setor** nascem na plataforma nova a partir do CNPJ (Receita e CVM). Daqui só vêm os 15 CNPJs.
4. **Pendências que dependem do usuário**, antes da carga:
   - confirmar e excluir os dados de teste (Armadilha 2);
   - corrigir o tipo das classes do FII HIGH (Armadilha 1);
   - aprovar a união dos nomes de memória das classes do FII HIGH e de "Warren Cash Clash" (Armadilha 4).

   Para a união, a regra do §22 pode sugerir a classe de cada nome. Ela compara a cota da posição com a cota de cada classe no mesmo dia, e a decisão fica com o analista.

5. **As contagens mudam de sentido.** No sistema anterior, "414 ativos e 964 identificadores" conta a chave de carteira (`assetIdKey`), que não vem. Na plataforma nova, a mesma exportação dá (plano da carga, `planInitialLoad`, rodado em 04/11/2026):
   - **410 instrumentos e 4 operações de caixa.** Os 414 ativos estão todos lá.
   - **496 identificadores:** 172 ISINs, 111 códigos CETIP, 115 tickers, 47 matrículas, 1 tipo SELIC + vencimento e 50 rótulos da memória.
   - **3 códigos compartilhados por lotes** (GFSA1, IFCM1, VVRI12), que não identificam nenhum lote sozinhos.
   - **9 propostas de união** para o analista e **53 pendências:** 52 cotas sem CNPJ e 1 ISIN suspeito descartado.
6. **O CNPJ do emissor vem de qualquer aparição, não da mais frequente.** O sistema anterior guardava no ativo o CNPJ da forma mais frequente; como a memória quase nunca traz emissor, 25 papéis ficaram sem o CNPJ que o XML trazia (os 20 CCIs de 32.402.502/0001-35, entre eles). Na carga nova, o vazio de uma fonte não apaga o preenchido de outra (regra de dado 3): **61 instrumentos têm emissor**, contra 36 no sistema anterior, e todos acham o emissor no cadastro. CNPJs diferentes entre fontes virariam pendência; na exportação não há nenhum caso.

## Decisões do usuário (04/11/2026)

Nathan Farinha aceitou as sugestões abaixo antes da carga.

1. **Dados de teste não são importados:**
   - a ficha de crédito "CRI Teste 1";
   - a ficha de fundo investido vazia do FII HIGH (41.778.415/0001-78);
   - o ticker "TEST11" e a marca de listado do XEQUE-MATE.

   As taxas do XEQUE-MATE (0,2% de administração, 1,8% de gestão, 0,05% de custódia) só entram depois que alguém confirmar que são reais. Até lá, ficam como pendência com dono.

2. **Tipo das classes do FII HIGH:** BR0E33CTF018 entra como **subordinada** e BR0E33CTF067 como **Mezanino I**, conforme o XML e o §22. O tipo de `fund_class_infos` é descartado.
3. **Nomes diferentes do mesmo papel:** a carga junta as variações das cotas do FII HIGH e "Warren Cash Clash" / "WARREN CASH CLASH". Cada nome da memória vira uma correspondência (`fonte = memoria_de_calculo`) apontando para o instrumento. A classe sugerida pela cota do mesmo dia sai numa lista para aprovação do analista antes de valer.
4. **Compromissadas:**
   - As 4 grafias genéricas da memória ("Operação Compromissada", "Compromissadas", "Operações Compromissadas", "OPERAÇÃO COMPROMISSADA") não viram instrumento. Viram operação de caixa (molde caixa e financiamento).
   - Os 16 títulos com ISIN da STN, inclusive os 7 chamados "100000 (compromissada)", são títulos reais (o lastro da compromissada) e viram instrumentos, com o nome gerado do tipo e, quando conhecido, do vencimento.
   - "LFT REF 01/09/2026" vira a LFT de vencimento 01/09/2026, identificada por tipo SELIC + vencimento, até o ISIN da STN aparecer.
5. **"CRI Teste 1" é o nome errado de um papel real.** A ficha de teste deu esse nome ao CRI "09H00003977-" do XML do FII HIGH (87 posições). O instrumento entra, com o nome tirado do código CETIP e identificado pelo código; o ISIN `BR0E33CTF018` dele é descartado como suspeito (Armadilha 3).
6. **Classes do FII HIGH pela tabela da seção 5:** Senior I a IV (encerradas em 07/02/2025), Subordinada (BR0E33CTF018), Mezanino I (BR0E33CTF067) e Senior V (provisória `MEMORIA-SENIOR-V`). O tipo vem dessa tabela, não da ficha nem do nome.
7. **Achado na carga de fundos (fora do pacote):** o FIDC HIGH BRAVE (66.940.344/0001-99) tem uma "classe" chaveada pelo ISIN de preenchimento `BR0000000000`, de 29/05/2026 a 08/07/2026, logo antes da classe real `BR0SKGCTF003` (desde 09/07/2026). Ela não vira classe; fica como pendência, com a sugestão de que é a mesma classe única antes de o ISIN chegar.
8. **Fundos de terceiros sem CNPJ** (BRL Referenciado DI, ARX Soberano, Beyond e outros) entram como pendência "sem CNPJ", a ser resolvida pelo cadastro de fundos da CVM.

## Escrita do cadastro (10/11/2026)

A carga inicial deixou o cadastro só de leitura. A escrita entra em fases (decisão do usuário de 10/11/2026): A, instrumentos; B, emissores e grupos; C, fundos e classes. As decisões estão no adendo do ADR 0005.

### Fase A: instrumentos

| Regra do pacote | Como ficou |
| --- | --- |
| 2, 5 e 6 (o que não identifica) | `checkIdentifier`: recusa ISIN de preenchimento ou de banco, o código SELIC do tipo como código do título, e ISIN ou código no caixa. O rótulo só vale com a fonte que o usa |
| 8 (campo vazio não apaga) | A edição é merge parcial: ausente não muda, nulo limpa só emissor e observações. Só o campo alterado muda de fonte |
| 10 (mesa editável) | Trocar a categoria muda o molde, não a mesa: a mesa só muda quando a pessoa manda |
| 11 (unir) | Os identificadores passam para o destino, que mantém nome, categoria e mesa; a origem sai. **Diverge:** a união também reaponta carteiras, livro, operações e atas, e pode ser desfeita |
| 11 (excluir só o criado à mão) | "Encerrar cadastro": só o criado à mão e sem uso; a vigência termina e o histórico fica |

- **Identificador com dono** é recusado, com o nome do dono e a sugestão de pedir a união.
- **Pendências da fila:** preencher o CNPJ do emissor ou o ISIN de uma cota fecha a pendência "Cota de fundo sem CNPJ"; decidir a proposta fecha "União de cadastros a decidir". A sincronização das cargas deixou de reabrir o que o cadastro já resolveu.
- **As 9 propostas de união** são decididas na ficha do instrumento: rejeitar vale na hora; unir abre o pedido de aprovação.
- **Não testado com dado real:** o reapontamento de referências foi exercitado só com cadastros de teste sem carteira nem lançamento.

### Fase B: emissores e grupos

Do sistema anterior só vieram os 15 CNPJs, sem nome, grupo, setor nem rating (seção "Emissores e grupos"). Tudo o mais nasce na plataforma.

- **Novo emissor e edição:** nome, grupo econômico, setor e rating público (nota, agência e data, sempre juntos). O CNPJ tem os dígitos verificadores conferidos, também no campo de emissor do instrumento.
- **Grupos econômicos:** criar, renomear e encerrar o vazio; a visão Grupos mostra os emissores de cada um.
- **Setor:** a lista é o eixo Setor de Cadastro › Classificações (decisão do usuário de 10/11/2026).
- **Emissor criado pelo instrumento:** gravar num instrumento um CNPJ que não está em Emissores cria o emissor sem nome e abre a pendência (decisão do usuário de 10/11/2026).
- **Pendência "Emissor sem nome":** fecha quando o emissor ganha nome. As 11 da carga continuam abertas, esperando o nome de cada um.
- **Ainda não há:** busca do nome na Receita ou na CVM (o nome é digitado), nem a exposição somada por grupo (é leitura da Operação, não do Cadastro).

### Fase C: fundos e classes

| Regra do pacote | Como ficou |
| --- | --- |
| 15 (o nome do fundo é o do cadastro) | O nome se edita na ficha; os nomes de cada fonte continuam listados, sem mudar |
| 16 (a gestora se identifica pelo CNPJ) | Todo prestador pede o CNPJ, com os dígitos conferidos. A gestora achada pelo nome pode ser confirmada sem mudar |
| Armadilha 1 e "Não trazer" (tipo de classe com aprovação) | Criar a classe já com o tipo é direto; mudar o tipo de uma classe existente abre pedido de aprovação |
| Armadilha 8 (classe sem CNPJ; subclasse não existe) | A classe continua identificada pelo ISIN, que pode ser acrescentado quando chega. Subclasse não foi construída: não há dado |

- **Ficha do fundo:** identificação, os seis prestadores, taxas e prazos de aplicação e resgate. Auditor, escriturador, distribuidor e prazos são campos novos (estavam vazios em todos os fundos do sistema anterior).
- **Classes:** nova classe, edição de nome e taxas, ISIN quando chega, encerramento com data e pedido de mudança de tipo.
- **Pendências da fila:** gravar taxa fecha "Taxas do fundo a confirmar"; confirmar ou trocar a gestora fecha "Gestora achada pelo nome" e "Fundo sem gestora"; a mudança de tipo aprovada fecha "Tipo de classe a confirmar". A sincronização das cargas não reabre o que o cadastro já resolveu.
- **Continua aberto, para decisão sua:** as taxas do XEQUE-MATE (0,2% de administração, 1,8% de gestão, 0,05% de custódia, possivelmente de teste), a gestora do HIGH Multiestratégia e a "classe" de preenchimento do FIDC HIGH BRAVE. Agora há onde resolver as duas primeiras; a terceira se resolve na própria fila.
- **Não muda sozinho:** a taxa da classe ainda não entra na receita de gestão do Dashboard, que lê a taxa do fundo.

### Fontes e correspondências (11/11/2026)

A correspondência de códigos do sistema anterior não tinha fonte nem vigência ("Divergências", item 2). Na plataforma ela tem, e a página Cadastro › Fontes e correspondências é onde se lê e se corrige.

- **Fontes:** onze contratos no catálogo, sete em uso (XML ANBIMA, memória de cálculo, sistema anterior, lançamento manual, BCB SGS, Focus e ETTJ da ANBIMA) e quatro previstas (CVM, B3/CETIP/SELIC, passivo e servicer).
- **Correspondências:** 553 vigentes na carga (instrumentos, fundos e classes), com busca pelo código ou pelo nome na fonte.
- **A saúde conta pela fonte da carteira.** As carteiras da reconstrução chegaram em arquivos do sistema anterior, mas cada uma guarda se veio do XML (501) ou da memória de cálculo (11.422).
- **A única linha sem par de hoje não se liga por correspondência:** é uma cota do FII HIGH (emissor 41.778.415/0001-78) na carteira do DAMA de 04/05/2026, de R$ 3.056.513,08, só com o ISIN de preenchimento. Falta decidir a classe (é uma das propostas de união "classe a confirmar").
- **Não testado com dado real:** ligar uma linha com código e reprocessar o arquivo, porque não há linha assim aberta.
## Papel novo nas carteiras (16/11/2026)

O usuário pediu que um ativo novo, ainda sem cadastro, levasse o analista direto ao cadastro,
sem que ele precisasse descobrir o passo a passo. A regra não muda: a ingestão **não cria**
instrumento sozinha (regras 2 e 7), e o papel sem par continua virando a pendência "Papel do
arquivo sem cadastro" no Backoffice. O que muda é o caminho até resolver:

- **A pendência abre o cadastro.** O botão do item passa a ser "Cadastrar o instrumento" e abre
  Cadastro › Instrumentos com o Novo instrumento já preenchido a partir da linha da carteira
  (`/cadastro/instrumentos?novo_da_carteira=…&linha=…&pendencia=…`).
- **O rascunho** sai de `GET /registration/instruments/draft`, sem gravar nada. Ele traz:
  - o nome do arquivo, ou nada quando a descrição é de preenchimento;
  - a categoria sugerida (`suggestCategory`);
  - o CNPJ do emissor;
  - os identificadores pelas mesmas regras da ingestão (`deriveIdentity`), com o ISIN suspeito
    descartado.

  O analista confere, pode deixar de usar um identificador e completa o resto.
- **O ciclo se fecha sozinho.** Instrumento criado ou identificador incluído publica o evento
  `cadastro.identificadores_incluidos`. A ingestão escuta e, em segundo plano, relê do mesmo
  bruto os XML cuja última execução deixou aquele papel sem par (regra 6). Cada releitura
  ressincroniza a fila, e a pendência some.
- **Limites:**
  - Linha sem nenhum código (ISIN de preenchimento, sem código) não casa sozinha. A tela avisa,
    e é preciso o código no arquivo.
  - A exportação do sistema anterior não é relida assim.

## Ficha por tipo, documentos e organização da ficha (16/11/2026)

Pedidos do usuário:

- **A lista abre em "Todos".** A seção deixa de abrir filtrada em "com pendência", e o chip
  "Todos" vem primeiro.
- **A ficha do instrumento em abas:** Resumo, Características, Documentos, Identificadores e
  Histórico, com a aba na URL e um resumo fixo no topo. Antes eram oito blocos corridos.
- **Ficha por tipo (divergência com o sistema anterior):** a ficha de crédito antiga tinha
  12 campos de texto livre e só dois registros, ambos só com o apelido. A nova parte dela e
  amplia, com a proposta aprovada pelo usuário: emissão, remuneração, partes, garantias e
  rating, mais os campos de cada tipo. O apelido continua sendo o nome do instrumento (regra
  18). Os campos e o modelo estão no adendo do ADR 0005.
- **Documentos do instrumento:** aba nova, no padrão dos documentos de pessoa.

# Pacote de migração: Cotistas

Resposta ao pedido de base "Cotistas". Cobre o cadastro de cotistas e as
movimentações do passivo (`lib/cotistas-*`), o extrato do cotista em PDF
(`lib/cotistas-pdf.ts`) e a concentração de cotistas. Os resgates programados
(`lib/resgates-*`) foram no pacote `controle` e só aparecem aqui onde tocam o
cotista.

- **Origem:** Sistema Asset em 13/11/2026, branch `main` sobre o commit `71a611b`.
- **Números conferidos no banco de produção** com um script só de leitura. Nada
  foi gravado.

**Resumo honesto: a base está vazia.**

| Tabela                  | Linhas |
| ----------------------- | ------ |
| `cotistas`              | **0**  |
| `cotista_movimentacoes` | **0**  |
| `fund_redemptions`      | **0**  |

A trilha de auditoria não registra nenhum cadastro de cotista, nunca. O módulo
existe (tela, cadastro, movimentações, posição, rentabilidade por cotista,
concentração, extrato em PDF), mas **não há dado a migrar**. O que o pacote leva
é o **desenho**, para o cadastro de Pessoas da plataforma nova não ter de ser
refeito, e o que **não** copiar.

`cotistas-pdf.ts` **não lê PDF**: ele **gera** o extrato do cotista a partir do
que está cadastrado. Não há leitura de lista de cotistas de arquivo nenhum.

## Arquivos que acompanham o pacote (pasta `cotistas/`)

| Arquivo                                                                              | O que é                                                                                                                                                                                                                           |
| ------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `codigo/schema-cotistas-trecho.prisma.txt`                                           | Os dois modelos: `Cotista` e `CotistaMovimentacao`                                                                                                                                                                                |
| `codigo/cotistas-types.ts.txt`, `cotistas-helpers.ts.txt`, `cotistas-actions.ts.txt` | O módulo inteiro                                                                                                                                                                                                                  |
| `codigo/cotistas-pdf.ts.txt`                                                         | O extrato do cotista (gerado, não lido)                                                                                                                                                                                           |
| `codigo/fund-cotistas-tab.tsx.txt`                                                   | A aba de cotistas do fundo                                                                                                                                                                                                        |
| `codigo/cotistas-caracterizacao.test.ts.txt`                                         | **Novo:** 8 testes de `computePosicoes` e `computeConcentration`, que não tinham teste. Rodaram e passaram (8 de 8) contra o código atual. Travam o comportamento de hoje, **defeitos incluídos e marcados**: não é especificação |
| `codigo/exportar-cotistas-plataforma.ts.txt`                                         | O script de exportação com proveniência e diagnóstico do documento (vazio, inválido pelo dígito verificador, repetido, tipo incoerente)                                                                                           |
| `exportacao/cotistas.json`                                                           | A exportação de hoje: contagens zeradas, 0 cotistas e a trilha de auditoria do passivo (12 eventos, com os números de conta mascarados)                                                                                           |

---

## 1. Regras de negócio

O módulo não tem seção própria no AGENTS.md; as regras abaixo estão no código.

| #   | Regra                                                                                                                                                                                                                                                                             | Origem                                        | Observação                                                                   |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- | ---------------------------------------------------------------------------- |
| 1   | **O cotista é uma pessoa, não um nome dentro do fundo.** Uma linha em `cotistas` por pessoa; as movimentações apontam para ela e carregam o fundo e a classe. O mesmo cotista em dois fundos é **uma** linha com movimentações nos dois.                                          | `cotistas-actions`                            | Nada impede cadastrar a mesma pessoa duas vezes (armadilha 1)                |
| 2   | **O documento é guardado só com dígitos**; a tela aceita com máscara. Precisa ter 11 ou 14 dígitos (`zDoc`). É opcional.                                                                                                                                                          | `cotistas-actions`, `validation`              | Não confere o dígito verificador, não é único e não é conferido contra PF/PJ |
| 3   | **A posição é calculada, não guardada.** Cotas líquidas = cotas aplicadas − cotas resgatadas, por fundo × classe. Valor = cotas líquidas × **última cota da carteira** da classe. Sem carteira da classe, a cota digitada na movimentação serve de reserva no detalhe do cotista. | `computePosicoes`, `buildCotaMapWithFallback` | —                                                                            |
| 4   | **Retorno do cotista** = (resgatado + distribuído + valor atual − aportado) ÷ aportado. **TIR** mensal pelos fluxos (aplicação negativa; resgate, distribuição e amortização positivos; o valor atual entra **hoje**), anualizada por (1 + r)¹² − 1.                              | `cotistas-helpers`                            | Fluxos agrupados por mês; a TIR é por bisseção                               |
| 5   | **Concentração por fundo × classe:** maior cotista, top 5 e HHI, sobre o total de **cotas cadastradas** (não sobre as cotas do fundo). Ao lado vai a cobertura: cotas cadastradas ÷ quantidade de cotas da última carteira.                                                       | `computeConcentration`, `fetchFundPassivo`    | A cobertura é o que diz se a concentração vale alguma coisa                  |
| 6   | **Na emenda memória → XML, as movimentações de cotista mudam de classe junto** com o resto dos registros por classe.                                                                                                                                                              | §20 (`memoria-calculo-actions`)               | É o único ponto em que outro módulo mexe em cotista                          |
| 7   | **Escrita pede `manage_cotistas`** (gestor, operacional; admin sempre). **Leitura é livre** para qualquer usuário autenticado, como todo o sistema (§3).                                                                                                                          | §3                                            | Ver a pergunta 9                                                             |
| 8   | **O extrato em PDF** sai com faixa, não com capa, marcado "confidencial", com a nota de que prevalece a posição do administrador.                                                                                                                                                 | §17                                           | —                                                                            |

---

## 2. Funções puras

| Função                                        | O que faz                                                                                                           | Teste                                        |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| `computePosicoes(movs, cotaPorClasse)`        | Posições por fundo × classe: cotas líquidas, valor, aportado, resgatado, distribuído, retorno simples, TIR a.a.     | `cotistas-caracterizacao.test` (5, **novo**) |
| `computeConcentration(holders, cota)`         | Lista ordenada, maior, top 5, HHI                                                                                   | `cotistas-caracterizacao.test` (3, **novo**) |
| `npv`, `irrMonthly`, `positionIrr` (privadas) | TIR mensal por bisseção, de −99,99% a 100% (expande a 1.000%). Sem troca de sinal, `NaN`, que vira 0 na anualização | sem teste. Ver o resumo abaixo               |

A TIR:

- usa fluxos mensais pelo mês-calendário da data (não pelo dia);
- o valor atual entra na data de hoje, não na data da carteira;
- desconta com o fluxo do primeiro mês no período 1, não no 0. Isso não muda a
  taxa, mas muda o VPL;
- um fundo sem troca de sinal nos fluxos mostra 0% em vez de "não se aplica".

**Vale portar:** a posição derivada das movimentações e a concentração com a
cobertura ao lado. **Não vale portar a TIR** como está: veja a seção 7.

---

## 3. Modelo de dados

### `cotistas` (0 linhas)

| Campo                                    | Significado                                                                    | Preenchido hoje |
| ---------------------------------------- | ------------------------------------------------------------------------------ | --------------- |
| `id`                                     | UUID                                                                           | —               |
| `name`                                   | Nome, texto livre, até 200 caracteres                                          | —               |
| `doc`                                    | CPF ou CNPJ, só dígitos, opcional, **não único**                               | —               |
| `person_type`                            | `pf` ou `pj` (padrão `pf`), escolhido à mão e não conferido contra o documento | —               |
| `profile`                                | `geral`, `qualificado` ou `profissional` (padrão `geral`)                      | —               |
| `suitability`                            | `conservador`, `moderado`, `arrojado` ou vazio                                 | —               |
| `email`                                  | E-mail, validado no formato                                                    | —               |
| `notes`                                  | Observações, texto livre                                                       | —               |
| `created_by`, `created_at`, `updated_at` | Quem cadastrou e quando; a última edição só tem a data, sem autor              | —               |

### `cotista_movimentacoes` (0 linhas)

| Campo                           | Significado                                                                                |
| ------------------------------- | ------------------------------------------------------------------------------------------ |
| `cotista_id`                    | O cotista (apagar o cotista **apaga as movimentações**, em cascata)                        |
| `fund_cnpj`, `class_key`        | Fundo e classe (`""` = sem classe). **Não há subclasse**                                   |
| `fund_name`                     | Nome do fundo **copiado** na digitação                                                     |
| `date`                          | Data da movimentação (uma só; não há data de cotização nem de liquidação)                  |
| `kind`                          | `aplicacao`, `resgate`, `distribuicao`, `amortizacao`, `come_cotas`                        |
| `quotas`, `value`, `cota_value` | Cotas, valor financeiro (sempre positivo; o sinal vem da espécie) e cota do dia (opcional) |
| `notes`                         | Observações (a tela não as preenche)                                                       |
| `created_at`                    | Quando foi lançada. **Sem autor**                                                          |

**Não existem:**

- endereço, telefone, KYC, PEP, situação cadastral;
- distribuidor, conta e ordem;
- grupo de cotistas, beneficiário final;
- contato ou documento anexo do cotista;
- ligação com o cadastro de fundos (quando o cotista é um fundo);
- posição informada pelo administrador ou escriturador.

### Onde mais aparece "cotista"

| Lugar                          | O que guarda                                                                                                                                                 | Linhas |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------ |
| `fund_redemptions.client_name` | O cliente do resgate, em texto livre, como na planilha de controle: "distribuidor + conta" (ex.: "XP INVESTIMENTOS ******…"). **Sem ligação** com `cotistas` | 0      |
| `fund_redemptions.pco_code`    | O "código PCO" da planilha                                                                                                                                   | 0      |
| `audit_logs`                   | 12 eventos do passivo em 22/09/2026 (6 de resgate, 6 de política de caixa), todos do FIDC HIGH. Três resgates de teste, cadastrados e apagados no mesmo dia  | 12     |

---

## 4. Dados lançados à mão

**Não há.** O cadastro, as movimentações e a fila de resgates estão vazios.

Quando houver, `scripts/exportar-cotistas-plataforma.ts` exporta, com
proveniência:

- quem cadastrou e quando (`created_by` e `created_at`). Não há "quem editou":
  só a data da última edição, e a trilha de auditoria registra "cadastrou" e
  "editou" **sem os campos**;
- o diagnóstico do documento.

**O texto livre sai com os números de 6 dígitos ou mais mascarados** (fica com os
3 últimos), porque a fila de resgates e a auditoria guardam o número da conta
do cliente no distribuidor.

---

## 5. Dados derivados (não se importam)

Recalculados a cada leitura e nada está gravado:

- a posição por cotista;
- o valor atual;
- o retorno e a TIR;
- a concentração (maior, top 5, HHI);
- a cobertura do cadastro;
- o painel do passivo (patrimônio, captação líquida, distribuído, por perfil,
  captação mensal, dez maiores).

---

## 6. Números de aceitação

A carga tem de reproduzir:

| Item                                                       | Valor                                      |
| ---------------------------------------------------------- | ------------------------------------------ |
| Cotistas                                                   | 0                                          |
| Movimentações                                              | 0                                          |
| Cotistas sem documento, com documento inválido ou repetido | 0, 0, 0                                    |
| Mesmo nome com documentos diferentes                       | 0                                          |
| Fila de resgates                                           | 0                                          |
| Eventos de auditoria do passivo                            | 12 (todos de teste, FIDC HIGH, 22/09/2026) |

Para as regras, o gabarito é o `cotistas-caracterizacao.test`: cotas líquidas,
valor, retorno simples e concentração sobre o cadastrado.

---

## 7. O que não trazer, e por quê

| Não trazer                                                 | Por que existia                                   | Trazer no lugar                                                                                                                                                        |
| ---------------------------------------------------------- | ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Documento opcional, sem dígito verificador e sem unicidade | Primeira versão                                   | O que a plataforma já tem: documento conferido, único e imutável                                                                                                       |
| `person_type` escolhido à mão                              | —                                                 | Derivado do documento (11 = PF, 14 = PJ), com "fundo" e "conta e ordem" como **papéis**, não como tipo de pessoa                                                       |
| Posição montada só da digitação                            | Não havia arquivo do escriturador                 | A posição vem do **escriturador** (ou do administrador). A movimentação digitada vira lançamento com fonte, e a diferença entre as duas vira pendência                 |
| Come-cotas e amortização que **não mexem nas cotas**       | Defeito                                           | O come-cotas reduz cotas; a amortização não reduz cotas, mas reduz o valor da cota (pacote de eventos de cota)                                                         |
| Concentração sobre o total **cadastrado**                  | Com o cadastro parcial, era o que dava para medir | Concentração sobre as cotas do fundo (escriturador). Se o cadastro estiver parcial, mostra a cobertura e não chama de "maior cotista" quem é só o maior **cadastrado** |
| TIR com fluxo mensal e valor atual "hoje"                  | —                                                 | TIR (XIRR) diária com o valor na data da carteira, no motor de performance                                                                                             |
| `fund_name` copiado na movimentação                        | —                                                 | Referência à classe; o nome sai do cadastro                                                                                                                            |
| Apagar o cotista apaga as movimentações                    | `onDelete: Cascade`                               | Pessoa não se apaga; o papel se encerra com vigência                                                                                                                   |
| `client_name` da fila de resgates em texto livre           | Espelho da planilha                               | Resgate ligado ao **papel de cotista** (pessoa × classe × distribuidor/conta)                                                                                          |
| Leitura aberta a todo usuário, sem máscara de documento    | Regra geral do sistema (§3)                       | Dado pessoal com permissão própria e documento mascarado na listagem                                                                                                   |

**É regra e deve vir:**

- uma pessoa, várias posições;
- posição e concentração sempre derivadas, nunca digitadas;
- a cobertura do cadastro ao lado da concentração;
- o extrato do cotista com a ressalva de que prevalece a posição do
  administrador.

---

## Respostas às perguntas específicas

**1. Quem é o cotista.** Há um cadastro de pessoa (`cotistas`), uma linha por
pessoa, com movimentações por fundo × classe. O mesmo cotista em dois fundos é
**uma** linha. Mas **nada impede** duas linhas para a mesma pessoa: o documento
é opcional e não é único. Na fila de resgates, o "cliente" é outro conceito, só
um nome (distribuidor + conta), sem ligação com o cadastro.

**2. A chave.** O sistema usa o UUID. O documento:

- é opcional;
- tem 11 ou 14 dígitos, **sem dígito verificador**;
- **não é único**;
- não é conferido contra PF/PJ.

Hoje são 0 cotistas, então 0 sem documento e 0 duplicados. O script de
exportação já mede esses quatro casos para quando houver cadastro.

**3. De onde vem a lista.** **Só digitada** na tela (Investor Relations ›
Cotistas). Não há importação de arquivo do administrador nem do escriturador, e
o XML ANBIMA de carteira não traz cotista. `cotistas-pdf.ts` gera o extrato; não
lê documento nenhum.

**4. Campos.** Existem:

- nome;
- documento;
- tipo (PF/PJ);
- perfil (geral, qualificado, profissional);
- suitability (conservador, moderado, arrojado);
- e-mail;
- observações.

**Nenhum está preenchido** (0 cotistas).

**Não existem:** distribuidor, conta e ordem, contato, endereço, telefone, KYC,
PEP, situação cadastral.

**5. Fundo da casa e conta e ordem.**

- **Fundo como cotista:** não há tratamento. Seria uma PJ com o CNPJ do fundo,
  sem ligação com o cadastro de fundos. A relação entre fundos da casa só existe
  do lado do **ativo** (a cota do FII HIGH na carteira do HIGH Multi, pacote
  `dashboard-geral`), nunca do lado do passivo.
- **Conta e ordem:** só aparece na fila de resgates, no texto "distribuidor +
  conta".

**6. Posição e histórico.** Não há posição gravada: ela é derivada de
`cotista_movimentacoes` (aplicação, resgate, distribuição, amortização,
come-cotas), por fundo × classe (sem subclasse), com uma data por movimentação.
São 0 movimentações. Não há posição do escriturador para conferir.

**7. Concentração.** Existe, em `fetchFundPassivo` (aba de cotistas do fundo e
relatório mensal):

- maior cotista, top 5 e HHI, **por fundo × classe**;
- sobre o **total cadastrado**, com a cobertura ao lado.

**Não existem:** dez maiores do fundo (o painel tem os dez maiores **da casa**,
por patrimônio), concentração por grupo, nem ligação com o risco de resgate. O
stress de resgate do risco é x% do PL e não lê os cotistas (pacote `controle`).

**8. Grupos de cotistas.** Não existem. Não há família, grupo econômico nem
beneficiário final.

**9. Quem pode ver.**

- **Ler:** qualquer usuário autenticado (a regra do sistema é "quem vê × quem
  altera").
- **Escrever:** pede `manage_cotistas` (gestor, operacional).
- **Máscara:** não há. O documento aparece inteiro na lista e no extrato.
- **Modo sem login:** com o modo ligado (`AUTH_DISABLED`), qualquer pessoa que
  alcance a URL vê os dados de cotista como administrador. O próprio código
  avisa disso (`lib/auth-mode.ts`).

**10. Armadilhas.**

1. **Duplicidade possível.** Sem documento obrigatório e único, a mesma pessoa
   pode virar duas linhas, e a concentração a contaria como dois cotistas.
2. **Come-cotas não reduz cotas** (teste "defeito: come-cotas e amortização não
   reduzem as cotas"). A posição de um cotista de FIM depois de maio e novembro
   ficaria maior do que é.
3. **Concentração sobre o cadastro parcial:** um cotista de 600 cotas num fundo
   de 10.000, sozinho no cadastro, aparece com 100% (teste "defeito").
4. **Data da posição × data da carteira:** o valor atual usa a **última cota da
   classe**, que pode ser de outro dia, e a TIR põe esse valor na data de hoje.
   No HGI ATIV, a última carteira é de 03/07/2026 (pacote `performance`).
5. **Cotista que zerou e voltou:** funciona (as cotas somam e subtraem pelo
   histórico), mas com cotas líquidas zero ele **some** da concentração
   (`net_quotas > 0`) e continua no detalhe do cotista com valor zero.
6. **A classe muda por baixo:** a emenda memória → XML move as movimentações de
   classe. Uma classe provisória (`MEMORIA-SENIOR-V`) que vire ISIN leva os
   cotistas junto. Um cotista lançado na classe errada antes da emenda fica na
   errada.
7. **Nome do fundo copiado** na movimentação fica velho quando o fundo muda de
   nome (§20, "nome do cadastro").
8. **Excluir o cotista apaga o histórico** em cascata, e a auditoria só diz
   "Excluiu o cotista X".
9. **Número de conta de cliente em texto livre** na fila de resgates e na
   auditoria: dado pessoal fora de qualquer campo controlado.

---

## O que o cadastro de Pessoas precisa carregar desde já

Para não refazer quando a posição chegar, na leitura deste sistema:

1. **O papel de cotista é pessoa × classe** (não pessoa × fundo): as
   movimentações daqui já são por classe, e o FII HIGH tem sete.
2. **Distribuidor e conta e ordem no papel:** o resgate da planilha identifica o
   cliente por "distribuidor + conta", não por CPF.
3. **Perfil de investidor** (geral, qualificado, profissional) e
   **suitability**, com data: são os dois campos que este sistema já tinha e que
   a tela de passivo agrupa.
4. **A ligação "esta pessoa é um fundo da casa"** (o CNPJ do fundo no cadastro
   de fundos), para a concentração e o AUM líquido de fundos da casa (pacote
   `dashboard-geral`) saírem da mesma relação.
5. **A cobertura:** quando a posição chegar do escriturador, o cadastro tem de
   permitir dizer quem é o cotista de cada linha. A linha sem pessoa vira
   pendência, não "maior cotista: desconhecido".

## Decisões pendentes (suas)

1. **A fonte da lista de cotistas:** escriturador, administrador ou digitação?
   Com que leiaute e frequência? Nada disso existe aqui.
2. **Quem vê dado de cotista** na plataforma nova, e com documento mascarado ou
   não.
3. **A planilha de controle do passivo:** os "Clientes-Resgatados" e o "Código
   PCO" de onde a fila de resgates foi desenhada. Ela está fora do sistema e é a
   única lista real de clientes que apareceu até agora.

---

## Construção (13/11/2026)

Não houve dado a migrar (0 cotistas, 0 movimentações). Veio o desenho.

Decisões do usuário (13/11/2026):

1. **Fonte da posição:** movimentações lançadas à mão, com fonte e autor; a posição é derivada
   delas. O arquivo do escriturador entra depois, pela ingestão, e a diferença vira pendência.
2. **Acesso:** permissão própria, `ver_passivo`, para nomes, documentos e movimentações; sem ela,
   o Passivo mostra os totais e a concentração sem nomes. O documento continua mascarado para quem
   não edita o cadastro.
3. **Papel de cotista:** pessoa × classe, com distribuidor, conta, perfil de investidor e
   suitability.

O que foi construído:

- **Cadastro › Pessoas:** o papel de cotista ganhou classe (do fundo do papel), distribuidor
  (uma PJ do cadastro), a conta no distribuidor (gravada só com os 3 últimos caracteres à vista),
  perfil de investidor e suitability com data. Fora do papel de cotista, esses campos são
  recusados. "Esta pessoa é um fundo da casa" já saía do CNPJ cruzado com o cadastro de fundos.
- **Operação › Backoffice › Passivo** (`investment/liabilities`, versão `1.0.0`):
  - movimentações do cotista (`shareholder_movements`): aplicação, resgate e come-cotas, com a
    data de cotização e a de liquidação; não se editam, anulam-se com motivo;
  - a posição derivada (`positions`) e a concentração (`concentration`) sobre as cotas da
    carteira do administrador, com a cobertura do cadastro ao lado;
  - as cotas do cotista nunca ficam negativas em nenhuma data, nem no lançamento nem na anulação.
- **A fila de resgates** pode apontar o papel de cotista de quem resgata (opcional; o cliente em
  texto continua).
- Capacidades `ver_passivo` e `gerir_passivo` (propostas, a confirmar) e duas métricas no
  catálogo.

Aceitação: os 8 testes de caracterização do sistema anterior, adaptados (os 6 que não eram
defeito valem igual; os 2 "defeito" estão invertidos), e o teste de ponta a ponta no banco local
com uma pessoa de teste: 1.000 cotas aplicadas, 400 resgatadas e 15 de come-cotas dão 585 cotas;
a R$ 6,87 da cota do DAMA, R$ 4.020,14; cobertura de 0,01% das cotas do fundo, marcada como
parcial.

### Divergências

- **O come-cotas reduz as cotas** (armadilha 2).
- **A concentração é sobre as cotas do fundo,** não sobre o total cadastrado (armadilha 3); com o
  cadastro parcial, o maior é só o maior conhecido e o HHI é um piso.
- **A amortização e o rendimento não são movimentação do cotista:** são eventos da cota
  (Backoffice › Eventos).
- **A TIR do cotista não veio** (seção 7): vai para o motor de performance, com fluxo diário e o
  valor na data da carteira.
- **O extrato do cotista em PDF não veio** nesta entrega.
- **Não construídos:** a importação do escriturador, a captação real no Dashboard (aplicações e
  resgates no lugar da variação de cotas), o resgate do maior cotista na Liquidez, a sub-aba
  Carteira › Passivo da página do fundo e a mudança da fila de resgates para esta página (ela
  continua na Liquidez).

### Pendências do usuário

- A fonte da lista de cotistas e o leiaute do escriturador.
- A planilha de controle do passivo ("Clientes-Resgatados" e "Código PCO"), a única lista real de
  clientes que apareceu.
- As capacidades `ver_passivo` e `gerir_passivo`.
- No banco local ficaram as pessoas "TESTE Cotista (desenvolvimento)" (o mesmo CPF de teste da
  entrega de Pessoas, de 11/11) e "TESTE Distribuidora (desenvolvimento)", com um papel de
  cotista no DAMA e três movimentações.

### Depois da construção (15/11/2026)

- **O maior cotista entra na cobertura de resgate da Liquidez.** O exigido passa a ser o maior
  entre o stress de 20% do PL, a fila prevista no prazo e o resgate total do maior cotista
  conhecido (as cotas de cada pessoa nas classes do fundo, das movimentações do Passivo, vezes a
  cota de cada classe). A execução diz qual dos três define o exigido; com o cadastro parcial, o
  maior cotista é um piso e a tela diz "conhecido". No DAMA, com a pessoa de teste: R$ 4.020,14,
  cadastro parcial.
- **A fila de resgates foi para Operação › Backoffice › Passivo** (aba "Fila de resgates"). A API
  continua a da Liquidez, que a lê na projeção do caixa; a Liquidez perdeu a aba de edição e
  aponta para o Passivo.

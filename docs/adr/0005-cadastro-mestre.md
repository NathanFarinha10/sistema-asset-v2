# 0005. Cadastro mestre e correspondência de identificadores

- Estado: aceita
- Data: 2026-11-03

## Contexto

No Sistema Asset, a identidade do ativo era o primeiro campo preenchido: ISIN, depois código, emissor, descrição. Isso trouxe três erros:

- o ISIN `BR0000000000` juntava papéis diferentes;
- o código 210100 vale para toda LFT;
- dois fundos com o nome "FIDC HIGH" foram tratados como um.

O cadastro mestre só veio na fase 1 da arquitetura (414 ativos), depois de tudo isso.

## Decisão

- **Instrumento, emissor, grupo econômico, pessoa, fundo, classe, subclasse, índice e curva têm identidade própria (UUID)**. Nenhum identificador de mercado é chave primária.
- Uma **tabela de correspondência** liga cada identificador de cada fonte à entidade, com vigência. Exemplos: o ISIN; o código CETIP; o ticker; o CNPJ; o código do administrador; o código da servicer.
- **Identificador de preenchimento não identifica:** `BR0000000000`, o código de tipo de título público e o nome igual.
- Cada campo do cadastro guarda a fonte e segue uma **regra de precedência por campo**. O vazio de uma fonte nunca vence o preenchido.
- **Unir e separar cadastros** são operações explícitas, com histórico e aprovação.
- O instrumento tem um **molde econômico** (fluxo programado, participação listada, cota de fundo, derivativo, ativo real e privado, caixa e financiamento) e uma **categoria** de mercado por cima.

## Consequências

- Posição, operação, preço e evento sempre apontam para o UUID; o código de mercado é atributo.
- Instrumento sem par na ingestão vira pendência ("sem par"), resolvida no fluxo Novo instrumento.
- A seção Cadastro deixa de ser vazia: é a bancada do dado mestre.

## Adendo (2026-11-10) — a escrita do cadastro, a união e a separação

Decisões do usuário em 10/11/2026, ao construir a escrita de Cadastro › Instrumentos.

- **Quem edita:** a capacidade `editar_cadastro` é do backoffice (Administrador, Operações e Controller). Os demais perfis só leem.
- **Editar campo e identificador vale na hora**, com autor e histórico. A edição é um fato novo na tabela bitemporal: fecha o conhecimento da versão anterior e abre a nova, com a fonte do campo alterado marcada como `manual`.
- **Unir e separar passam pelo segundo olho.** Abrem pedido em Atividades › Aprovações, e outra pessoa aprova. Quem pede nunca aprova o próprio pedido. A aprovação confere as regras de novo antes de executar.
- **A união reaponta as referências.** Na mesma transação, o que apontava para o cadastro que sai passa a apontar para o que fica: linhas de carteira do administrador, pernas do livro, operações da esteira e itens de ata. A classificação e a exceção de mesa só vêm quando o destino não tem a sua.
  - No livro (ADR 0003), a união muda só **qual cadastro representa o papel** na perna, nunca quantidade, valor ou data. É a única escrita sobre uma perna já gravada, e fica registrada.
  - `instrument_merges` guarda exatamente o que moveu: identificadores, versões e os ids reapontados por tabela.
- **Separar é desfazer uma união registrada.** Devolve à origem as referências que ainda estão no destino, os identificadores e as versões, como se ela nunca tivesse saído. O que nasceu no destino depois da união fica com ele.
- **Só une papéis do mesmo molde.** Molde diferente é categoria errada, e se corrige antes.
- **O cadastro criado à mão que ninguém usa se encerra;** o que veio de carteira se une a outro, porque voltaria na ingestão seguinte.

Fica para depois: dividir um cadastro que nunca foi dois (escolher identificadores e criar um instrumento novo com eles), que depende de reprocessar as carteiras para saber qual posição é de qual papel.

### Emissores e grupos (fase B, 2026-11-10)

- **O emissor se identifica pelo CNPJ**, com os dígitos verificadores conferidos. Nome, grupo econômico, setor e rating público são campos da versão, bitemporais.
- **Grupo econômico** tem identidade própria (UUID) e nome com vigência. Mover um emissor para um grupo é editar o emissor; o grupo só se encerra vazio.
- **O setor do emissor é um nó do eixo Setor das Classificações** (ADR 0012): uma lista só para instrumento e emissor.
- **Todo CNPJ de emissor gravado num instrumento existe em Emissores.** Se não existe, o emissor nasce só com o CNPJ, na mesma transação, e abre a pendência "Emissor sem nome" na fila do backoffice.
- **O emissor criado à mão e sem papéis se encerra;** o que veio da carga fica.

### Fundos e classes (fase C, 2026-11-11)

- **O fundo é o CNPJ; a classe é a unidade da carteira.** O fundo novo nasce com a classe única, salvo quando tem senioridade. A classe única não convive com outras classes abertas.
- **A ficha do fundo** ganhou auditor, escriturador e distribuidor, e os prazos de aplicação e de resgate (dias até a cotização e até a liquidação, em dias úteis ou corridos). **A classe** pode ter taxas próprias, que valem sobre as do fundo.
- **O prestador se identifica pelo CNPJ** (pacote, regra 16): nome sem CNPJ é recusado.
- **Confirmar sem mudar:** a pessoa pode marcar um grupo de campos como conferido (a gestora achada pelo nome). O valor fica, a fonte passa a ser manual e a pendência da fila fecha.
- **O tipo de uma classe existente muda por aprovação** (decisão do usuário de 11/11/2026; a inversão do FII HIGH no sistema anterior é o motivo). Aprovado, o tipo vale desde o início da versão da classe, porque é correção: o que se sabia antes continua consultável pela data de conhecimento.
- **Encerrar a classe** é terminar a vigência numa data; ela continua na estrutura do fundo. **O fundo criado à mão** que ainda não tem carteira, livro, operação nem obrigação se encerra.

### Fontes e correspondências (2026-11-11)

- **O contrato de cada fonte mora no código** (`shared/domain/sources.ts`), junto do leitor: fonte nova exige leitor novo, e por isso "Nova fonte" não é botão. A tela mostra o contrato e a saúde ao vivo (carteiras, chegadas, coletas, correspondências e pendências).
- **A precedência por campo é exibida, não editada.** Ela continua fixa nas regras das cargas e da ingestão; torna-se editável quando duas fontes disputarem o mesmo campo no dia a dia.
- **A correspondência se escreve no dono da entidade.** O instrumento recebe qualquer identificador; o fundo e a classe recebem o nome que uma fonte de arquivo dá a eles. A tabela de correspondência é a leitura única das três.
- **Linha de carteira sem par** se resolve criando a correspondência no instrumento e reprocessando o arquivo bruto (ADR 0007). A linha que não traz código nenhum não se resolve assim: precisa de decisão sobre qual papel ela é.

### Índices, curvas e calendários (2026-11-11)

- **A série nova é do SGS do Banco Central**, pelo número: o backend confere o número na fonte e guarda o histórico na hora, numa coleta gravada. A série do catálogo do código não se encerra pela tela; a criada à mão se encerra (deixa de ser coletada) e volta se for criada de novo.
- **Corrigir um ponto pede a aprovação de outra pessoa** (tipo `correcao_de_ponto`) e não reescreve o que a fonte publicou: a correção fica em `market_quote_corrections`, e vale a mais recente da data em toda leitura da série.
- **Curva e Focus não se editam:** a tela mostra a cobertura do que a ANBIMA e o BCB publicaram.
- **Feriados** (decisão do usuário): o nacional da ANBIMA continua calculado no código; a tela permite lançar feriado por praça. O lançado na praça `nacional` passa a contar nos dias úteis de prazos e SLAs calculados dali em diante (os prazos já gravados não mudam). `b3` e `sao_paulo` são registro, até um motor precisar delas.
- **Convenções de contagem** são um catálogo no código, com o que está em uso e o que é previsto.

### Pessoas (2026-11-11)

- **O cadastro nasce pela arquitetura nova** (decisão do usuário): PF e PJ, com a identidade no UUID e o documento (CPF ou CNPJ, com os dígitos conferidos) único quando existe. Os cotistas do sistema anterior entram depois, pelo protocolo (`docs/migracao/pedidos/cotistas.md`).
- **O documento é imutável:** entra quando faltava e não se troca. Documento digitado errado é outro cadastro.
- **Papel tem vigência** e pode ser de um fundo só; `contato` é sempre de outra pessoa. O papel não é deduzido do resto do cadastro: a tela só mostra, ao lado, onde aquele CNPJ já aparece (emissor, fundo da casa, prestador de fundo).
- **KYC** é situação, data, validade, risco e PEP, na versão da pessoa. "Vencido" não se grava: sai da validade. Quem só é contato não pede KYC.
- **Dado pessoal:** o CPF vai mascarado para quem não tem `editar_cadastro`, e baixar documento pede essa capacidade.
- **Sem documento, sem papel, KYC pendente e KYC vencido** são pendências calculadas na lista; ainda não abrem item na fila.

## Adendo de 27/11/2026: o Cadastro reorganizado e a ficha da gestora

**Contexto.** O usuário reorganizou a seção Cadastro e pediu o cadastro das gestoras dos fundos
internos do grupo. A gestora só existia como unidade da organização (nome e CNPJ, ADR 0012) e como
texto no fundo (`manager_cnpj`, `manager_name`).

**Decisão** (escolhas do usuário):

- **Cinco páginas, nesta ordem:** Gestoras, Fundos, Ativos, Entidades e Emissores e Prestadores. As
  três antigas só mudaram de nome (Fundos e Classes, Instrumentos, Emissores e Grupos), com os mesmos
  ids e rotas. Prestadores é nova e fica "em breve". **A aba Pessoas saiu** do Cadastro: a tela, mas
  não a API (`/registration/people`) nem os dados.
- **A gestora não ganha outra identidade.** O cadastro se pendura na unidade `gestora` da organização
  (`org_units`), que continua dona do nome e do CNPJ; criar e renomear é em Gestão › Organização. Uma
  identidade por coisa.
- **Três tabelas novas, só de acréscimo** (migration `manager_registry`):
  - `manager_profile_versions`, bitemporal (ADR 0004), com a fonte de cada campo: razão social,
    código CVM e ANBIMA, categoria na CVM (gestor de recursos, administrador fiduciário, ou os dois),
    ato de autorização e data, início das atividades, situação (ativa, suspensa, encerrada), site,
    e-mail, telefone, endereço e observações;
  - `manager_officers`, com vigência: os diretores que a CVM exige (gestão, compliance, risco e PLD)
    e, na opção "Outro", um cargo digitado (guardado como texto na coluna `role`; os contatos
    operacional e comercial saíram da lista em 27/11/2026, e a coluna não mudou, então não houve
    migration). **O diretor é um só por cargo, vigente**; o cargo digitado pode se repetir, e o texto
    não pode ser igual a um código. A mesma pessoa pode ocupar mais de um cargo;
  - `manager_documents`, no padrão dos documentos de pessoa e de instrumento: arquivo pelo hash
    (ADR 0007), com validade, retirado com motivo e nunca apagado.
- **Os fundos geridos não têm tabela:** saem do cadastro de fundos, pelo CNPJ da gestora.
- **Regras na gravação** (`utils/managerRules.ts`, puras e com teste): código CVM só de dígitos (até
  10), código ANBIMA alfanumérico, CEP de 8 dígitos, UF válida, site com forma de endereço, e
  autorização e início das atividades nunca no futuro.
- **Pendências calculadas pela API** (a gestora ativa; suspensa ou encerrada não pede nada): sem código
  CVM, sem diretor de gestão, de compliance ou de risco, documento vencido e documento a vencer (30
  dias). Ainda não abrem item na fila, e a tela deixou de mostrá-las (pedido de 27/11/2026).
- **O PL da gestora na lista** vem da visão da casa (Operação › Gestoras), pelo CNPJ: o Cadastro não
  soma posição (ADR 0008), e a casca junta os dois módulos.
- **Quem edita:** `editar_cadastro`; os demais perfis só leem.
- **Sem pacote de migração:** o sistema anterior só derivava a gestora dos fundos
  (`gestorasDosFundos`), então não há dado para trazer.

**Consequências.**

- O cotista, o devedor e a contraparte do sistema anterior ficam sem tela até o cadastro de pessoas
  voltar (provavelmente dentro de Entidades e Emissores). Os nomes de cotista na página de Passivo
  deixam de ser link.
- A busca global (Ctrl+K) passa a achar gestoras e deixa de achar pessoas.
- A ficha da gestora é a aba Cadastro da página da gestora em Operação (arquitetura de páginas).

## Adendo de 27/11/2026: Fundos com listagem, gestor, cronograma de taxas e documentos

**Contexto.** O usuário reorganizou a página Fundos do Cadastro (antes, "Fundos e Classes") e pediu
campos novos na ficha.

**Decisão** (escolhas do usuário):

- **Lista enxuta:** sai a busca, os filtros e a coluna de pendências; a coluna Classes mostra só as
  ativas; entra a coluna PL, que vem da visão da casa (o Cadastro não soma posição, ADR 0008; a casca
  junta os módulos). O nome do fundo é sempre em maiúsculas, na tela e na gravação.
- **Ficha:** o card Classes conta só as ativas; "Nova classe" fica só na aba Classes; a aba Fontes
  saiu e entrou Documentos.
- **Listagem** (`fund_versions.listing_venue`): bolsa (B3), balcão organizado (CETIP), balcão ou não
  listado. O `listed` antigo acompanha (verdadeiro em todos menos "não listado") e o fundo que só
  tinha `listed` lê como bolsa ou não listado. Qualquer listagem, menos "não listado", aceita ticker.
- **Gestor do fundo é um usuário** (`fund_versions.portfolio_manager_user_id`), escolhido entre os
  usuários ativos. É um campo da versão, bitemporal, com fonte própria. A gestora (empresa, por CNPJ)
  continua à parte.
- **Cronograma de taxas:** `fund_fee_types` (catálogo: os padrões nascem na primeira leitura e a pessoa
  cria outros, que renomeia e inativa) e `fund_fees` (por fundo ou classe: tipo, taxa % a.a., **base**
  cota patrimonial ou a mercado, mínimo mensal, **condição dos primeiros meses** com duração, taxa e
  mínimo próprios, e vigência). Há uma taxa vigente por tipo e escopo; para mudar, encerra-se a atual e
  registra-se outra. Nada se apaga.
- **Documentos do fundo** reaproveitam `fund_documents` (a mesma tabela dos documentos de fundo da
  Agenda), com arquivo pelo hash (ADR 0007), validade e retirada com motivo.
- **Migration** `fund_fees_listing_manager`, só de acréscimo.

**Consequências.**

- **As taxas simples da ficha** (gestão, administração e custódia, mais a performance, a máxima e a de
  saída) **seguem na ficha**, porque os cálculos de receita ainda leem delas. O cronograma novo guarda
  o detalhe; **ligar os cálculos ao cronograma fica para depois** (ver o adendo de hoje, mais abaixo,
  sobre o espelho).
- A fonte do campo do gestor (usuário) aparece no histórico da versão; a aba Fontes, que mostrava a
  fonte de cada campo e o nome do fundo em cada fonte, saiu da tela. Os dados continuam na API.

### Segundo adendo de 27/11/2026: tipo na lista, outros prestadores e formulário sem taxas

**Contexto.** O usuário pediu uma coluna com o tipo do fundo, a opção de adicionar prestadores que não
são os seis fixos, a saída do checkbox "Conferi a gestora" e a saída dos campos de taxa do formulário
("as taxas já são cadastradas na aba Taxas").

**Decisão.**

- **Tipo na lista:** a coluna Tipo mostra a classe ANBIMA da ficha (`fund_versions.anbima_class`: FII,
  Multimercado...), que passa a ter o campo "Tipo do fundo" no formulário. **Não se infere do código
  ANBIMA** (1353, 331...): o mapeamento não é conhecido, e a regra de dado 2 proíbe tratar código como
  identidade. Sem o campo preenchido, a célula fica vazia.
- **Outros prestadores:** `fund_extra_providers` (fundo, cargo digitado de 2 a 80 caracteres, CNPJ, nome e
  vigência). Os seis cargos fixos têm campo próprio e são recusados aqui (`CARGO_JA_TEM_CAMPO`); o CNPJ
  confere os dígitos; o mesmo cargo com o mesmo CNPJ não se repete vigente. Encerra-se com data, nunca se
  apaga. Fica fora de `fund_versions`: o conjunto é aberto e cada prestador tem vigência própria.
- **Formulário:** sem o checkbox de conferência da gestora (a gestora se confirma editando-a) e sem os
  campos de taxa. A taxa de gestão do fundo em estruturação segue indo na criação do fundo.
- **Espelho taxa → ficha:** ao registrar ou encerrar, no cronograma, a taxa **do fundo todo** de gestão,
  administração ou custódia, o valor normal (`taxa`) é gravado na versão do fundo (nulo, ao encerrar),
  para os cálculos de receita, que leem dali, não ficarem desatualizados. **O que não se espelha:** a
  condição dos primeiros meses, o mínimo mensal, a base e as taxas de classe. Se a ficha já tem o valor,
  nada se grava (`SEM_MUDANCA` é ignorado).
- **Migration** `fund_extra_providers`, só de acréscimo.

**Consequências.**

- O motor de receita ainda lê só a taxa simples: fundo com condição inicial ou mínimo mensal no
  cronograma gera receita pela taxa normal até o motor ler o cronograma. **Ligar o motor ao cronograma
  segue pendente.**
- Taxa que só existe na ficha (carga, estruturação) aparece em "Taxas fora do cronograma", na aba Taxas.

### Terceiro adendo (30/11/2026): condição inicial da taxa em degraus

**Contexto.** Muitos fundos têm uma condição até o mês 6, outra até o mês 12 e depois a regra
principal; a taxa só aceitava um período inicial.

**Decisão.**

- **Degraus** em `fund_fee_steps` (taxa, **até o mês N**, taxa % a.a. e/ou mínimo mensal). O mês é
  **cumulativo e contado do começo da taxa** (até o mês 12 inclui os 6 primeiros). Até 10 degraus, mês
  inteiro de 1 a 120, sem repetir mês; cada degrau pede a taxa, o mínimo, ou os dois. Depois do último
  vale a taxa normal da própria `fund_fees`. A taxa e os degraus nascem juntos (uma escrita só); para
  mudar, encerra-se a taxa e registra-se outra, como antes.
- **Migration** `fund_fee_steps`, só de acréscimo: a condição inicial de um degrau só que já existia
  (`initial_months`, `initial_rate`, `initial_min_monthly`) foi copiada como o primeiro degrau. **As
  colunas antigas ficam**, preteridas e sem uso (nada se apaga); a API não as lê nem as grava mais.
- **API:** `condicoes_iniciais` (lista de `ate_mes`, `taxa`, `minimo_mensal`) substitui
  `inicial_meses`, `inicial_taxa` e `inicial_minimo_mensal`, na entrada e na resposta.

**Consequências.** O espelho taxa → ficha segue só com a taxa normal; os degraus, como a condição
inicial antes deles, não vão para a ficha. O motor de receita continua sem ler o cronograma.

## Adendo de 16/11/2026: ficha por tipo e documentos do instrumento

**Contexto.** O usuário pediu campos próprios para cada tipo de ativo (o CRI tem
securitizadora, regime fiduciário, lastro e garantias que a debênture não tem) e uma aba de
documentos. A ficha de crédito do sistema anterior tinha poucos campos e quase nada
preenchido (pacote cadastro-mestre, `credito-monitor-types` e `fichas.json`).

**Decisão** (escolhas do usuário):

- **Ficha por tipo numa tabela só:** `instrument_profiles`, bitemporal, guarda `{ campo: valor }`
  e a fonte de cada campo. O catálogo de campos de cada categoria mora no código
  (`registration/instruments/utils/profileFields.ts`), que confere cada valor (tipo, lista,
  CNPJ). Campo novo não muda o banco; campo fora do catálogo é recusado.
- **Começa pela família de crédito:** CRI, CRA, debênture, CCB, CCI e nota comercial. Todos têm
  uma base comum, com emissão, remuneração, partes, garantias e rating. Cada tipo acrescenta os
  seus campos, como a securitizadora, a classe, o regime fiduciário e o lastro no CRI e no CRA.
- **Documentos do instrumento:** `instrument_documents`, no mesmo padrão dos documentos de
  pessoa e de fundo. O arquivo fica pelo hash (ADR 0007) e se retira com motivo, nunca se apaga.

**Consequências.**

- A ficha do instrumento ganha as abas Características e Documentos.
- Ainda não leem a ficha por tipo:
  - o motor de fluxo;
  - o cronograma de eventos;
  - o enquadramento.

  Quando passarem a ler, a ficha é a fonte declarada desses campos.

### Adendo (3/12/2026): o Resumo da ficha do ativo e a ficha de toda categoria

**Contexto.** O Resumo do ativo mostrava só o molde, a vigência e "onde é usado" (contagens de
linhas de carteira, pernas, operações e atas), que confundiam. O usuário pediu informações gerais
primeiro e depois as específicas, conforme o tipo: um crédito tem indexador, cupom, vencimento e
emissão; uma ação tem outras.

**Decisão.**

- O **Resumo** traz as _informações gerais_ (categoria, mesa, emissor com o nome do cadastro de
  emissores, identificadores, observações) e as _informações específicas_: o campo da ficha por tipo
  marcado como **essencial** (`essential`, no catálogo de `profileFields.ts`; `essencial` na API).
  O que falta aparece como "—", com o atalho para Características. "Onde é usado" e o molde saíram
  do Resumo; a API de `record` segue devolvendo `uso`.
- A **ficha por tipo passa a existir para toda categoria**: título bancário (CDB, LCI, LCA…),
  título público, cota de FII, de FIDC e de fundo, ação, opção, derivativo, caixa e crédito sem tipo
  próprio (usa a base de crédito). Continua sendo catálogo no código, sem mudar o banco (a tabela
  guarda `{ campo: valor }`), só cadastral: preço, posição, valor e rentabilidade vêm da carteira e
  dos motores.
- **Origem dos campos novos:** o sistema anterior não guardava ficha dessas categorias (só a de
  crédito e a de fundo investido), então o catálogo é proposta nova, a revisar com o usuário.

**Consequências.** O Resumo só fica cheio onde a ficha foi preenchida; as categorias novas partem
vazias, e a carga ou a digitação as preenche, com fonte e vigência. Os campos de fundo (gestor,
administrador, CNPJ) são texto por enquanto; ligar a cota ao cadastro de Fundos fica para depois.

### Adendo (4/12/2026): a ficha alimenta cálculo, então tem formato padrão, e vem pré-preenchida

**Contexto.** Taxa, rating e prazo de liquidez entram em conta de outros setores (taxa média da
carteira de um fundo, rating médio, escada de liquidez). Um campo que aceita "CDI + 1,2%",
"110% do CDI" e "13,5" no mesmo lugar não serve a esse fim. E boa parte dos campos já está no XML do
administrador ou na servicer, sem motivo para digitar de novo.

**Decisão.**

- **O que alimenta cálculo é número ou lista fechada, nunca texto.** Percentual é sempre em pontos
  percentuais (7,25 = 7,25%); prazo é sempre número de dias, com a contagem (úteis ou corridos) em
  campo próprio; indexador, agência, **nota de rating (escala nacional, de AAA a D)**, classificação
  do fundo, bolsa, UF, fator de risco e benchmark são listas. Texto livre fica só para o que
  descreve (devedor, lastro, estratégia, setor).
- **A remuneração tem uma gramática só.** `indexador` + `taxa` + `percentual_indice`: no prefixado,
  `taxa` é a taxa cheia ao ano; com indexador, `taxa` é o spread somado a ele e
  `percentual_indice` é o percentual do indexador (em branco vale 100%). `base_dias` diz a base da
  taxa (252 úteis, 365 ou 360 corridos). A tela mostra "Lê-se: IPCA + 7,25% a.a." para a pessoa
  conferir o que foi entendido. O swap deixa de ter "ponta ativa" em texto e passa a ter, em cada
  ponta, indexador, % do indexador e taxa. A **taxa média da carteira** é conta de motor
  (ADR 0008), que lê estes campos; nenhuma tela soma taxa.
- **O campo tem faixa e dependência.** O catálogo declara `min` e `max` (o percentual vai de 0 a
  1000, o spread aceita negativo, a participação não passa de 100) e `appliesWhen`: o `% do
indexador` não existe num papel prefixado, a ponta do swap só existe num swap. A API confere a
  ficha inteira (`FICHA_INCONSISTENTE`), inclusive a emissão depois do vencimento, e a tela
  esconde o campo que não se aplica e o limpa ao salvar.
- **A primeira carga é automática, e só ela (revisto em 4/12/2026, no mesmo dia).** Quando o
  instrumento ainda não tem ficha nenhuma, a primeira leitura dela grava como **primeira versão**
  o que as fontes abaixo já informam, com `fonte` por campo e sem autor. Não há etiqueta de origem
  nem aviso de divergência na tela: a origem mora no histórico da ficha. Depois disso **a ficha é
  do analista**: o que ele salva prevalece e as carteiras seguintes não mexem nela, nem para
  corrigir o que ele mudou nem para repor o que ele apagou (um XML que continue trazendo a taxa
  errada não a desfaz). A edição do analista é sempre a versão seguinte; uma vigência anterior à
  primeira versão parte dela. Se o conjunto da carga deixar a ficha inconsistente, nada entra.
  As fontes, na ordem de precedência: o **XML do administrador**
  (linha mais recente publicada do ativo: datas, indexador, taxa, % do indexador, valor de
  emissão; no título público, o tipo pelo código SELIC; na ação, a espécie pelo final do código;
  na opção, o tipo, o ativo-objeto e o exercício; na cota, o CNPJ do fundo e, se ele é da casa,
  gestor, administrador e custodiante pelo header do XML dele; no imóvel, o endereço) e, na CCI, da
  **servicer** (devedor, taxa, indexador, vencimento, montante, amortização). A precedência é
  declarada por fonte (regra de dado 3): servicer, depois XML. Só entra o que o catálogo aceita
  (CNPJ de zeros, indexador desconhecido e zero numérico não entram: regra de dado 2). A pessoa
  corrige o que o XML trouxe errado; o corrigido fica `manual`, com autor e data.

**Consequências.** Os campos de prazo do fundo (`cotizacao_resgate`…) mudaram de texto para
`*_dias`, e `ponta_ativa`/`ponta_passiva` para campos por ponta; como a ficha dessas categorias é
nova e estava vazia, não houve migração de dado. Ligar gestor, administrador e prestadores ao
cadastro (em vez de nome) segue pendente. A sugestão lê o XML publicado: uma carteira só da
memória de cálculo não sugere nada.

## Adendo de 24/11/2026: o quadro societário e a cadeia de participação

**Contexto.** O pacote do Real Estate Equity mostrou que o sistema anterior não liga o
empreendimento a nada que a carteira enxergue: nenhum dos 29 casa com uma posição, e a SPE e a
sócia só existem como texto livre. A arquitetura-alvo já previa o grafo de participação (fundo,
classe, ativo, SPE, empreendimento, unidade, com percentual opcional e vigência).

**Decisão** (escolhas do usuário):

- **Um cadastro por empreendimento.** O empreendimento é um instrumento de participação (mesa
  Real Estate, molde ativo real e privado) com a SPE na ficha (nome e CNPJ). A holding também é um
  instrumento de participação. Não há cadastro separado para a SPE.
- **O quadro societário é um fato com vigência**, na tabela `instrument_ownerships`: a lista dos
  sócios diretos do instrumento, trocada por inteiro (a lista substitui, a anterior fica no
  histórico). O sócio é outro instrumento do cadastro ou, se é de fora (um parceiro que não é
  ativo da gestora), só um nome. O percentual é opcional.
- **Percentual ausente nunca vale zero.** A fatia da HDI em cada holding não existe nos dados do
  sistema anterior (varia até dentro da mesma holding). O vínculo é gravado sem percentual, e a
  participação efetiva fica "incompleta" até alguém informá-lo. O look-through da planilha entra na
  ficha como valor informado, nunca como cálculo.
- **Regras na gravação** (`utils/ownership.ts`, puras e com teste): sócio com instrumento ou
  nome, nunca os dois; sem sócio repetido nem de si mesmo; percentual de 0 (exclusivo) a 100; soma
  até 100%; e sem ciclo na cadeia. Quadro que a fonte entrega errado (Life: 100,1%) vira pendência
  na carga, não dado gravado.
- **A posição do fundo não passa por aqui.** Quanto o fundo tem do papel vem da carteira; o quadro
  liga o papel aos donos dele.

**Consequências.**

- A ficha do instrumento de participação ganha a aba Participação e a ficha própria (natureza, SPE,
  cidade, participação informada).
- O grafo inteiro cabe em memória (um quadro por empreendimento, holding ou SPE). Se o volume
  crescer ou a consulta por sócio ficar lenta, a lista de sócios vira tabela própria sem mudar o
  contrato da API.
- A unidade (imóvel da aba Imóveis) ainda não se liga ao empreendimento por esta cadeia.

## Adendo de 04/12/2026: Prestadores saem do rascunho e Entidades e Emissores sai do Cadastro

**Contexto.** A aba Entidades e Emissores tinha pouco uso: o emissor é lido e analisado em
Operação › Emissores, e o Cadastro só repetia a lista. A aba Prestadores era um rascunho "em breve",
embora os fundos já guardem o administrador, o custodiante, o auditor, o escriturador, o
distribuidor e a agência de rating como CNPJ e nome.

**Decisão** (escolha do usuário: diretório e ficha própria).

- **Entidades e Emissores sai da barra.** A rota `/cadastro/emissores` e o módulo de tela
  `registration/issuers` do frontend foram removidos. A API (`/registration/issuers`) e os dados
  ficam; os atalhos que levavam à aba (a busca global e a pendência "Emissor sem nome") apontam para
  `/operacao/emissores`. Fica sem tela de Cadastro a edição do emissor e a resolução de "Emissor sem
  nome": volta quando houver quem a use.
- **O prestador é identificado pelo CNPJ** (pacote, regra 16). **Quem ele atende e em que função
  sai dos fundos** (`fund_versions` e `fund_extra_providers` abertos), sem tabela e sem cópia: o
  diretório lista o CNPJ que aparece em algum fundo ou que já tem ficha. CNPJ vazio ou inválido é
  ignorado (regra de dado 2).
- **A linha em `providers` nasce na primeira escrita** (ficha, contato, contrato ou documento) ou em
  "Novo prestador", com UUID e CNPJ único. Antes disso o prestador existe só pelos fundos.
- **A ficha é bitemporal** (`provider_profile_versions`, ADR 0004), com razão social, nome de uso,
  códigos CVM e ANBIMA, situação, site, e-mail, telefone, endereço e observações, e com a fonte
  (`fonte`, autor e data) de cada campo. O nome da ficha prevalece; sem ele vale o nome mais frequente
  nos fundos.
- **Contatos e contratos têm vigência.** O contato encerra-se por data de fim, não por exclusão. O
  contrato traz a função (as sete fixas ou texto livre em "outro"), fundo opcional (em branco vale
  para mais de um fundo), referência, início, fim (vazio é prazo indeterminado), aviso prévio de 0 a
  720 dias e nível de serviço. O estado é derivado: a iniciar, vigente, a vencer (30 dias),
  vencido ou rescindido. **Rescindir exige motivo** de ao menos 5 caracteres e fica com autor e data;
  o contrato continua no histórico. A regra de vigência foi promovida a `shared/domain/validity.ts`
  e também serve aos documentos da gestora.
- **Documentos por hash** (ADR 0007), com tipo e validade, que se retiram com motivo e nunca se
  apagam.
- **Sem pendências por ora.** A lista é enxuta, como Gestoras e Fundos, sem busca nem filtro.
- **API:** `/registration/providers`, chaveada pelo CNPJ de 14 dígitos; ler pede só estar
  autenticado e escrever pede `editar_cadastro`. **Tela:** `?prestador=<cnpj>&ficha=<aba>`, com seis
  abas (Resumo, Contatos, Contratos, Fundos atendidos, Documentos e Histórico).

**Consequências.**

- Cinco tabelas novas (migration `20261204185942_provider_registry`): `providers`,
  `provider_profile_versions`, `provider_contacts`, `provider_contracts` e `provider_documents`.
- Ligar o fundo ao `providers` por chave estrangeira (em vez de CNPJ e nome no próprio fundo) segue
  pendente; o CNPJ faz a ligação.
- Contrato por fundo já aparece na ficha do prestador; a ficha do fundo ainda não o mostra.

## Adendo de 11/12/2026: Ativos › Emissores sai da Operação

**Contexto.** Depois do adendo de 04/12/2026, o emissor só tinha tela em Operação › Ativos ›
Emissores, como visão da página Ativos. O usuário pediu para tirar a visão e o seletor Ativos ·
Emissores, deixando o emissor "só no Cadastro". O Cadastro, porém, já não tinha a página. Perguntado,
o usuário escolheu **ficar sem tela de emissor por ora**, em vez de recriá-la no Cadastro.

**Decisão.**

- **Saem a visão Emissores, as rotas `/operacao/emissores` e `/operacao/emissores/:id/:aba`, o tipo de
  entidade Emissor e o grupo "Emissores" da busca global.** A página Ativos abre direto na lista.
- **A API (`/registration/issuers`) e os dados ficam**, assim como a regra de que todo CNPJ de emissor
  gravado num instrumento existe no cadastro e abre a pendência "Emissor sem nome".
- **Fica sem tela a leitura e a edição do emissor** (nome, grupo, setor, rating), e a pendência
  "Emissor sem nome" passa a abrir a lista de Ativos, sem lugar onde resolver. Volta quando houver
  quem a use, provavelmente como página de Cadastro.

## Adendo de 16/12/2026: a estrutura do fundo se chama subclasse

- **Nomenclatura oficial:** as estruturas do fundo como sênior, mezanino e subordinada são **subclasses**, e não classes. Tudo que o usuário lê (telas, relatório em PDF, Excel, mensagens de erro, descrições da API e documentação) passou a dizer "subclasse" onde antes dizia "classe" do fundo.
- **Fica como está:** "**classe única**" (termo da CVM e nome que vem de importações), "**classe de ativo**" (a taxonomia de ativos), "classe ANBIMA" e "classe de cotas". Como a taxonomia de ativos já tinha "subclasse de ativo", sempre que o texto falar da taxonomia, a palavra vem por extenso: "subclasse de ativo".
- **Não mudou, de propósito:** o código (`FundClass`, `classId`), as tabelas, os campos e parâmetros do contrato da API (`classe`, `classe_id`, `classes`) e os caminhos de URL da tela (`/classes/`, `?classe=`). Trocá-los quebraria links salvos e o contrato com quem consome a API; entra numa entrega à parte, se for desejado.

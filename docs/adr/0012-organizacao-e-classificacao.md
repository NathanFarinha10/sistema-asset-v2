# 0012. Organização, mesas, classes de ativo e papéis como dado

- Estado: aceita
- Data: 2026-11-05

## Contexto

O gestor precisa configurar a casa sem depender de código. Hoje não consegue, por quatro motivos:

- **As mesas são uma lista fixa.** Estão no `docs/plano/navegacao.json` (crédito, real estate,
  renda fixa, renda variável, derivativos) e no campo `mesa` do instrumento, digitado.
- **Não há organograma.** As gestoras do grupo, as áreas, as pessoas e os cargos não existem
  no sistema. As filas de Atividades usam uma lista fixa de áreas (`shared/domain/areas.ts`).
- **Não há classificação de investimento.** Na visão de portfólio, a casa precisa agrupar
  exposição como uma grande gestora faz. A BlackRock usa classe de ativo e subclasse, com
  estratégia, região e liquidez em eixos à parte. A palavra "classe", porém, já é a classe do
  fundo da RCVM 175 (sênior, mezanino, subordinada).
- **Há só cinco papéis** (Administrador, Gestão, Mesa, Risco e compliance, Backoffice). A
  esteira de uma gestora grande tem mais funções: analista de investimentos, trader, diretor
  de risco e outras, com segregação entre quem aprova, quem executa e quem liquida.

Decisões do usuário em 05/11/2026:

- As gestoras são duas por enquanto: HIGH ASSET e HIGH GESTÃO E INVESTIMENTOS.
- As mesas atendem o grupo, mas pode haver mesa ligada a uma gestora.
- Uma pessoa pode estar em mais de uma mesa e de uma gestora.
- Um fundo pode ser gerido por várias mesas.
- O mesmo ativo pode ser de mesas diferentes em fundos diferentes.
- O nome do novo conceito é "classe de ativo", e a classificação ANBIMA e CVM do fundo
  aparece ao lado da da casa.
- O comitê aprova com o Diretor de Gestão e/ou o Gestor do fundo e com o Diretor de Risco e
  Compliance.
- Administrador e Gestão editam organograma e classificação, sem aprovação de uma segunda
  pessoa.
- O sistema anterior não tem nada equivalente, então não há pacote de migração.

## Decisão

### 1. A estrutura organizacional é dado (Gestão › Pessoas, módulo `management/people-org`)

- **Níveis:** Grupo › Gestora › Área › Mesa. As áreas são Investimentos, Risco e compliance,
  Operações, Comercial e RI, e Corporativo; a mesa só existe dentro de Investimentos.
- **Cada unidade tem nome editável com histórico**, bitemporal (ADR 0004): renomear ou mudar
  de lugar não apaga o que era.
- **A mesa pertence ao grupo** e pode, opcionalmente, ser ligada a uma gestora.
- **Pessoa e unidade se ligam em N:N**, com cargo e período. Sair de uma mesa fecha o
  período; nada se apaga.
- **O cargo é cadastro editável.** A lista inicial:
  - CIO e diretor de gestão;
  - gestor de portfólio;
  - analista de investimentos;
  - analista de crédito;
  - analista de real estate;
  - trader;
  - diretor de risco e compliance;
  - analista de risco e compliance;
  - analista de operações;
  - controller;
  - comercial e RI;
  - jurídico;
  - dados e tecnologia.
- **Quem edita:** a capacidade `editar_organizacao`, de Administrador e Gestão, sem quatro
  olhos.

### 2. Mesa é nome livre mais especialidade

- O **nome** da mesa é dado. A **especialidade** é código, porque é ela que traz as
  ferramentas: o rating de CCI vem com crédito com lastro, os empreendimentos vêm com real
  estate.
- **Especialidades iniciais**, inspiradas nas plataformas da BlackRock na escala da Highpar:
  - crédito privado e estruturado;
  - renda fixa e caixa;
  - ações e fundos listados;
  - real estate;
  - private equity e participações;
  - multiestratégia e alocação;
  - derivativos e hedge.
- **As cinco mesas de hoje viram os primeiros registros.** No `navegacao.json`, o que hoje é
  lista de mesas passa a ser a lista de especialidades com as suas ferramentas.
- **A rota fica igual**, `/operacao/mesas/:mesa`, e o `:mesa` passa a ser o identificador da
  mesa cadastrada. O seletor de mesa da faixa lê as mesas do grupo.

### 3. O que se atribui a uma mesa

- **Pessoas**, com cargo (item 1).
- **Fundos, em N:N.** Cada ligação diz o papel da mesa (`responsável` ou `participante`) e,
  quando houver, a parcela que ela gere.
- **Posições, por regra com exceção.** A classe de ativo define a mesa padrão (todo "crédito
  estruturado" é da mesa de crédito). A exceção é por fundo e ativo, porque o mesmo CRI pode
  ser de uma mesa num fundo e de outra noutro fundo.
- **O campo `mesa` do instrumento deixa de ser digitado** e passa a sair da regra. Até a
  regra existir, o valor de hoje vale como padrão, marcado como herdado.

### 4. Classificação de investimento (Cadastro › Classificações, módulo `registration/classifications`)

- **O nome é sempre "classe de ativo", por extenso.** No código, `assetClass`. A palavra
  "classe" sozinha continua sendo a classe do fundo (`fundClass`).
- **A classificação tem eixos, não uma árvore só:**
  - classe de ativo › subclasse, em árvore (renda fixa, crédito privado, ações, ativos reais,
    private equity, multiestratégia, caixa e liquidez);
  - estratégia (renda, ganho de capital, hedge, liquidez);
  - listagem (listado ou privado);
  - indexador;
  - setor;
  - região e moeda.
- **A categoria do instrumento sugere a classe de ativo.** Cada ativo pode ter exceção, com
  fonte e autor (regra de dado 3).
- **O fundo recebe a classificação do mandato.** A classificação ANBIMA e a classe da CVM
  aparecem ao lado.
- **A classificação é dado versionado** (metodologia, ADR 0008). Mudar a árvore gera versão
  nova, e cada relatório de exposição guarda a versão que usou.

### 5. Cargo, papel e escopo são coisas diferentes

- **Cargo** é o que a pessoa é no organograma (item 1).
- **Papel** é o que ela pode fazer no sistema; ele dá as capacidades. Os papéis passam a ser:
  - Administrador;
  - Diretor de gestão;
  - Gestor de portfólio;
  - Analista de investimentos;
  - Trader;
  - Diretor de risco e compliance;
  - Analista de risco e compliance;
  - Operações (backoffice);
  - Controller;
  - Comercial e RI;
  - Desenvolvimento (acrescentado em 16/11/2026: dá a entrada no Painel de Desenvolvimento,
    sem capacidade própria; ver o adendo do ADR 0009).
- **Escopo** é sobre o que o papel vale: gestora, mesa e fundos.
- **Mudança dos papéis atuais:**
  - "Gestão" vira Diretor de gestão;
  - "Mesa" vira Gestor de portfólio;
  - "Risco e compliance" vira Analista de risco e compliance;
  - "Backoffice" vira Operações.
    O Administrador pode ajustar cada pessoa depois.
- **Cada passo da esteira vira uma capacidade:**
  - originar;
  - analisar e emitir parecer;
  - submeter ao comitê;
  - aprovar no comitê;
  - checar enquadramento antes da operação;
  - emitir ordem;
  - executar e ratear;
  - liquidar e conciliar;
  - aprovar evento e preço manual;
  - fechar o dia.
- **O comitê aprova** com o Diretor de gestão e/ou o Gestor do fundo e com o Diretor de risco
  e compliance.
- **Segregação de funções** (arquitetura-alvo › Segurança):
  - quem aprova não executa a mesma operação;
  - quem executa não liquida;
  - estorno e preço manual pedem uma segunda pessoa.
- **As filas de Atividades passam a seguir o organograma:** cada área e cada mesa tem a sua
  fila, no lugar da lista fixa de `shared/domain/areas.ts`.

## Consequências

- **O gestor configura a casa na tela:** gestoras, áreas, mesas, pessoas, cargos e o que é
  de cada mesa. O mesmo vale para a classificação.
- **Mesas, filas e o filtro por mesa em Operação passam a ler dado, não constante.** O
  seletor de mesa e a faixa de Operação ficam dinâmicos.
- **Um módulo novo em `registration`:** `classifications`, que complementa a lista do ADR 0006.
- **Uma página nova em Cadastro:** Classificações (`/cadastro/classificacoes`), no
  `navegacao.json`. Em 16/11/2026 ela foi para o Painel de Desenvolvimento
  (`/desenvolvimento/classificacoes`; ADR 0009, adendo).
- **Construção em três fases:**
  1. organograma, cargos, ligações de pessoas e de fundos às mesas, mesas dinâmicas e os
     papéis novos com a matriz de capacidades atual;
  2. classificação de investimento e a regra mesa × classe de ativo, com exceção por
     posição;
  3. as capacidades da esteira, construídas junto com a esteira (F3). **Feita em 09/11/2026**
     (pacote `esteira-e-comite`): uma capacidade por etapa (`esteira_solicitar`,
     `esteira_analisar`, `esteira_pretrade`, `esteira_aprovar`, `esteira_ordem`,
     `esteira_conferir`), mais `gerir_comite` e `definir_alcada`. A segregação é bloqueio:
     quem solicita não aprova sem o comitê, quem aprova não registra a ordem, quem registra a
     ordem não confere. O quórum do comitê é o Diretor de risco e compliance e mais o Diretor de
     gestão ou o Gestor de portfólio. Ficam para depois as capacidades de rateio, liquidação,
     evento, preço manual e fechamento do dia, que nascem com as suas telas.
- **Cada fase que mexe no banco passa por migration aprovada pelo usuário.**

## Adendo de 24/11/2026: a mesa deixa de ter página de trabalho

A Visão das Mesas e as páginas em `/operacao/mesas/:mesa` saíram da navegação, e com elas o
seletor de mesa da faixa e a rota `:mesa` descritos acima. A mesa continua sendo **dado**
cadastrado em Gestão › Organização, com especialidade, e serve de taxonomia do instrumento e de
escopo de acesso. O que vivia na mesa de Real Estate virou a página Real Estate Equity, em
Operação › Monitoramento (`/operacao/real-estate-equity`). Se uma mesa voltar a ter ferramentas
próprias, elas entram como páginas de Monitoramento, pelo protocolo de migração.

## Adendo de 26/11/2026: as filas de Atividades são quatro áreas de equipe, e a mesa é etiqueta

A decisão deste ADR de que "as filas de Atividades passam a seguir o organograma" (cada área e cada
mesa com a sua fila) **não foi adotada**. A decisão do usuário, nesta data:

- **Quatro áreas de equipe, fixas, para todas as atividades:** Análise, Monitoramento, Gestão e
  Backoffice (`shared/domain/areas.ts`). Cada atividade cai numa delas. Risco e compliance,
  Comercial e as cinco filas de mesa deixam de existir como fila.
- **A mesa é etiqueta, não fila.** A atividade guarda as mesas num campo próprio (`desk_slugs`, o
  slug da mesa da organização, unidade do tipo `mesa`). A etiqueta não muda a fila nem o
  responsável. Ela guiará um dashboard de visualização por mesa, que vem depois.
- **De onde vem a etiqueta:** automática e editável. Vem do ativo ou do fundo da atividade (as
  atividades da esteira levam a mesa do ativo; as pendências da servicer, a mesa de crédito) e
  quem trabalha o item pode trocar ou tirar (`etiquetar`, com evento `mesas_alteradas` no
  histórico). Quem cria uma tarefa à mão escolhe as mesas, se quiser. A mesa que não existe na
  organização é recusada (`MESA_INVALIDA`).
- **Para onde vai cada origem** (`docs/migracao/pacotes/filas-de-atividades.md`): Backoffice recebe
  ingestão, cadastro, conciliação, liquidação, a conferência e o pré-trade da esteira, o
  enquadramento e a agenda de auditoria, regulatório, operacional e financeiro; Análise, a etapa de
  análise da esteira e os novos ativos; Monitoramento, o lastro de CCIs (carga da servicer) e a
  agenda de análise e rating; Gestão, a aprovação e a ordem da esteira, os comitês e a agenda de
  assembleia, contratual e outros. O pré-trade, o enquadramento e o regulatório, que eram de Risco e
  compliance, foram para o Backoffice por decisão do usuário.
- **A mesa continua sendo dado da organização** (nome e especialidade em Gestão › Organização),
  taxonomia do instrumento e escopo de acesso. O que mudou é só o que ela é na fila.
- **Dados já gravados** foram passados para a nova divisão por `npm run task:reclassify-areas`
  (simula; `--aplicar` grava): item, recorrência, série da agenda e solicitação vão para a área
  nova, a mesa antiga vira etiqueta, e cada item ganha o evento "área alterada". Nada se apaga.

## Adendo de 09/12/2026: a mesa sai do sistema

A decisão do usuário, nesta data: **a mesa deixa de existir no sistema.** Ela só classificava: a
mesa de uma posição era função da classe de ativo (a regra "classe → mesa"), com exceção por fundo e
ativo, e não bloqueava, liberava nem aprovava nada. Não havia limite, alçada ou resultado por mesa.
Quem decide e responde é o fundo e a pessoa: o mandato do fundo define o que se pode comprar, o
Gestor de portfólio decide e o comitê aprova.

- **Sai do código, da API e da tela:** o campo `mesa` do instrumento e do ativo da esteira; a regra
  mesa × classe de ativo e a exceção por posição; a ligação de fundos a mesas; a etiqueta de mesa
  das atividades e a ação `etiquetar`; o filtro por mesa; a exposição e o stress por mesa; o escopo
  de acesso `DESK`; e o tipo `mesa` do organograma, que passa a ser Grupo › Gestora › Área.
- **Entra no lugar:** a exposição **por classe de ativo** (métrica `exposicao_por_classe_ativo`
  no catálogo, no lugar de `exposicao_por_mesa`). A "recomendação da mesa" da esteira é só
  "recomendação". Os donos de métricas que eram "Gestor da mesa de real estate" passam a ser
  "Gestor de portfólio".
- **Nada se apaga.** Foi uma migration mínima (`20261209150000_instrument_desk_optional`): a coluna
  `desk` das versões do instrumento deixou de ser obrigatória. As tabelas de mesa, as etiquetas já
  gravadas, o evento `mesas_alteradas` e as unidades `mesa` do organograma ficam no banco, sem uso
  e fora das telas. Uma limpeza física, se vier, é outra decisão, com migration própria.
- **Quando a mesa voltar:** só se a casa tiver equipes com orçamento de risco, resultado ou alçada
  próprios. Aí ela volta como **responsabilidade e limite**, com ADR, e não como classificação.
- Este adendo substitui o que os adendos de 24/11 e 26/11 dizem sobre a mesa ser dado, etiqueta e
  escopo. A divisão das filas em quatro áreas de equipe continua valendo.

## Adendo de 15/12/2026: sem alçada, e o Parecer do gestor

- **A alçada por fundo deixa de existir.** A decisão de levar a aprovação ao comitê passa a ser de
  quem solicita a operação (`levar_ao_comite`, desmarcado por padrão); o peso da operação no PL é
  só informação. A capacidade `definir_alcada` e as rotas `/approval-limits` saíram. A tabela
  `trade_approval_limits` e as colunas antigas de `trade_operations` ficam como história (nada se
  apaga); `approval_limit_pct` passou a aceitar nulo.
- **Duas capacidades novas:** `solicitar_parecer_gestor` (Administrador, Operações, Trader,
  Analista de investimentos, Diretor de gestão e Gestor de portfólio) e `assinar_parecer_gestor`
  (só o Gestor de portfólio). O parecer do gestor é um documento livre, assinado só por ele,
  pedido a partir de uma boleta, de uma operação ou avulso; assinado, não muda.
- **A pauta da ata e o parecer são texto livre** (documento TipTap guardado como JSON; o backend
  valida o envelope e o tamanho, e a tela nunca injeta HTML). A ata em PDF sai pela impressão do
  navegador, sem biblioteca de PDF no servidor.

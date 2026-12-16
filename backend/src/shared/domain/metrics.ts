/**
 * Catálogo de métricas (ADR 0008): todo número exibido tem nome, fórmula, unidade, fonte e
 * dono, e duas telas que mostram o mesmo número leem a mesma métrica. Nasce com os números do
 * Dashboard Geral (pacote dashboard-geral), que no sistema anterior tinham definições
 * diferentes em telas diferentes. Uma métrica nova entra aqui antes de entrar numa tela.
 */

export type MetricUnit = 'BRL' | 'pct' | 'pct_aa' | 'quantidade' | 'dias' | 'razao';

/** O selo do dado que a tela mostra junto do número (DESIGN.md). */
export type MetricSeal = 'oficial' | 'gerencial' | 'estimado' | 'manual';

export interface Metric {
  id: string;
  name: string;
  /** O que o número responde, numa frase. */
  definition: string;
  formula: string;
  unit: MetricUnit;
  /** De onde vêm as entradas. */
  source: string;
  /** Quem responde pela definição. */
  owner: string;
  /** Onde é calculada: o motor e a versão. */
  engine: string;
  seal: MetricSeal;
  /** As telas que a mostram. */
  screens: string[];
  /** O que a métrica não é, quando o sistema anterior confundia. */
  notes: string[];
}

export const METRICS: Metric[] = [
  {
    id: 'aum_bruto',
    name: 'AUM bruto',
    definition: 'O patrimônio sob gestão da casa numa data, somando o PL de cada subclasse.',
    formula:
      'Σ PL da carteira vigente de cada subclasse (a mais recente em ou antes da data, de qualquer fonte).',
    unit: 'BRL',
    source: 'Carteiras do administrador (XML ANBIMA) e memória de cálculo',
    owner: 'Controller',
    engine: 'investment/funds › bigNumbers.grossAumAt 1.0.0',
    seal: 'oficial',
    screens: ['Dashboard Geral › Asset', 'Gestão › Gestoras'],
    notes: [
      'Conta duas vezes a cota de um fundo da casa dentro de outro (decisão de 09/11/2026: a capa mostra só o bruto).',
      'A evolução (gráfico de área) repete a mesma conta no fim de cada mês e na data pedida, a casa inteira ou uma gestora (`aumEvolution`); nada se deduz de diferença entre fotos.',
      'Soma carteiras de dias diferentes; a tela declara a janela e a idade de cada subclasse. Não há corte por idade.',
      'Não é a soma das posições (Gestão › Ativos), que exclui a receber e a pagar.',
    ],
  },
  {
    id: 'aum_variacao',
    name: 'Variação do AUM bruto',
    definition: 'Quanto o AUM bruto mudou contra 30 dias, o fim do ano anterior e 12 meses.',
    formula: 'AUM bruto na data − AUM bruto na data de comparação, pela mesma regra.',
    unit: 'BRL',
    source: 'Carteiras do administrador e memória de cálculo',
    owner: 'Controller',
    engine: 'investment/funds › bigNumbers.aumChange 1.0.0',
    seal: 'oficial',
    screens: ['Dashboard Geral › Asset', 'Gestão › Gestoras'],
    notes: [
      'Antes da primeira carteira da base não há variação: seria só a entrada de dados.',
      'Por gestora, a variação em 12 meses sai do mesmo AUM, repetido 12 meses antes (`managerGrowth`).',
    ],
  },
  {
    id: 'variacao_pl_carteira',
    name: 'Variação do PL da carteira',
    definition: 'Quanto o PL da subclasse mudou contra a carteira anterior da mesma subclasse.',
    formula: 'PL da carteira ÷ PL da carteira anterior da mesma subclasse − 1.',
    unit: 'pct',
    source: 'Carteiras do administrador e memória de cálculo',
    owner: 'Controller',
    engine: 'investment/funds › dayPortfolio.plVariationPct 1.0.0',
    seal: 'oficial',
    screens: ['Gestão › Fundos › Carteira › Posição do dia'],
    notes: [
      'Muda também com aporte e resgate: não é retorno (o retorno sai da cota ajustada).',
      'Sem carteira anterior da subclasse não há variação.',
    ],
  },
  {
    id: 'resultado_acumulado',
    name: 'Resultado acumulado e rentabilidade acumulada da posição',
    definition:
      'Quanto a posição vale a mais ou a menos que o custo médio histórico das quantidades que estão na carteira, em reais e em %. A soma das posições é o Resultado acumulado total da carteira.',
    formula:
      'Resultado = valor de mercado da linha − custo médio × quantidade; rentabilidade = valor de mercado ÷ (custo médio × quantidade) − 1. Custo médio: ponto de partida (o preço médio que o analista informou, na data-base dele; sem ele, o PU de compra do arquivo, ou PU da primeira carteira publicada da subclasse em que o ativo aparece; compra confirmada no dia da entrada vale pelo preço dela) + compras confirmadas, ao custo médio ponderado; venda, vencimento e amortização tiram quantidade ao custo médio; grupamento, desdobramento e bonificação mudam a quantidade e deixam o custo total. Total = Σ resultado das posições com custo.',
    unit: 'BRL',
    source:
      'Carteiras publicadas da subclasse (linhas e `pucompra` do XML), preço médio informado pelo analista, movimentações confirmadas e eventos de posição decididos pelo analista',
    owner: 'Controller',
    engine: 'investment/funds › positionCost 1.1.0',
    seal: 'estimado',
    screens: [
      'Gestão › Fundos › Carteira › Posição do dia',
      'Gestão › Fundos › Carteira › Preço Médio',
    ],
    notes: [
      'É o resultado não realizado das quantidades em carteira: o que já foi vendido, amortizado ou pago não entra.',
      'Sem custo, a posição mostra "—" e a razão: sem carteira anterior com o ativo, quantidade que o histórico não explica (variação sem decisão do analista), compra sem preço, evento "outro". Nada é deduzido da diferença entre duas fotos da carteira.',
      'O preço médio informado pelo analista (Carteira › Preço Médio) vale como a posição ao fim da data-base e substitui o histórico anterior a ela; só as decisões depois da data-base mexem no custo. Se a quantidade da carteira não bate, a posição segue sem custo.',
      'Sem `pucompra` no arquivo (ações, cotas), o ponto de partida é o PU do primeiro dia em que o sistema viu o ativo: o resultado conta daí, não da compra original.',
      'O total soma só as posições com custo e diz quantas entraram; é parcial enquanto houver posição sem custo. Caixa e o que não tem quantidade ficam de fora.',
    ],
  },
  {
    id: 'variacao_provisao',
    name: 'Variação da provisão',
    definition:
      'Quanto a provisão (por código e sentido, ou linha a linha) mudou contra a carteira anterior da mesma subclasse.',
    formula:
      'Valor da provisão hoje − valor na carteira anterior; em %, sobre o valor da anterior. A linha casa pela chave código + sentido + vencimento e, na mesma chave, pelo valor mais próximo.',
    unit: 'BRL',
    source: 'Carteiras do administrador (bloco de provisões do XML)',
    owner: 'Controller',
    engine: 'investment/funds › provisionComparison 1.0.0',
    seal: 'oficial',
    screens: ['Gestão › Fundos › Carteira › Provisões'],
    notes: [
      'A provisão que sumiu aparece como "saiu": pode ser pagamento, baixa ou o fim de um vencimento, e o arquivo não diz qual. Não é deduzida como movimentação.',
      'O código tem outro significado em cada administrador; quem dá o nome é a identificação do código no fundo.',
      'Tolerância absoluta de 0,000001. Sem carteira anterior da subclasse não há variação.',
    ],
  },
  {
    id: 'taxas_apropriadas_no_mes',
    name: 'Taxas apropriadas no mês (previsão)',
    definition:
      'Quanto a subclasse deveria pagar de administração e de gestão num mês, pelas taxas cadastradas e pelo PL.',
    formula:
      'Σ por dia: PL do dia anterior × taxa a.a. ÷ base (252, 360 ou 365), linear, acumulada na competência. A taxa vale como estava no fim do mês.',
    unit: 'BRL',
    source: 'Taxas cadastradas do fundo e da subclasse; PL das carteiras da subclasse',
    owner: 'Controller',
    engine: 'shared/domain › feeEngine 1.1.1',
    seal: 'estimado',
    screens: ['Gestão › Fundos › Carteira › Previsão de Taxas'],
    notes: [
      'É simulação, não dado realizado: não vem de pagamento, de lançamento do administrador nem de extrato.',
      'Nas bases 360 e 365 o fim do mês só entra se há PL até perto dele; mês com a carteira cortada no meio não apropria os dias sem PL.',
      'Não é a receita de gestão da casa (`receita_gestao_estimada`): aquela soma as subclasses da gestora por período.',
    ],
  },
  {
    id: 'concentracao_aum',
    name: 'Concentração do AUM',
    definition: 'Quanto do AUM está no maior fundo e nos três maiores, e na maior gestora.',
    formula:
      'PL do fundo (subclasses somadas) ou da gestora ÷ AUM bruto; os três maiores fundos somam as três maiores participações.',
    unit: 'pct',
    source: 'Carteiras do administrador e memória de cálculo',
    owner: 'Controller',
    engine: 'investment/funds › aumEvolution.fundConcentration 1.0.0',
    seal: 'oficial',
    screens: ['Gestão › Gestoras'],
    notes: [
      'É sobre o AUM bruto, como a participação de cada fundo; não é limite de política nem risco.',
    ],
  },
  {
    id: 'receita_gestao_estimada',
    name: 'Receita de gestão estimada',
    definition: 'Quanto a taxa de gestão renderia num ano sobre o PL de hoje.',
    formula:
      'Σ PL da subclasse × taxa de gestão anual do fundo; PL sem taxa fica fora e é declarado.',
    unit: 'BRL',
    source: 'Cadastro do fundo (taxa de gestão) e carteiras',
    owner: 'Controller',
    engine: 'investment/funds › bigNumbers.managementRevenue 1.0.0',
    seal: 'estimado',
    screens: [
      'Gestão › Gestoras (taxa de gestão média)',
      'Painéis salvos (cartão de receita de gestão)',
    ],
    notes: [
      'Não é a receita apropriada: não tem período, não inclui performance e não divide entre gestoras.',
      'A receita apropriada dia a dia sai do motor de taxas (feeEngine).',
    ],
  },
  {
    // O id ficou o mesmo (painéis salvos o usam); a métrica deixou de ser estimada em 26/11/2026.
    id: 'captacao_liquida_estimada',
    name: 'Captação líquida registrada',
    definition: 'Quanto dinheiro entrou e saiu dos fundos, por mês, conforme o que foi lançado.',
    formula:
      'Σ aportes − Σ resgates lançados em Carteira › Movimentações do fundo, por mês, sem os lançamentos anulados.',
    unit: 'BRL',
    source: 'Lançamentos de captação do fundo (manual, até haver o arquivo do escriturador)',
    owner: 'Operações',
    engine: 'shared/domain › capitalFlows.monthlyCapture 1.0.0',
    seal: 'manual',
    screens: ['Dashboard Geral › Asset', 'Fundos › Carteira › Movimentações'],
    notes: [
      'Captação não se deduz do crescimento do PL nem da variação de cotas: só vale o que foi lançado.',
      'Fundo fechado capta só em nova oferta (aporte, com a oferta identificada); fundo aberto, em aplicação e resgate.',
      'Fundo sem lançamento aparece como "sem registro", e não como captação zero; fundo sem condomínio no Cadastro não aceita lançamento.',
    ],
  },
  {
    id: 'exposicao_por_classe_ativo',
    name: 'Exposição por classe de ativo',
    definition: 'Quanto da carteira própria dos fundos está em cada classe de ativo.',
    formula:
      'Σ valor das posições próprias da carteira vigente de cada subclasse, pela classe de ativo do ativo (exceção do ativo, senão o padrão da categoria).',
    unit: 'BRL',
    source: 'Carteiras do administrador, cadastro de ativos e classificações do Cadastro',
    owner: 'Diretor de gestão',
    engine: 'investment/assets › holdings + assetClassResolution',
    seal: 'oficial',
    screens: ['Dashboard Geral › Asset', 'Gestão › Ativos', 'Gestão › Gestoras'],
    notes: [
      'É soma de posições, não de PL: não bate com o AUM (não inclui caixa a receber e a pagar).',
      'A evolução mês a mês repete a mesma conta com a carteira vigente de cada subclasse em cada data (`classEvolution`).',
      'Linhas sem ativo casado no cadastro ficam fora e são declaradas.',
    ],
  },
  {
    id: 'evolucao_da_posicao_do_ativo',
    name: 'Evolução da posição do ativo',
    definition:
      'Como a posição própria de um ativo mudou de um mês para o outro: valor, quantidade, PU médio e quanto da variação veio da quantidade e quanto veio do preço.',
    formula:
      'Valor = Σ valor das posições próprias na carteira vigente de cada subclasse na data. PU médio = valor ÷ quantidade. Efeito da quantidade = (quantidade agora − antes) × PU antes. Efeito do preço = (PU agora − antes) × quantidade agora. Os dois somam a variação do valor.',
    unit: 'BRL',
    source:
      'Carteiras do administrador (XML ANBIMA) e memória de cálculo, pelo ativo casado no cadastro',
    owner: 'Diretor de gestão',
    engine: 'investment/assets › positionEvolution 1.0.0',
    seal: 'gerencial',
    screens: ['Gestão › Ativos › Ativo › Panorama'],
    notes: [
      'A série usa a carteira vigente de cada subclasse em cada data (a mesma regra da exposição por classe de ativo), de um ponto por mês e da data pedida.',
      'Só conta a exposição própria; a participação intra-fundo fica fora.',
      'Sem quantidade em alguma posição, não há PU médio nem divisão do efeito: a tela mostra só o valor.',
      'Não é rentabilidade nem cota: a variação mistura compra, venda e preço, e o efeito do preço é a conta sobre o PU médio, não marcação de uma operação.',
      'Nada se deduz da diferença entre fotos (regra de dado 1): a divisão é conta sobre as duas posições, sem inferir operação.',
    ],
  },
  {
    id: 'variacao_cota',
    name: 'Variação da cota',
    definition: 'Quanto a cota de cada subclasse mudou desde a carteira anterior da mesma fonte.',
    formula: 'cota da carteira vigente ÷ cota da carteira anterior da mesma fonte − 1.',
    unit: 'pct',
    source: 'Carteiras do administrador e memória de cálculo',
    owner: 'Controller',
    engine: 'investment/funds › fundOverviewService.house 1.0.0',
    seal: 'oficial',
    screens: ['Dashboard Geral › Asset'],
    notes: [
      'É a cota patrimonial divulgada, sem ajuste por grupamento ou evento; não é o retorno do período.',
    ],
  },
  {
    id: 'fechamento_do_dia',
    name: 'Fechamento do dia',
    definition: 'Quantas subclasses já vistas fecharam a data.',
    formula:
      'Por subclasse: sem carteira na data = não recebida; não conciliou = divergente; conciliou = fechada.',
    unit: 'quantidade',
    source: 'Carteiras do administrador e ingestão',
    owner: 'Operações',
    engine: 'investment/closing › closing.buildClosing 1.0.0',
    seal: 'oficial',
    screens: ['Dashboard Geral › Operações'],
    notes: ['Fundo que nunca teve carteira não aparece: não há como saber que falta.'],
  },
  {
    id: 'taxa_diaria_anualizada',
    name: 'Taxa diária anualizada (CDI, Selic)',
    definition: 'A taxa do último dia publicado, em % ao ano.',
    formula: '((1 + taxa do dia ÷ 100)^252 − 1) × 100, base 252 dias úteis.',
    unit: 'pct_aa',
    source: 'BCB SGS 12 (CDI) e 11 (Selic diária)',
    owner: 'Controller',
    engine: 'registration/market-references › indices.summarize 1.0.0',
    seal: 'oficial',
    screens: ['Dashboard Geral › Mercado'],
    notes: ['CDI e Selic diária são duas séries; podem coincidir, mas não se trocam sem dizer.'],
  },
  {
    id: 'acumulado_indice',
    name: 'Acumulado de índice (12 meses e no ano)',
    definition: 'Quanto o índice acumulou em 12 meses e desde o fim do ano anterior.',
    formula:
      'Taxa diária: produto de (1 + taxa) dos dias. Inflação: produto das variações mensais, o mês corrente pro rata die. Taxa em nível (Selic meta): diferença em pontos percentuais.',
    unit: 'pct',
    source: 'BCB SGS (CDI, Selic, IPCA, IGP-M, INCC, PTAX)',
    owner: 'Controller',
    engine: 'registration/market-references › indices.indexReturn 1.0.0',
    seal: 'oficial',
    screens: ['Dashboard Geral › Mercado'],
    notes: [
      'A inflação de 12 meses usa os 12 meses fechados até o último mês publicado.',
      'O BCB carimba a inflação do mês no dia 1º; ler a série sem a regra pro rata die dá um degrau.',
    ],
  },
  {
    id: 'focus_mediana',
    name: 'Expectativa do Focus (mediana)',
    definition: 'A mediana das projeções do mercado para o ano, na pesquisa mais recente.',
    formula:
      'Mediana anual de ExpectativasMercadoAnuais (baseCalculo 0), contra a pesquisa de uma semana antes.',
    unit: 'pct',
    source: 'BCB Focus (Olinda)',
    owner: 'Diretor de gestão',
    engine: 'registration/market-references › focus.focusTable 1.0.0',
    seal: 'oficial',
    screens: ['Dashboard Geral › Mercado'],
    notes: ['Guardado a cada coleta, com a data da pesquisa: o histórico é o que vale.'],
  },
  {
    id: 'variacao_mensal_indice',
    name: 'Variação mensal de índice (CDI, INCC, IPCA, IGP-M)',
    definition: 'Quanto o índice variou em cada mês, e o acumulado de cada ano.',
    formula:
      'Inflação (IPCA, IGP-M, INCC): a variação do mês publicada pelo BCB. CDI: produto de (1 + taxa) dos dias do mês − 1. Ano: produto dos meses que existem − 1.',
    unit: 'pct',
    source: 'BCB SGS (12 CDI, 433 IPCA, 189 IGP-M, 192 INCC)',
    owner: 'Controller',
    engine: 'registration/market-references › monthly 1.0.0',
    seal: 'oficial',
    screens: ['Dashboard Geral › Mercado'],
    notes: [
      'O CDI do mês em andamento é parcial (até o último dia com taxa); o quadro o marca.',
      'A inflação do mês só aparece depois de publicada. O mês sem ponto fica vazio, e não zero.',
      'O acumulado do ano compõe só os meses que existem; no ano corrente é o ano até agora.',
    ],
  },
  {
    id: 'juro_real_esperado',
    name: 'Juro real esperado',
    definition:
      'O que a Selic meta paga acima da inflação que o mercado espera para os próximos 12 meses.',
    formula:
      '((1 + Selic meta ÷ 100) ÷ (1 + IPCA esperado ÷ 100) − 1) × 100. IPCA esperado = (1 + mediana do ano corrente)^(1 − f) × (1 + mediana do ano seguinte)^f − 1, com f = fração do ano já decorrida na data da pesquisa do Focus.',
    unit: 'pct_aa',
    source: 'BCB SGS 432 (Selic meta) e Focus (Olinda, IPCA anual)',
    owner: 'Diretor de gestão',
    engine: 'registration/market-references › history.expectedRealRate 1.0.0',
    seal: 'estimado',
    screens: ['Dashboard Geral › Mercado'],
    notes: [
      'É uma estimativa: depende da expectativa do Focus, que muda toda semana.',
      'Não é a taxa real de mercado (NTN-B, IPCA +), que sai da curva ETTJ real.',
      'Usa a Selic meta, e não o CDI, para ter um número por data de decisão do Copom.',
    ],
  },
  {
    id: 'juro_real_realizado',
    name: 'Juro real realizado',
    definition: 'O que o CDI rendeu acima da inflação nos 12 meses fechados até o mês.',
    formula:
      '((1 + CDI acumulado em 12 meses ÷ 100) ÷ (1 + IPCA acumulado em 12 meses ÷ 100) − 1) × 100, no último dia com CDI de cada mês.',
    unit: 'pct',
    source: 'BCB SGS 12 (CDI) e 433 (IPCA)',
    owner: 'Controller',
    engine: 'registration/market-references › history.realizedRealRate 1.0.0',
    seal: 'oficial',
    screens: ['Dashboard Geral › Mercado'],
    notes: ['Só existe onde o CDI guardado cobre os 12 meses inteiros (a partir de 04/01/2022).'],
  },
  {
    id: 'curva_ettj',
    name: 'Curva de juros (ETTJ ANBIMA)',
    definition: 'As taxas prefixada, real (IPCA +) e a inflação implícita por prazo.',
    formula: 'Vértices publicados pela ANBIMA (modelo Svensson), prazo em dias úteis ÷ 252.',
    unit: 'pct_aa',
    source: 'ANBIMA, Estrutura a Termo das Taxas de Juros',
    owner: 'Diretor de gestão',
    engine: 'registration/market-references › sources.parseEttj 1.0.0',
    seal: 'oficial',
    screens: ['Dashboard Geral › Mercado'],
    notes: [
      'A ANBIMA guarda só os últimos dias: o histórico começa na primeira coleta (09/11/2026).',
    ],
  },
  {
    id: 'cota_ajustada_por_eventos',
    name: 'Cota ajustada por eventos',
    definition:
      'A cota da subclasse com o passado na escala de hoje: os pagamentos ao cotista somados de volta e os grupamentos desfeitos.',
    formula:
      'Cada cota anterior a um evento é multiplicada pelo fator dele: cota ÷ (cota + valor por cota) no pagamento, ou o fator do grupamento. A cota do dia do evento e as de depois não mudam.',
    unit: 'BRL',
    source: 'Cota da carteira do administrador e os eventos de cota registrados',
    owner: 'Operações',
    engine: 'investment/events › quotaEvents.adjustQuota 1.0.0',
    seal: 'gerencial',
    screens: ['Gestão › Backoffice › Eventos'],
    notes: [
      'Só entra evento registrado: a queda da cota nunca vira evento sozinha.',
      'O evento sem valor por cota e sem quantidade de cotas no dia fica de fora, e a tela diz.',
    ],
  },
  {
    id: 'retorno_ajustado_por_eventos',
    name: 'Retorno ajustado por eventos',
    definition:
      'O retorno da subclasse na série inteira, sem contar pagamento ao cotista como perda.',
    formula:
      'Última cota ÷ primeira cota ajustada − 1, da primeira à última carteira da subclasse.',
    unit: 'pct',
    source: 'Cota ajustada por eventos',
    owner: 'Operações',
    engine: 'investment/events › quotaEvents.periodReturn 1.0.0',
    seal: 'gerencial',
    screens: ['Gestão › Backoffice › Eventos', 'Gestão › Fundo › Panorama (retorno acumulado)'],
    notes: [
      'É o retorno da série inteira, não o de uma janela: o motor de performance ainda não existe.',
      'Sem os eventos, o HGI ATIV mostrava +8,4% no lugar de +83,5% (pacote atividades).',
    ],
  },
  {
    id: 'retorno_na_janela',
    name: 'Retorno na janela',
    definition:
      'Quanto a cota da subclasse rendeu numa janela (dia, mês, ano, 12, 24 ou 36 meses, ou desde o início).',
    formula:
      'Cota ajustada final ÷ cota ajustada inicial − 1. A final é a última em ou antes da data; a inicial é a última em ou antes do fim do período anterior (mês: último dia do mês anterior; ano: 31/12; N meses: a mesma data N meses antes). Sem cota antes, conta da primeira e a janela é parcial.',
    unit: 'pct',
    source: 'Cota ajustada por eventos',
    owner: 'Diretor de gestão',
    engine: 'investment/performance › performance.windowReturn 1.0.0',
    seal: 'gerencial',
    screens: ['Gestão › Controle › Performance'],
    notes: [
      'Uma definição só: o sistema anterior tinha quatro, uma por tela (pacote performance).',
      'A data de referência é por subclasse: a última carteira até a data pedida. A tela mostra qual é.',
      'A cota é patrimonial (PL ÷ quantidade), não a cotação em bolsa.',
    ],
  },
  {
    id: 'retorno_anualizado',
    name: 'Retorno anualizado',
    definition: 'O retorno da série inteira levado a um ano.',
    formula:
      '(1 + retorno do período)^(252 ÷ dias úteis do calendário entre a primeira e a última cota) − 1. Com menos de 21 dias úteis, não se calcula.',
    unit: 'pct_aa',
    source: 'Cota ajustada por eventos; calendário de dias úteis',
    owner: 'Diretor de gestão',
    engine: 'investment/performance › performance.stats 1.0.0',
    seal: 'gerencial',
    screens: ['Gestão › Controle › Performance'],
    notes: [
      'O sistema anterior dividia pelo número de linhas da série: quando a série pulava dias, o tempo encolhia e o anualizado subia.',
    ],
  },
  {
    id: 'volatilidade_anualizada',
    name: 'Volatilidade anualizada',
    definition: 'O quanto o retorno diário da cota oscila, em base anual.',
    formula: 'Desvio-padrão amostral (n − 1) dos retornos diários simples × √252.',
    unit: 'pct_aa',
    source: 'Cota ajustada por eventos',
    owner: 'Diretor de risco e compliance',
    engine: 'investment/performance › performance.stats 1.0.0',
    seal: 'gerencial',
    screens: ['Gestão › Controle › Performance'],
    notes: [
      'Um lançamento e estorno da planilha vira volatilidade: a Subordinada do FII HIGH mostra 3.548% por uma reavaliação lançada e estornada (pacote performance, armadilha 9).',
    ],
  },
  {
    id: 'drawdown_maximo',
    name: 'Drawdown máximo',
    definition: 'A maior queda da cota desde um pico, na série inteira.',
    formula:
      'O menor valor de cota ÷ maior cota até o dia − 1, com a data do pico, a do vale e a da recuperação.',
    unit: 'pct',
    source: 'Cota ajustada por eventos',
    owner: 'Diretor de risco e compliance',
    engine: 'investment/performance › performance.stats 1.0.0',
    seal: 'gerencial',
    screens: ['Gestão › Controle › Performance'],
    notes: ['Sem o evento registrado, uma amortização aparece como drawdown.'],
  },
  {
    id: 'excesso_sobre_o_benchmark',
    name: 'Excesso sobre o benchmark',
    definition:
      'Quanto a subclasse rendeu a mais ou a menos que o benchmark, no trecho em que os dois existem.',
    formula:
      '(Retorno da subclasse no trecho comparável − retorno do benchmark no mesmo trecho) × 100, em pontos percentuais. O “% do benchmark” só é mostrado quando os dois são positivos.',
    unit: 'pct',
    source: 'Cota ajustada por eventos; séries de mercado; benchmark cadastrado da subclasse',
    owner: 'Diretor de gestão',
    engine: 'investment/performance › performance.compareWindow 1.0.0',
    seal: 'gerencial',
    screens: ['Gestão › Controle › Performance'],
    notes: [
      'O trecho comparável começa onde a série do benchmark começa (com folga de 5 dias) e para na última cotação. A tela diz quando houve recorte.',
      'A subclasse sem benchmark cadastrado é comparada com o CDI, marcado como provisório.',
      'Índice + spread capitaliza o spread por dia útil, em base 252; % do CDI aplica o percentual sobre a taxa de cada dia; o IPCA é o do próprio mês, pro rata.',
    ],
  },
  {
    id: 'regras_fora_do_limite',
    name: 'Regras fora do limite',
    definition:
      'As regras de enquadramento que a carteira não cumpre, por base de avaliação (a subclasse ou o fundo inteiro).',
    formula:
      'Contagem dos rompimentos em situação "aberto" ou "com exceção". A regra de máximo rompe quando o número passa do limite mais 0,1 p.p.; a de mínimo, quando fica abaixo do limite menos 0,1 p.p.',
    unit: 'quantidade',
    source:
      'Carteira do administrador mais recente até a data; cadastro de instrumentos e emissores; regras cadastradas do fundo e regras-modelo',
    owner: 'Diretor de risco e compliance',
    engine: 'shared/domain/complianceRules › evaluateRules 1.1.0',
    seal: 'gerencial',
    screens: ['Gestão › Controle › Enquadramento'],
    notes: [
      'É o mesmo motor do pré-trade: a simulação e a carteira do dia passam pelas mesmas regras.',
      'As regras-modelo são ponto de partida, com a origem a confirmar; a regra cadastrada do mesmo tipo e alvo as substitui.',
      'Com PL zero, a regra não se aplica (no sistema anterior passava com 0%).',
    ],
  },
  {
    id: 'concentracao_por_emissor',
    name: 'Concentração por emissor',
    definition: 'Quanto do PL da base está no maior emissor.',
    formula:
      '|Soma do valor das posições do emissor| ÷ PL da base × 100. A exposição é compensada dentro do emissor e tomada em módulo.',
    unit: 'pct',
    source:
      'Carteira do administrador; emissor do cadastro de instrumentos (ou do arquivo, sem cadastro)',
    owner: 'Diretor de risco e compliance',
    engine: 'shared/domain/complianceRules › ruleActual 1.1.0',
    seal: 'gerencial',
    screens: ['Gestão › Controle › Enquadramento'],
    notes: [
      'A cota de fundo é emissor por subclasse investida, não por CNPJ (decisão de 13/11/2026); não há look-through.',
      'O emissor de CRI e CRA é a securitizadora, e a tela avisa; o devedor entra quando o cadastro tiver o campo.',
      'O ativo de crédito ou de renda variável sem emissor fica fora da regra, e a execução avisa quantos são e quanto somam.',
      'Na base "fundo inteiro", o denominador é a soma do PL das subclasses e as cotas de subclasses do próprio fundo ficam de fora.',
    ],
  },
  {
    id: 'caixa_de_hoje',
    name: 'Caixa de hoje',
    definition: 'O que o fundo tem para pagar hoje, sem vender nada.',
    formula:
      'Soma, na carteira mais recente de cada subclasse, do caixa, das compromissadas e das cotas de fundo com prazo de resgate em D0. Sem a receber, a pagar nem provisões. A política de caixa pode trocá-lo por um valor informado à mão, marcado como manual.',
    unit: 'BRL',
    source: 'Carteira do administrador; perfil de liquidez do instrumento',
    owner: 'Operações',
    engine: 'investment/liquidity › liquidationCurve 1.0.0',
    seal: 'gerencial',
    screens: ['Gestão › Controle › Liquidez'],
    notes: [
      'É a definição B do pacote controle (pergunta 12): a compromissada de um dia é caixa. A definição A, só o segmento caixa, deixava de fora R$ 3,86 mi no FIDC HIGH.',
      'É o D0 da mesma curva de onde saem os degraus: não há uma segunda conta.',
    ],
  },
  {
    id: 'liquidavel_ate',
    name: 'Liquidável até D+n',
    definition: 'Quanto da carteira vira caixa até n dias corridos.',
    formula:
      'Soma do valor de cada ativo que vira caixa até o dia n, pela curva de desmonte: caixa e compromissada em D0, título público e opção em D+1, ação em D+2, renda fixa e derivativo no vencimento, cota pelo giro diário, pelo prazo de resgate ou por 30 dias; participação e imóvel ilíquidos. Em % do PL e em % dos ativos.',
    unit: 'pct',
    source: 'Carteira do administrador; cadastro de instrumentos; perfil de liquidez',
    owner: 'Diretor de risco e compliance',
    engine: 'investment/liquidity › liquidationCurve 1.0.0',
    seal: 'gerencial',
    screens: ['Gestão › Controle › Liquidez'],
    notes: [
      'Uma escada só (decisão de 13/11/2026): as duas do sistema anterior davam números diferentes para a mesma carteira.',
      'O que não vira caixa em 360 dias é ilíquido, e não empurrado para o último dia.',
    ],
  },
  {
    id: 'cobertura_de_resgate',
    name: 'Cobertura de resgate',
    definition: 'Se o fundo aberto paga o resgate exigido dentro do prazo do regulamento.',
    formula:
      'Liquidável até o prazo de resgate (cotização + liquidação, em dias corridos) ÷ o maior entre 20% do PL e a fila de resgates previstos no mesmo prazo. Cobre quando é ao menos 1.',
    unit: 'razao',
    source: 'Curva de desmonte; condomínio e prazos do cadastro do fundo; resgates programados',
    owner: 'Diretor de risco e compliance',
    engine: 'investment/liquidity › redemptionCoverage 1.0.0',
    seal: 'gerencial',
    screens: ['Gestão › Controle › Liquidez'],
    notes: [
      'Fundo fechado: não se aplica. Fundo sem condomínio ou sem prazos no cadastro: não é avaliado, e abre pendência no backoffice.',
      'Prazo em dias úteis é convertido pelo calendário de feriados.',
    ],
  },
  {
    id: 'volatilidade_252',
    name: 'Volatilidade em 252 dias úteis',
    definition: 'Quanto a cota da subclasse oscila por dia, anualizado, no último ano.',
    formula:
      'Desvio-padrão amostral (n − 1) dos retornos diários da cota ajustada por eventos, nos últimos 252 dias úteis até a carteira, × √252. O retorno que atravessa uma lacuna de mais de 5 dias úteis fica de fora. Com menos de 60 retornos, não se calcula.',
    unit: 'pct_aa',
    source: 'Carteira do administrador (série da cota); eventos de cota aprovados',
    owner: 'Diretor de risco e compliance',
    engine: 'investment/risk › marketRisk 1.0.0',
    seal: 'gerencial',
    screens: ['Gestão › Controle › Risco'],
    notes: [
      'Não é a volatilidade anualizada da Performance, que é da série inteira: são duas métricas, com nomes diferentes.',
      'O sistema anterior usava a série inteira: a Subordinada do FII HIGH dava 3.548% pelos saltos antigos da planilha.',
    ],
  },
  {
    id: 'var_historico_95',
    name: 'VaR histórico 95% de 1 dia',
    definition: 'A perda diária da cota que só é superada em 5% dos dias da janela.',
    formula:
      '−quantil de 5% dos retornos diários da janela de 252 dias úteis (interpolação linear), com piso zero. Em R$, × PL da subclasse. Vêm junto o VaR de 99%, o paramétrico (1,645 e 2,326 × desvio diário) e o CVaR 95% (a média dos retornos até o quantil de 5%).',
    unit: 'pct',
    source: 'Carteira do administrador (série da cota); eventos de cota aprovados',
    owner: 'Diretor de risco e compliance',
    engine: 'investment/risk › marketRisk 1.0.0',
    seal: 'gerencial',
    screens: ['Gestão › Controle › Risco'],
    notes: [
      'É o VaR da cota, não das posições: não há fatores nem correlações (o sistema anterior também não tinha).',
    ],
  },
  {
    id: 'concentracao_hhi',
    name: 'Concentração por emissor (HHI)',
    definition: 'Quão concentrada a carteira está em poucos emissores.',
    formula:
      'Σ (exposição do emissor ÷ exposição total)², com a exposição de cada emissor compensada dentro dele e tomada em módulo. Emissores efetivos = 1 ÷ HHI. Vêm junto o maior emissor e os 5 e 10 maiores em % do PL.',
    unit: 'razao',
    source: 'Carteira do administrador; emissor do cadastro (as mesmas posições do Enquadramento)',
    owner: 'Diretor de risco e compliance',
    engine: 'investment/risk › concentration 1.0.0',
    seal: 'gerencial',
    screens: ['Gestão › Controle › Risco'],
    notes: [
      'A cota de fundo é emissor por subclasse investida; o ativo sem emissor fica de fora, contado.',
    ],
  },
  {
    id: 'resultado_no_cenario',
    name: 'Resultado no cenário de stress',
    definition: 'Quanto o fundo ganharia ou perderia se o cenário acontecesse hoje.',
    formula:
      'Σ (valor da posição × choque da categoria dela no cenário ÷ 100). Negativo é perda. Em % do PL. A categoria sem choque no cenário fica parada, e o resultado diz quanto ficou sem choque.',
    unit: 'BRL',
    source:
      'Carteira do administrador; categoria e classe de ativo do cadastro; cenários cadastrados',
    owner: 'Diretor de risco e compliance',
    engine: 'investment/risk › applyStress 1.0.0',
    seal: 'gerencial',
    screens: ['Gestão › Controle › Risco'],
    notes: [
      'Construção nova (decisão de 13/11/2026): o sistema anterior não tinha stress de mercado. Os choques são do risco; nenhum cenário vem de fábrica.',
      'O choque é em % do valor, sem duration nem sensibilidade a juros.',
    ],
  },
  {
    id: 'posicao_do_cotista',
    name: 'Posição do cotista',
    definition: 'Quantas cotas de uma subclasse o cotista tem, e quanto valem.',
    formula:
      'Cotas aplicadas − cotas resgatadas − cotas de come-cotas, nas movimentações não anuladas com cotização até a data. Valor = cotas × a cota da carteira mais recente da subclasse até a data.',
    unit: 'BRL',
    source: 'Movimentações lançadas do cotista; carteira do administrador (a cota)',
    owner: 'Operações',
    engine: 'investment/liabilities › positions 1.0.0',
    seal: 'gerencial',
    screens: ['Gestão › Backoffice › Passivo'],
    notes: [
      'Derivada, nunca digitada (pacote cotistas). O come-cotas reduz as cotas (no sistema anterior, não reduzia).',
      'A fonte é a digitação até o arquivo do escriturador existir; quando existir, a diferença entre os dois vira pendência.',
    ],
  },
  {
    id: 'concentracao_de_cotistas',
    name: 'Concentração de cotistas',
    definition: 'Quanto das cotas de uma subclasse está no maior cotista e nos cinco maiores.',
    formula:
      'Cotas do cotista ÷ cotas da carteira da subclasse × 100; HHI = Σ (participação)². A cobertura (cotas lançadas ÷ cotas da carteira) vai ao lado: abaixo de 99,5%, o maior é só o maior conhecido e o HHI é um piso.',
    unit: 'pct',
    source: 'Movimentações lançadas do cotista; carteira do administrador (a quantidade de cotas)',
    owner: 'Diretor de risco e compliance',
    engine: 'investment/liabilities › concentration 1.0.0',
    seal: 'gerencial',
    screens: ['Gestão › Backoffice › Passivo'],
    notes: [
      'O sistema anterior media sobre o total cadastrado: um cotista de 600 cotas num fundo de 10.000, sozinho no cadastro, aparecia com 100%.',
    ],
  },
  {
    id: 'indice_de_subordinacao',
    name: 'Índice de subordinação',
    definition:
      'Quanto do patrimônio do fundo está nas subclasses que absorvem perda antes da sênior.',
    formula:
      '(PL das subclasses mezanino + subordinada) ÷ PL somado das subclasses vivas, cada uma na sua última carteira até a data. Subclasse encerrada fica de fora; com uma subclasse só, não há índice.',
    unit: 'pct',
    source:
      'Tipo da subclasse (Cadastro › Fundos e subclasses) e carteiras do administrador ou memória',
    owner: 'Diretor de risco e compliance',
    engine: 'investment/funds › classStructure 1.0.0',
    seal: 'oficial',
    screens: ['Gestão › Fundo › Panorama (estrutura de subclasses)'],
    notes: [
      'O tipo da subclasse vem do cadastro; o sistema anterior deduzia do nome quando faltava e, no FII HIGH, tinha o tipo invertido: mostrava 26,27% no lugar de 50,14% (pacote pagina-fundo).',
      'Com subclasses em datas diferentes, a tela avisa: cada uma está na sua última carteira.',
    ],
  },
  {
    id: 'indice_de_subordinacao_subordinada',
    name: 'Índice de subordinação (só subordinada)',
    definition: 'Quanto do patrimônio do fundo está só na subclasse subordinada.',
    formula:
      'PL das subclasses subordinadas ÷ PL somado das subclasses vivas, cada uma na sua última carteira até a data. Subclasse encerrada fica de fora; com uma subclasse só, não há índice.',
    unit: 'pct',
    source:
      'Tipo da subclasse (Cadastro › Fundos e subclasses) e carteiras do administrador ou memória',
    owner: 'Diretor de risco e compliance',
    engine: 'investment/funds › classStructure 1.0.0',
    seal: 'oficial',
    screens: ['Gestão › Fundo › Panorama (estrutura de subclasses)'],
    notes: [],
  },
  {
    id: 'valor_dos_imoveis',
    name: 'Valor dos imóveis na carteira',
    definition: 'Quanto valem os imóveis que estão na última carteira de cada subclasse.',
    formula:
      'Σ valor de mercado da linha do imóvel na última carteira da subclasse que o detém (só exposição própria). O imóvel fora da última carteira não entra.',
    unit: 'BRL',
    source: 'Carteiras do administrador e memória de cálculo; imóvel do cadastro mestre',
    owner: 'Gestor de portfólio',
    engine: 'investment/real-estate › realEstateView 1.0.0',
    seal: 'gerencial',
    screens: ['Gestão › Monitoramento › Imóveis'],
    notes: [
      'O valor vem da carteira, não de campo digitado: o `valor de mercado` do sistema anterior estava preenchido em 1 de 43 unidades.',
      'A reavaliação é semestral e em bloco (30/06 e 31/12); o valor muda quando a carteira muda.',
    ],
  },
  {
    id: 'imoveis_na_carteira',
    name: 'Imóveis na carteira',
    definition:
      'Quantos imóveis do cadastro aparecem na última carteira da subclasse que os detém.',
    formula:
      'Contagem dos imóveis cuja última aparição é a data da última carteira da subclasse. Os que apareceram e não estão mais contam à parte como fora da carteira; os que nunca apareceram, como sem carteira.',
    unit: 'quantidade',
    source: 'Carteiras do administrador e memória de cálculo; imóvel do cadastro mestre',
    owner: 'Gestor de portfólio',
    engine: 'investment/real-estate › realEstateView 1.0.0',
    seal: 'gerencial',
    screens: ['Gestão › Monitoramento › Imóveis'],
    notes: [
      '"Fora da carteira" não quer dizer vendido: é o que a carteira mostra. A venda será um evento registrado e aprovado, com data e preço.',
    ],
  },
  {
    id: 'variacao_do_imovel',
    name: 'Variação do valor do imóvel',
    definition:
      'Quanto o imóvel mudou de valor entre a primeira e a última carteira em que aparece.',
    formula: 'valor na última aparição − valor na primeira; em % sobre o valor da primeira.',
    unit: 'pct',
    source: 'Carteiras do administrador e memória de cálculo',
    owner: 'Gestor de portfólio',
    engine: 'investment/real-estate › realEstateView 1.0.0',
    seal: 'gerencial',
    screens: ['Gestão › Monitoramento › Imóveis'],
    notes: [
      'Mistura reavaliação e amortização (o valor de algumas unidades cai devagar como o de um recebível). Não é retorno nem ROI: o ROI do sistema anterior (−100% sem preço) não foi trazido.',
    ],
  },
  {
    id: 'fluxo_de_caixa_do_imovel',
    name: 'Fluxo de caixa realizado do imóvel',
    definition:
      'O que o imóvel gastou e recebeu de fato, por mês: despesas, custos e receitas lançados, o saldo e o acumulado.',
    formula:
      'Por mês: receitas − (despesas + custos), dos lançamentos que valem (sem os estornados), pela data em que o valor foi pago ou recebido. Os meses sem lançamento entre o primeiro e o último aparecem zerados. Soma em centavos.',
    unit: 'BRL',
    source: 'Lançamentos registrados no imóvel (Monitoramento › Imóveis › Fluxo de Caixa)',
    owner: 'Gestor de portfólio',
    engine: 'investment/real-estate › realEstateLedger 1.0.0',
    seal: 'manual',
    screens: ['Gestão › Monitoramento › Imóveis › Fluxo de Caixa'],
    notes: [
      'É o realizado, lançado à mão: não há projeção. A série "projetada" do dashboard do sistema anterior (média × 1,08) era inventada e não veio.',
      'Despesa é o que se repete enquanto o imóvel está na carteira (condomínio, IPTU); custo é gasto pontual (ITBI, reforma, corretagem); receita é o que entra (aluguel).',
    ],
  },
  {
    id: 'saida_media_mensal_do_imovel',
    name: 'Saída média mensal do imóvel',
    definition: 'Quanto o imóvel custa por mês, em média, entre o primeiro e o último lançamento.',
    formula:
      '(Σ despesas + Σ custos) ÷ número de meses entre o primeiro e o último lançamento, os dois contados e os meses sem gasto também. Sem os estornados.',
    unit: 'BRL',
    source: 'Lançamentos registrados no imóvel',
    owner: 'Gestor de portfólio',
    engine: 'investment/real-estate › realEstateLedger 1.0.0',
    seal: 'manual',
    screens: ['Gestão › Monitoramento › Imóveis › Fluxo de Caixa'],
    notes: [
      'Com um só mês de lançamento, a média é o gasto desse mês: não diz nada sobre o ritmo.',
      'É o realizado. O previsto está em carrego_mensal_do_imovel (despesas recorrentes × periodicidade).',
    ],
  },
  {
    id: 'valor_liquido_do_fundo',
    name: 'Valor líquido do fundo na venda do imóvel',
    definition: 'O que o fundo fica com a venda do imóvel, descontada a comissão.',
    formula:
      'O líquido informado; sem ele, preço pedido × (1 − comissão ÷ 100), só se a comissão foi informada. Sem preço, sem comissão ou sem os dois: sem dado.',
    unit: 'BRL',
    source: 'Premissas financeiras registradas no imóvel',
    owner: 'Gestor de portfólio',
    engine: 'investment/real-estate › realEstateFinance 1.0.0',
    seal: 'manual',
    screens: ['Gestão › Monitoramento › Imóveis › Financeiro'],
    notes: [
      'O sistema anterior assumia comissão 0% quando faltava; aqui a ausência não vira número (comissão de 6% estava em 43 de 43 unidades: padrão de preenchimento, não prova).',
    ],
  },
  {
    id: 'roi_do_imovel',
    name: 'ROI do imóvel',
    definition: 'Quanto o imóvel rende sobre o que custou, na saída esperada ou realizada.',
    formula:
      '(saída − custo) ÷ custo. Custo = valor de aquisição + custos lançados (tipo custo, sem estornados). Saída = líquido do fundo; sem ele, valor de mercado. Sem custo ou sem saída: sem dado.',
    unit: 'pct',
    source: 'Premissas financeiras e lançamentos do imóvel',
    owner: 'Gestor de portfólio',
    engine: 'investment/real-estate › realEstateFinance 1.0.0',
    seal: 'manual',
    screens: ['Gestão › Monitoramento › Imóveis › Financeiro'],
    notes: [
      'O sistema anterior mostrava −100% sem preço e tratava aquisição 0 como ausência; aqui ausência é "sem dado" e 0 informado é 0.',
      'Não é a variação do valor na carteira (`variacao_do_imovel`), que mistura reavaliação e amortização.',
    ],
  },
  {
    id: 'lucro_projetado_do_imovel',
    name: 'Lucro projetado do imóvel',
    definition:
      'O que sobra ao fundo se o imóvel for vendido pelo preço pedido, descontados custo e comissão.',
    formula:
      'Líquido do fundo − valor de aquisição − custos lançados. O excedente é o líquido − aquisição, sem os custos. Sem líquido ou sem aquisição: sem dado.',
    unit: 'BRL',
    source: 'Premissas financeiras e lançamentos do imóvel',
    owner: 'Gestor de portfólio',
    engine: 'investment/real-estate › realEstateFinance 1.0.0',
    seal: 'manual',
    screens: ['Gestão › Monitoramento › Imóveis › Financeiro'],
    notes: ['O sistema anterior dava lucro 0 sem preço; aqui é "sem dado".'],
  },
  {
    id: 'dias_em_estoque_do_imovel',
    name: 'Dias em estoque do imóvel',
    definition: 'Há quantos dias o imóvel está no estoque do fundo.',
    formula:
      'Da data de entrada em estoque até a data da venda registrada; sem venda, até a data do desligamento; sem ela, até hoje. Sem data de entrada: sem dado.',
    unit: 'dias',
    source: 'Premissas financeiras e venda registrada',
    owner: 'Gestor de portfólio',
    engine: 'investment/real-estate › realEstateFinance 1.0.0',
    seal: 'manual',
    screens: ['Gestão › Monitoramento › Imóveis › Financeiro'],
    notes: [
      'No sistema anterior a data de entrada era a da carga (20 a 30/07/2026 nas 43 unidades); só vale a que alguém confirmou.',
    ],
  },
  {
    id: 'carrego_mensal_do_imovel',
    name: 'Carrego mensal do imóvel',
    definition: 'Quanto o imóvel custa por mês ao fundo, pelas despesas recorrentes combinadas.',
    formula:
      'Σ valor × vezes por ano ÷ 12 das despesas recorrentes que o fundo paga (mensal 12, bimestral 6, trimestral 4, semestral 2, anual 1). As repassadas ao inquilino ficam de fora.',
    unit: 'BRL',
    source: 'Despesas recorrentes registradas no imóvel',
    owner: 'Gestor de portfólio',
    engine: 'investment/real-estate › realEstateFinance 1.0.0',
    seal: 'manual',
    screens: ['Gestão › Monitoramento › Imóveis › Financeiro'],
    notes: ['É o previsto; o realizado está em `saida_media_mensal_do_imovel`.'],
  },
  {
    id: 'debitos_em_aberto_do_imovel',
    name: 'Débitos em aberto do imóvel',
    definition: 'Quanto o imóvel deve e ainda não foi quitado.',
    formula:
      'Σ valor dos débitos cuja situação atual não é quitado (em aberto, parcelado, em negociação, judicial).',
    unit: 'BRL',
    source: 'Débitos registrados no imóvel',
    owner: 'Gestor de portfólio',
    engine: 'investment/real-estate › realEstateFinance 1.0.0',
    seal: 'manual',
    screens: ['Gestão › Monitoramento › Imóveis › Financeiro'],
    notes: [],
  },
  {
    id: 'pdd_estimada',
    name: 'PDD estimada da subclasse',
    definition: 'Quanto a marcação de crédito da carteira provisiona, somando os ativos.',
    formula:
      'Σ valor de mercado × % de provisão (`percprovcred` do XML), na última carteira da subclasse. A média é sobre a exposição a crédito, não sobre o PL.',
    unit: 'BRL',
    source: 'Carteira do administrador (XML ANBIMA); a memória de cálculo não traz a provisão',
    owner: 'Diretor de risco e compliance',
    engine: 'investment/funds › fundAnalysis.computeComposition 1.1.0',
    seal: 'oficial',
    screens: ['Gestão › Fundo › Análise › Composição'],
    notes: [
      'FIDC HIGH em 25/09/2026: R$ 516.195,44, 2,52% do crédito (pacote pagina-fundo).',
      'Sem % de provisão no arquivo, a tela diz que a carteira não traz o dado, e não mostra zero como se fosse medida.',
    ],
  },
  {
    id: 'exposicao_bruta',
    name: 'Exposição bruta',
    definition: 'Quanto a carteira expõe somando comprado e vendido, sem caixa e sem aluguel.',
    formula:
      'Σ |valor de mercado| das posições de mercado (sem caixa e sem aluguel de ações) ÷ PL da subclasse. O vendido entra pelo nocional na soma dos vendidos.',
    unit: 'pct',
    source: 'Carteira do administrador ou memória de cálculo',
    owner: 'Diretor de risco e compliance',
    engine: 'investment/funds › fundAnalysis.computeComposition 1.1.0',
    seal: 'oficial',
    screens: ['Gestão › Fundo › Análise › Composição'],
    notes: ['Xeque-Mate em 28/09/2026: 148,46% do PL, aluguel de 27,55% (pacote pagina-fundo).'],
  },
  {
    id: 'prazo_medio_ponderado',
    name: 'Prazo médio ponderado',
    definition: 'Em quantos dias, em média, os ativos com vencimento vencem.',
    formula:
      'Σ (valor × dias corridos até o vencimento) ÷ Σ valor, só entre os não vencidos, contados da data da carteira.',
    unit: 'dias',
    source: 'Carteira do administrador (vencimento do XML)',
    owner: 'Diretor de risco e compliance',
    engine: 'investment/funds › fundAnalysis.computeMaturities 1.1.0',
    seal: 'oficial',
    screens: ['Gestão › Fundo › Análise › Vencimentos'],
    notes: ['FIDC HIGH em 25/09/2026: 1.640 dias (pacote pagina-fundo).'],
  },
  {
    id: 'taxa_media_por_familia',
    name: 'Taxa média por família de indexador',
    definition: 'A taxa média da renda fixa da carteira, por indexador.',
    formula:
      'Por família (pré, IPCA, IGP-M, Selic, TR, % do CDI, CDI + spread): Σ (valor × taxa) ÷ Σ valor. A taxa é o cupom; no "% do CDI", o % do índice. Taxa implausível (cupom acima de 60% a.a. ou % do índice acima de 400%) fica fora e é listada.',
    unit: 'pct_aa',
    source: 'Carteira do administrador (`coupom` e `percindex` do XML)',
    owner: 'Diretor de risco e compliance',
    engine: 'investment/funds › fundAnalysis.computeRateSummary 1.1.0',
    seal: 'oficial',
    screens: ['Gestão › Fundo › Análise › Vencimentos'],
    notes: [
      'O sistema anterior não filtrava: o HGI ATIV mostrava "146,44%", e o FIDC HIGH "IPCA + 7,09%" com uma linha de cupom 80,86 (aqui, "IPCA + 6,21%").',
    ],
  },
  {
    id: 'perfil_da_carteira',
    name: 'Perfil da carteira',
    definition:
      'O que a carteira é, pelo segmento que passa de metade dos ativos: crédito, fundos, imóveis, renda variável ou liquidez. Sem segmento acima de metade, é mista.',
    formula:
      'Segmento de maior Σ valor de mercado das posições compradas (sem vendido e sem aluguel); precisa passar de 50% desse total. O segmento é o da categoria do cadastro e, sem cadastro, o do bloco do arquivo.',
    unit: 'pct',
    source: 'Carteira do administrador ou memória de cálculo; categoria do cadastro',
    owner: 'Diretor de risco e compliance',
    engine: 'investment/funds › fundAnalysis.computeInsights 1.1.0',
    seal: 'oficial',
    screens: ['Gestão › Fundo › Análise › Composição'],
    notes: [
      'Decide quais indicadores abrem a página: o DAMA (só cotas de outros FIIs) é lido como carteira de fundos, mesmo sendo um FII, e não como de crédito.',
    ],
  },
  {
    id: 'concentracao_por_ativo',
    name: 'Concentração por ativo',
    definition:
      'Quanto do PL está nas maiores posições, e quantos ativos do mesmo tamanho dariam a mesma concentração.',
    formula:
      'Top 1, 5 e 10: Σ valor das maiores posições ÷ PL da subclasse. HHI = Σ (valor ÷ total dos ativos sem caixa)²; número efetivo de ativos = 1 ÷ HHI. A posição é o ativo pelo código; a cota de ISIN de preenchimento (BR0000000000) leva o nome do fundo investido.',
    unit: 'pct',
    source: 'Carteira do administrador ou memória de cálculo',
    owner: 'Diretor de risco e compliance',
    engine: 'investment/funds › fundAnalysis.computeInsights 1.1.0',
    seal: 'oficial',
    screens: ['Gestão › Fundo › Análise › Composição'],
    notes: [
      'Não é a concentração por emissor (`concentracao_aum` e Maiores emissores): aqui é por ativo, sem consolidar o emissor.',
    ],
  },
  {
    id: 'liquidez_imediata',
    name: 'Liquidez imediata e cobertura do a pagar',
    definition:
      'Quanto da carteira se transforma em caixa de imediato (caixa, títulos públicos e o que se vende em bolsa) e quantas vezes isso cobre o que a carteira tem a pagar.',
    formula:
      'Liquidez imediata = caixa + títulos públicos + ações e cotas do bloco de ações (listadas). Cobertura = liquidez imediata ÷ Σ provisões a pagar (sentido D), sem olhar a data; sem a pagar, não há cobertura.',
    unit: 'razao',
    source: 'Carteira do administrador ou memória de cálculo; provisões da carteira',
    owner: 'Diretor de risco e compliance',
    engine: 'investment/funds › fundAnalysis.computeInsights 1.1.0',
    seal: 'oficial',
    screens: ['Gestão › Fundo › Análise › Composição'],
    notes: [
      'É um retrato do dia, não o prazo de liquidação do passivo nem o de resgate: a liquidez de resgate é a do módulo de Liquidez.',
      'A memória de cálculo não traz provisões linha a linha: sem elas, a cobertura não é medida.',
    ],
  },
  {
    id: 'maiores_devedores',
    name: 'Maiores devedores',
    definition:
      'Quanto do PL está exposto a cada devedor final do crédito, que pode ser outro que o emissor (cedente, locatário, tomador).',
    formula:
      'Σ valor de mercado das posições de crédito por devedor da ficha do instrumento (CNPJ; sem CNPJ, o nome sem acento nem caixa) ÷ PL da subclasse. O ativo sem devedor no cadastro não entra e é contado à parte, com o valor.',
    unit: 'pct',
    source:
      'Ficha do instrumento no Cadastro (devedor ou cedente); na falta, o devedor da última data-base do contrato de crédito',
    owner: 'Diretor de risco e compliance',
    engine: 'investment/funds › fundAnalysis.computeInsights 1.1.0',
    seal: 'manual',
    screens: ['Gestão › Fundo › Análise › Composição'],
    notes: [
      'Depende do cadastro de cada ativo: o que não tem devedor não aparece nas maiores posições, e a tela diz quantos ativos e quanto valor ficaram de fora.',
    ],
  },
  {
    id: 'resultado_projetado',
    name: 'Resultado projetado do empreendimento',
    definition: 'Quanto o empreendimento deve render ao fim da projeção, a 100% do projeto.',
    formula:
      'Σ do fluxo mensal projetado, antes e depois do financiamento à produção. O financiamento custa resultado: a diferença entre os dois é o custo do financiamento.',
    unit: 'BRL',
    source: 'Planilha de fluxos do Real Estate Equity (fluxo por rubrica)',
    owner: 'Gestor de portfólio',
    engine: 'investment/real-estate-equity › projection 1.0.0',
    seal: 'estimado',
    screens: ['Gestão › Monitoramento › Real Estate Equity (empreendimentos)'],
    notes: [
      'Santuá: R$ 4.955.377,56 depois do financiamento e R$ 10.683.234,68 antes (pacote real-estate-equity, caso 11).',
      'É projeção da planilha, não resultado realizado, e a 100% do projeto, não na fatia do fundo.',
    ],
  },
  {
    id: 'capital_exigido',
    name: 'Capital exigido',
    definition: 'O maior capital que o empreendimento chega a exigir de uma vez.',
    formula:
      'O pior ponto (em módulo) do fluxo acumulado, partindo de zero. Num book, é o pior ponto da curva somada mês a mês, nunca a soma dos piores meses de cada projeto.',
    unit: 'BRL',
    source: 'Planilha de fluxos do Real Estate Equity',
    owner: 'Gestor de portfólio',
    engine: 'investment/real-estate-equity › projection 1.0.0',
    seal: 'estimado',
    screens: ['Gestão › Monitoramento › Real Estate Equity (empreendimentos)'],
    notes: [
      'Palme Book com financiamento: R$ 52.634.322,92 em 03/2028; somando os piores meses dos quatro projetos seriam R$ 79.562.217,11.',
      'O financiamento poupa capital próprio: o pior mês cai (Santuá, de R$ 50,1 mi para R$ 26,1 mi).',
    ],
  },
  {
    id: 'tir_do_projeto',
    name: 'TIR do projeto',
    definition: 'A taxa de retorno anual do fluxo projetado do empreendimento.',
    formula:
      'TIR mensal do fluxo (vetor denso, com zero nos meses sem movimento), anualizada por (1+r)^12 − 1. Sem troca de sinal, ou acima de 1.000% a.a., não há TIR: o valor fica vazio, nunca zero.',
    unit: 'pct_aa',
    source: 'Planilha de fluxos do Real Estate Equity',
    owner: 'Gestor de portfólio',
    engine: 'investment/real-estate-equity › irr 1.0.0',
    seal: 'estimado',
    screens: ['Gestão › Monitoramento › Real Estate Equity (empreendimentos)'],
    notes: [
      'Uma TIR só: o sistema anterior tinha cinco implementações que divergiam.',
      'Santuá: 8,63% depois do financiamento e 12,54% antes (caso 11). A TIR alavancada pode superar a não alavancada mesmo com lucro menor: o mesmo retorno sobre menos capital.',
    ],
  },
  {
    id: 'payback_do_projeto',
    name: 'Payback do projeto',
    definition: 'Em que mês o caixa acumulado volta ao positivo para valer.',
    formula:
      'O primeiro mês, a partir do pior ponto da curva, em que o acumulado deixa de ser negativo. Se a curva afunda de novo (incorporação em fases), o que parecia payback não era. Sem capital exigido, não há payback.',
    unit: 'quantidade',
    source: 'Planilha de fluxos do Real Estate Equity',
    owner: 'Gestor de portfólio',
    engine: 'investment/real-estate-equity › projection 1.0.0',
    seal: 'estimado',
    screens: ['Gestão › Monitoramento › Real Estate Equity (empreendimentos)'],
    notes: ['A unidade é o mês (AAAA-MM). Santuá: 06/2029 depois do financiamento (caso 11).'],
  },
  {
    id: 'valor_presente_do_projeto',
    name: 'Valor presente do fluxo (DCF)',
    definition: 'Quanto vale hoje o fluxo que o empreendimento ainda tem pela frente.',
    formula:
      'Σ fluxo do mês ÷ (1 + i)^(t/12), da data-base em diante (o passado já virou caixa); a taxa anual vira mensal por equivalência composta. Perpetuidade de Gordon só se pedida e só se a taxa passar do crescimento.',
    unit: 'BRL',
    source: 'Planilha de fluxos do Real Estate Equity; taxa de desconto escolhida pelo analista',
    owner: 'Gestor de portfólio',
    engine: 'investment/real-estate-equity › dcf 1.0.0',
    seal: 'estimado',
    screens: ['Gestão › Monitoramento › Real Estate Equity (empreendimentos)'],
    notes: [
      'Santuá a 15% a.a., data-base 24/11/2026: R$ 18.432.517,62 sobre R$ 24.431.362,08 nominais (caso 12).',
      'A 100% do projeto, não na fatia do fundo. Um laudo antigo e um DCF de hoje divergem muito (Santuá: R$ 3,35 mi contra R$ 18,4 mi): a marcação precisa de data e validade.',
    ],
  },
  {
    id: 'evolucao_da_obra',
    name: 'Evolução da obra',
    definition: 'Quanto da obra já foi executado em custo, sobre o custo de obra total.',
    formula:
      'Obra acumulada ÷ obra total do projeto, em módulo (estorno não faz a obra andar para trás). Mede a linha de obra, não o custo cheio; nos cinco projetos legados sem as parcelas, a base é o custo cheio e a tela diz.',
    unit: 'pct',
    source: 'Planilha de fluxos do Real Estate Equity',
    owner: 'Gestor de portfólio',
    engine: 'investment/real-estate-equity › constructionCurve 1.0.0',
    seal: 'estimado',
    screens: ['Gestão › Monitoramento › Real Estate Equity (empreendimentos)'],
    notes: [
      'Santuá: 52,52% em 11/2026 pela curva financeira; a medição física lançada diz 31,28% em 07/2026. As duas medem coisas diferentes e não são comparáveis sem dizer qual é qual (caso 16).',
    ],
  },
  {
    id: 'desvio_da_obra',
    name: 'Desvio da obra (realizado − previsto)',
    definition:
      'Quantos pontos percentuais a obra medida está à frente ou atrás da obra prevista no mês da última medição.',
    formula:
      'Última medição de obra lançada até o mês de referência (%) − previsto acumulado da curva de obra no mesmo mês (%). Positivo é obra adiantada; negativo, atrasada.',
    unit: 'pct',
    source: 'Medições de obra lançadas e planilha de fluxos do Real Estate Equity',
    owner: 'Gestor de portfólio',
    engine: 'investment/real-estate-equity › projectTimeline 1.0.0',
    seal: 'estimado',
    screens: ['Gestão › Monitoramento › Real Estate Equity › Books'],
    notes: [
      'O previsto é a curva de CUSTO da planilha (obra paga sobre obra total) e o realizado é a medição FÍSICA: medem coisas diferentes (caso 16). A tela diz qual é qual e não chama o desvio de atraso de cronograma.',
      'Sem medição lançada não há realizado nem desvio: a tela mostra só o previsto, nunca um zero.',
      'Só vale a última medição de cada mês até o mês de referência; medição sem percentual não conta.',
    ],
  },
  {
    id: 'moic_tvpi',
    name: 'MOIC (TVPI)',
    definition: 'Quantas vezes o capital aportado já voltou ou está marcado.',
    formula: '(distribuído + NAV) ÷ aportado. É a mesma medida que o TVPI: DPI + RVPI.',
    unit: 'razao',
    source: 'Aportes, distribuições e NAV do Real Estate Equity',
    owner: 'Gestor de portfólio',
    engine: 'investment/real-estate-equity › portfolioMetrics 1.0.0',
    seal: 'estimado',
    screens: ['Gestão › Monitoramento › Real Estate Equity (dashboard)'],
    notes: [
      'Hoje os aportes e as distribuições são capital MODELADO pela planilha (necessidade de investimento e retorno), não caixa: o múltiplo mede o modelo contra o modelo até haver extrato real do veículo.',
      'Sem capital aportado não há múltiplo: o valor fica vazio, nunca zero.',
    ],
  },
  {
    id: 'dpi',
    name: 'DPI',
    definition: 'Quanto do capital aportado já voltou em distribuições.',
    formula: 'distribuído ÷ aportado.',
    unit: 'razao',
    source: 'Aportes e distribuições do Real Estate Equity',
    owner: 'Gestor de portfólio',
    engine: 'investment/real-estate-equity › portfolioMetrics 1.0.0',
    seal: 'estimado',
    screens: ['Gestão › Monitoramento › Real Estate Equity (dashboard)'],
    notes: ['Mesma ressalva do MOIC: capital modelado, não caixa.'],
  },
  {
    id: 'tir_agregada',
    name: 'TIR agregada',
    definition:
      'A taxa de retorno anual de todos os aportes e distribuições juntos, com o NAV no fim.',
    formula:
      'TIR do fluxo datado (aportes −, distribuições +) com o NAV como valor terminal na data de referência, anualizada. Fora de escala (acima de 1.000% a.a., como uma safra com pouco capital e NAV cheio) não se reporta.',
    unit: 'pct_aa',
    source: 'Aportes, distribuições e NAV do Real Estate Equity',
    owner: 'Gestor de portfólio',
    engine: 'investment/real-estate-equity › portfolioMetrics 1.0.0',
    seal: 'estimado',
    screens: ['Gestão › Monitoramento › Real Estate Equity (dashboard)'],
    notes: [
      'O sistema anterior mostrava 16.782% na safra de 2026 (R$ 144.872,50 de capital chamado): aqui o valor não é reportado.',
      'Mistura marcações de 100% do projeto com capital modelado: não é o retorno da fatia do fundo.',
    ],
  },
  {
    id: 'credito_ltv',
    name: 'LTV do lastro de crédito',
    definition: 'Quanto da garantia o saldo devedor da CCI consome.',
    formula:
      'saldo devedor ÷ garantia total × 100, em que a garantia total é o valor de mercado do laudo mais o colateral retido. Sem garantia informada não há LTV (nulo, nunca zero).',
    unit: 'pct',
    source: 'Fatos da servicer (saldo e valor da garantia) e o colateral retido',
    owner: 'Analista de crédito',
    engine: 'investment/underlyings › creditRating.ltvOf 1.0.0',
    seal: 'gerencial',
    screens: ['Gestão › Lastros'],
    notes: [
      'É a única definição de LTV: o rating, a elegibilidade e os indicadores leem a mesma função (o sistema anterior tinha três, que só davam o mesmo número porque o colateral retido está zerado).',
      'O LTV da carteira divide o saldo de todas as CCIs pela garantia total, inclusive o saldo das que não têm garantia (55,25% na base de 28); o LTV só das com garantia é 54,74%. A tela mostra os dois e diz o que cada um mede.',
    ],
  },
  {
    id: 'credito_recebimento_mensal',
    name: 'Recebimento mensal da carteira de crédito',
    definition: 'Quanto a carteira de crédito de um veículo (ou de todos) recebeu no mês.',
    formula:
      'Σ valor pago das parcelas de cada veículo pela data do pagamento (arquivo por parcela) ou o recebimento informado no mês (arquivo mensal). A média de referência é a dos últimos 12 meses apurados. O mês sem dado é lacuna, nunca zero.',
    unit: 'BRL',
    source: 'Arquivo de pagamentos da carteira de crédito (por parcela ou mensal por veículo)',
    owner: 'Analista de crédito',
    engine: 'investment/underlyings › creditCashSeries.receiptSeries 1.0.0',
    seal: 'gerencial',
    screens: ['Gestão › Monitoramento › CCIs'],
    notes: [
      'Substitui os recebimentos digitados no código do painel antigo (até 06/2026): aqui o número nasce do arquivo enviado e guarda o lote, o hash e a data em que o sistema soube.',
      'O painel antigo tratava o mês sem número como "não recebeu nada"; aqui ele aparece marcado como não apurado.',
    ],
  },
  {
    id: 'credito_rastro_safra',
    name: 'Rastro de inadimplência por safra de vencimento',
    definition: 'Do que venceu em cada mês, quanto já foi pago e quanto segue em aberto.',
    formula:
      'Por mês de vencimento: pago = Σ valor pago das parcelas que venceram no mês; em aberto = Σ valor devido − pago, nas parcelas ainda não quitadas; os percentuais somam 100 sobre o vencido do mês. No arquivo mensal vêm prontos (safra recebido e safra inadimplente).',
    unit: 'BRL',
    source: 'Arquivo de pagamentos da carteira de crédito (por parcela ou mensal por veículo)',
    owner: 'Analista de crédito',
    engine: 'investment/underlyings › creditCashSeries.vintageSeries 1.0.0',
    seal: 'gerencial',
    screens: ['Gestão › Monitoramento › CCIs'],
    notes: [
      'A safra recente ainda não terminou de ser paga: o em aberto dela encolhe nos meses seguintes. Comparar safras exige olhar a idade delas.',
      'No arquivo por parcela, a parcela vencida e sem pagamento só conta como em aberto se a data-base for posterior ao vencimento.',
    ],
  },
  {
    id: 'credito_cobertura_pagamentos',
    name: 'Cobertura do histórico de pagamentos',
    definition: 'Quais meses o sistema tem de pagamentos de cada veículo e quais faltam.',
    formula:
      'Do primeiro ao último mês com recebimento de cada veículo: quantos meses têm fato e quais não têm.',
    unit: 'quantidade',
    source: 'Fatos de pagamento gravados (credit_cash_facts)',
    owner: 'Analista de crédito',
    engine: 'investment/underlyings › creditCashSeries.cashCoverage 1.0.0',
    seal: 'gerencial',
    screens: ['Gestão › Monitoramento › CCIs'],
    notes: ['Diz onde o histórico tem buraco, para ninguém ler a lacuna como mês sem recebimento.'],
  },
  {
    id: 'credito_provisao',
    name: 'Provisão (PDD) do lastro de crédito',
    definition: 'Quanto do saldo devedor da CCI se espera perder, pela régua por faixa de atraso.',
    formula:
      'saldo devedor × percentual da faixa do atraso. O atraso usado é o pior do devedor dentro do mesmo veículo (arrasto); a régua do veículo pode zerar a provisão ou trocar percentuais.',
    unit: 'BRL',
    source: 'Fatos da servicer e a metodologia de crédito vigente (régua de 15 faixas)',
    owner: 'Analista de crédito',
    engine: 'investment/underlyings › creditProvision 1.0.0',
    seal: 'gerencial',
    screens: ['Gestão › Lastros'],
    notes: [
      'A provisão não olha a garantia: 245 dias provisionam igual com LTV de 20% e de 130%. É a versão 1.0 da metodologia (decisão de 24/11/2026); o comitê recalibra em versão nova.',
      'A provisão do veículo sem PDD (HIGH REALTY) é apurada fora do modelo: aparece zerada aqui, o que não é isenção de risco.',
      'O percentual por faixa é o efetivo (provisão ÷ saldo da faixa), que difere do nominal onde há régua de veículo.',
    ],
  },
  {
    id: 'credito_efeito_arrasto',
    name: 'Efeito do arrasto na provisão',
    definition:
      'Quanto a provisão cresce porque o pior atraso de um devedor contamina as outras CCIs dele.',
    formula: 'provisão com arrasto − provisão pelo atraso próprio de cada CCI.',
    unit: 'BRL',
    source: 'Fatos da servicer e a metodologia de crédito vigente',
    owner: 'Analista de crédito',
    engine: 'investment/underlyings › creditProvision.portfolioProvision 1.0.0',
    seal: 'gerencial',
    screens: ['Gestão › Lastros'],
    notes: [
      'O grupo é devedor + veículo, pelo nome normalizado: grafia diferente do mesmo devedor quebra o grupo. CCI sem devedor não arrasta nem é arrastada.',
    ],
  },
  {
    id: 'credito_saldo_com_atraso_pct',
    name: 'Saldo com atraso',
    definition: 'A parte do saldo que está em contratos com qualquer atraso.',
    formula:
      'Σ saldo dos contratos com dias de atraso > 0 ÷ Σ saldo × 100. O contrato entra inteiro.',
    unit: 'pct',
    source: 'Fatos da servicer',
    owner: 'Analista de crédito',
    engine: 'investment/underlyings › creditIndicators.creditKpis 1.0.0',
    seal: 'gerencial',
    screens: ['Gestão › Lastros'],
    notes: [
      'Não é o valor vencido: um contrato de R$ 1 mi com R$ 5 mil vencidos entra inteiro aqui e só com os R$ 5 mil na inadimplência.',
    ],
  },
  {
    id: 'credito_saldo_acima_de_dias_pct',
    name: 'Saldo com atraso acima de 30, 60 e 90 dias',
    definition:
      'A parte do saldo que está em contratos com mais de 30, 60 e 90 dias de atraso, mês a mês.',
    formula:
      'Σ saldo dos contratos com dias de atraso > corte ÷ Σ saldo × 100, sobre o fato mais recente de cada CCI no mês, com a correção do analista por cima. 90 dias exatos não são "acima de 90".',
    unit: 'pct',
    source: 'Fatos mensais da servicer, por data-base',
    owner: 'Analista de crédito',
    engine: 'investment/underlyings › creditSeries.delinquencySeries 1.0.0',
    seal: 'gerencial',
    screens: ['Gestão › Lastros'],
    notes: [
      'Substitui a série de faixa que o sistema anterior lia de constantes digitadas no código (até 06/2026, sem fonte nem data).',
      'Mês sem fato não aparece: a série não inventa ponto. As séries de recebimento e de rastro dependem do que foi pago no mês, que o arquivo da servicer não traz.',
    ],
  },
  {
    id: 'credito_inadimplencia_pct',
    name: 'Inadimplência (valor vencido)',
    definition: 'A parte do saldo que é parcela vencida e não paga, como a servicer reporta.',
    formula: 'Σ valor inadimplente reportado ÷ Σ saldo devedor × 100.',
    unit: 'pct',
    source: 'Fatos da servicer',
    owner: 'Analista de crédito',
    engine: 'investment/underlyings › creditIndicators.creditKpis 1.0.0',
    seal: 'gerencial',
    screens: ['Gestão › Lastros'],
    notes: [
      'Medida diferente do saldo com atraso: aqui só entra a parcela vencida, não o contrato.',
    ],
  },
  {
    id: 'credito_cobertura_rating',
    name: 'Cobertura do rating',
    definition: 'Quanto do peso da metodologia tinha nota para compor o rating da CCI.',
    formula:
      'peso dos pilares que têm ao menos um critério com nota ÷ peso total dos pilares. Critério sem nota sai da conta e não vale zero.',
    unit: 'pct',
    source: 'Fatos da servicer (LTV e atraso) e a análise (DSCR e critérios qualitativos)',
    owner: 'Analista de crédito',
    engine: 'investment/underlyings › creditRating.compose 1.0.0',
    seal: 'estimado',
    screens: ['Gestão › Lastros'],
    notes: [
      'Abaixo do mínimo da metodologia (padrão 80%) o rating aparece marcado como preliminar. Na base de 28, nenhuma CCI tem DSCR nem critério qualitativo: a cobertura é de 60% (30% nas duas sem garantia) e todos os ratings são preliminares.',
    ],
  },
  {
    id: 'credito_elegiveis_valor',
    name: 'Saldo elegível',
    definition: 'O saldo das CCIs que passam nos cortes de elegibilidade da metodologia.',
    formula:
      'Σ saldo das CCIs com atraso ≤ corte de dias e LTV ≤ corte de LTV; a decisão do analista prevalece, explícita. Sem garantia informada o LTV não reprova.',
    unit: 'BRL',
    source: 'Fatos da servicer e a metodologia de crédito vigente',
    owner: 'Analista de crédito',
    engine: 'investment/underlyings › creditProvision.isEligible 1.0.0',
    seal: 'gerencial',
    screens: ['Gestão › Lastros'],
    notes: [
      'Os cortes (90 dias e 100% de LTV) são parâmetros da metodologia, não constantes do código.',
    ],
  },
  {
    id: 'credito_concentracao_top5',
    name: 'Concentração nos 5 maiores devedores',
    definition: 'Quanto do saldo está nos cinco maiores devedores.',
    formula: 'Σ saldo dos 5 maiores grupos de devedor ÷ Σ saldo × 100.',
    unit: 'pct',
    source: 'Fatos da servicer',
    owner: 'Analista de crédito',
    engine: 'investment/underlyings › creditIndicators.concentration 1.0.0',
    seal: 'gerencial',
    screens: ['Gestão › Lastros'],
    notes: ['O grupo é o mesmo do arrasto (devedor + veículo).'],
  },
  {
    id: 'ri_em_prospeccao',
    name: 'Relações em prospecção',
    definition: 'Quantas relações estão abertas no fluxo de prospecção.',
    formula:
      'Contagem das relações do funil com etapa aberta (Início, Contato Inicial, Reunião Agendada, Follow-up).',
    unit: 'quantidade',
    source: 'Cadastro de Relações com Investidores (ir_parties)',
    owner: 'Comercial e RI',
    engine: 'opportunity/investor-relations › relationEngine.summarizeRelations 2.0.0',
    seal: 'manual',
    screens: ['Oportunidades › Relações com Investidores › Painel'],
    notes: ['Não traz valor financeiro: a página gerencia investidores e parceiros, não negócios.'],
  },
  {
    id: 'ri_conversao',
    name: 'Conversão da prospecção',
    definition: 'Das relações encerradas nos últimos 12 meses, quantas fecharam.',
    formula:
      'Fechadas ÷ (Fechadas + Perdidas) × 100, com a data de encerramento nos últimos 365 dias.',
    unit: 'pct',
    source: 'Cadastro de Relações com Investidores (ir_parties)',
    owner: 'Comercial e RI',
    engine: 'opportunity/investor-relations › relationEngine.summarizeRelations 2.0.0',
    seal: 'manual',
    screens: ['Oportunidades › Relações com Investidores › Painel'],
    notes: [
      'Sem encerramentos no período, a tela mostra "sem dados", não 0%.',
      'Relação aberta não entra na conta.',
    ],
  },
  {
    id: 'ri_ciclo_medio',
    name: 'Ciclo médio de fechamento',
    definition: 'Quantos dias, em média, uma relação leva do cadastro ao fechamento.',
    formula:
      'Média de (data de encerramento − data de cadastro), em dias, das fechadas nos últimos 12 meses.',
    unit: 'dias',
    source: 'Cadastro de Relações com Investidores (ir_parties)',
    owner: 'Comercial e RI',
    engine: 'opportunity/investor-relations › relationEngine.summarizeRelations 2.0.0',
    seal: 'manual',
    screens: ['Oportunidades › Relações com Investidores › Painel'],
    notes: ['A data de cadastro é a de criação no sistema, não a do primeiro contato real.'],
  },
  {
    id: 'ri_paradas',
    name: 'Relações paradas',
    definition: 'Relações abertas sem interação registrada há mais de 30 dias.',
    formula:
      'Contagem das abertas em que (hoje − última interação, ou o cadastro se nunca houve) > 30 dias.',
    unit: 'quantidade',
    source: 'Cadastro de Relações com Investidores (ir_parties, ir_interactions)',
    owner: 'Comercial e RI',
    engine: 'opportunity/investor-relations › relationEngine.summarizeRelations 2.0.0',
    seal: 'manual',
    screens: ['Oportunidades › Relações com Investidores › Painel'],
    notes: [
      'Só conta o que foi registrado: contato feito fora do sistema não tira a relação daqui.',
    ],
  },
  {
    id: 'ri_cadastros',
    name: 'Relações nos cadastros',
    definition:
      'Quantos investidores e quantos parceiros estão no cadastro, separados em ativos e inativos.',
    formula:
      'Contagem das relações com data de entrada no cadastro; Investidores = tipo investidor, Parceiros = distribuidor, prestador e originador; ativos e inativos pela situação.',
    unit: 'quantidade',
    source: 'Cadastro de Relações com Investidores (ir_parties)',
    owner: 'Comercial e RI',
    engine: 'opportunity/investor-relations › relationEngine.summarizeRelations 2.0.0',
    seal: 'manual',
    screens: ['Oportunidades › Relações com Investidores › Painel'],
    notes: [
      'A relação entra no cadastro ao fechar a prospecção ou por cadastro direto; inativar guarda o motivo e não apaga nada.',
    ],
  },
  {
    id: 'ri_interacoes',
    name: 'Interações e novas relações',
    definition: 'As interações registradas e as relações cadastradas nos últimos 30 dias.',
    formula:
      'Contagem de interações com data nos últimos 30 dias; contagem de relações criadas nos últimos 30 dias.',
    unit: 'quantidade',
    source: 'Cadastro de Relações com Investidores (ir_parties, ir_interactions)',
    owner: 'Comercial e RI',
    engine: 'opportunity/investor-relations › relationEngine.summarizeRelations 2.0.0',
    seal: 'manual',
    screens: ['Oportunidades › Relações com Investidores › Painel'],
    notes: ['A data da interação é a informada por quem registra.'],
  },
  {
    id: 'boletas_no_periodo',
    name: 'Boletas no período',
    definition: 'Quantas boletas foram registradas no período, de todos os fundos.',
    formula:
      'Contagem das boletas (compra e venda) com data de operação no período, sem as canceladas.',
    unit: 'quantidade',
    source: 'Boletas registradas (tabela boletas)',
    owner: 'Backoffice',
    engine: 'investment/trading › boletaBoard 2.0.0',
    seal: 'gerencial',
    screens: ['Gestão › Trading › Boletas'],
    notes: ['O período abre nos últimos 30 dias; passa de 500 boletas, a tela avisa que cortou.'],
  },
  {
    id: 'boletas_sem_operacao',
    name: 'Boletas sem operação',
    definition:
      'Quantas compras e vendas registradas nenhuma operação da esteira explica: uma quebra a investigar.',
    formula:
      'Contagem das boletas vigentes no período que não estão ligadas a uma operação na conferência. A boleta cancelada não conta.',
    unit: 'quantidade',
    source: 'Boletas registradas e conferência da esteira (trade_operation_bookings)',
    owner: 'Backoffice',
    engine: 'investment/trading › boletaBoard 2.0.0',
    seal: 'gerencial',
    screens: ['Gestão › Trading › Boletas'],
    notes: [
      'Operação nasce de boleta ou de evento, nunca da diferença entre duas carteiras (regra de dado 1); a boleta sem operação é o inverso e vira pendência com dono.',
      'Boleta registrada antes da esteira existir aparece aqui: ainda não há operação para ela.',
    ],
  },
  {
    id: 'boletas_a_liquidar',
    name: 'Boletas a liquidar',
    definition: 'Quantas boletas vigentes ainda têm a data de liquidação por vir.',
    formula:
      'Contagem das boletas vigentes no período cuja data de liquidação é depois de hoje (dia de Brasília). Na data de liquidação, a boleta já conta como liquidada.',
    unit: 'quantidade',
    source: 'Boletas registradas (data de liquidação da boleta)',
    owner: 'Backoffice',
    engine: 'investment/trading › boletaBoard 2.0.0',
    seal: 'gerencial',
    screens: ['Gestão › Trading › Boletas'],
    notes: [
      'A situação vem da data: o sistema não guarda uma confirmação à parte. O documento da boleta (nota de corretagem) é a evidência.',
    ],
  },
  {
    id: 'resultado_do_dia_da_carteira',
    name: 'Resultado do dia da carteira',
    definition: 'O que a cota rendeu no dia sobre as cotas que já existiam na carteira anterior.',
    formula:
      'Cotas da carteira anterior × (cota do dia − cota da carteira anterior). Com a captação líquida implícita e a diferença de arredondamento, fecha exatamente a variação do PL.',
    unit: 'BRL',
    source: 'Carteira em revisão (XML ou manual) e carteira publicada anterior da subclasse',
    owner: 'Backoffice',
    engine: 'investment/ingestion › consolidationStatement 1.0.0',
    seal: 'oficial',
    screens: ['Gestão › Backoffice › Nova Carteira (Demonstrativo)'],
    notes: ['Sem carteira anterior publicada, o demonstrativo não tem ponte.'],
  },
  {
    id: 'captacao_liquida_implicita_do_dia',
    name: 'Captação líquida implícita do dia',
    definition:
      'O valor das cotas que entraram ou saíram entre a carteira anterior e a do dia, à cota do dia.',
    formula: '(Cotas do dia − cotas da carteira anterior) × cota do dia.',
    unit: 'BRL',
    source: 'Carteira em revisão (XML ou manual) e carteira publicada anterior da subclasse',
    owner: 'Backoffice',
    engine: 'investment/ingestion › consolidationStatement 1.0.0',
    seal: 'oficial',
    screens: ['Gestão › Backoffice › Nova Carteira (Demonstrativo)'],
    notes: [
      'É implícita: nasce da diferença do número de cotas, não de uma captação registrada. A captação registrada fica em Fundos › Carteira › Movimentações.',
    ],
  },
  {
    id: 'pl_pela_conta_da_carteira',
    name: 'PL pela conta da carteira',
    definition:
      'O patrimônio líquido refeito a partir das contas da carteira, para conferir o informado.',
    formula:
      'Total dos ativos + a receber − a pagar + cotas a emitir − cotas a resgatar. A diferença contra o PL informado aparece à parte.',
    unit: 'BRL',
    source: 'Carteira em revisão (XML ou manual)',
    owner: 'Backoffice',
    engine: 'investment/ingestion › consolidationStatement 1.0.0',
    seal: 'oficial',
    screens: ['Gestão › Backoffice › Nova Carteira (Demonstrativo)'],
    notes: ['Na carteira consolidada com ajustes, o selo é gerencial: o ajuste é do analista.'],
  },
  {
    id: 'variacao_da_posicao_por_efeito',
    name: 'Variação da posição por efeito',
    definition:
      'Quanto da variação de valor de uma posição entre dois dias veio da quantidade e quanto veio do preço.',
    formula:
      'Efeito quantidade = (quantidade do dia − anterior) × preço anterior; efeito preço = quantidade do dia × (preço do dia − anterior). Posição nova ou encerrada é só quantidade; o que não tem quantidade (o caixa) é efeito de saldo.',
    unit: 'BRL',
    source: 'Carteira em revisão (XML ou manual) e carteira publicada anterior da subclasse',
    owner: 'Backoffice',
    engine: 'investment/ingestion › consolidationStatement 1.0.0',
    seal: 'oficial',
    screens: ['Gestão › Backoffice › Nova Carteira (Demonstrativo)'],
    notes: ['A posição se casa entre os dois dias pelo instrumento; sem ele, pelo ISIN ou código.'],
  },
  {
    id: 'movimentacao_sugerida_pela_leitura',
    name: 'Movimentação sugerida pela leitura do XML',
    definition:
      'A compra ou venda que a variação de quantidade de um ativo, entre a carteira publicada anterior e a do dia, sugere. É só uma sugestão: o analista decide se foi movimentação ou outro ajuste (vencimento, amortização, bonificação).',
    formula:
      'Quantidade movida = |quantidade do dia − quantidade anterior|; compra se subiu, venda se caiu. Valor estimado = quantidade movida × preço de referência (o do dia, ou o da véspera se a posição foi encerrada). O caixa não entra.',
    unit: 'BRL',
    source: 'Carteira em revisão (XML ou manual) e carteira publicada anterior da subclasse',
    owner: 'Backoffice',
    engine: 'investment/ingestion › movementSuggestions 1.0.0',
    seal: 'estimado',
    screens: [
      'Gestão › Backoffice › Nova Carteira (Sugestão de Leitura de Movimentação Realizada)',
    ],
    notes: [
      'Sem carteira anterior publicada não há sugestão. O preço do dia nem sempre é o da operação: o valor é estimado, e o preço informado pelo analista ou o da boleta prevalece na movimentação.',
    ],
  },
  {
    id: 'valor_da_movimentacao_realizada',
    name: 'Valor da movimentação realizada',
    definition:
      'O valor de uma compra ou venda que o analista confirmou ao subir a carteira, guardada no histórico do fundo.',
    formula:
      'Quantidade movida × preço da movimentação (o da boleta que ela cumpriu, o informado pelo analista ou o de referência da leitura).',
    unit: 'BRL',
    source: 'Movimentação confirmada pelo analista (fund_movements)',
    owner: 'Backoffice',
    engine: 'investment/ingestion › movementDecisions',
    seal: 'manual',
    screens: ['Gestão › Fundos › Carteira › Movimentações'],
    notes: [
      'A movimentação não é apagada: a anulação fica registrada, com o motivo. A movimentação anulada não conta.',
    ],
  },
];

const BY_ID = new Map(METRICS.map((m) => [m.id, m]));

export function metric(id: string): Metric {
  const found = BY_ID.get(id);
  if (!found) throw new Error(`Métrica fora do catálogo: ${id}`);
  return found;
}

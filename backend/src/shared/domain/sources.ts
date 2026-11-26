/**
 * Catálogo de fontes (arquitetura-alvo › Fontes; ADR 0007): o contrato de cada fonte de dado da
 * plataforma. O que ela traz, quando, quem responde por ela, o leiaute que o leitor declara e
 * a precedência dos campos que ela disputa. Mora no código, junto dos leitores (decisão do
 * usuário de 11/11/2026): fonte nova exige leitor novo, e entra aqui antes de entrar numa tela.
 */

export type SourceStatus = 'em_uso' | 'prevista';

/** De onde a tela tira a saúde ao vivo da fonte. */
export type SourceHealthKind = 'arquivos' | 'coleta_de_mercado' | 'nenhuma';

export interface SourceContract {
  id: string;
  name: string;
  status: SourceStatus;
  /** O que a fonte traz. */
  brings: string;
  /** Quando chega. */
  cadence: string;
  /** O papel no alvo: o que o dado é para a plataforma. */
  role: string;
  /** A área que responde pela chegada e pelas pendências (catálogo `areas.ts`). */
  ownerArea: string;
  /** Como chega: a tela, o script ou a coleta. */
  entry: string;
  /** O leiaute que o leitor declara; coluna se acha pelo nome, nunca pela posição. */
  layout: string;
  /** Os tipos de identificador que a fonte usa para chamar as coisas. */
  identifierKinds: string[];
  /** A precedência que vale hoje nos campos que a fonte disputa. Texto: ainda não é editável. */
  precedence: string[];
  health: SourceHealthKind;
}

export const SOURCES: SourceContract[] = [
  {
    id: 'xml_anbima',
    name: 'XML ANBIMA do administrador',
    status: 'em_uso',
    brings: 'Carteira, PL, cota, provisões e despesas de cada classe, com o cabeçalho do fundo.',
    cadence: 'D+1, com atrasos',
    role: 'ABOR: conferência e carimbo de oficial. Não é a origem da posição (ADR 0003).',
    ownerArea: 'backoffice',
    entry: 'Envio em Operação › Backoffice › Ingestão; o arquivo bruto é guardado pelo hash.',
    layout:
      'Arquivo de posição ANBIMA 4.01 (`arquivoposicao_4_01`): um `<fundo>` por classe, com os blocos titpublico, titprivado, acoes, opcoesacoes, cotas, caixa e imoveis.',
    identifierKinds: ['isin', 'cetip', 'ticker', 'matricula', 'rotulo_fonte'],
    precedence: [
      'Nome do fundo: o do cadastro vale sobre o do XML, que trunca e não acompanha mudança de nome.',
      'Gestora, administrador e custodiante: o cabeçalho do XML vale sobre a memória de cálculo; a edição manual vale sobre os dois.',
      'Emissor do papel: o CNPJ de qualquer aparição preenchida; o vazio não apaga o preenchido.',
      'ISIN: o real vale; o de preenchimento, o do banco e o de classe de fundo em título privado são descartados.',
    ],
    health: 'arquivos',
  },
  {
    id: 'memoria_de_calculo',
    name: 'Memória de cálculo',
    status: 'em_uso',
    brings: 'Histórico de cota e de carteira anterior ao XML regular.',
    cadence: 'Uma vez, na carga da reconstrução',
    role: 'Saldo inicial e passado, marcado como reconstrução.',
    ownerArea: 'backoffice',
    entry:
      'Carga por script (`investment:load-reconstruction`), a partir da exportação do sistema anterior.',
    layout:
      'Carteiras exportadas do sistema anterior em JSON por linhas, uma por fundo; o nome do bloco da planilha é o rótulo do papel.',
    identifierKinds: ['rotulo_fonte', 'cetip', 'ticker', 'selic_vencimento'],
    precedence: [
      'Nome do fundo: a ficha vale sobre a lâmina da memória, que vale sobre o XML.',
      'O rótulo da memória só casa com o rótulo da própria memória: o texto livre muda de planilha para planilha.',
      'Classe: reconhecida pela cota e pelo PL, nunca pela quantidade.',
    ],
    health: 'arquivos',
  },
  {
    id: 'sistema_anterior',
    name: 'Sistema anterior (Sistema Asset)',
    status: 'em_uso',
    brings: 'O cadastro de ativos, as fichas de fundo, a ata e a obrigação que foram migradas.',
    cadence: 'Uma vez, por pacote de migração',
    role: 'Proveniência do que foi lançado à mão no sistema anterior.',
    ownerArea: 'backoffice',
    entry: 'Cargas por script, a partir da exportação de cada pacote (`docs/migracao/pacotes`).',
    layout: 'Exportação em JSON de cada pacote, validada por schema na carga.',
    identifierKinds: ['isin', 'cetip', 'ticker', 'matricula', 'selic_vencimento', 'rotulo_fonte'],
    precedence: [
      'A carga não atualiza o que já existe: o que alguém editou nunca é tocado.',
      'Dado de teste do sistema anterior não entra (decisão de 04/11/2026).',
    ],
    health: 'arquivos',
  },
  {
    id: 'manual',
    name: 'Lançamento manual',
    status: 'em_uso',
    brings:
      'O que uma pessoa cria ou corrige na plataforma: cadastro, boleta, obrigação, documento.',
    cadence: 'Quando alguém lança',
    role: 'Correção e complemento, sempre com autor e histórico.',
    ownerArea: 'backoffice',
    entry:
      'As telas de escrita; unir, separar, estornar e mudar tipo de classe passam por aprovação.',
    layout: 'Os formulários da plataforma, validados na borda.',
    identifierKinds: ['isin', 'cetip', 'ticker', 'matricula', 'selic_vencimento'],
    precedence: [
      'A edição manual vale sobre qualquer fonte de arquivo, no campo editado.',
      'Só o campo alterado muda de fonte; os demais mantêm quem os trouxe.',
    ],
    health: 'nenhuma',
  },
  {
    id: 'bcb_sgs',
    name: 'BCB: séries temporais (SGS)',
    status: 'em_uso',
    brings: 'CDI, Selic, Selic meta, IPCA, IGP-M, INCC, dólar e euro (PTAX).',
    cadence: 'Diário (taxas e câmbio) e mensal (inflação)',
    role: 'Índices para rentabilidade, benchmark e cenário.',
    ownerArea: 'backoffice',
    entry: 'Coleta pelo botão em Dashboard Geral › Mercado ou por `npm run market:collect`.',
    layout: 'API do SGS em JSON, uma série por código (`data`, `valor`).',
    identifierKinds: [],
    precedence: ['Ponto já gravado não é sobrescrito: a revisão da fonte é contada e ignorada.'],
    health: 'coleta_de_mercado',
  },
  {
    id: 'bcb_focus',
    name: 'BCB: Focus',
    status: 'em_uso',
    brings: 'Mediana das expectativas de mercado para IPCA, Selic, PIB e câmbio, por ano.',
    cadence: 'Semanal',
    role: 'Cenário: o que o mercado espera.',
    ownerArea: 'backoffice',
    entry: 'A mesma coleta de mercado.',
    layout: 'API Olinda do BCB (expectativas anuais), em JSON.',
    identifierKinds: [],
    precedence: ['Uma pesquisa por indicador, ano e data: a mesma pesquisa não entra duas vezes.'],
    health: 'coleta_de_mercado',
  },
  {
    id: 'anbima_ettj',
    name: 'ANBIMA: curva de juros (ETTJ)',
    status: 'em_uso',
    brings: 'A estrutura a termo: taxa prefixada, real e inflação implícita por vértice.',
    cadence: 'Diário',
    role: 'Curva para marcação e para ler o cenário de juros.',
    ownerArea: 'backoffice',
    entry: 'A mesma coleta de mercado.',
    layout: 'Arquivo de curvas zero da ANBIMA, por vértice em dias úteis.',
    identifierKinds: [],
    precedence: ['Uma curva por dia: o dia já coletado não é substituído.'],
    health: 'coleta_de_mercado',
  },
  {
    id: 'cvm',
    name: 'CVM: dados abertos',
    status: 'prevista',
    brings: 'Informe diário, cadastro de fundos e CDA mensal.',
    cadence: 'Diário e mensal',
    role: 'Cota de fundos de terceiros, look-through e conferência de cadastro (o CNPJ das cotas sem CNPJ).',
    ownerArea: 'backoffice',
    entry: 'Ainda não há leitor.',
    layout: 'A definir com o leitor.',
    identifierKinds: [],
    precedence: [],
    health: 'nenhuma',
  },
  {
    id: 'b3_cetip_selic',
    name: 'B3, CETIP e SELIC',
    status: 'prevista',
    brings: 'Preços, proventos, eventos e custódia.',
    cadence: 'Diário',
    role: 'Preços e eventos de listados; conferência de custódia.',
    ownerArea: 'backoffice',
    entry: 'Ainda não há leitor.',
    layout: 'A definir com o leitor.',
    identifierKinds: [],
    precedence: [],
    health: 'nenhuma',
  },
  {
    id: 'passivo',
    name: 'Passivo (escriturador e administrador)',
    status: 'prevista',
    brings: 'Aplicações, resgates e cotistas.',
    cadence: 'D+0 a D+1',
    role: 'Livro de cotistas e liquidez.',
    ownerArea: 'backoffice',
    entry: 'Ainda não há leitor.',
    layout: 'A definir com o leitor.',
    identifierKinds: [],
    precedence: [],
    health: 'nenhuma',
  },
  {
    id: 'servicer',
    name: 'Servicer de crédito',
    status: 'em_uso',
    brings: 'Saldo, atraso, parcelas, garantia e behavior de cada CCI, por data-base.',
    cadence: 'Mensal',
    role: 'Fatos do lastro por data-base, com precedência sobre o digitado, salvo a correção do analista.',
    // Acompanhar o lastro é Monitoramento; a mesa de crédito é só a etiqueta (26/11/2026).
    ownerArea: 'monitoramento',
    entry:
      'Envio em Operação › Lastros (POST /investment/underlyings/servicer-files) ou por `npm run investment:ingest-servicer`; o arquivo bruto é guardado pelo hash e o mapeamento confirmado, lembrado.',
    layout:
      'CSV (ponto e vírgula; o Excel não é lido): código da servicer, saldo devedor e data-base, mais veículo, devedor, garantia, valor vencido, dias de atraso, parcelas, behavior 30/60/90, taxa, indexador, duration, vencimento, emissão e CETIP. A coluna se acha pelo nome e o mapeamento é confirmado por quem envia.',
    identifierKinds: ['rotulo_fonte', 'cetip'],
    precedence: [
      'Branco nunca apaga o preenchido: o campo em branco herda o do fato anterior e fica marcado como herdado (uma regra só, no lugar das duas do sistema anterior).',
      'A correção do analista vale sobre a servicer até ser solta; se a servicer discorda, abre-se uma pendência.',
      'CCI do cadastro que some do arquivo fica sem confirmar e vira pendência; nada é arquivado sozinho.',
      'O CETIP que a servicer traz e o cadastro não tem vira pendência para o cadastro.',
    ],
    health: 'nenhuma',
  },
];

export const sourceById = (id: string): SourceContract | null =>
  SOURCES.find((source) => source.id === id) ?? null;

/** O nome da fonte para a tela; o id quando a fonte não está no catálogo. */
export const sourceName = (id: string): string => sourceById(id)?.name ?? id;

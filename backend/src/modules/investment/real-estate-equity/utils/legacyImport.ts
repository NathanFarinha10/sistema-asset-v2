import { emptyFlowRow, parcelDivergence, projectionFromFlow, type FlowRow } from './cashFlow';

/**
 * O planejamento da importação dos dados do Real Estate Equity (pacote real-estate-equity, seções
 * 3 e 4). Função pura: recebe a exportação do sistema anterior, já lida e validada na borda, e
 * devolve o que entra por projeto e o que a conferência achou. Nada se grava aqui.
 *
 * Cada regra de dado nasceu de um caso real e vira validação da ingestão, com teste (regra de dado
 * nova é validação, não um `if` dentro do cálculo):
 *
 * - **Só mês de verdade.** As abas da planilha trazem as linhas 512 e 513 de totais; somá-las com
 *   os meses triplica tudo. Linha cujo mês não é `AAAA-MM` não entra.
 * - **Ruído não ancora a série.** Uma linha-modelo de 2004 com um centésimo de centavo ancorava o
 *   fluxo 19 anos antes do primeiro aporte real: linha com valores, todos de R$ 0,01 ou menos, é
 *   descartada.
 * - **Mês repetido é pendência, não soma.** Duas linhas do mesmo mês não se somam em silêncio.
 * - **Movimento só até a data de referência.** As distribuições projetadas até 2045 inflariam o
 *   DPI e o distribuído: o que está depois da data do arquivo não é movimento, é projeção.
 * - **O capital segue modelado.** Os aportes e as distribuições da planilha são "Necessidade de
 *   Investimento" e "Retorno" cortados na data-base de cada projeto, a 100% do projeto: entram com
 *   `origin = modelado_planilha`, nunca como caixa.
 * - **A marcação é a 100% do projeto**, não a fatia do fundo, e não se sobrescreve (o sistema
 *   anterior fazia upsert por data).
 * - **Zero em VGV, custo ou unidades é ausência**, não valor: a planilha traz 0 onde não há dado
 *   (SPE Retiro e Nova Suíça sem VGV). O que se grava é nulo, e a tela mostra "—".
 * - **Escala em milhares.** Os valores da planilha vêm em milhares; sem multiplicar por mil o
 *   portfólio entra mil vezes menor. Ticket médio abaixo de R$ 1.000 por unidade acusa escala.
 * - **Conferência das rubricas:** o fluxo por rubrica tem de reproduzir a projeção da planilha
 *   (`antes_fin` e `apos_fin`) mês a mês. Diferença acima de R$ 0,05 vira pendência.
 */

export const EQUITY_IMPORT_VERSION = '1.1.0';

/** As colunas de `fluxos.csv` do sistema anterior e a rubrica que cada uma é. */
export const LEGACY_FLOW_COLUMNS = {
  unidades_vendidas: 'unitsSold',
  vgv_bruto: 'grossSales',
  unidades_distratadas: 'unitsCancelled',
  vgv_distratado: 'cancelledSales',
  receita_unidades: 'unitRevenue',
  inadimplencia: 'delinquency',
  estoque: 'inventory',
  devolucoes_distratos: 'cancellationRefunds',
  outras_receitas: 'otherRevenue',
  impostos: 'taxes',
  taxa_obra: 'constructionFee',
  pos_obra: 'postConstruction',
  obra: 'construction',
  custo_obra: 'constructionCost',
  terreno: 'land',
  taxa_gestao_investida: 'managementFeeInvested',
  taxa_gestao_socio: 'managementFeePartner',
  taxa_gestao: 'managementFee',
  incorporacao: 'development',
  marketing: 'marketing',
  comercial: 'commercial',
  outras_despesas: 'otherExpenses',
  liberacao_fin: 'financingDrawdown',
  amortizacao_fin: 'financingRepayment',
  despesas_financeiras: 'financingExpenses',
} as const satisfies Record<string, Exclude<keyof FlowRow, 'month' | 'event'>>;

export const VALUATION_METHODS = ['laudo', 'dcf', 'custo', 'multiplo', 'analista'] as const;
export type ValuationMethod = (typeof VALUATION_METHODS)[number];

export interface LegacyProjectRecord {
  /** O id do empreendimento no sistema anterior: é o que liga os arquivos entre si. */
  projectId: string;
  name: string;
  /** O código da planilha ("6.3"), que é a chave do projeto no cadastro novo. */
  code: string | null;
  city: string | null;
  state: string | null;
  /** A fase que a planilha traz (`estudo`, `lancamento`, `obras`, `entregue`, `encerrado`). */
  phase: string | null;
  vgv: number | null;
  totalCost: number | null;
  units: number | null;
  /** `AAAA-MM-DD`. */
  startDate: string | null;
}

export interface LegacyMovementRecord {
  projectId: string;
  date: string;
  kind: 'aporte' | 'distribuicao';
  value: number;
  note: string | null;
}

export interface LegacyValuationRecord {
  projectId: string;
  date: string;
  method: string;
  value: number;
  note: string | null;
}

export interface LegacyMeasurementRecord {
  projectId: string;
  date: string;
  constructionPct: number | null;
  salesPct: number | null;
  accumulatedRevenue: number | null;
  accumulatedCost: number | null;
}

export interface LegacyProjectionRecord {
  projectId: string;
  month: string;
  beforeFinancing: number | null;
  afterFinancing: number | null;
}

export interface LegacyEquityExport {
  /** `AAAA-MM-DD`: a data em que o sistema anterior foi lido. */
  referenceDate: string;
  projects: readonly LegacyProjectRecord[];
  flowRows: readonly { projectId: string; row: FlowRow }[];
  movements: readonly LegacyMovementRecord[];
  valuations: readonly LegacyValuationRecord[];
  measurements: readonly LegacyMeasurementRecord[];
  /** A projeção da planilha, só para a conferência (não é gravada). */
  projections: readonly LegacyProjectionRecord[];
}

export interface ProjectFacts {
  phase: string | null;
  vgv: number | null;
  totalCost: number | null;
  units: number | null;
  startDate: string | null;
  city: string | null;
  state: string | null;
}

export interface PlannedMovement {
  date: string;
  kind: 'aporte' | 'distribuicao';
  value: number;
  note: string | null;
}

export interface PlannedValuation {
  date: string;
  method: ValuationMethod;
  value: number;
  /** Sobre o que é o valor: o projeto inteiro, nunca a fatia do fundo. */
  basis: 'projeto_100';
  note: string | null;
}

export interface PlannedMeasurement {
  date: string;
  constructionPct: number | null;
  salesPct: number | null;
  accumulatedRevenue: number | null;
  accumulatedCost: number | null;
}

export interface ProjectDataset {
  code: string;
  name: string;
  facts: ProjectFacts;
  flowRows: FlowRow[];
  movements: PlannedMovement[];
  valuations: PlannedValuation[];
  measurements: PlannedMeasurement[];
}

export interface ImportFinding {
  code:
    | 'projeto_sem_codigo'
    | 'codigo_repetido'
    | 'mes_invalido'
    | 'mes_repetido'
    | 'linha_de_ruido'
    | 'movimento_apos_a_referencia'
    | 'movimento_invalido'
    | 'metodo_de_marcacao_invalido'
    | 'marcacao_invalida'
    | 'marcacao_repetida'
    | 'medicao_fora_de_escala'
    | 'escala_suspeita'
    | 'projeto_desconhecido'
    | 'projeto_sem_cadastro'
    | 'rubrica_nao_reproduz_a_projecao'
    | 'parcela_nao_soma_o_total';
  projectCode: string | null;
  message: string;
}

export interface ProjectConference {
  projectCode: string;
  months: number;
  /** A maior diferença, em reais, entre o fluxo por rubrica e a projeção da planilha. */
  maxDifference: number;
}

export interface EquityImportPlan {
  version: string;
  referenceDate: string;
  projects: ProjectDataset[];
  findings: ImportFinding[];
  conference: ProjectConference[];
  counts: {
    projects: number;
    flowRows: number;
    movements: number;
    valuations: number;
    measurements: number;
  };
}

/** Zero na planilha é "não há dado": o que se grava é nulo, nunca um zero que parece medida. */
const positiveOrNull = (value: number | null): number | null =>
  value !== null && value > 0 ? value : null;

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Acima disto, a diferença entre as rubricas e a projeção da planilha é pendência (R$). */
export const CONFERENCE_TOLERANCE = 0.05;
/** O que vale como ruído: valores de até um centavo (a linha-modelo de 2004). */
const NOISE = 0.01;

const rubricValues = (row: FlowRow): number[] =>
  Object.entries(row)
    .filter(([key, value]) => key !== 'month' && key !== 'event' && typeof value === 'number')
    .map(([, value]) => value as number);

export function planEquityImport(input: LegacyEquityExport): EquityImportPlan {
  const findings: ImportFinding[] = [];
  const add = (code: ImportFinding['code'], projectCode: string | null, message: string) =>
    findings.push({ code, projectCode, message });

  // Projetos: só entra quem tem código da planilha, e o código é único.
  const byId = new Map<string, LegacyProjectRecord & { code: string }>();
  const seenCodes = new Map<string, { projectId: string; name: string }>();
  const blockedCodes = new Set<string>();
  for (const project of input.projects) {
    if (!project.code) {
      add(
        'projeto_sem_codigo',
        null,
        `"${project.name}" não tem código da planilha: sem ele não casa com o cadastro.`,
      );
      continue;
    }
    const owner = seenCodes.get(project.code);
    if (owner || blockedCodes.has(project.code)) {
      if (owner) {
        // O primeiro também sai: o código não diz qual dos dois é o projeto.
        byId.delete(owner.projectId);
        blockedCodes.add(project.code);
        seenCodes.delete(project.code);
      }
      add(
        'codigo_repetido',
        project.code,
        `O código ${project.code} é de mais de um projeto${owner ? ` ("${owner.name}" e "${project.name}")` : ''}: nenhum entra até alguém decidir.`,
      );
      continue;
    }
    seenCodes.set(project.code, { projectId: project.projectId, name: project.name });
    byId.set(project.projectId, { ...project, code: project.code });
  }

  const unknown = new Set<string>();
  const known = <T extends { projectId: string }>(record: T) => {
    const project = byId.get(record.projectId);
    if (!project) unknown.add(record.projectId);
    return project;
  };

  const datasets = new Map<string, ProjectDataset>();
  for (const project of byId.values()) {
    const scaleSuspect =
      project.units !== null &&
      project.units > 0 &&
      project.vgv !== null &&
      project.vgv > 0 &&
      project.vgv / project.units < 1000;
    if (scaleSuspect) {
      add(
        'escala_suspeita',
        project.code,
        `O ticket médio de "${project.name}" é menor que R$ 1.000 por unidade: confira se o VGV está em milhares.`,
      );
    }
    datasets.set(project.projectId, {
      code: project.code,
      name: project.name,
      facts: {
        phase: project.phase,
        vgv: positiveOrNull(project.vgv),
        totalCost: positiveOrNull(project.totalCost),
        units: positiveOrNull(project.units),
        startDate: project.startDate,
        city: project.city,
        state: project.state,
      },
      flowRows: [],
      movements: [],
      valuations: [],
      measurements: [],
    });
  }

  // Fluxo por rubrica.
  const monthsSeen = new Map<string, Set<string>>();
  for (const record of input.flowRows) {
    const project = known(record);
    if (!project) continue;
    const dataset = datasets.get(record.projectId) as ProjectDataset;
    const row = record.row;
    if (!MONTH.test(row.month)) {
      add(
        'mes_invalido',
        project.code,
        `"${row.month}" não é um mês (AAAA-MM): a linha não entra.`,
      );
      continue;
    }
    const values = rubricValues(row);
    if (values.length > 0 && !row.event && values.every((v) => Math.abs(v) <= NOISE)) {
      add(
        'linha_de_ruido',
        project.code,
        `${row.month}: todos os valores são de R$ 0,01 ou menos; a linha não entra (não ancora a série).`,
      );
      continue;
    }
    const seen = monthsSeen.get(record.projectId) ?? new Set<string>();
    if (seen.has(row.month)) {
      add(
        'mes_repetido',
        project.code,
        `${row.month} aparece mais de uma vez: só a primeira entra.`,
      );
      continue;
    }
    seen.add(row.month);
    monthsSeen.set(record.projectId, seen);
    dataset.flowRows.push(row);
  }
  for (const dataset of datasets.values()) {
    dataset.flowRows.sort((a, b) => a.month.localeCompare(b.month));
  }

  // Aportes e distribuições: capital modelado, e só até a data de referência.
  for (const record of input.movements) {
    const project = known(record);
    if (!project) continue;
    const dataset = datasets.get(record.projectId) as ProjectDataset;
    if (!DAY.test(record.date) || !(record.value > 0) || !Number.isFinite(record.value)) {
      add(
        'movimento_invalido',
        project.code,
        `${record.kind} de ${record.value} em "${record.date}": data ou valor inválido; não entra.`,
      );
      continue;
    }
    if (record.date > input.referenceDate) {
      add(
        'movimento_apos_a_referencia',
        project.code,
        `${record.kind} em ${record.date} é posterior à data do arquivo (${input.referenceDate}): é projeção, não movimento.`,
      );
      continue;
    }
    dataset.movements.push({
      date: record.date,
      kind: record.kind,
      value: record.value,
      note: record.note,
    });
  }
  for (const dataset of datasets.values()) {
    dataset.movements.sort((a, b) => a.date.localeCompare(b.date) || a.kind.localeCompare(b.kind));
  }

  // Marcações: a 100% do projeto, uma por data e método; a repetida não sobrescreve em silêncio.
  const valuationKeys = new Map<string, Set<string>>();
  for (const record of input.valuations) {
    const project = known(record);
    if (!project) continue;
    const dataset = datasets.get(record.projectId) as ProjectDataset;
    if (!(VALUATION_METHODS as readonly string[]).includes(record.method)) {
      add(
        'metodo_de_marcacao_invalido',
        project.code,
        `Método "${record.method}" em ${record.date} não existe: a marcação não entra.`,
      );
      continue;
    }
    if (!DAY.test(record.date) || !(record.value > 0) || !Number.isFinite(record.value)) {
      add(
        'marcacao_invalida',
        project.code,
        `Marcação de ${record.value} em "${record.date}": data ou valor inválido; não entra.`,
      );
      continue;
    }
    const key = `${record.date}|${record.method}`;
    const seen = valuationKeys.get(record.projectId) ?? new Set<string>();
    if (seen.has(key)) {
      add(
        'marcacao_repetida',
        project.code,
        `Duas marcações ${record.method} em ${record.date}: só a primeira entra.`,
      );
      continue;
    }
    seen.add(key);
    valuationKeys.set(record.projectId, seen);
    dataset.valuations.push({
      date: record.date,
      method: record.method as ValuationMethod,
      value: record.value,
      basis: 'projeto_100',
      note: record.note,
    });
  }
  for (const dataset of datasets.values()) {
    dataset.valuations.sort((a, b) => a.date.localeCompare(b.date));
  }

  // Medições de obra e vendas.
  for (const record of input.measurements) {
    const project = known(record);
    if (!project) continue;
    const dataset = datasets.get(record.projectId) as ProjectDataset;
    const inRange = (v: number | null) => v === null || (v >= 0 && v <= 100);
    let { constructionPct, salesPct } = record;
    if (!inRange(constructionPct) || !inRange(salesPct)) {
      add(
        'medicao_fora_de_escala',
        project.code,
        `Medição de ${record.date} com avanço fora de 0 a 100: o avanço fora de escala fica vazio.`,
      );
      if (!inRange(constructionPct)) constructionPct = null;
      if (!inRange(salesPct)) salesPct = null;
    }
    dataset.measurements.push({
      date: record.date,
      constructionPct,
      salesPct,
      accumulatedRevenue: record.accumulatedRevenue,
      accumulatedCost: record.accumulatedCost,
    });
  }
  for (const dataset of datasets.values()) {
    dataset.measurements.sort((a, b) => a.date.localeCompare(b.date));
  }

  for (const id of unknown) {
    add('projeto_desconhecido', null, `O projeto ${id} aparece nos dados e não nos projetos.`);
  }

  // Conferência: as rubricas reproduzem a projeção da planilha?
  const sourceProjection = new Map<string, Map<string, LegacyProjectionRecord>>();
  for (const record of input.projections) {
    const map = sourceProjection.get(record.projectId) ?? new Map();
    map.set(record.month, record);
    sourceProjection.set(record.projectId, map);
  }
  const conference: ProjectConference[] = [];
  for (const [projectId, dataset] of datasets) {
    const source = sourceProjection.get(projectId);
    for (const row of dataset.flowRows) {
      const divergence = (['constructionCost', 'managementFee'] as const).some(
        (total) => parcelDivergence(row, total) !== null,
      );
      if (divergence) {
        add(
          'parcela_nao_soma_o_total',
          dataset.code,
          `${row.month}: as parcelas de obra ou de gestão não somam o total (vale o total).`,
        );
      }
    }
    if (!source) continue;
    const derived = new Map(projectionFromFlow(dataset.flowRows).map((p) => [p.month, p]));
    let max = 0;
    let months = 0;
    for (const [month, record] of source) {
      const own = derived.get(month);
      months += 1;
      const before = record.beforeFinancing === null ? 0 : record.beforeFinancing;
      const after = record.afterFinancing === null ? 0 : record.afterFinancing;
      max = Math.max(
        max,
        Math.abs((own?.beforeFinancing ?? 0) - before),
        Math.abs((own?.afterFinancing ?? 0) - after),
      );
    }
    conference.push({ projectCode: dataset.code, months, maxDifference: max });
    if (max > CONFERENCE_TOLERANCE) {
      add(
        'rubrica_nao_reproduz_a_projecao',
        dataset.code,
        `O fluxo por rubrica difere da projeção da planilha em até R$ ${max.toFixed(2)}: confira antes de usar.`,
      );
    }
  }

  const projects = [...datasets.values()].sort((a, b) =>
    a.code.localeCompare(b.code, 'en', { numeric: true }),
  );
  return {
    version: EQUITY_IMPORT_VERSION,
    referenceDate: input.referenceDate,
    projects,
    findings,
    conference,
    counts: {
      projects: projects.length,
      flowRows: projects.reduce((acc, p) => acc + p.flowRows.length, 0),
      movements: projects.reduce((acc, p) => acc + p.movements.length, 0),
      valuations: projects.reduce((acc, p) => acc + p.valuations.length, 0),
      measurements: projects.reduce((acc, p) => acc + p.measurements.length, 0),
    },
  };
}

/** Uma linha de fluxo com só o mês e os valores informados (para montar a entrada dos testes). */
export function flowRowOf(month: string, values: Partial<FlowRow> = {}): FlowRow {
  return { ...emptyFlowRow(month), ...values };
}

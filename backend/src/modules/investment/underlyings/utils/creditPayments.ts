import { normalizeHeader, parseSheetDate, parseSheetNumber, type SheetRow } from './servicerSheet';

/**
 * Leitura do arquivo de pagamentos da carteira de crédito: cálculo puro, sem banco (pedido do usuário
 * de 10/12/2026, a partir do painel de crédito). O painel antigo lia três séries (recebimentos, rastro
 * de inadimplência e saldo em aberto) de constantes digitadas no código, até 06/2026, sem fonte. Aqui
 * elas nascem de um arquivo que se envia todo mês, com o arquivo bruto guardado pelo hash.
 *
 * Dois leiautes, reconhecidos pelo nome das colunas (nunca pela posição, regra de dado 4):
 *
 * - **parcelas**: uma linha por parcela (CCI, vencimento, valor devido, valor pago, data do
 *   pagamento). É o leiaute certo: dele saem o recebido de cada mês e o rastro de cada safra.
 * - **mensal**: uma linha por veículo e mês, com os três números já somados. É o formato da planilha de
 *   histórico do painel antigo e serve para trazer o que já existe e para quem só tem o total.
 *
 * O que sai é o mesmo nos dois: um fato por veículo e mês. Campo em branco é nulo, nunca zero (regra
 * de dado 3). O que não fecha vira achado, nunca erro nem número errado em silêncio (regra de dado 7).
 *
 * Versão do leitor: `1.0.0`.
 */

export const PAYMENTS_READER_VERSION = '1.0.0';

export const PAYMENT_LAYOUTS = ['parcelas', 'mensal'] as const;
export type PaymentLayout = (typeof PAYMENT_LAYOUTS)[number];

export interface PaymentField<K extends string> {
  key: K;
  label: string;
  required: boolean;
  /** Pistas de cabeçalho (já sem acento nem pontuação). */
  hints: string[];
}

export type InstallmentFieldKey =
  'code' | 'vehicle' | 'dueDate' | 'dueAmount' | 'paidAmount' | 'paidOn' | 'asOf';

export const INSTALLMENT_FIELDS: PaymentField<InstallmentFieldKey>[] = [
  {
    key: 'code',
    label: 'Código servicer',
    required: true,
    hints: ['codigoservicer', 'codigocci', 'codigo', 'contrato', 'cci'],
  },
  { key: 'vehicle', label: 'Veículo (fundo)', required: false, hints: ['veiculo', 'fundo'] },
  {
    key: 'dueDate',
    label: 'Vencimento da parcela',
    required: true,
    hints: ['vencimentoparcela', 'datavencimento', 'vencimento', 'venc'],
  },
  {
    key: 'dueAmount',
    label: 'Valor devido (R$)',
    required: true,
    hints: ['valordevido', 'valorparcela', 'valorprevisto', 'valorbruto', 'devido', 'parcela'],
  },
  {
    key: 'paidAmount',
    label: 'Valor pago (R$)',
    required: false,
    hints: ['valorpago', 'valorrecebido', 'pago', 'recebido'],
  },
  {
    key: 'paidOn',
    label: 'Data do pagamento',
    required: false,
    hints: ['datapagamento', 'datarecebimento', 'datadopagamento', 'pagamento', 'recebimento'],
  },
  {
    key: 'asOf',
    label: 'Data-base do arquivo',
    required: false,
    hints: ['database', 'datareferencia', 'referencia', 'posicao'],
  },
];

export type MonthlyFieldKey = 'vehicle' | 'month' | 'received' | 'vintagePaid' | 'vintageOverdue';

export const MONTHLY_FIELDS: PaymentField<MonthlyFieldKey>[] = [
  { key: 'vehicle', label: 'Veículo (fundo)', required: true, hints: ['veiculo', 'fundo'] },
  { key: 'month', label: 'Mês', required: true, hints: ['mes', 'mesreferencia', 'competencia'] },
  {
    key: 'received',
    label: 'Recebido no mês (R$)',
    required: false,
    hints: ['recebimentos', 'recebimento', 'recebido'],
  },
  {
    key: 'vintagePaid',
    label: 'Da safra do mês, pago (R$)',
    required: false,
    hints: ['safrarecebido', 'safrapago'],
  },
  {
    key: 'vintageOverdue',
    label: 'Da safra do mês, em aberto (R$)',
    required: false,
    hints: ['safrainadimplente', 'safraaberto', 'safraemaberto'],
  },
];

/** Campo → o nome da coluna do arquivo que o alimenta. */
export type PaymentMapping<K extends string> = Partial<Record<K, string>>;

/**
 * Sugere qual coluna alimenta cada campo. Mesma regra do arquivo da servicer, e a ordem importa: a
 * primeira passada exige cabeçalho IDÊNTICO à pista (senão "valor pago" casaria com "valor devido" por
 * conter "valor"), a segunda aceita inclusão começando pelas pistas mais longas, que são as mais
 * específicas.
 */
export function suggestColumns<K extends string>(
  fields: readonly PaymentField<K>[],
  headers: readonly string[],
): PaymentMapping<K> {
  const mapping: PaymentMapping<K> = {};
  const normalized = headers.map(normalizeHeader);
  const used = new Set<number>();
  const reserve = (key: K, index: number) => {
    if (mapping[key] || used.has(index)) return;
    mapping[key] = headers[index];
    used.add(index);
  };

  for (const field of fields) {
    for (const hint of field.hints) {
      const index = normalized.findIndex((h, i) => !used.has(i) && h === hint);
      if (index >= 0) {
        reserve(field.key, index);
        break;
      }
    }
  }
  const pairs = fields.flatMap((field) =>
    field.hints.map((hint, order) => ({ field, hint, order })),
  );
  pairs.sort((a, b) => b.hint.length - a.hint.length || a.order - b.order);
  for (const pair of pairs) {
    if (mapping[pair.field.key]) continue;
    const index = normalized.findIndex((h, i) => !used.has(i) && h.includes(pair.hint));
    if (index >= 0) reserve(pair.field.key, index);
  }
  return mapping;
}

/**
 * Qual leiaute o arquivo tem, pelas colunas: com vencimento da parcela e código da CCI é por parcela;
 * com veículo e mês é mensal. Os dois ao mesmo tempo (um arquivo com cabeçalho ambíguo) não se
 * adivinha: devolve nulo e quem envia escolhe.
 */
export function detectLayout(headers: readonly string[]): PaymentLayout | null {
  const normalized = new Set(headers.map(normalizeHeader));
  const has = (...names: string[]) => names.some((name) => normalized.has(name));
  const installments =
    has('codigoservicer', 'codigocci', 'codigo', 'contrato', 'cci') &&
    has('vencimento', 'vencimentoparcela', 'datavencimento', 'venc');
  const monthly =
    has('veiculo', 'fundo') &&
    has('mes', 'mesreferencia', 'competencia') &&
    has(
      'recebimentos',
      'recebimento',
      'recebido',
      'safrarecebido',
      'safrapago',
      'safrainadimplente',
      'safraaberto',
    );
  if (installments === monthly) return null;
  return installments ? 'parcelas' : 'mensal';
}

/** Os campos obrigatórios que o mapeamento ainda não cobre. */
export function missingColumns<K extends string>(
  fields: readonly PaymentField<K>[],
  mapping: PaymentMapping<K>,
): string[] {
  return fields.filter((f) => f.required && !mapping[f.key]).map((f) => f.label);
}

/** Um número por veículo e mês. Nulo quando o arquivo não disse. */
export interface MonthlyCashFact {
  vehicle: string;
  /** `AAAA-MM`. */
  month: string;
  /** O que entrou no caixa no mês (pelo mês do pagamento). */
  received: number | null;
  /** Das parcelas que venciam no mês, quanto foi pago até a data-base. */
  vintagePaid: number | null;
  /** Das parcelas que venciam no mês, quanto segue em aberto na data-base. */
  vintageOverdue: number | null;
}

export interface PaymentFinding {
  code: string;
  /** A linha no arquivo (1 = a primeira depois do cabeçalho), quando o achado é de uma linha. */
  line: number | null;
  message: string;
}

export interface PaymentRead {
  version: string;
  layout: PaymentLayout;
  /** Recusa do arquivo inteiro: nada entra. */
  refusal: { code: string; message: string } | null;
  facts: MonthlyCashFact[];
  findings: PaymentFinding[];
  counts: {
    rows: number;
    used: number;
    refusedRows: number;
    vehicles: number;
    months: number;
  };
  /** A data-base das parcelas (só no leiaute por parcela). */
  asOf: string | null;
}

export interface ReadPaymentsOptions {
  layout: PaymentLayout;
  mapping: PaymentMapping<string>;
  /** Hoje, `AAAA-MM-DD`: nem a data-base nem o mês do arquivo podem ser do futuro. */
  today: string;
  /** A data-base do arquivo quando ele não traz coluna para isso. */
  asOf?: string | null;
  /** O veículo de uma CCI pelo código da servicer, para o arquivo sem coluna de veículo. */
  vehicleOfCode?: (code: string) => string | null;
}

const text = (value: unknown): string | null => {
  const trimmed = String(value ?? '').trim();
  return trimmed === '' ? null : trimmed;
};

/** `AAAA-MM` de "2026-06", "06/2026", "jun/26" ou de uma data completa. */
export function parseMonth(value: unknown): string | null {
  const raw = String(value ?? '').trim();
  if (!raw) return null;
  const iso = /^(\d{4})-(\d{1,2})(?!\d)/.exec(raw);
  if (iso)
    return Number(iso[2]) >= 1 && Number(iso[2]) <= 12
      ? `${iso[1]}-${iso[2].padStart(2, '0')}`
      : null;
  const br = /^(\d{1,2})[/-](\d{4})$/.exec(raw);
  if (br)
    return Number(br[1]) >= 1 && Number(br[1]) <= 12 ? `${br[2]}-${br[1].padStart(2, '0')}` : null;
  const names = [
    'jan',
    'fev',
    'mar',
    'abr',
    'mai',
    'jun',
    'jul',
    'ago',
    'set',
    'out',
    'nov',
    'dez',
  ];
  const named = /^([a-zç]{3})[a-z]*[/. -]+(\d{2}|\d{4})$/i.exec(raw);
  if (named) {
    const month = names.indexOf(named[1].toLowerCase()) + 1;
    if (month > 0) {
      const year = named[2].length === 2 ? `20${named[2]}` : named[2];
      return `${year}-${String(month).padStart(2, '0')}`;
    }
  }
  const date = parseSheetDate(raw);
  return date ? date.slice(0, 7) : null;
}

/** Soma em centavos: dinheiro em ponto flutuante deriva. */
const cents = (value: number) => Math.round(value * 100);

interface Accumulator {
  received: number | null;
  vintagePaid: number | null;
  vintageOverdue: number | null;
}

function read(
  headersRows: readonly SheetRow[],
  options: ReadPaymentsOptions,
): {
  facts: Map<string, Accumulator>;
  findings: PaymentFinding[];
  used: number;
  refused: number;
  asOf: string | null;
} {
  const findings: PaymentFinding[] = [];
  const facts = new Map<string, Accumulator>();
  const slot = (vehicle: string, month: string) => {
    const key = `${vehicle}\u0000${month}`;
    const current = facts.get(key) ?? { received: null, vintagePaid: null, vintageOverdue: null };
    facts.set(key, current);
    return current;
  };
  const cell = (row: SheetRow, key: string) => {
    const column = options.mapping[key];
    return column ? row[column] : undefined;
  };
  let used = 0;
  let refused = 0;
  const refuse = (line: number, code: string, message: string) => {
    refused += 1;
    findings.push({ code, line, message });
  };

  if (options.layout === 'mensal') {
    headersRows.forEach((row, index) => {
      const line = index + 1;
      const vehicle = text(cell(row, 'vehicle'));
      if (!vehicle)
        return refuse(line, 'sem_veiculo', 'Linha sem veículo: não se sabe de quem é o número.');
      const month = parseMonth(cell(row, 'month'));
      if (!month)
        return refuse(line, 'mes_ilegivel', 'O mês não é uma data (use AAAA-MM ou MM/AAAA).');
      if (month > options.today.slice(0, 7)) {
        return refuse(line, 'mes_no_futuro', `O mês ${month} é do futuro.`);
      }
      const values = {
        received: parseSheetNumber(cell(row, 'received')),
        vintagePaid: parseSheetNumber(cell(row, 'vintagePaid')),
        vintageOverdue: parseSheetNumber(cell(row, 'vintageOverdue')),
      };
      if (Object.values(values).every((v) => v === null)) return;
      const negative = Object.entries(values).find(([, v]) => v !== null && v < 0);
      if (negative)
        return refuse(
          line,
          'valor_negativo',
          'Valor negativo: pagamento não é negativo; estorno entra como acerto.',
        );
      const target = slot(vehicle, month);
      if (
        target.received !== null ||
        target.vintagePaid !== null ||
        target.vintageOverdue !== null
      ) {
        findings.push({
          code: 'mes_repetido',
          line,
          message: `${vehicle} ${month} aparece mais de uma vez: vale a primeira linha.`,
        });
        return;
      }
      target.received = values.received === null ? null : cents(values.received);
      target.vintagePaid = values.vintagePaid === null ? null : cents(values.vintagePaid);
      target.vintageOverdue = values.vintageOverdue === null ? null : cents(values.vintageOverdue);
      used += 1;
    });
    return { facts, findings, used, refused, asOf: null };
  }

  // Por parcela. A data-base manda: parcela que vence depois dela ainda não é atraso, e pagamento
  // depois dela é erro do arquivo (ou data digitada errada), não recebimento.
  const asOfColumn = options.mapping.asOf;
  const asOfFromFile = asOfColumn
    ? headersRows.map((row) => parseSheetDate(row[asOfColumn])).find((d): d is string => d !== null)
    : null;
  const asOf = asOfFromFile ?? options.asOf ?? null;
  if (!asOf) {
    findings.push({
      code: 'sem_data_base',
      line: null,
      message: 'O arquivo não traz a data-base e nenhuma foi informada.',
    });
    return { facts, findings, used, refused, asOf: null };
  }
  if (asOf > options.today) {
    findings.push({
      code: 'data_base_no_futuro',
      line: null,
      message: `A data-base ${asOf} é do futuro.`,
    });
    return { facts, findings, used, refused, asOf };
  }

  const countedMonths = new Set<string>();
  headersRows.forEach((row, index) => {
    const line = index + 1;
    const code = text(cell(row, 'code'));
    if (!code) return refuse(line, 'sem_codigo', 'Linha sem código da CCI.');
    const vehicle = text(cell(row, 'vehicle')) ?? options.vehicleOfCode?.(code) ?? null;
    if (!vehicle) {
      return refuse(
        line,
        'sem_veiculo',
        `A CCI ${code} não tem veículo no arquivo nem no cadastro.`,
      );
    }
    const dueDate = parseSheetDate(cell(row, 'dueDate'));
    if (!dueDate)
      return refuse(line, 'vencimento_ilegivel', `A CCI ${code} tem vencimento ilegível.`);
    const due = parseSheetNumber(cell(row, 'dueAmount'));
    if (due === null)
      return refuse(line, 'valor_devido_ilegivel', `A CCI ${code} tem valor devido ilegível.`);
    const paid = parseSheetNumber(cell(row, 'paidAmount'));
    if (due < 0 || (paid !== null && paid < 0)) {
      return refuse(
        line,
        'valor_negativo',
        'Valor negativo: estorno entra como acerto, não como parcela.',
      );
    }
    const paidOn = parseSheetDate(cell(row, 'paidOn'));
    used += 1;

    const dueCents = cents(due);
    const paidCents = paid === null ? 0 : cents(paid);

    // A safra do vencimento: só entra a parcela já vencida na data-base.
    if (dueDate <= asOf) {
      const month = dueDate.slice(0, 7);
      const target = slot(vehicle, month);
      const settled = Math.min(paidCents, dueCents);
      target.vintagePaid = (target.vintagePaid ?? 0) + settled;
      target.vintageOverdue = (target.vintageOverdue ?? 0) + (dueCents - settled);
      countedMonths.add(`${vehicle}\u0000${month}`);
      if (paidCents > dueCents) {
        findings.push({
          code: 'pago_acima_do_devido',
          line,
          message: `A CCI ${code} pagou acima do devido em ${month}; a safra conta só o devido.`,
        });
      }
    }

    // O caixa: pelo mês em que o dinheiro entrou.
    if (paidCents > 0) {
      if (!paidOn) {
        findings.push({
          code: 'pago_sem_data',
          line,
          message: `A CCI ${code} tem valor pago sem data do pagamento: fica fora do recebido do mês.`,
        });
      } else if (paidOn > asOf) {
        findings.push({
          code: 'pagamento_depois_da_data_base',
          line,
          message: `A CCI ${code} tem pagamento em ${paidOn}, depois da data-base ${asOf}: fica de fora.`,
        });
      } else {
        const target = slot(vehicle, paidOn.slice(0, 7));
        target.received = (target.received ?? 0) + paidCents;
      }
    }
  });

  // Mês com safra apurada e nenhum pagamento é recebido zero (o arquivo cobre o período); sem isso o
  // gráfico trataria "não pagou nada" como "não sei".
  for (const key of countedMonths) {
    const target = facts.get(key);
    if (target && target.received === null) target.received = 0;
  }
  return { facts, findings, used, refused, asOf };
}

/** Lê o arquivo (já em linhas) e devolve os fatos por veículo e mês, os achados e as contagens. */
export function readPayments(rows: readonly SheetRow[], options: ReadPaymentsOptions): PaymentRead {
  const fields = options.layout === 'parcelas' ? INSTALLMENT_FIELDS : MONTHLY_FIELDS;
  const missing = missingColumns(fields, options.mapping);
  const empty = (
    refusal: PaymentRead['refusal'],
    findings: PaymentFinding[] = [],
  ): PaymentRead => ({
    version: PAYMENTS_READER_VERSION,
    layout: options.layout,
    refusal,
    facts: [],
    findings,
    counts: { rows: rows.length, used: 0, refusedRows: 0, vehicles: 0, months: 0 },
    asOf: null,
  });
  if (missing.length > 0) {
    return empty({ code: 'COLUNA_FALTANDO', message: `Falta mapear: ${missing.join(', ')}.` });
  }
  if (rows.length === 0) {
    return empty({
      code: 'ARQUIVO_VAZIO',
      message: 'O arquivo não tem linhas depois do cabeçalho.',
    });
  }

  const result = read(rows, options);
  const refusalFinding = result.findings.find((f) =>
    ['sem_data_base', 'data_base_no_futuro'].includes(f.code),
  );
  if (refusalFinding) {
    return empty(
      { code: refusalFinding.code.toUpperCase(), message: refusalFinding.message },
      result.findings,
    );
  }
  if (result.used === 0) {
    return empty(
      { code: 'NENHUMA_LINHA_VALIDA', message: 'Nenhuma linha do arquivo pôde ser lida.' },
      result.findings,
    );
  }

  const facts: MonthlyCashFact[] = [...result.facts.entries()]
    .map(([key, value]) => {
      const [vehicle, month] = key.split('\u0000');
      return {
        vehicle,
        month,
        received: value.received === null ? null : value.received / 100,
        vintagePaid: value.vintagePaid === null ? null : value.vintagePaid / 100,
        vintageOverdue: value.vintageOverdue === null ? null : value.vintageOverdue / 100,
      };
    })
    .sort((a, b) => a.vehicle.localeCompare(b.vehicle) || a.month.localeCompare(b.month));

  return {
    version: PAYMENTS_READER_VERSION,
    layout: options.layout,
    refusal: null,
    facts,
    findings: result.findings,
    counts: {
      rows: rows.length,
      used: result.used,
      refusedRows: result.refused,
      vehicles: new Set(facts.map((f) => f.vehicle)).size,
      months: new Set(facts.map((f) => f.month)).size,
    },
    asOf: result.asOf,
  };
}

/** Os modelos em CSV, com as colunas que o leitor entende. */
export function paymentsTemplateCsv(layout: PaymentLayout): string {
  if (layout === 'mensal') {
    return [
      'veiculo;mes;recebimentos;safra_recebido;safra_inadimplente',
      'FIDC HIGH BRAVE;2026-06;213358,00;83515,00;41900,00',
      '',
    ].join('\n');
  }
  return [
    'codigo_servicer;veiculo;vencimento;valor_devido;valor_pago;data_pagamento;data_base',
    'CCI-EXEMPLO-001;FIDC HIGH BRAVE;2026-06-10;12500,00;12500,00;2026-06-12;2026-06-30',
    'CCI-EXEMPLO-002;FIDC HIGH BRAVE;2026-06-15;8300,00;0;;2026-06-30',
    '',
  ].join('\n');
}

/** Um fato já guardado: o que o sistema sabe hoje de um veículo e mês. */
export interface KnownCashFact extends MonthlyCashFact {
  vehicleId: string;
}

export interface PlannedCashFact extends MonthlyCashFact {
  vehicleId: string;
  /** Os campos que o arquivo trouxe em branco e herdaram o valor que o sistema já tinha. */
  carriedFields: string[];
}

export interface CashPlan {
  /** Fatos novos ou que mudaram: o antigo fecha o conhecimento, e este abre. */
  changed: PlannedCashFact[];
  unchanged: number;
  /** Veículos do arquivo que o sistema não conhece: não se cria veículo por arquivo de pagamento. */
  unknownVehicles: string[];
  findings: PaymentFinding[];
}

const CASH_FIELDS = ['received', 'vintagePaid', 'vintageOverdue'] as const;
const sameMoney = (a: number | null, b: number | null) =>
  a === b || (a !== null && b !== null && cents(a) === cents(b));

/**
 * O que o arquivo muda no que o sistema sabe. Branco nunca apaga o preenchido (regra de dado 3): o
 * campo que o arquivo não trouxe herda o valor conhecido e fica listado em `carriedFields`. Mesmo
 * arquivo duas vezes não muda nada. O veículo que o sistema não conhece não entra: o cadastro de
 * veículos é do arquivo da servicer, e um nome digitado errado aqui criaria um veículo fantasma.
 */
export function planCashFacts(
  incoming: readonly MonthlyCashFact[],
  known: readonly KnownCashFact[],
  vehicleIds: ReadonlyMap<string, string>,
): CashPlan {
  const knownBy = new Map(known.map((f) => [`${f.vehicleId}\u0000${f.month}`, f]));
  const unknown = new Set<string>();
  const findings: PaymentFinding[] = [];
  const changed: PlannedCashFact[] = [];
  let unchanged = 0;

  for (const fact of incoming) {
    const vehicleId = vehicleIds.get(fact.vehicle.toLowerCase());
    if (!vehicleId) {
      if (!unknown.has(fact.vehicle)) {
        findings.push({
          code: 'veiculo_desconhecido',
          line: null,
          message: `O veículo "${fact.vehicle}" não está no cadastro de veículos de crédito: as linhas dele ficaram de fora.`,
        });
      }
      unknown.add(fact.vehicle);
      continue;
    }
    const current = knownBy.get(`${vehicleId}\u0000${fact.month}`) ?? null;
    const carried: string[] = [];
    const merged: PlannedCashFact = { ...fact, vehicleId, carriedFields: carried };
    for (const field of CASH_FIELDS) {
      if (fact[field] === null && current && current[field] !== null) {
        merged[field] = current[field];
        carried.push(field);
      }
    }
    const differs =
      !current || CASH_FIELDS.some((field) => !sameMoney(merged[field], current[field]));
    if (differs) changed.push(merged);
    else unchanged += 1;
  }
  return { changed, unchanged, unknownVehicles: [...unknown], findings };
}

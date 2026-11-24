/**
 * Leitura da planilha da servicer de crédito: cálculo puro, sem banco (pacote gestao-de-ccis, seção
 * 1.1). O arquivo chega em CSV e os cabeçalhos mudam de mês para mês e de servicer para servicer.
 * Por isso o mapeamento é SUGERIDO pelo nome da coluna e depois CONFIRMADO por quem envia: adivinhar
 * e aplicar direto é como um saldo vai parar na coluna de garantia sem ninguém perceber. Coluna se
 * acha pelo nome, nunca pela posição (regra de dado 4).
 *
 * Versão do leitor: `1.0.0`. O Excel (.xlsx) não é lido: salve como CSV (ponto e vírgula).
 */

export const SERVICER_SHEET_READER_VERSION = '1.0.0';

/** O cabeçalho sem acento, pontuação e caixa. */
export const normalizeHeader = (value: unknown): string =>
  String(value ?? '')
    .toLowerCase()
    .normalize('NFD')
    // \p{Diacritic} em vez da faixa ̀-ͯ: a faixa exige os combinantes literais no fonte,
    // que são invisíveis no editor e somem num "salvar" que normalize o arquivo.
    .replace(/\p{Diacritic}/gu, '')
    .replace(/[^a-z0-9]/g, '');

/**
 * Número no formato brasileiro ou americano. O desempate é a vírgula: se ela aparece com 1 a 4 casas
 * no fim, é decimal e o ponto é milhar. "1.495" sem decimais é milhar brasileiro, um atraso de 1.495
 * dias e não de 1,495.
 */
export function parseSheetNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;

  let text = String(value)
    .trim()
    .replace(/[R$\s%]/g, '');
  if (!text || text === '-') return null;

  if (/,\d{1,4}$/.test(text)) text = text.replace(/\./g, '').replace(',', '.');
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(text)) text = text.replace(/\./g, '');
  else text = text.replace(/,/g, '');

  const parsed = Number(text);
  return Number.isFinite(parsed) ? parsed : null;
}

/** Data em ISO, dd/mm/aaaa ou serial do Excel (dias desde 30/12/1899). */
export function parseSheetDate(value: unknown): string | null {
  const text = String(value ?? '').trim();
  if (!text) return null;

  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(text);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;

  const br = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/.exec(text);
  if (br) {
    const year = br[3].length === 2 ? `20${br[3]}` : br[3];
    return `${year}-${br[2].padStart(2, '0')}-${br[1].padStart(2, '0')}`;
  }

  // A faixa evita ler um valor qualquer como data: 45000 é 2023, 20000 é 1954.
  const serial = Number(text);
  if (Number.isFinite(serial) && serial > 20000 && serial < 80000) {
    return new Date(Date.UTC(1899, 11, 30) + serial * 86_400_000).toISOString().slice(0, 10);
  }
  return null;
}

/**
 * CSV com detecção de separador e aspas. O separador sai da primeira linha: o ponto e vírgula ganha
 * do empate porque é o que o Excel brasileiro gera, e um arquivo com vírgula decimal quebraria se a
 * vírgula fosse tomada como separador.
 */
export function parseCsv(content: string): string[][] {
  const text = String(content ?? '').replace(/^\uFEFF/, '');
  const newline = text.indexOf('\n');
  const first = newline >= 0 ? text.slice(0, newline) : text;
  const count = (char: string) => first.split(char).length - 1;

  const separator =
    count(';') >= count(',') && count(';') >= count('\t')
      ? ';'
      : count('\t') > count(',')
        ? '\t'
        : ',';

  const lines: string[][] = [];
  let line: string[] = [];
  let cell = '';
  let quoted = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += char;
    } else if (char === '"') quoted = true;
    else if (char === separator) {
      line.push(cell);
      cell = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[i + 1] === '\n') i++;
      line.push(cell);
      cell = '';
      if (line.some((v) => v.trim() !== '')) lines.push(line);
      line = [];
    } else cell += char;
  }
  line.push(cell);
  if (line.some((v) => v.trim() !== '')) lines.push(line);

  return lines;
}

export type SheetRow = Record<string, string | undefined>;

/**
 * A matriz em cabeçalho e objetos. O cabeçalho é a primeira linha com duas ou mais células
 * preenchidas: planilhas de servicer costumam abrir com título e data-base em linhas soltas, e pegar a
 * linha 1 cegamente traria "Relatório de carteira" como nome de coluna.
 */
export function tabulate(matrix: string[][]): { headers: string[]; rows: SheetRow[] } {
  const headerIndex = matrix.findIndex((r) => r.filter((c) => String(c).trim() !== '').length >= 2);
  if (headerIndex < 0) return { headers: [], rows: [] };

  const seen = new Map<string, number>();
  const headers = matrix[headerIndex].map((h, i) => {
    let name = String(h ?? '').trim() || `coluna_${i + 1}`;
    const times = seen.get(name);
    if (times) {
      seen.set(name, times + 1);
      name = `${name} (${times + 1})`;
    } else seen.set(name, 1);
    return name;
  });

  const rows = matrix.slice(headerIndex + 1).map((r) => {
    const row: SheetRow = {};
    headers.forEach((h, i) => {
      row[h] = r[i];
    });
    return row;
  });

  return { headers, rows };
}

/** A assinatura das colunas do arquivo: identifica o leiaute para lembrar o mapeamento confirmado. */
export const headersSignature = (headers: readonly string[]): string =>
  headers.map(normalizeHeader).join('|');

/* ============================== mapeamento ============================== */

export const SERVICER_FIELD_KEYS = [
  'code',
  'ifCode',
  'debtor',
  'vehicle',
  'balance',
  'collateralValue',
  'overdueAmount',
  'daysPastDue',
  'paidInstallments',
  'totalInstallments',
  'behavior30',
  'behavior60',
  'behavior90',
  'rate',
  'indexer',
  'duration',
  'maturity',
  'issuedOn',
  'issuedAmount',
  'dataBase',
] as const;
export type ServicerFieldKey = (typeof SERVICER_FIELD_KEYS)[number];

export interface ServicerField {
  key: ServicerFieldKey;
  label: string;
  required: boolean;
  /** Pistas de cabeçalho, da mais específica para a mais genérica. */
  hints: string[];
}

export const SERVICER_FIELDS: ServicerField[] = [
  {
    key: 'code',
    label: 'Código servicer',
    required: true,
    hints: ['codigoservicer', 'codigocci', 'codigo', 'contrato', 'cci', 'operacao', 'ativo', 'id'],
  },
  {
    key: 'ifCode',
    label: 'Código IF (CETIP)',
    required: false,
    hints: ['codigoif', 'codigoinstituicao', 'if'],
  },
  {
    key: 'debtor',
    label: 'Devedor / sacado',
    required: false,
    hints: ['devedor', 'sacado', 'cedente', 'cliente', 'mutuario', 'nome'],
  },
  {
    key: 'vehicle',
    label: 'Veículo (fundo)',
    required: false,
    hints: ['veiculo', 'fundo', 'fidc', 'fii', 'carteira'],
  },
  {
    key: 'balance',
    label: 'Saldo devedor (R$)',
    required: true,
    hints: ['saldodevedor', 'saldoatual', 'saldo', 'valorpresente', 'pu'],
  },
  {
    key: 'collateralValue',
    label: 'Valor da garantia (R$)',
    required: false,
    hints: ['valorgarantia', 'garantia', 'avaliacao', 'laudo', 'imovel', 'colateral'],
  },
  {
    key: 'overdueAmount',
    label: 'Valor inadimplente (R$)',
    required: false,
    hints: ['valorinadimplente', 'inadimplencia', 'inadimplente', 'vencido'],
  },
  {
    key: 'daysPastDue',
    label: 'Dias de atraso',
    required: false,
    hints: ['diasatraso', 'diasematraso', 'atraso', 'dias'],
  },
  {
    key: 'paidInstallments',
    label: 'Parcelas pagas',
    required: false,
    hints: ['parcelaspagas', 'pagas', 'pmtpagas', 'qtdepagas'],
  },
  {
    key: 'totalInstallments',
    label: 'Parcelas totais',
    required: false,
    hints: [
      'parcelastotais',
      'parcelastotal',
      'totalparcelas',
      'qtdparcelas',
      'prazototal',
      'prazo',
      'parcelas',
    ],
  },
  { key: 'behavior30', label: 'Behavior 30', required: false, hints: ['behavior30', 'behav30'] },
  { key: 'behavior60', label: 'Behavior 60', required: false, hints: ['behavior60', 'behav60'] },
  { key: 'behavior90', label: 'Behavior 90', required: false, hints: ['behavior90', 'behav90'] },
  { key: 'rate', label: 'Taxa (% a.a.)', required: false, hints: ['taxaaa', 'taxa', 'juros'] },
  {
    key: 'indexer',
    label: 'Indexador',
    required: false,
    hints: ['indexador', 'indice', 'correcao'],
  },
  {
    key: 'duration',
    label: 'Duration (anos)',
    required: false,
    hints: ['duration', 'duracao'],
  },
  {
    key: 'maturity',
    label: 'Vencimento',
    required: false,
    hints: ['vencimento', 'datavencimento', 'maturidade'],
  },
  {
    key: 'issuedOn',
    label: 'Emissão',
    required: false,
    hints: ['emissao', 'dataemissao', 'safra'],
  },
  {
    key: 'issuedAmount',
    label: 'Valor de emissão (R$)',
    required: false,
    hints: ['valoremissao', 'valororiginal', 'principal'],
  },
  {
    key: 'dataBase',
    label: 'Data-base',
    required: false,
    hints: ['database', 'datareferencia', 'referencia', 'posicao'],
  },
];

/** Campo → o nome da coluna do arquivo que o alimenta. */
export type ColumnMapping = Partial<Record<ServicerFieldKey, string>>;

/**
 * Sugere qual coluna alimenta cada campo. Duas passadas, e a ordem importa. A primeira exige
 * cabeçalho IDÊNTICO à pista: sem isso "devedor" casaria com "saldo devedor" e o nome do sacado
 * viraria o saldo. A segunda aceita inclusão, começando pelas pistas mais longas, que são as mais
 * específicas.
 */
export function suggestMapping(headers: readonly string[]): ColumnMapping {
  const mapping: ColumnMapping = {};
  const normalized = headers.map(normalizeHeader);
  const used = new Set<number>();

  const reserve = (key: ServicerFieldKey, index: number) => {
    if (mapping[key] || used.has(index)) return;
    mapping[key] = headers[index];
    used.add(index);
  };

  for (const field of SERVICER_FIELDS) {
    for (const hint of field.hints) {
      const index = normalized.findIndex((h, i) => !used.has(i) && h === hint);
      if (index >= 0) {
        reserve(field.key, index);
        break;
      }
    }
  }

  const pairs = SERVICER_FIELDS.flatMap((field) =>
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

/** Os campos obrigatórios que o mapeamento ainda não cobre. */
export const missingRequired = (mapping: ColumnMapping): ServicerFieldKey[] =>
  SERVICER_FIELDS.filter((f) => f.required && !mapping[f.key]).map((f) => f.key);

/** O mapeamento só vale se cada coluna existe no arquivo e nenhuma alimenta dois campos. */
export function checkMapping(
  mapping: ColumnMapping,
  headers: readonly string[],
): { ok: true } | { ok: false; reason: string } {
  const columns = Object.values(mapping).filter((c): c is string => !!c);
  const unknown = columns.find((column) => !headers.includes(column));
  if (unknown) return { ok: false, reason: `A coluna "${unknown}" não existe no arquivo.` };
  if (new Set(columns).size !== columns.length) {
    return { ok: false, reason: 'Uma coluna do arquivo não pode alimentar dois campos.' };
  }
  const missing = missingRequired(mapping);
  if (missing.length > 0) {
    const labels = SERVICER_FIELDS.filter((f) => missing.includes(f.key)).map((f) => f.label);
    return { ok: false, reason: `Falta mapear: ${labels.join(', ')}.` };
  }
  return { ok: true };
}

/* ============================== conversão ============================== */

/** Uma linha da planilha já convertida. Vazio é nulo: ausência nunca vale zero (regra de dado 3). */
export interface ServicerRow {
  /** A linha no arquivo (1 = a primeira depois do cabeçalho), para o achado dizer onde olhar. */
  line: number;
  code: string;
  ifCode: string | null;
  debtor: string | null;
  vehicle: string | null;
  balance: number | null;
  collateralValue: number | null;
  overdueAmount: number | null;
  daysPastDue: number | null;
  paidInstallments: number | null;
  totalInstallments: number | null;
  /** Parcelas PAGAS por faixa de atraso; só forma o trio se ao menos uma coluna veio. */
  behavior: [number, number, number] | null;
  rate: number | null;
  indexer: string | null;
  duration: number | null;
  maturity: string | null;
  /** Como veio (`mai/22`); o planejador converte para `AAAA-MM`. */
  issuedOn: string | null;
  issuedAmount: number | null;
  dataBase: string | null;
}

const text = (value: unknown): string | null => {
  const trimmed = String(value ?? '').trim();
  return trimmed === '' ? null : trimmed;
};

const integer = (value: unknown): number | null => {
  const parsed = parseSheetNumber(value);
  return parsed === null ? null : Math.round(parsed);
};

/** Aplica o mapeamento, uma linha da planilha por vez. Linha sem código é descartada e contada. */
export function convertRows(
  rows: readonly SheetRow[],
  mapping: ColumnMapping,
  options: { defaultVehicle?: string | null; dataBase?: string | null } = {},
): { rows: ServicerRow[]; withoutCode: number } {
  const cell = (row: SheetRow, key: ServicerFieldKey) => {
    const column = mapping[key];
    return column ? row[column] : undefined;
  };

  const out: ServicerRow[] = [];
  let withoutCode = 0;
  rows.forEach((row, index) => {
    const code = text(cell(row, 'code'));
    if (!code) {
      withoutCode += 1;
      return;
    }
    // Behavior vem em três colunas. Três zeros inventados diriam que o histórico foi apurado e está
    // limpo, então o trio só existe se ao menos uma veio.
    const b30 = integer(cell(row, 'behavior30'));
    const b60 = integer(cell(row, 'behavior60'));
    const b90 = integer(cell(row, 'behavior90'));
    out.push({
      line: index + 1,
      code,
      ifCode: text(cell(row, 'ifCode')),
      debtor: text(cell(row, 'debtor')),
      vehicle: text(cell(row, 'vehicle')) ?? (options.defaultVehicle?.trim() || null),
      balance: parseSheetNumber(cell(row, 'balance')),
      collateralValue: parseSheetNumber(cell(row, 'collateralValue')),
      overdueAmount: parseSheetNumber(cell(row, 'overdueAmount')),
      daysPastDue: integer(cell(row, 'daysPastDue')),
      paidInstallments: integer(cell(row, 'paidInstallments')),
      totalInstallments: integer(cell(row, 'totalInstallments')),
      behavior:
        b30 !== null || b60 !== null || b90 !== null ? [b30 ?? 0, b60 ?? 0, b90 ?? 0] : null,
      rate: parseSheetNumber(cell(row, 'rate')),
      indexer: text(cell(row, 'indexer')),
      duration: parseSheetNumber(cell(row, 'duration')),
      maturity: parseSheetDate(cell(row, 'maturity')),
      issuedOn: text(cell(row, 'issuedOn')),
      issuedAmount: parseSheetNumber(cell(row, 'issuedAmount')),
      dataBase: parseSheetDate(cell(row, 'dataBase')) ?? options.dataBase ?? null,
    });
  });
  return { rows: out, withoutCode };
}

/** O modelo em CSV, com as colunas que a ingestão entende. */
export function templateCsv(): string {
  const columns = [
    'codigo_servicer',
    'codigo_if',
    'devedor',
    'veiculo',
    'saldo_devedor',
    'valor_garantia',
    'valor_inadimplente',
    'dias_atraso',
    'parcelas_pagas',
    'parcelas_total',
    'behavior_30',
    'behavior_60',
    'behavior_90',
    'taxa',
    'indexador',
    'duration',
    'vencimento',
    'emissao',
    'valor_emissao',
    'data_base',
  ];
  const example = [
    'CCI-EXEMPLO-001',
    '22G0893940',
    'Fulano de Tal LTDA',
    'FIDC HIGH BRAVE',
    '1234567,89',
    '2500000,00',
    '0',
    '0',
    '12',
    '120',
    '0',
    '0',
    '0',
    '13,50',
    'IPCA',
    '3,2',
    '2032-06-10',
    'mai/22',
    '1500000,00',
    '2026-07-31',
  ];
  return `${columns.join(';')}\n${example.join(';')}\n`;
}

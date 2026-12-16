import type {
  AnbimaExpenses,
  AnbimaFundBlock,
  AnbimaHeader,
  AnbimaLine,
  AnbimaLineBlock,
  AnbimaOtherExpense,
  AnbimaProvision,
  RawBlock,
} from '../../types/anbima.types';
import type { FindingCode, IngestionFinding } from '../../types/finding.types';

import {
  ANBIMA_LAYOUT,
  BLOCKS_WITHOUT_READER,
  BROKERAGE_LAYOUT,
  EXPENSES_LAYOUT,
  HEADER_LAYOUT,
  HEADER_REQUIRED,
  LINE_LAYOUTS,
  OTHER_EXPENSE_LAYOUT,
  PROVISION_LAYOUT,
  REPO_LAYOUT,
  type BlockLayout,
} from './layout';
import { generatorComment, parseXmlTree, type XmlNode } from './xmlTree';

/**
 * Leitor do XML de posição ANBIMA 4.01 (pacote ingestao-xml-anbima, `anbima-parser`).
 *
 * Mudanças em relação ao sistema anterior, todas pelo pacote:
 * - só a raiz `arquivoposicao_4_01` é aceita (Armadilha 5);
 * - bloco ou campo que o leiaute não declara vira achado, não some (Armadilha 4);
 * - número, data, operação e sentido de provisão inválidos viram achado, não zero nem
 *   texto solto (Armadilha 5);
 * - cotas em trânsito, outras despesas e corretagem são guardadas (Armadilha 7);
 * - nenhuma linha é descartada nem somada (regra 15).
 */

/** Um `<fundo>` lido: o bloco, quando o header permite, e o que se achou nele. */
export interface ParsedFund {
  /** Posição do `<fundo>` no arquivo (a partir de 1). */
  index: number;
  block: AnbimaFundBlock | null;
  findings: IngestionFinding[];
}

export type AnbimaParseResult =
  | { status: 'recusado'; generator: string | null; findings: IngestionFinding[] }
  | { status: 'lido'; generator: string | null; funds: ParsedFund[] };

const LINE_BLOCKS = new Set<string>(Object.keys(LINE_LAYOUTS));
const NESTED_REPO = 'compromisso';

const DECIMAL = /^-?\d+(?:[.,]\d+)?$/;

/** Número do leiaute; `undefined` quando o texto não é número. */
export function parseDecimal(text: string): number | undefined {
  if (!DECIMAL.test(text)) return undefined;
  return Number(text.replace(',', '.'));
}

/** `aaaammdd` → `aaaa-mm-dd`; zeros → `null` (sem data); `undefined` quando inválida. */
export function parseLayoutDate(text: string): string | null | undefined {
  if (/^0+$/.test(text)) return null;
  const match = /^(\d{4})(\d{2})(\d{2})$/.exec(text);
  if (!match) return undefined;
  const iso = `${match[1]}-${match[2]}-${match[3]}`;
  const date = new Date(`${iso}T00:00:00Z`);
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== iso ? undefined : iso;
}

class FindingList {
  readonly items: IngestionFinding[] = [];

  add(
    code: FindingCode,
    severity: 'erro' | 'aviso',
    path: string,
    message: string,
    value?: string,
  ) {
    this.items.push(
      value === undefined
        ? { code, severity, path, message }
        : { code, severity, path, message, value },
    );
  }
}

/** Lê os campos de um bloco conforme o leiaute; o que não está declarado vira achado. */
function readFields(
  node: XmlNode,
  layout: BlockLayout,
  path: string,
  findings: FindingList,
  nested: ReadonlySet<string> = new Set(),
): RawBlock {
  const raw: RawBlock = {};
  for (const child of node.children) {
    if (nested.has(child.name)) continue;
    const kind = layout[child.name];
    const fieldPath = `${path}/${child.name}`;
    if (!kind) {
      findings.add(
        'campo_desconhecido',
        'aviso',
        fieldPath,
        `O campo <${child.name}> não está no leiaute conhecido e não foi lido.`,
        child.text || undefined,
      );
      continue;
    }
    const text = child.text.trim();
    if (child.name in raw) {
      findings.add(
        'campo_repetido',
        'aviso',
        fieldPath,
        `O campo <${child.name}> aparece mais de uma vez; vale o primeiro.`,
        text || undefined,
      );
      continue;
    }
    if (!text) continue;
    if (kind === 'number' && parseDecimal(text) === undefined) {
      findings.add('numero_invalido', 'erro', fieldPath, `"${text}" não é um número.`, text);
      continue;
    }
    if (kind === 'date' && parseLayoutDate(text) === undefined) {
      findings.add('data_invalida', 'erro', fieldPath, `"${text}" não é uma data aaaammdd.`, text);
      continue;
    }
    raw[child.name] = text;
  }
  return raw;
}

const text = (raw: RawBlock, key: string): string | null => raw[key] ?? null;
const num = (raw: RawBlock, key: string): number | null =>
  raw[key] === undefined ? null : (parseDecimal(raw[key]) ?? null);
const date = (raw: RawBlock, key: string): string | null =>
  raw[key] === undefined ? null : (parseLayoutDate(raw[key]) ?? null);

function readHeader(raw: RawBlock, path: string, findings: FindingList): AnbimaHeader | null {
  const missing = HEADER_REQUIRED.filter((key) => raw[key] === undefined);
  for (const key of missing) {
    findings.add(
      'campo_obrigatorio_ausente',
      'erro',
      `${path}/${key}`,
      `O header não traz <${key}> (ou o valor é inválido).`,
    );
  }
  const positionDate = date(raw, 'dtposicao');
  if (raw.dtposicao !== undefined && positionDate === null) {
    findings.add(
      'data_invalida',
      'erro',
      `${path}/dtposicao`,
      'A data da posição veio zerada.',
      raw.dtposicao,
    );
  }
  if (missing.length > 0 || positionDate === null) return null;
  return {
    isin: text(raw, 'isin'),
    cnpj: raw.cnpj,
    nome: text(raw, 'nome'),
    dtposicao: positionDate,
    nomeadm: text(raw, 'nomeadm'),
    cnpjadm: text(raw, 'cnpjadm'),
    nomegestor: text(raw, 'nomegestor'),
    cnpjgestor: text(raw, 'cnpjgestor'),
    nomecustodiante: text(raw, 'nomecustodiante'),
    cnpjcustodiante: text(raw, 'cnpjcustodiante'),
    valorcota: num(raw, 'valorcota') ?? 0,
    quantidade: num(raw, 'quantidade') ?? 0,
    patliq: num(raw, 'patliq') ?? 0,
    valorativos: num(raw, 'valorativos') ?? 0,
    valorreceber: num(raw, 'valorreceber'),
    valorpagar: num(raw, 'valorpagar'),
    vlcotasemitir: num(raw, 'vlcotasemitir'),
    vlcotasresgatar: num(raw, 'vlcotasresgatar'),
    codanbid: text(raw, 'codanbid'),
    tipofundo: text(raw, 'tipofundo'),
  };
}

function checkOperation(raw: RawBlock, path: string, findings: FindingList) {
  const value = raw.classeoperacao;
  if (value !== undefined && !['C', 'V', 'T'].includes(value.toUpperCase())) {
    findings.add(
      'operacao_invalida',
      'erro',
      `${path}/classeoperacao`,
      `A natureza da operação "${value}" não é C, V nem T; o sinal da linha ficaria errado.`,
      value,
    );
    delete raw.classeoperacao;
  }
}

function readProvision(raw: RawBlock, path: string, findings: FindingList): AnbimaProvision {
  const direction = raw.credeb?.toUpperCase();
  if (direction !== undefined && direction !== 'C' && direction !== 'D') {
    findings.add(
      'credito_debito_invalido',
      'erro',
      `${path}/credeb`,
      `O sentido da provisão "${raw.credeb}" não é C nem D.`,
      raw.credeb,
    );
  }
  return {
    codprov: text(raw, 'codprov'),
    credeb: direction === 'C' || direction === 'D' ? direction : null,
    dt: date(raw, 'dt'),
    valor: num(raw, 'valor'),
  };
}

function readExpenses(raw: RawBlock): AnbimaExpenses {
  return {
    txadm: num(raw, 'txadm'),
    tributos: num(raw, 'tributos'),
    perctaxaadm: num(raw, 'perctaxaadm'),
    txperf: text(raw, 'txperf'),
    vltxperf: num(raw, 'vltxperf'),
    perctxperf: num(raw, 'perctxperf'),
    percindex: num(raw, 'percindex'),
    outtax: num(raw, 'outtax'),
    indexador: text(raw, 'indexador'),
  };
}

function readFund(node: XmlNode, index: number): ParsedFund {
  const findings = new FindingList();
  const fundPath = `fundo[${index}]`;
  const headerNode = node.children.find((child) => child.name === 'header');
  if (!headerNode) {
    findings.add(
      'sem_header',
      'erro',
      fundPath,
      'O <fundo> não traz <header>: não há subclasse nem data.',
    );
    return { index, block: null, findings: findings.items };
  }

  const headerFields = readFields(headerNode, HEADER_LAYOUT, `${fundPath}/header`, findings);
  const header = readHeader(headerFields, `${fundPath}/header`, findings);

  const lines: AnbimaLine[] = [];
  const provisions: AnbimaProvision[] = [];
  const otherExpenses: AnbimaOtherExpense[] = [];
  const brokerage: RawBlock[] = [];
  let expenses: AnbimaExpenses | null = null;
  const counters = new Map<string, number>();

  for (const child of node.children) {
    if (child.name === 'header') continue;
    const count = (counters.get(child.name) ?? 0) + 1;
    counters.set(child.name, count);
    const path = `${fundPath}/${child.name}[${count}]`;

    if (LINE_BLOCKS.has(child.name)) {
      const block = child.name as AnbimaLineBlock;
      const fields = readFields(child, LINE_LAYOUTS[block], path, findings, new Set([NESTED_REPO]));
      checkOperation(fields, path, findings);
      const repoNode = child.children.find((nested) => nested.name === NESTED_REPO);
      const repo =
        repoNode && (block === 'titpublico' || block === 'titprivado')
          ? readFields(repoNode, REPO_LAYOUT, `${path}/${NESTED_REPO}`, findings)
          : null;
      if (repoNode && !repo) {
        findings.add(
          'campo_desconhecido',
          'aviso',
          `${path}/${NESTED_REPO}`,
          `<${NESTED_REPO}> só é lido em título público ou privado.`,
        );
      }
      lines.push({ block, order: lines.length + 1, fields, repo });
    } else if (child.name === 'provisao') {
      provisions.push(
        readProvision(readFields(child, PROVISION_LAYOUT, path, findings), path, findings),
      );
    } else if (child.name === 'despesas') {
      const read = readExpenses(readFields(child, EXPENSES_LAYOUT, path, findings));
      if (expenses) {
        findings.add('campo_repetido', 'aviso', path, 'Mais de um <despesas>; vale o primeiro.');
      } else {
        expenses = read;
      }
    } else if (child.name === 'outrasdespesas') {
      const raw = readFields(child, OTHER_EXPENSE_LAYOUT, path, findings);
      otherExpenses.push({ coddesp: text(raw, 'coddesp'), valor: num(raw, 'valor') });
    } else if (child.name === 'corretagem') {
      brokerage.push(readFields(child, BROKERAGE_LAYOUT, path, findings));
    } else if (BLOCKS_WITHOUT_READER.has(child.name)) {
      findings.add(
        'bloco_sem_leitor',
        'erro',
        path,
        `O bloco <${child.name}> é do leiaute, mas este leitor ainda não o lê; as linhas dele ficariam de fora.`,
      );
    } else {
      findings.add(
        'bloco_desconhecido',
        'erro',
        path,
        `O bloco <${child.name}> não está no leiaute conhecido; o que ele traz ficaria de fora.`,
      );
    }
  }

  return {
    index,
    block: header
      ? { header, headerFields, lines, provisions, expenses, otherExpenses, brokerage }
      : null,
    findings: findings.items,
  };
}

/** Lê o arquivo já decodificado (ISO-8859-1, `decodeAnbimaFile`). */
export function parseAnbimaFile(xml: string): AnbimaParseResult {
  const generator = generatorComment(xml);
  const refuse = (code: FindingCode, message: string, value?: string): AnbimaParseResult => {
    const findings = new FindingList();
    findings.add(code, 'erro', '/', message, value);
    return { status: 'recusado', generator, findings: findings.items };
  };

  const tree = parseXmlTree(xml);
  if (!tree.ok) return refuse('xml_malformado', tree.message);

  const [rootElement, ...others] = tree.root.children;
  if (!rootElement || others.length > 0) {
    return refuse('leiaute_desconhecido', 'O arquivo não tem um único elemento raiz.');
  }
  if (rootElement.name !== ANBIMA_LAYOUT) {
    return refuse(
      'leiaute_desconhecido',
      `A raiz <${rootElement.name}> não é o leiaute ${ANBIMA_LAYOUT}, o único que este leitor conhece.`,
      rootElement.name,
    );
  }

  const fundNodes = rootElement.children.filter((child) => child.name === 'fundo');
  if (fundNodes.length === 0) return refuse('sem_fundo', 'O arquivo não traz nenhum <fundo>.');
  const strays = rootElement.children.filter((child) => child.name !== 'fundo');
  if (strays.length > 0) {
    return refuse(
      'bloco_desconhecido',
      `A raiz traz <${strays[0].name}> fora de um <fundo>.`,
      strays[0].name,
    );
  }

  return {
    status: 'lido',
    generator,
    funds: fundNodes.map((node, position) => readFund(node, position + 1)),
  };
}

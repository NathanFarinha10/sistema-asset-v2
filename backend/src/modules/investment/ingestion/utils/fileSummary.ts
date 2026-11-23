import { foldLabel } from '@shared/domain/identity';

/** Filtros da lista de arquivos (Operação › Backoffice › Ingestão). */
export const FILE_FILTERS = ['com_pendente', 'com_achado', 'nao_concilia', 'recusado'] as const;
export type FileFilter = (typeof FILE_FILTERS)[number];

/** O mínimo de um arquivo e da última execução para resumir (função pura). */
export interface FileForSummary {
  originalName: string;
  runs: {
    status: string;
    findings: unknown;
    positions: {
      fundCnpj: string;
      fileFundName: string | null;
      positionDate: Date;
      status: string;
      reconciled: boolean;
      checks?: unknown;
      findings: unknown;
    }[];
  }[];
}

export interface FileSummary {
  positions: number;
  pending: number;
  unreconciled: number;
  /** Achados do arquivo e de todas as carteiras da última execução. */
  findings: number;
  hasReadErrors: boolean;
  hasCheckWarnings: boolean;
  funds: { cnpj: string; name: string | null }[];
  firstDate: string | null;
  lastDate: string | null;
  refused: boolean;
  filters: FileFilter[];
}

const count = (value: unknown): number => (Array.isArray(value) ? value.length : 0);
const hasReadError = (value: unknown) =>
  Array.isArray(value) && value.some((finding) => finding?.severity === 'erro');
const hasCheckWarning = (value: unknown) =>
  Array.isArray(value) && value.some((check) => check?.severity === 'aviso' && check.ok === false);

export function summarizeFile(file: FileForSummary): FileSummary {
  const [run] = file.runs;
  const positions = run?.positions ?? [];
  const dates = positions.map((p) => p.positionDate.toISOString().slice(0, 10)).sort();
  const funds = new Map<string, string | null>();
  for (const position of positions) {
    if (!funds.has(position.fundCnpj)) funds.set(position.fundCnpj, position.fileFundName);
  }

  const pending = positions.filter((p) => p.status === 'pendente').length;
  const unreconciled = positions.filter((p) => !p.reconciled).length;
  const findings = count(run?.findings) + positions.reduce((n, p) => n + count(p.findings), 0);
  const hasReadErrors =
    hasReadError(run?.findings) || positions.some((p) => hasReadError(p.findings));
  const hasCheckWarnings = positions.some((p) => hasCheckWarning(p.checks));
  const refused = run?.status === 'REFUSED' || run?.status === 'FAILED';

  const filters: FileFilter[] = [];
  if (pending > 0) filters.push('com_pendente');
  if (findings > 0 || hasCheckWarnings) filters.push('com_achado');
  if (unreconciled > 0) filters.push('nao_concilia');
  if (refused) filters.push('recusado');

  return {
    positions: positions.length,
    pending,
    unreconciled,
    findings,
    hasReadErrors,
    hasCheckWarnings,
    funds: [...funds].map(([cnpj, name]) => ({ cnpj, name })),
    firstDate: dates[0] ?? null,
    lastDate: dates[dates.length - 1] ?? null,
    refused,
    filters,
  };
}

/** Busca por nome do arquivo, CNPJ ou nome do fundo no arquivo, sem acento nem caixa. */
export function matchesSearch(file: FileForSummary, search: string | undefined): boolean {
  if (!search) return true;
  const needle = foldLabel(search);
  const digits = search.replace(/\D/g, '');
  if (foldLabel(file.originalName).includes(needle)) return true;
  return (file.runs[0]?.positions ?? []).some(
    (p) =>
      (digits.length >= 4 && p.fundCnpj.includes(digits)) ||
      foldLabel(p.fileFundName ?? '').includes(needle),
  );
}

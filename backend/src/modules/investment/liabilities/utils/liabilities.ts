/**
 * O passivo (pacote cotistas; decisões do usuário de 13/11/2026). Puro. A posição do cotista é
 * derivada das movimentações, nunca digitada; a concentração é medida sobre as cotas do fundo
 * (as da carteira do administrador), com a cobertura do cadastro ao lado: com o cadastro
 * parcial, o "maior cotista" é só o maior conhecido, e a tela diz isso.
 *
 * O que mudou em relação ao sistema anterior (pacote, seção 7):
 * - o come-cotas reduz as cotas (lá, não reduzia);
 * - a concentração é sobre as cotas do fundo, não sobre o total cadastrado;
 * - a amortização e o rendimento não são movimentação do cotista: são eventos da cota;
 * - a TIR não veio (vai para o motor de performance, com fluxo diário).
 */
export const LIABILITIES_METHOD_VERSION = '1.0.0';

export const MOVEMENT_KINDS = ['aplicacao', 'resgate', 'come_cotas'] as const;
export type MovementKind = (typeof MOVEMENT_KINDS)[number];

export const MOVEMENT_KIND_LABELS: Record<MovementKind, string> = {
  aplicacao: 'Aplicação',
  resgate: 'Resgate',
  come_cotas: 'Come-cotas',
};

/** O que cada tipo faz nas cotas do cotista. */
export const QUOTA_SIGN: Record<MovementKind, 1 | -1> = {
  aplicacao: 1,
  resgate: -1,
  come_cotas: -1,
};

/** Abaixo disto (em % das cotas do fundo), o cadastro é parcial e o maior é só o maior conhecido. */
export const FULL_COVERAGE_PCT = 99.5;

export interface Movement {
  id: string;
  roleId: string;
  kind: MovementKind;
  quotationDate: string;
  quotas: number;
  amount: number;
  annulled: boolean;
}

export interface Position {
  roleId: string;
  quotas: number;
  applied: number;
  redeemed: number;
  taxed: number;
  movements: number;
  firstDate: string | null;
  lastDate: string | null;
}

/** As posições por papel de cotista até a data (cotização), sem as movimentações anuladas. */
export function positions(
  movements: Movement[],
  upTo: string | null = null,
): Map<string, Position> {
  const out = new Map<string, Position>();
  const valid = movements
    .filter((m) => !m.annulled && (upTo === null || m.quotationDate <= upTo))
    .sort((a, b) => a.quotationDate.localeCompare(b.quotationDate));
  for (const m of valid) {
    const p = out.get(m.roleId) ?? {
      roleId: m.roleId,
      quotas: 0,
      applied: 0,
      redeemed: 0,
      taxed: 0,
      movements: 0,
      firstDate: null,
      lastDate: null,
    };
    p.quotas += QUOTA_SIGN[m.kind] * m.quotas;
    if (m.kind === 'aplicacao') p.applied += m.amount;
    if (m.kind === 'resgate') p.redeemed += m.amount;
    if (m.kind === 'come_cotas') p.taxed += m.amount;
    p.movements += 1;
    p.firstDate = p.firstDate ?? m.quotationDate;
    p.lastDate = m.quotationDate;
    out.set(m.roleId, p);
  }
  return out;
}

/**
 * As cotas do papel nunca ficam negativas, em nenhuma data. Devolve a primeira data em que
 * ficariam, para recusar o lançamento (ou a anulação) que causa isso.
 */
export function firstNegativeDate(movements: Movement[], roleId: string): string | null {
  let quotas = 0;
  const valid = movements
    .filter((m) => !m.annulled && m.roleId === roleId)
    .sort(
      (a, b) =>
        a.quotationDate.localeCompare(b.quotationDate) || QUOTA_SIGN[b.kind] - QUOTA_SIGN[a.kind],
    );
  for (const m of valid) {
    quotas += QUOTA_SIGN[m.kind] * m.quotas;
    if (quotas < -1e-9) return m.quotationDate;
  }
  return null;
}

export interface MovementDraft {
  kind: MovementKind;
  quotationDate: string;
  settlementDate: string | null;
  quotas: number;
  amount: number;
  quotaValue: number | null;
}

export type DraftCheck =
  { ok: true; quotaValue: number } | { ok: false; code: string; message: string };

/** O lançamento faz sentido sozinho? A cota é a informada ou valor ÷ cotas. */
export function checkDraft(draft: MovementDraft, today: string): DraftCheck {
  const refuse = (code: string, message: string): DraftCheck => ({ ok: false, code, message });
  if (!(draft.quotas > 0)) return refuse('COTAS_INVALIDAS', 'As cotas têm de ser positivas.');
  if (!(draft.amount > 0)) return refuse('VALOR_INVALIDO', 'O valor tem de ser positivo.');
  if (draft.quotationDate > today) {
    return refuse('COTIZACAO_FUTURA', 'A cotização não pode ser futura: a cota ainda não existe.');
  }
  if (draft.settlementDate && draft.settlementDate < draft.quotationDate) {
    return refuse('DATAS_INVALIDAS', 'A liquidação não pode ser antes da cotização.');
  }
  const derived = draft.amount / draft.quotas;
  const quotaValue = draft.quotaValue ?? derived;
  // A cota informada tem de bater com valor ÷ cotas (até 0,5%), senão um dos três está errado.
  if (draft.quotaValue !== null && Math.abs(draft.quotaValue / derived - 1) > 0.005) {
    return refuse(
      'COTA_INCOERENTE',
      'A cota informada não bate com o valor dividido pelas cotas (diferença acima de 0,5%).',
    );
  }
  return { ok: true, quotaValue };
}

export interface Holder {
  roleId: string;
  quotas: number;
}

export interface Concentration {
  /** As cotas do fundo (carteira do administrador); nulo sem carteira. */
  fundQuotas: number | null;
  registeredQuotas: number;
  /** Cotas lançadas ÷ cotas do fundo, em %. */
  coveragePct: number | null;
  /** O cadastro cobre o fundo: o maior é o maior de fato. */
  complete: boolean;
  /** Em % das cotas do fundo (ou do cadastrado, quando não há carteira). */
  largestPct: number;
  top5Pct: number;
  /** Σ (participação)²: com o cadastro parcial, é um piso. */
  hhi: number;
  holders: (Holder & { pct: number })[];
}

/**
 * A concentração de cotistas de uma subclasse. A base é a quantidade de cotas da carteira; sem
 * carteira, o próprio cadastro, e a cobertura fica nula. Quem zerou não conta.
 */
export function concentration(list: Holder[], fundQuotas: number | null): Concentration {
  const holders = list.filter((h) => h.quotas > 1e-9).sort((a, b) => b.quotas - a.quotas);
  const registered = holders.reduce((s, h) => s + h.quotas, 0);
  const base = fundQuotas !== null && fundQuotas > 0 ? fundQuotas : registered;
  const withPct = holders.map((h) => ({ ...h, pct: base > 0 ? (h.quotas / base) * 100 : 0 }));
  const coveragePct =
    fundQuotas !== null && fundQuotas > 0 ? (registered / fundQuotas) * 100 : null;
  return {
    fundQuotas,
    registeredQuotas: registered,
    coveragePct,
    complete: coveragePct !== null && coveragePct >= FULL_COVERAGE_PCT,
    largestPct: withPct[0]?.pct ?? 0,
    top5Pct: withPct.slice(0, 5).reduce((s, h) => s + h.pct, 0),
    hhi: withPct.reduce((s, h) => s + (h.pct / 100) ** 2, 0),
    holders: withPct,
  };
}

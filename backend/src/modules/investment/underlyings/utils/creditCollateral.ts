/**
 * Colateral retido e repasses de uma CCI: cálculo puro (pacote gestao-de-ccis, `cci-colateral.ts`).
 *
 * Em parte das operações a casa retém recebíveis como reforço de garantia e vai devolvendo
 * (repassando) conforme o LTV volta ao alvo. Nada disso vem da servicer: é controle interno. O
 * colateral retido hoje é o inicial menos os repasses, calculado e nunca gravado, para não divergir
 * do extrato. O LTV que o motor usa soma o colateral retido à garantia (uma definição só, ADR 0008);
 * aqui ficam só o que o controle do colateral precisa (necessário, excedente, LTV do imóvel e do
 * laudo).
 */

/** O alvo de LTV (em pontos) e a janela de reavaliação, quando o contrato não define os seus. */
export const DEFAULT_TARGET_LTV = 70;
export const DEFAULT_REVIEW_MONTHS = 3;

const amount = (value: number | null | undefined): number | null =>
  value === null || value === undefined || !Number.isFinite(value) ? null : value;

const cents = (value: number) => Math.round(value * 100) / 100;

export interface Transfer {
  id: string;
  /** `AAAA-MM-DD`. */
  date: string;
  amount: number;
  note: string | null;
  /** No estorno, o repasse que ele anula. */
  reversesId: string | null;
}

export interface TransferLine {
  id: string;
  date: string;
  amount: number;
  note: string | null;
  /** O colateral que sobra DEPOIS deste repasse. */
  balance: number;
}

/** Os repasses que valem: sem os estornos e sem os estornados. */
export function activeTransfers(transfers: readonly Transfer[]): Transfer[] {
  const reversed = new Set(transfers.map((t) => t.reversesId).filter((id): id is string => !!id));
  return transfers.filter((t) => !t.reversesId && !reversed.has(t.id));
}

/**
 * O extrato de repasses a partir do valor retido de partida. Ordena por data antes de acumular: os
 * lançamentos entram fora de ordem com frequência, e sem ordenar o saldo de cada linha dependeria
 * da ordem de digitação em vez da cronologia. O saldo nunca fica negativo.
 */
export function statement(
  initial: number,
  transfers: readonly Transfer[],
): { lines: TransferLine[]; retained: number } {
  const ordered = [...activeTransfers(transfers)].sort(
    (a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id),
  );
  let balance = Math.max(0, initial);
  const lines = ordered.map((t) => {
    balance = Math.max(0, cents(balance - t.amount));
    return { id: t.id, date: t.date, amount: t.amount, note: t.note, balance };
  });
  return { lines, retained: balance };
}

/** Se o contrato tem retenção: a marca explícita vence; sem ela, deduz do valor e dos repasses. */
export function hasRetention(mark: boolean | null, initial: number, activeCount: number): boolean {
  if (mark !== null) return mark;
  return initial > 0 || activeCount > 0;
}

/**
 * Quanto colateral precisa continuar retido para segurar o LTV no alvo: `saldo / alvo` é a garantia
 * total exigida, e o que o imóvel não cobre tem de vir do colateral. Sem saldo ou sem laudo não há o
 * que exigir (e zero aqui significaria "pode devolver tudo", a conclusão errada): nulo.
 */
export function requiredCollateral(
  balance: number | null,
  collateralValue: number | null,
  targetLtv: number,
): number | null {
  if (balance === null || collateralValue === null || targetLtv <= 0) return null;
  return cents(Math.max(0, balance / (targetLtv / 100) - collateralValue));
}

/** O que pode ser devolvido na próxima janela. */
export function releasableExcess(retained: number, required: number | null): number | null {
  return required === null ? null : cents(Math.max(0, retained - required));
}

/** O LTV só do imóvel (em pontos), sem o colateral. */
export function propertyLtv(balance: number | null, collateralValue: number | null): number | null {
  if (balance === null || collateralValue === null || collateralValue <= 0) return null;
  return (balance / collateralValue) * 100;
}

/**
 * O LTV contra o valor de liquidação forçada do laudo: o que importa quando a saída é leilão. Fica
 * separado do LTV do imóvel em vez de substituí-lo, porque nem todo laudo traz o valor forçado.
 */
export function forcedSaleLtv(balance: number | null, forcedSale: number | null): number | null {
  if (balance === null || forcedSale === null || forcedSale <= 0) return null;
  return (balance / forcedSale) * 100;
}

/** Quanto o valor de liquidação forçada fica abaixo do de mercado (em pontos). */
export function forcedSaleDiscount(
  marketValue: number | null,
  forcedSale: number | null,
): number | null {
  if (marketValue === null || forcedSale === null || marketValue <= 0) return null;
  return (1 - forcedSale / marketValue) * 100;
}

/** O LTV contra imóvel mais colateral retido (em pontos). */
export function effectiveLtv(
  balance: number | null,
  collateralValue: number | null,
  retained: number,
): number | null {
  const total = (amount(collateralValue) ?? 0) + retained;
  if (balance === null || total <= 0) return null;
  return (balance / total) * 100;
}

/**
 * Soma `months` meses a uma data ISO sem estourar o fim do mês: 31/01 + 1 mês é 28/02, não 03/03.
 * A data-limite de uma janela de reavaliação não pode pular para o mês seguinte por causa do
 * calendário.
 */
export function addMonths(iso: string, months: number): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]) - 1, Number(match[3])];
  const target = new Date(Date.UTC(year, month + months, 1));
  const lastDay = new Date(
    Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0),
  ).getUTCDate();
  target.setUTCDate(Math.min(day, lastDay));
  return target.toISOString().slice(0, 10);
}

/**
 * O link da pasta do ativo. Só http e https passam: um valor colado de fora não pode virar um
 * `javascript:` que executa quando alguém clica. Sem esquema, assume https.
 */
export function safeFolderUrl(raw: string | null | undefined): string | null {
  const text = (raw ?? '').trim();
  if (!text) return null;
  if (/^[a-z][a-z0-9+.-]*:/i.test(text) && !/^https?:/i.test(text)) return null;
  const withScheme = /^https?:\/\//i.test(text) ? text : `https://${text}`;
  try {
    const url = new URL(withScheme);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
}

/** As tipologias do painel de origem: lista fechada, para a carteira não se partir em grafias. */
export const TYPOLOGIES = ['Home Equity', 'Financiamento'] as const;

export interface CollateralTerms {
  hasRetention: boolean | null;
  initialRetained: number;
  targetLtv: number | null;
  reviewMonths: number | null;
  nextReview: string | null;
}

export interface CollateralView {
  hasRetention: boolean;
  initial: number;
  retained: number;
  targetLtv: number;
  reviewMonths: number;
  nextReview: string | null;
  /** Quanto precisa continuar retido; nulo sem saldo ou sem laudo. */
  required: number | null;
  releasable: number | null;
  propertyLtv: number | null;
  effectiveLtv: number | null;
  lines: TransferLine[];
}

/** O colateral de uma CCI como a tela o lê, a partir dos parâmetros, dos repasses e da exposição. */
export function describeCollateral(
  terms: CollateralTerms | null,
  transfers: readonly Transfer[],
  exposure: { balance: number | null; collateralValue: number | null },
): CollateralView {
  const initial = terms?.initialRetained ?? 0;
  const { lines, retained } = statement(initial, transfers);
  const targetLtv = terms?.targetLtv && terms.targetLtv > 0 ? terms.targetLtv : DEFAULT_TARGET_LTV;
  const required = requiredCollateral(exposure.balance, exposure.collateralValue, targetLtv);
  return {
    hasRetention: hasRetention(terms?.hasRetention ?? null, initial, lines.length),
    initial,
    retained,
    targetLtv,
    reviewMonths:
      terms?.reviewMonths && terms.reviewMonths > 0 ? terms.reviewMonths : DEFAULT_REVIEW_MONTHS,
    nextReview: terms?.nextReview ?? null,
    required,
    releasable: releasableExcess(retained, required),
    propertyLtv: propertyLtv(exposure.balance, exposure.collateralValue),
    effectiveLtv: effectiveLtv(exposure.balance, exposure.collateralValue, retained),
    lines,
  };
}

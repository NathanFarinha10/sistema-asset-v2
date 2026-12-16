/**
 * Eventos de cota (pacote carteiras-reconstrucao, regras 16 e 17; ADR 0008): o valor que sai da
 * cota sem ser perda (amortização e rendimento distribuído) e a troca de escala (grupamento e
 * desdobramento). Funções puras, com metodologia versionada.
 *
 * A mesma queda de cota com a quantidade parada é amortização num dia e perda de crédito no
 * outro (B2C Warehouse: amortização em 21/10/2022, provisão do Gramado em 20/02/2026). Por
 * isso o evento é **registrado e aprovado**, nunca deduzido (regra de dado 8). O que a série
 * sugere são candidatos: a tela mostra, e quem lança é uma pessoa.
 *
 * `ajustarCotaPorEventos` e `fatoresDePagamento` vieram do sistema anterior só pelos testes
 * (`eventos-de-cota.test.ts`): o corpo foi reescrito a partir deles. Mudou uma coisa: o
 * grupamento deixou de ser reconhecido sozinho na série e passou a ser evento registrado.
 */

export const QUOTA_EVENT_METHOD_VERSION = '1.0.0';

export const QUOTA_EVENT_KINDS = ['amortizacao', 'rendimento', 'grupamento'] as const;
export type QuotaEventKind = (typeof QUOTA_EVENT_KINDS)[number];

export const QUOTA_EVENT_KIND_LABELS: Record<QuotaEventKind, string> = {
  amortizacao: 'Amortização',
  rendimento: 'Rendimento distribuído',
  grupamento: 'Grupamento ou desdobramento',
};

/** Um dia da série da subclasse: a cota e a quantidade de cotas da carteira. */
export interface QuotaPoint {
  date: string;
  quotaValue: number;
  quotaCount: number | null;
  netAssets?: number | null;
}

export interface QuotaEvent {
  date: string;
  kind: QuotaEventKind;
  /** Total pago (amortização e rendimento). */
  amount: number | null;
  /** Valor por cota: quando informado, prevalece sobre o total. */
  perQuota: number | null;
  /** Grupamento: quantas cotas viram uma. */
  factor: number | null;
}

export interface AppliedEvent {
  /** O dia da série em que o evento caiu: o próprio, ou o seguinte que tem carteira. */
  date: string;
  eventDate: string;
  kind: QuotaEventKind;
  /** O que multiplica toda cota anterior ao dia. */
  scale: number;
  perQuota: number | null;
}

export interface SkippedEvent {
  eventDate: string;
  kind: QuotaEventKind;
  reason: string;
}

/**
 * Quantidade de cotas que converte o valor por cota em total: a da carteira do dia ou, sem
 * carteira nesse dia, a da seguinte. É nela que a cota aparece reduzida, e é a mesma regra do
 * ajuste.
 */
export function quantityAtEvent(series: QuotaPoint[], date: string): number | null {
  const sorted = [...series].sort((a, b) => a.date.localeCompare(b.date));
  const day = sorted.find((p) => p.date >= date && p.quotaCount !== null && p.quotaCount > 0);
  return day?.quotaCount ?? null;
}

/**
 * O fator de cada evento sobre o passado da série.
 * - Pagamento: no dia em que a cota aparece reduzida, o passado encolhe por
 *   cota ÷ (cota + valor por cota). O valor por cota informado prevalece; sem ele, é o total
 *   dividido pela quantidade de cotas do dia. Sem um nem outro, o evento fica de fora em vez de
 *   virar número inventado.
 * - Grupamento: o passado é multiplicado pelo fator registrado.
 * O evento num dia sem carteira cai no dia seguinte da série.
 */
export function eventFactors(
  series: QuotaPoint[],
  events: QuotaEvent[],
): { applied: AppliedEvent[]; skipped: SkippedEvent[] } {
  const sorted = [...series].sort((a, b) => a.date.localeCompare(b.date));
  const applied: AppliedEvent[] = [];
  const skipped: SkippedEvent[] = [];
  for (const event of [...events].sort((a, b) => a.date.localeCompare(b.date))) {
    const skip = (reason: string) =>
      skipped.push({ eventDate: event.date, kind: event.kind, reason });
    const day = sorted.find((p) => p.date >= event.date);
    if (!day) {
      skip('Não há carteira no dia do evento nem depois dele.');
      continue;
    }
    if (event.kind === 'grupamento') {
      if (!event.factor || event.factor <= 0) {
        skip('Grupamento sem fator.');
        continue;
      }
      applied.push({
        date: day.date,
        eventDate: event.date,
        kind: event.kind,
        scale: event.factor,
        perQuota: null,
      });
      continue;
    }
    const perQuota =
      event.perQuota !== null && event.perQuota > 0
        ? event.perQuota
        : event.amount !== null && day.quotaCount !== null && day.quotaCount > 0
          ? event.amount / day.quotaCount
          : null;
    if (perQuota === null || !(day.quotaValue > 0)) {
      skip('Sem valor por cota e sem quantidade de cotas na carteira do dia.');
      continue;
    }
    applied.push({
      date: day.date,
      eventDate: event.date,
      kind: event.kind,
      scale: day.quotaValue / (day.quotaValue + perQuota),
      perQuota,
    });
  }
  return { applied, skipped };
}

/**
 * A cota ajustada: o passado vai para a escala de hoje, e a série fica contínua. A cota do dia
 * do evento e as de depois não mudam: o ajuste é todo no passado. Sem evento aplicável, devolve
 * a própria série.
 */
export function adjustQuota(
  series: QuotaPoint[],
  events: QuotaEvent[],
): { series: QuotaPoint[]; applied: AppliedEvent[]; skipped: SkippedEvent[] } {
  const { applied, skipped } = eventFactors(series, events);
  if (applied.length === 0) return { series, applied, skipped };
  const sorted = [...series].sort((a, b) => a.date.localeCompare(b.date));
  // O que multiplica cada dia: o produto dos fatores dos eventos que vêm depois dele.
  const adjusted = sorted.map((point) => {
    const scale = applied
      .filter((event) => event.date > point.date)
      .reduce((product, event) => product * event.scale, 1);
    return scale === 1 ? point : { ...point, quotaValue: point.quotaValue * scale };
  });
  return { series: adjusted, applied, skipped };
}

/** O retorno do período: a última cota sobre a primeira. Nulo sem dois pontos válidos. */
export function periodReturn(series: QuotaPoint[]): number | null {
  const sorted = [...series]
    .filter((p) => p.quotaValue > 0)
    .sort((a, b) => a.date.localeCompare(b.date));
  if (sorted.length < 2) return null;
  return sorted[sorted.length - 1].quotaValue / sorted[0].quotaValue - 1;
}

/* ------------------------------------ candidatos ------------------------------------ */

export interface CandidatePolicy {
  /** Queda de cota num dia, com a quantidade parada, a partir da qual o dia vira candidato. */
  minimumDrop: number;
  /** "Mesma quantidade": um milionésimo (a Senior I do FII HIGH traz 161.622,0003 cotas). */
  sameQuantity: number;
  /** Grupamento: a quantidade muda pelo menos isto… */
  minimumRegroup: number;
  /** …e a cota compensa, com o PL parado dentro desta folga. */
  regroupSlack: number;
}

export const CANDIDATE_POLICY: CandidatePolicy = {
  minimumDrop: 0.02,
  sameQuantity: 1e-6,
  minimumRegroup: 0.05,
  regroupSlack: 0.005,
};

export interface Candidate {
  date: string;
  kind: 'pagamento' | 'grupamento';
  /** Pagamento: a queda do PL (ou da cota × quantidade). */
  amount: number | null;
  perQuota: number | null;
  /** Grupamento: quantas cotas viraram uma. */
  factor: number | null;
  quotaChange: number;
  text: string;
}

const brl = (value: number) =>
  value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const pct = (value: number) =>
  `${(value * 100).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%`;

/**
 * Os dias que **podem** ser evento. Nunca viram evento sozinhos:
 * - a quantidade de cotas não muda e a cota cai mais de 2%: pode ser amortização ou
 *   rendimento, e pode ser perda (provisão de crédito);
 * - a quantidade muda por um fator e a cota pelo inverso, com o PL parado: grupamento ou
 *   desdobramento. Emissão (quantidade sobe com a cota parada) e reavaliação (cota sobe com a
 *   quantidade parada) não são candidatos.
 * O dia que já tem evento registrado não aparece.
 */
export function eventCandidates(
  series: QuotaPoint[],
  registered: { date: string }[],
  policy: CandidatePolicy = CANDIDATE_POLICY,
): Candidate[] {
  const sorted = [...series].sort((a, b) => a.date.localeCompare(b.date));
  // O evento registrado cobre o dia da série em que cai (o próprio ou o seguinte).
  const covered = new Set(
    registered
      .map((event) => sorted.find((p) => p.date >= event.date)?.date)
      .filter((d): d is string => Boolean(d)),
  );
  const candidates: Candidate[] = [];
  for (let i = 1; i < sorted.length; i += 1) {
    const before = sorted[i - 1];
    const after = sorted[i];
    if (covered.has(after.date)) continue;
    if (!before.quotaCount || !after.quotaCount || before.quotaCount <= 0) continue;
    if (!(before.quotaValue > 0) || !(after.quotaValue > 0)) continue;
    const quantityRatio = after.quotaCount / before.quotaCount;
    const quotaChange = after.quotaValue / before.quotaValue - 1;

    if (Math.abs(quantityRatio - 1) < policy.sameQuantity) {
      if (quotaChange > -policy.minimumDrop) continue;
      const amount =
        before.netAssets != null && after.netAssets != null
          ? before.netAssets - after.netAssets
          : (before.quotaValue - after.quotaValue) * after.quotaCount;
      if (amount <= 0) continue;
      candidates.push({
        date: after.date,
        kind: 'pagamento',
        amount: Math.round(amount * 100) / 100,
        perQuota: before.quotaValue - after.quotaValue,
        factor: null,
        quotaChange,
        text: `A cota caiu ${pct(-quotaChange)} com a quantidade de cotas parada (${brl(amount)}). Pode ser amortização ou rendimento distribuído, e pode ser perda: confirme no comunicado do fundo antes de lançar.`,
      });
      continue;
    }
    if (Math.abs(quantityRatio - 1) < policy.minimumRegroup) continue;
    // PL parado: a cota compensa a quantidade.
    if (Math.abs(quantityRatio * (1 + quotaChange) - 1) > policy.regroupSlack) continue;
    const factor = before.quotaCount / after.quotaCount;
    candidates.push({
      date: after.date,
      kind: 'grupamento',
      amount: null,
      perQuota: null,
      factor,
      quotaChange,
      text:
        factor > 1
          ? `A quantidade de cotas caiu ${factor.toLocaleString('pt-BR', { maximumFractionDigits: 4 })} vezes e a cota subiu na mesma proporção, com o PL parado. Parece grupamento.`
          : `A quantidade de cotas subiu ${(1 / factor).toLocaleString('pt-BR', { maximumFractionDigits: 4 })} vezes e a cota caiu na mesma proporção, com o PL parado. Parece desdobramento.`,
    });
  }
  return candidates;
}

/* ------------------------------------ lista colada ------------------------------------ */

export interface ListLine {
  date: string;
  perQuota: number;
}

export interface EventList {
  events: ListLine[];
  errors: { line: number; text: string; reason: string }[];
}

const isoDate = (text: string): string | null => {
  const t = text.trim();
  let m = t.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return null;
};

const realDate = (d: string) =>
  !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) &&
  new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) === d;

/**
 * Número em formato brasileiro ou internacional. Com vírgula, ela é o decimal e o ponto é
 * milhar ("1.234,56"); sem vírgula, o ponto é o decimal ("0.5076"). Valor por cota de
 * rendimento não passa de milhar, então não há ambiguidade.
 */
export function listNumber(text: string): number | null {
  const t = text.trim().replace(/^R\$\s*/i, '');
  if (!/^-?[\d.,]+$/.test(t)) return null;
  const normal = t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t;
  const value = Number(normal);
  return Number.isFinite(value) ? value : null;
}

/**
 * A lista colada pelo analista: uma linha por evento, com a data e o valor por cota separados
 * por ponto e vírgula, tabulação ou espaço (o que sai de uma planilha, de um informe da B3 ou
 * do relatório do administrador). Linha ruim não derruba a lista: volta com o motivo.
 */
export function readEventList(text: string): EventList {
  const events: ListLine[] = [];
  const errors: EventList['errors'] = [];
  const seen = new Set<string>();
  text.split(/\r?\n/).forEach((raw, index) => {
    const line = raw.trim();
    if (!line) return;
    const fail = (reason: string) => errors.push({ line: index + 1, text: line, reason });
    const parts = line.split(/[;\t]|\s+/).filter(Boolean);
    if (parts.length < 2) return void fail('esperado: data e valor por cota');
    const date = isoDate(parts[0]);
    const value = listNumber(parts[parts.length - 1]);
    if (!date || !realDate(date)) return void fail('data inválida');
    if (value === null || value <= 0) return void fail('valor por cota inválido');
    if (seen.has(date)) return void fail('data repetida na lista');
    seen.add(date);
    events.push({ date, perQuota: value });
  });
  events.sort((a, b) => a.date.localeCompare(b.date));
  return { events, errors };
}

/* ------------------------------------ o lançamento ------------------------------------ */

export interface EventDraft {
  date: string;
  kind: QuotaEventKind;
  amount: number | null;
  perQuota: number | null;
  factor: number | null;
}

export type DraftCheck =
  | { ok: true; event: EventDraft; quantity: number | null }
  | { ok: false; code: string; message: string };

/**
 * O evento a lançar faz sentido? Completa o total a partir do valor por cota (e o contrário)
 * com a quantidade de cotas da carteira do dia, recusa o dia que já tem evento do mesmo tipo e
 * a data futura.
 */
export function checkDraft(
  draft: EventDraft,
  series: QuotaPoint[],
  registered: { date: string; kind: string }[],
  today: string,
): DraftCheck {
  const refuse = (code: string, message: string): DraftCheck => ({ ok: false, code, message });
  const day = draft.date.split('-').reverse().join('/');
  if (draft.date > today) return refuse('DATA_FUTURA', `${day}: não se lança evento futuro.`);
  if (registered.some((e) => e.date === draft.date && e.kind === draft.kind)) {
    return refuse('EVENTO_JA_EXISTE', `${day}: já há um evento deste tipo na subclasse.`);
  }
  if (draft.kind === 'grupamento') {
    if (!draft.factor || draft.factor <= 0 || draft.factor === 1) {
      return refuse(
        'FATOR_INVALIDO',
        `${day}: informe quantas cotas viram uma (20 para 20:1; 0,25 para desdobrar 1:4).`,
      );
    }
    return {
      ok: true,
      event: { ...draft, amount: null, perQuota: null },
      quantity: quantityAtEvent(series, draft.date),
    };
  }
  const quantity = quantityAtEvent(series, draft.date);
  const perQuota = draft.perQuota !== null && draft.perQuota > 0 ? draft.perQuota : null;
  const amount = draft.amount !== null && draft.amount > 0 ? draft.amount : null;
  if (perQuota === null && amount === null) {
    return refuse('VALOR_OBRIGATORIO', `${day}: informe o valor total ou o valor por cota.`);
  }
  return {
    ok: true,
    quantity,
    event: {
      ...draft,
      factor: null,
      perQuota: perQuota ?? (amount !== null && quantity ? amount / quantity : null),
      amount:
        amount ??
        (perQuota !== null && quantity ? Math.round(perQuota * quantity * 100) / 100 : null),
    },
  };
}

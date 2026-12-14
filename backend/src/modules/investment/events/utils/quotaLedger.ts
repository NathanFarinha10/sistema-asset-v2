import { QUOTA_EVENT_KIND_LABELS, type EventDraft } from '@shared/domain/quotaEvents';

/**
 * O que o evento de cota lança no livro de transações (ADR 0003), em função pura: sem banco e sem
 * `req/res`. Só a classe com livro aberto recebe lançamento, e só do dia seguinte ao corte em
 * diante (até o corte, o saldo inicial já tem o pagamento). O evento sem lançamento continua
 * valendo na cota ajustada: o livro só ganha o que mexe no caixa ou nas cotas.
 *
 * - Rendimento e amortização: o valor pago sai do caixa da classe (PL cai, cotas não mudam).
 * - Grupamento: o número de cotas muda pelo fator (quantas cotas viram uma) e o PL não.
 *
 * A data do lançamento é a do evento (o dia em que a cota aparece reduzida); a data com e a data
 * de pagamento do administrador ainda são uma decisão pendente (pacote livro-e-cota-gerencial).
 */
export const QUOTA_LEDGER_METHOD_VERSION = '1.0.0';

export const QUOTA_EVENT_LEDGER_SOURCE = 'evento_de_cota';

const EPSILON = 1e-9;
const round2 = (value: number) => Math.round(value * 100) / 100;
const round10 = (value: number) => Math.round(value * 1e10) / 1e10;
const br = (iso: string) => iso.split('-').reverse().join('/');

export interface QuotaLedgerEntry {
  kind: 'evento';
  tradeDate: string;
  settlementDate: string | null;
  description: string;
  legs: { account: 'caixa' | 'cotas'; quantity?: number | null; amount: number; note: string }[];
}

export type QuotaLedgerPlan =
  { ok: true; entry: QuotaLedgerEntry | null } | { ok: false; code: string; message: string };

/** O evento entra no livro? Só com livro aberto e depois do corte. */
export function postsToLedger(cutoffDate: string | null, eventDate: string): boolean {
  return cutoffDate !== null && eventDate > cutoffDate;
}

/**
 * O lançamento de um evento. `quotasBefore` é o número de cotas do livro no dia do evento
 * (só o grupamento precisa dele). Devolve `entry: null` quando o evento não entra no livro.
 */
export function planQuotaLedgerEntry(
  event: EventDraft,
  cutoffDate: string | null,
  quotasBefore: number | null,
): QuotaLedgerPlan {
  if (!postsToLedger(cutoffDate, event.date)) return { ok: true, entry: null };
  const day = br(event.date);
  const label = QUOTA_EVENT_KIND_LABELS[event.kind];

  if (event.kind === 'grupamento') {
    const factor = event.factor;
    if (factor === null || !(factor > 0) || factor === 1) {
      return {
        ok: false,
        code: 'FATOR_INVALIDO',
        message: `${day}: o fator do grupamento tem de ser positivo e diferente de 1.`,
      };
    }
    if (quotasBefore === null || quotasBefore <= EPSILON) {
      return {
        ok: false,
        code: 'SEM_COTAS_NO_LIVRO',
        message: `${day}: o livro da classe não tem cotas nesse dia para agrupar.`,
      };
    }
    const delta = round10(quotasBefore / factor - quotasBefore);
    return {
      ok: true,
      entry: {
        kind: 'evento',
        tradeDate: event.date,
        settlementDate: null,
        description: `${label} (fator ${factor.toLocaleString('pt-BR', { maximumFractionDigits: 6 })})`,
        legs: [
          {
            account: 'cotas',
            quantity: delta,
            amount: 0,
            note: 'As cotas mudam pelo fator; o patrimônio não muda.',
          },
        ],
      },
    };
  }

  if (event.amount === null || !(event.amount > 0)) {
    return {
      ok: false,
      code: 'VALOR_TOTAL_OBRIGATORIO',
      message: `${day}: a classe tem livro aberto, e o lançamento no livro precisa do valor total pago (não há cotas no dia para multiplicar o valor por cota).`,
    };
  }
  const amount = round2(event.amount);
  return {
    ok: true,
    entry: {
      kind: 'evento',
      tradeDate: event.date,
      settlementDate: event.date,
      description: `${label} da classe${
        event.perQuota !== null
          ? ` (${event.perQuota.toLocaleString('pt-BR', { maximumFractionDigits: 8 })} por cota)`
          : ''
      }`,
      legs: [{ account: 'caixa', amount: -amount, note: 'Valor pago aos cotistas.' }],
    },
  };
}

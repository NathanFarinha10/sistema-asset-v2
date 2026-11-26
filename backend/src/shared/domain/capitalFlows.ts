/**
 * A captação registrada de um fundo (pedido do usuário de 26/11/2026). Funções puras.
 *
 * Captação é o dinheiro que entrou ou saiu do fundo de fato, e não o crescimento do PL nem a
 * variação de cotas das carteiras. O que pode ser lançado depende do condomínio:
 * - **fechado:** só nova oferta capta (aporte, canal `oferta`, com a identificação da oferta);
 *   não há resgate, a devolução do capital é amortização, que é evento da cota;
 * - **aberto:** aplicação e resgate de cotistas (canal `movimentacao`);
 * - **sem condomínio no Cadastro:** nada se lança até o fundo ser classificado.
 */

export const FLOW_KINDS = ['aporte', 'resgate'] as const;
export type FlowKind = (typeof FLOW_KINDS)[number];

export const FLOW_CHANNELS = ['oferta', 'movimentacao'] as const;
export type FlowChannel = (typeof FLOW_CHANNELS)[number];

export const FLOW_KIND_LABELS: Record<FlowKind, string> = { aporte: 'Aporte', resgate: 'Resgate' };

export const CONDOMINIUMS = ['aberto', 'fechado'] as const;
export type Condominium = (typeof CONDOMINIUMS)[number];

export const isCondominium = (value: string | null): value is Condominium =>
  value !== null && (CONDOMINIUMS as readonly string[]).includes(value);

export type FlowCheck =
  | { ok: true; channel: FlowChannel; offering: string | null }
  | { ok: false; code: string; message: string };

/**
 * Confere o lançamento contra o condomínio do fundo e devolve o canal (que não se escolhe: vem do
 * condomínio) e a oferta limpa. A oferta só existe no fundo fechado.
 */
export function checkFlow(input: {
  condominium: string | null;
  kind: FlowKind;
  offering: string | null;
}): FlowCheck {
  if (!isCondominium(input.condominium)) {
    return {
      ok: false,
      code: 'CONDOMINIO_NAO_INFORMADO',
      message:
        'O fundo não está classificado como aberto ou fechado. Classifique-o em Cadastro › Fundos para lançar captação.',
    };
  }
  if (input.condominium === 'fechado') {
    if (input.kind !== 'aporte') {
      return {
        ok: false,
        code: 'FECHADO_SO_CAPTA_EM_OFERTA',
        message:
          'Fundo fechado só capta em nova oferta: não há resgate (a devolução do capital é amortização).',
      };
    }
    const offering = input.offering?.trim() ?? '';
    if (!offering) {
      return {
        ok: false,
        code: 'OFERTA_OBRIGATORIA',
        message: 'Identifique a oferta (por exemplo, "5ª emissão").',
      };
    }
    return { ok: true, channel: 'oferta', offering };
  }
  return { ok: true, channel: 'movimentacao', offering: null };
}

export interface CapturedFlow {
  /** `AAAA-MM-DD`. */
  date: string;
  kind: string;
  amount: number;
}

export interface MonthlyCapture {
  month: string;
  inflows: number;
  /** Negativo, como no resto do dashboard. */
  outflows: number;
  net: number;
}

const nextMonth = (m: string): string => {
  const [year, month] = m.split('-').map(Number);
  return month === 12 ? `${year + 1}-01` : `${year}-${String(month + 1).padStart(2, '0')}`;
};

const cents = (value: number) => Math.round(value * 100) / 100;

/**
 * A captação por mês entre duas datas (os meses sem lançamento aparecem com zero). Aporte entra;
 * resgate sai (negativo). Lançamento fora da janela não conta.
 */
export function monthlyCapture(
  flows: readonly CapturedFlow[],
  from: string,
  to: string,
): MonthlyCapture[] {
  const months = new Map<string, MonthlyCapture>();
  for (let m = from.slice(0, 7); m <= to.slice(0, 7); m = nextMonth(m)) {
    months.set(m, { month: m, inflows: 0, outflows: 0, net: 0 });
  }
  for (const flow of flows) {
    if (flow.date < from || flow.date > to) continue;
    const month = months.get(flow.date.slice(0, 7));
    if (!month) continue;
    if (flow.kind === 'aporte') month.inflows += flow.amount;
    else if (flow.kind === 'resgate') month.outflows -= flow.amount;
    else continue;
    month.net = month.inflows + month.outflows;
  }
  return [...months.values()].map((m) => ({
    month: m.month,
    inflows: cents(m.inflows),
    outflows: cents(m.outflows),
    net: cents(m.net),
  }));
}

export interface CaptureTotals {
  inflows: number;
  outflows: number;
  net: number;
}

export const captureTotals = (months: readonly MonthlyCapture[]): CaptureTotals => ({
  inflows: cents(months.reduce((sum, m) => sum + m.inflows, 0)),
  outflows: cents(months.reduce((sum, m) => sum + m.outflows, 0)),
  net: cents(months.reduce((sum, m) => sum + m.net, 0)),
});

/**
 * Uma sugestão de condomínio pelo perfil do fundo, para quem ainda não classificou: FII, FIAGRO,
 * FIDC e FIP costumam ser fechados; multimercado, abertos. Sem sugestão para "outro". É só ponto de
 * partida: o Cadastro manda, e a pessoa confere.
 */
export function suggestCondominium(profile: string): Condominium | null {
  switch (profile) {
    case 'FII':
    case 'FIAGRO':
    case 'FIDC':
    case 'FIP':
      return 'fechado';
    case 'FIM':
      return 'aberto';
    default:
      return null;
  }
}

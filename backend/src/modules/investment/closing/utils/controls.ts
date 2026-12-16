/**
 * Os controles no Fechamento do dia: para cada fundo, o Enquadramento, a Liquidez e o Risco
 * rodaram sobre a carteira mais recente dele? A execução lê a carteira mais recente de cada
 * subclasse até a data dela; está em dia quando a carteira que leu não é mais antiga que a última
 * que o fundo tem até a data do fechamento. Puro.
 */

export const CONTROLS = ['enquadramento', 'liquidez', 'risco'] as const;
export type Control = (typeof CONTROLS)[number];

export const CONTROL_LABELS: Record<Control, string> = {
  enquadramento: 'Enquadramento',
  liquidez: 'Liquidez',
  risco: 'Risco',
};

export const CONTROL_STATUSES = ['em_dia', 'defasado', 'nunca'] as const;
export type ControlStatus = (typeof CONTROL_STATUSES)[number];

export const CONTROL_STATUS_LABELS: Record<ControlStatus, string> = {
  em_dia: 'Em dia',
  defasado: 'Defasado',
  nunca: 'Nunca avaliado',
};

export interface ControlRun {
  /** A carteira mais antiga que a execução leu (no fundo com várias bases, a pior). */
  baseDate: string;
  runAt: string;
  trigger: string;
}

export interface ControlState {
  control: Control;
  status: ControlStatus;
  baseDate: string | null;
  runAt: string | null;
  trigger: string | null;
}

export function controlState(
  control: Control,
  latestPortfolio: string | null,
  run: ControlRun | null,
): ControlState {
  if (!run) return { control, status: 'nunca', baseDate: null, runAt: null, trigger: null };
  const behind = latestPortfolio !== null && run.baseDate < latestPortfolio;
  return {
    control,
    status: behind ? 'defasado' : 'em_dia',
    baseDate: run.baseDate,
    runAt: run.runAt,
    trigger: run.trigger,
  };
}

export interface FundControls {
  fundId: string;
  fundName: string;
  latestPortfolio: string | null;
  states: ControlState[];
  openBreaches: number;
  blockingBreaches: number;
  underPressure: boolean | null;
}

/** Os fundos com algum controle fora do dia primeiro; depois por nome. */
export function sortFundControls(list: FundControls[]): FundControls[] {
  const late = (f: FundControls) => f.states.filter((s) => s.status !== 'em_dia').length;
  return [...list].sort(
    (a, b) => late(b) - late(a) || a.fundName.localeCompare(b.fundName, 'pt-BR'),
  );
}

export function controlsSummary(list: FundControls[]) {
  const count = (status: ControlStatus) =>
    list.reduce((s, f) => s + f.states.filter((x) => x.status === status).length, 0);
  return {
    funds: list.length,
    upToDate: list.filter((f) => f.states.every((s) => s.status === 'em_dia')).length,
    behind: count('defasado'),
    never: count('nunca'),
    openBreaches: list.reduce((s, f) => s + f.openBreaches, 0),
    underPressure: list.filter((f) => f.underPressure === true).length,
  };
}

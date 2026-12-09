/**
 * Fluxo de execução da garantia da CCI: cálculo puro (pacote gestao-de-ccis, seção 1.5).
 *
 * Reproduz o rito da Lei 9.514/97 (consolidação e leilão extrajudicial) na ordem em que as etapas
 * acontecem. O `targetDays` é a META do crédito, em dias corridos, e NÃO um prazo legal: serve para a
 * etapa que está demorando aparecer. Os prazos da lei (e a redação vigente depois da Lei
 * 14.711/2023) não estão codificados; só entram quando o jurídico os confirmar.
 *
 * O processo judicial e a negociação extrajudicial ficam fora do rito: cada um substitui a
 * sequência, então não entram na contagem ordinal nem herdam o prazo das etapas vizinhas.
 *
 * A etapa atual é o último marco; nada dispara a passagem de uma etapa a outra e nenhum prazo
 * vencido muda estado. Sem marco datado, os "dias na etapa" são desconhecidos (nulo), nunca
 * inventados.
 */

export interface ExecutionStage {
  key: string;
  label: string;
  /** Meta do crédito em dias corridos. Nulo no marco que fecha o ciclo. */
  targetDays: number | null;
}

/** As sete etapas sequenciais, na ordem em que ocorrem. */
export const ORDINARY_STAGES: readonly ExecutionStage[] = [
  { key: 'docs', label: 'Solicitação de docs', targetDays: 5 },
  { key: 'notificacao', label: 'Notificação', targetDays: 30 },
  { key: 'consolidacao', label: 'Consolidação', targetDays: 30 },
  { key: 'leiloeiro', label: 'Contratação de leiloeiro', targetDays: 10 },
  { key: 'leilao1', label: '1º leilão', targetDays: 30 },
  { key: 'leilao2', label: '2º leilão', targetDays: 15 },
  // Fecha o ciclo: é marco, não fase. Não liga a imóvel em estoque (confirmado no pacote).
  { key: 'estoque', label: 'Estoque', targetDays: null },
];

/** Caminhos que substituem o rito sequencial. */
export const OUT_OF_RITE_STAGES: readonly ExecutionStage[] = [
  { key: 'judicial', label: 'Processo judicial', targetDays: 365 },
  { key: 'negociacao', label: 'Negociação extrajudicial', targetDays: 60 },
];

export const CREDIT_EXECUTION_STAGES: readonly ExecutionStage[] = [
  ...ORDINARY_STAGES,
  ...OUT_OF_RITE_STAGES,
];

export const CREDIT_EXECUTION_STAGE_KEYS = CREDIT_EXECUTION_STAGES.map((stage) => stage.key) as [
  string,
  ...string[],
];

export const EXECUTION_CYCLES = {
  none: 'Sem execução',
  ordinary: 'Execução extrajudicial',
  judicial: 'Processo judicial',
  negotiation: 'Negociação extrajudicial',
} as const;

export type ExecutionCycle = keyof typeof EXECUTION_CYCLES;

/** Um marco do fluxo, como o banco guarda: a data é nula quando a carga não a trouxe. */
export interface ExecutionMarker {
  id?: string;
  stage: string;
  /** `AAAA-MM-DD`; nulo quando não se sabe. */
  date: string | null;
  note?: string | null;
  /** No estorno, o marco que ele anula. */
  reversesId?: string | null;
}

export const stageByKey = (key: string | null | undefined): ExecutionStage | null =>
  CREDIT_EXECUTION_STAGES.find((stage) => stage.key === key) ?? null;

export const stageLabel = (key: string | null): string => stageByKey(key)?.label ?? '—';

export const targetDaysOf = (key: string | null): number | null =>
  stageByKey(key)?.targetDays ?? null;

/**
 * O ciclo deriva da etapa: quem não tem etapa está fora de execução; quem tem um dos caminhos
 * próprios está nele; o resto está no rito ordinário. Texto que não é etapa conhecida não inventa
 * ciclo (vira `none`), e quem lê mostra o texto como está em vez de desenhar um fluxo que
 * ninguém escolheu.
 */
export function cycleOfStage(stage: string | null): ExecutionCycle {
  if (!stage) return 'none';
  if (stage === 'judicial') return 'judicial';
  if (stage === 'negociacao') return 'negotiation';
  return ORDINARY_STAGES.some((item) => item.key === stage) ? 'ordinary' : 'none';
}

/** As etapas oferecidas em cada ciclo. */
export function stagesOfCycle(cycle: ExecutionCycle): readonly ExecutionStage[] {
  if (cycle === 'ordinary') return ORDINARY_STAGES;
  if (cycle === 'none') return [];
  const key = cycle === 'negotiation' ? 'negociacao' : 'judicial';
  return OUT_OF_RITE_STAGES.filter((stage) => stage.key === key);
}

/** Dias corridos entre duas datas `AAAA-MM-DD`; nulo se alguma for inválida. */
export function daysBetween(from: string, to: string): number | null {
  const start = Date.parse(`${String(from).slice(0, 10)}T00:00:00Z`);
  const end = Date.parse(`${String(to).slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(start) || Number.isNaN(end)) return null;
  return Math.round((end - start) / 86_400_000);
}

/**
 * Os marcos que valem: tira o estorno e o marco que ele anulou (corrigir não apaga, estorna).
 * A ordem é a data; o marco sem data vem antes de qualquer marco datado.
 */
export function activeMarkers(markers: readonly ExecutionMarker[]): ExecutionMarker[] {
  const reversed = new Set(markers.map((m) => m.reversesId).filter((id): id is string => !!id));
  return markers
    .filter((m) => !m.reversesId && !(m.id && reversed.has(m.id)) && !!m.stage)
    .sort((a, b) => (a.date ?? '').localeCompare(b.date ?? ''));
}

/** A etapa em que a CCI está: a do último marco que vale; nulo se não tem nenhum. */
export function currentStage(markers: readonly ExecutionMarker[]): string | null {
  const active = activeMarkers(markers);
  return active.length > 0 ? active[active.length - 1].stage : null;
}

/**
 * Dias na etapa atual. Só conta quando o último marco é a etapa em que a CCI está e tem data: sem
 * ela a resposta é "não sei", e nunca um número medido a partir de outra etapa.
 */
export function daysInStage(markers: readonly ExecutionMarker[], today: string): number | null {
  const active = activeMarkers(markers);
  const last = active[active.length - 1];
  if (!last || !last.date) return null;
  return daysBetween(last.date, today);
}

export interface ExecutionStep {
  key: string;
  label: string;
  /** Posição no rito ordinário; nulo nos caminhos fora dele. */
  index: number | null;
  state: 'done' | 'current' | 'pending';
  /** Data de entrada na etapa, quando registrada. */
  since: string | null;
  /** Decorridos, se é a atual; duração, se já passou. */
  days: number | null;
  targetDays: number | null;
  /** Passou da meta. */
  overTarget: boolean;
}

/**
 * O fluxo da CCI, etapa a etapa. Uma etapa revisitada conta da ÚLTIMA entrada: voltar para a
 * notificação depois de consolidar reabre o relógio, e somar as duas passagens diria que ela
 * levou o dobro do que levou.
 */
export function executionFlow(markers: readonly ExecutionMarker[], today: string): ExecutionStep[] {
  const stage = currentStage(markers);
  const cycle = cycleOfStage(stage);
  if (cycle === 'none') return [];

  const dated = activeMarkers(markers).filter((m) => m.date);
  const byStage = new Map<string, { entered: string; duration: number | null }>();
  dated.forEach((marker, i) => {
    const next = dated[i + 1];
    byStage.set(marker.stage, {
      entered: marker.date as string,
      duration: next ? daysBetween(marker.date as string, next.date as string) : null,
    });
  });

  const inStage = daysInStage(markers, today);
  const stages = stagesOfCycle(cycle);
  const currentIndex = stages.findIndex((item) => item.key === stage);

  return stages.map((item, i) => {
    const record = byStage.get(item.key) ?? null;
    const current = item.key === stage;
    const days = item.key === 'estoque' ? null : current ? inStage : (record?.duration ?? null);
    return {
      key: item.key,
      label: item.label,
      index: cycle === 'ordinary' ? i : null,
      state: current ? 'current' : currentIndex >= 0 && i < currentIndex ? 'done' : 'pending',
      since: record?.entered ?? null,
      days,
      targetDays: item.targetDays,
      overTarget: item.targetDays !== null && days !== null && days > item.targetDays,
    };
  });
}

export interface ExecutionStatus {
  cycle: ExecutionCycle;
  cycleLabel: string;
  /** Etapa atual; nulo fora de execução. */
  stage: string | null;
  stageLabel: string;
  days: number | null;
  targetDays: number | null;
  /** Dias acima da meta; nulo enquanto está dentro dela. */
  overBy: number | null;
  /** Texto livre de situação que não corresponde a nenhuma etapa. */
  outsideFlow: string | null;
}

/** O resumo de uma linha: em que ciclo está, em que etapa e há quanto tempo. */
export function executionStatus(
  stage: string | null,
  markers: readonly ExecutionMarker[],
  today: string,
): ExecutionStatus {
  const cycle = cycleOfStage(stage);
  // Só conta se o último marco é a etapa informada: mudar a etapa sem registrar o marco mediria a
  // etapa nova a partir da entrada na anterior, um prazo que ninguém cumpriu nem estourou.
  const days =
    cycle === 'none' || currentStage(markers) !== stage ? null : daysInStage(markers, today);
  const target = stage === 'estoque' ? null : targetDaysOf(stage);
  return {
    cycle,
    cycleLabel: EXECUTION_CYCLES[cycle],
    stage: cycle === 'none' ? null : stage,
    stageLabel: cycle === 'none' ? EXECUTION_CYCLES.none : stageLabel(stage),
    days,
    targetDays: target,
    overBy: target !== null && days !== null && days > target ? days - target : null,
    outsideFlow: cycle === 'none' && stage ? stage : null,
  };
}

import {
  scenarioBodySchema,
  simulationBodySchema,
  type Scenario,
  type ScenarioBody,
  type SimulationBody,
} from '../schemas/simulator.schemas';

import { parseAmount } from './tradingView';

/**
 * O formulário do simulador: o que a pessoa digita (texto) e a montagem do corpo que a API
 * recebe. A validação é do Zod; aqui só se lê o texto e se aponta a linha com problema.
 */

export interface OperationDraft {
  key: string;
  side: 'compra' | 'venda';
  /** Instrumento do cadastro (compra) ou ativo da carteira (venda). */
  instrumentId: string;
  /** Compra de ativo que não está no cadastro. */
  free: boolean;
  description: string;
  segment: string;
  issuerCnpj: string;
  indexer: string;
  rate: string;
  maturity: string;
  liquidityDays: string;
  amount: string;
  quantity: string;
  price: string;
}

export interface FlowDraft {
  key: string;
  type: 'captacao' | 'resgate';
  amount: string;
  date: string;
}

let sequence = 0;
const nextKey = () => `linha-${++sequence}`;

export const emptyOperation = (): OperationDraft => ({
  key: nextKey(),
  side: 'compra',
  instrumentId: '',
  free: false,
  description: '',
  segment: '',
  issuerCnpj: '',
  indexer: '',
  rate: '',
  maturity: '',
  liquidityDays: '',
  amount: '',
  quantity: '',
  price: '',
});

export const emptyFlow = (): FlowDraft => ({
  key: nextKey(),
  type: 'resgate',
  amount: '',
  date: '',
});

/** Texto digitado → número. `invalid` quando há texto que não é número. */
export function readNumber(raw: string): { value: number | null; invalid: boolean } {
  const value = parseAmount(raw);
  return { value, invalid: value === null && raw.trim() !== '' };
}

const textOrNull = (raw: string) => raw.trim() || null;

export type BuildResult<T> = { ok: true; data: T } | { ok: false; error: string };

const NUMBER_LABELS = {
  amount: 'valor',
  quantity: 'quantidade',
  price: 'preço',
  rate: 'taxa',
  liquidityDays: 'prazo de liquidez',
} as const;

/** Escolhe a mensagem do primeiro problema, dizendo em qual linha ele está. */
function describeIssue(issue: { path: PropertyKey[]; message: string }): string {
  const [group, index] = issue.path;
  if (group === 'operacoes' && typeof index === 'number') {
    return `Operação ${index + 1}: ${issue.message}`;
  }
  if (group === 'fluxos' && typeof index === 'number') {
    return `Fluxo ${index + 1}: ${issue.message}`;
  }
  return issue.message;
}

function buildLines(operations: OperationDraft[], flows: FlowDraft[]) {
  const errors: string[] = [];

  const operacoes = operations.map((draft, index) => {
    const read = (field: keyof typeof NUMBER_LABELS, raw: string): number | null => {
      const { value, invalid } = readNumber(raw);
      if (invalid) errors.push(`Operação ${index + 1}: o ${NUMBER_LABELS[field]} não é um número`);
      return value;
    };
    const isFree = draft.side === 'compra' && draft.free;
    const instrumentId = isFree ? null : textOrNull(draft.instrumentId);
    return {
      lado: draft.side,
      instrumento_id: instrumentId,
      descricao: isFree ? textOrNull(draft.description) : null,
      segmento: isFree ? textOrNull(draft.segment) : null,
      emissor_cnpj: isFree ? textOrNull(draft.issuerCnpj.replace(/\D/g, '')) : null,
      indexador: isFree ? textOrNull(draft.indexer) : null,
      valor: read('amount', draft.amount),
      quantidade: read('quantity', draft.quantity),
      preco: read('price', draft.price),
      taxa: isFree ? read('rate', draft.rate) : null,
      vencimento: isFree ? textOrNull(draft.maturity) : null,
      prazo_liquidez_dias: isFree ? read('liquidityDays', draft.liquidityDays) : null,
    };
  });

  const fluxos = flows.map((draft, index) => {
    const { value, invalid } = readNumber(draft.amount);
    if (invalid) errors.push(`Fluxo ${index + 1}: o valor não é um número`);
    return { tipo: draft.type, valor: value ?? Number.NaN, data: draft.date || null };
  });

  return { operacoes, fluxos, errors };
}

/** O corpo do POST `/simulator/run` a partir do que está na tela. */
export function buildSimulationBody(input: {
  classId: string;
  asOf: string | null;
  operations: OperationDraft[];
  flows: FlowDraft[];
}): BuildResult<SimulationBody> {
  const { operacoes, fluxos, errors } = buildLines(input.operations, input.flows);
  if (errors.length > 0) return { ok: false, error: errors[0] };
  const parsed = simulationBodySchema.safeParse({
    classe_id: input.classId,
    data: input.asOf,
    operacoes,
    fluxos,
  });
  if (!parsed.success) return { ok: false, error: describeIssue(parsed.error.issues[0]) };
  return { ok: true, data: parsed.data };
}

/** O corpo do POST/PUT de cenário: as mesmas linhas, mais o nome e a nota. */
export function buildScenarioBody(input: {
  classId: string;
  name: string;
  note: string;
  operations: OperationDraft[];
  flows: FlowDraft[];
}): BuildResult<ScenarioBody> {
  const { operacoes, fluxos, errors } = buildLines(input.operations, input.flows);
  if (errors.length > 0) return { ok: false, error: errors[0] };
  const parsed = scenarioBodySchema.safeParse({
    classe_id: input.classId,
    nome: input.name,
    nota: textOrNull(input.note),
    operacoes,
    fluxos,
  });
  if (!parsed.success) return { ok: false, error: describeIssue(parsed.error.issues[0]) };
  return { ok: true, data: parsed.data };
}

const numberText = (value: number | null): string =>
  value === null ? '' : String(value).replace('.', ',');

/** As linhas de um cenário salvo, de volta como o formulário as mostra. */
export function draftsFromScenario(scenario: Scenario): {
  operations: OperationDraft[];
  flows: FlowDraft[];
} {
  return {
    operations: scenario.operacoes.map((item) => ({
      key: nextKey(),
      side: item.lado,
      instrumentId: item.instrumento_id ?? '',
      free: item.lado === 'compra' && item.instrumento_id === null,
      description: item.descricao ?? '',
      segment: item.segmento ?? '',
      issuerCnpj: item.emissor_cnpj ?? '',
      indexer: item.indexador ?? '',
      rate: numberText(item.taxa),
      maturity: item.vencimento ?? '',
      liquidityDays: numberText(item.prazo_liquidez_dias),
      amount: numberText(item.valor),
      quantity: numberText(item.quantidade),
      price: numberText(item.preco),
    })),
    flows: scenario.fluxos.map((item) => ({
      key: nextKey(),
      type: item.tipo,
      amount: numberText(item.valor),
      date: item.data ?? '',
    })),
  };
}

/* ------------------------------------ rótulos ------------------------------------ */

const VERDICT_LABELS = {
  enquadrada: 'Enquadrada',
  com_alertas: 'Com alertas',
  desenquadrada: 'Desenquadrada',
} as const;
export const verdictLabel = (situation: keyof typeof VERDICT_LABELS): string =>
  VERDICT_LABELS[situation];

const COVERAGE_LABELS: Record<string, string> = {
  coberta: 'Coberta',
  insuficiente: 'Insuficiente',
  nao_avaliada: 'Não avaliada',
};

/** O rótulo da situação da cobertura; valor novo do motor aparece legível, sem quebrar. */
export function coverageLabel(situation: string): string {
  const known = COVERAGE_LABELS[situation];
  if (known) return known;
  const text = situation.replace(/_/g, ' ').trim();
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : 'Não informada';
}

export type CoverageTone = 'ok' | 'bad' | 'neutral';
export const coverageTone = (situation: string): CoverageTone =>
  situation === 'coberta' ? 'ok' : situation === 'insuficiente' ? 'bad' : 'neutral';

/** O prazo da curva de liquidez: 0 é "à vista". */
export const horizonLabel = (days: number): string =>
  days === 0 ? 'À vista' : `${days} ${days === 1 ? 'dia' : 'dias'}`;

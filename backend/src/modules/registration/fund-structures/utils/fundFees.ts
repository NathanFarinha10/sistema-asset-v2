/**
 * O cronograma de taxas do fundo (27/11/2026): cada taxa tem um tipo (do catálogo, que a pessoa
 * amplia), a taxa em % ao ano, sobre o quê incide (cota patrimonial ou a mercado), o mínimo mensal e as
 * condições dos primeiros meses, em degraus (30/11/2026): "até o mês 6 vale uma, até o mês 12 outra,
 * depois a regra normal". Funções puras, sem banco.
 */

/** Sobre o quê a taxa incide: o valor da cota patrimonial (o PL) ou o valor de mercado da cota. */
export const FEE_BASES = ['patrimonial', 'mercado'] as const;
export type FeeBase = (typeof FEE_BASES)[number];

/** Os tipos que o sistema traz; a pessoa acrescenta outros no catálogo. */
export const BUILT_IN_FEE_TYPES = [
  { code: 'administracao', name: 'Taxa de administração' },
  { code: 'gestao', name: 'Taxa de gestão' },
  { code: 'custodia', name: 'Taxa de custódia' },
  { code: 'performance', name: 'Taxa de performance' },
  { code: 'distribuicao', name: 'Taxa de distribuição' },
  { code: 'escrituracao', name: 'Taxa de escrituração' },
  { code: 'controladoria', name: 'Taxa de controladoria' },
  { code: 'ingresso', name: 'Taxa de ingresso' },
  { code: 'saida', name: 'Taxa de saída' },
] as const;

/**
 * A taxa normal do fundo (gestão, administração, custódia) também mora na ficha, de onde o motor
 * de receita a lê. O cronograma é onde a pessoa cadastra; a ficha espelha. Devolve o campo da
 * ficha que acompanha o tipo, ou `null` para os tipos sem espelho.
 */
export const FICHA_FEE_FIELDS = {
  gestao: 'managementFee',
  administracao: 'administrationFee',
  custodia: 'custodyFee',
} as const;
export type FichaFeeField = (typeof FICHA_FEE_FIELDS)[keyof typeof FICHA_FEE_FIELDS];

export function fichaFeeField(typeCode: string, classId: string | null): FichaFeeField | null {
  if (classId !== null) return null;
  return (FICHA_FEE_FIELDS as Record<string, FichaFeeField>)[typeCode] ?? null;
}

export const FEE_TYPE_NAME_MAX = 60;
/** Até que mês, no máximo, vai o último degrau da condição inicial. */
export const STEP_MONTH_MAX = 120;
/** Quantos degraus, no máximo, uma taxa tem. */
export const STEPS_MAX = 10;

type Refusal = { ok: false; code: string; message: string };
const refuse = (code: string, message: string): Refusal => ({ ok: false, code, message });

/** O identificador estável que nasce do nome: minúsculo, sem acento, com `_`. */
export function slugOf(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

/** O nome do tipo novo faz sentido? */
export function checkTypeName(name: string): { ok: true; name: string; code: string } | Refusal {
  const clean = name.trim().replace(/\s+/g, ' ');
  if (clean.length < 2) return refuse('NOME_OBRIGATORIO', 'Dê um nome ao tipo de taxa.');
  if (clean.length > FEE_TYPE_NAME_MAX) {
    return refuse('NOME_LONGO', `O nome tem no máximo ${FEE_TYPE_NAME_MAX} caracteres.`);
  }
  const code = slugOf(clean);
  if (!code) return refuse('NOME_INVALIDO', 'O nome precisa ter letras ou números.');
  return { ok: true, name: clean, code };
}

/**
 * Um degrau da condição inicial: até o mês `upToMonth` (1 = primeiro mês, contado do começo da
 * taxa) vale esta taxa e/ou este mínimo mensal.
 */
export interface FeeStep {
  upToMonth: number;
  /** % ao ano. */
  rate: number | null;
  minMonthly: number | null;
}

export interface FeeDraft {
  /** % ao ano. */
  rate: number | null;
  base: string;
  minMonthly: number | null;
  /** Os degraus dos primeiros meses, em qualquer ordem; depois do último vale a taxa normal. */
  steps: readonly FeeStep[];
  /** AAAA-MM-DD. */
  validFrom: string;
}

/** Os degraus do mais cedo ao mais tarde. */
export const sortedSteps = <T extends { upToMonth: number }>(steps: readonly T[]): T[] =>
  [...steps].sort((a, b) => a.upToMonth - b.upToMonth);

/**
 * A taxa faz sentido? Pede a taxa ou o mínimo mensal (ou os dois); a base é uma das duas; a taxa
 * vai de 0 a 100. Cada degrau da condição inicial pede o mês final (inteiro, de 1 a 120, sem
 * repetir mês) e ao menos a taxa ou o mínimo daquele período; são até 10 degraus. A taxa ou o
 * mínimo normal existe para tomar o lugar depois do último degrau.
 */
export function checkFee(draft: FeeDraft): { ok: true } | Refusal {
  if (!(FEE_BASES as readonly string[]).includes(draft.base)) {
    return refuse('BASE_INVALIDA', 'Diga se a taxa incide sobre a cota patrimonial ou a mercado.');
  }
  if (draft.rate === null && draft.minMonthly === null) {
    return refuse('TAXA_SEM_VALOR', 'Informe a taxa ao ano, o mínimo mensal, ou os dois.');
  }
  const rates: [number | null, string][] = [[draft.rate, 'A taxa']];
  const mins: [number | null, string][] = [[draft.minMonthly, 'O mínimo mensal']];
  for (const step of draft.steps) {
    rates.push([step.rate, `A taxa até o mês ${step.upToMonth}`]);
    mins.push([step.minMonthly, `O mínimo mensal até o mês ${step.upToMonth}`]);
  }
  for (const [value, name] of rates) {
    if (value !== null && (value < 0 || value > 100)) {
      return refuse('TAXA_FORA_DO_INTERVALO', `${name} fica entre 0 e 100% ao ano.`);
    }
  }
  for (const [value, name] of mins) {
    if (value !== null && value < 0) {
      return refuse('MINIMO_NEGATIVO', `${name} não pode ser negativo.`);
    }
  }
  if (draft.steps.length > STEPS_MAX) {
    return refuse('DEGRAUS_DEMAIS', `A condição inicial tem no máximo ${STEPS_MAX} degraus.`);
  }
  const seen = new Set<number>();
  for (const step of draft.steps) {
    if (
      !Number.isInteger(step.upToMonth) ||
      step.upToMonth < 1 ||
      step.upToMonth > STEP_MONTH_MAX
    ) {
      return refuse(
        'DEGRAU_PRAZO_INVALIDO',
        `O mês final de cada degrau vai de 1 a ${STEP_MONTH_MAX}.`,
      );
    }
    if (seen.has(step.upToMonth)) {
      return refuse('DEGRAU_REPETIDO', `Há dois degraus até o mês ${step.upToMonth}.`);
    }
    seen.add(step.upToMonth);
    if (step.rate === null && step.minMonthly === null) {
      return refuse(
        'DEGRAU_SEM_VALOR',
        `O degrau até o mês ${step.upToMonth} pede a taxa, o mínimo mensal, ou os dois.`,
      );
    }
  }
  return { ok: true };
}

/** O escopo da taxa: a subclasse, ou o fundo todo quando não há subclasse. */
export const scopeKey = (classId: string | null) => classId ?? 'fundo';

/**
 * Uma taxa vigente por tipo e escopo: para mudar, encerra-se a atual e registra-se outra. Devolve a
 * recusa quando já há uma aberta do mesmo tipo no mesmo escopo.
 */
export function checkNoOpenTwin(
  typeId: string,
  classId: string | null,
  open: readonly { typeId: string; classId: string | null }[],
): { ok: true } | Refusal {
  const twin = open.some((f) => f.typeId === typeId && scopeKey(f.classId) === scopeKey(classId));
  return twin
    ? refuse(
        'TAXA_JA_VIGENTE',
        'Já há uma taxa deste tipo vigente aqui: encerre a atual antes de registrar a nova.',
      )
    : { ok: true };
}

/** Como a taxa se descreve numa frase (para o histórico e a tela). */
export function describeSchedule(fee: {
  rate: number | null;
  minMonthly: number | null;
  steps: readonly FeeStep[];
}): string {
  const part = (rate: number | null, min: number | null) =>
    [
      rate === null ? null : `${rate.toLocaleString('pt-BR', { maximumFractionDigits: 4 })}% a.a.`,
      min === null
        ? null
        : `mínimo R$ ${min.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}/mês`,
    ]
      .filter(Boolean)
      .join(', ');
  const normal = part(fee.rate, fee.minMonthly);
  const steps = sortedSteps(fee.steps);
  if (steps.length === 0) return normal;
  const early = steps.map((s) => `${part(s.rate, s.minMonthly)} até o mês ${s.upToMonth}`);
  return `${early.join('; ')}; depois ${normal || 'sem cobrança'}`;
}

import { formatCnpj, formatCurrency, formatDate, formatNumber } from '@/shared/utils/format';

import type {
  InstrumentProfile,
  ProfileField,
  ProfileSuggestion,
  ProfileValue,
} from '../schemas/profile.schemas';

/**
 * A ficha por tipo na tela (funções puras): como cada valor aparece, quanto do grupo está
 * preenchido, o que o XML já sugere e o que mudou no formulário. A tela não valida a regra do
 * campo: a API confere.
 */

export function formatProfileValue(field: ProfileField, value: ProfileValue | undefined): string {
  if (value === undefined || value === '') return '—';
  switch (field.tipo) {
    case 'boolean':
      return value === true ? 'Sim' : 'Não';
    case 'date':
      return typeof value === 'string' ? formatDate(value) : String(value);
    case 'cnpj':
      return typeof value === 'string' ? (formatCnpj(value) ?? value) : String(value);
    case 'money':
      return typeof value === 'number' ? formatCurrency(value) : String(value);
    case 'percent':
      return typeof value === 'number' ? `${formatNumber(value, 2)}%` : String(value);
    case 'integer':
    case 'decimal':
      return typeof value === 'number'
        ? formatNumber(value, field.tipo === 'integer' ? 0 : 2)
        : String(value);
    case 'enum':
      return field.opcoes?.find((option) => option.id === value)?.nome ?? String(value);
    default:
      return String(value);
  }
}

/* ------------------------------ o que já vem do XML ou da servicer ----------------------------- */

const SOURCE_LABELS: Record<string, string> = {
  xml_anbima: 'XML do administrador',
  servicer: 'servicer',
  sistema_anterior: 'sistema anterior',
};

const SOURCE_SHORT_LABELS: Record<string, string> = {
  xml_anbima: 'XML',
  servicer: 'Servicer',
  sistema_anterior: 'Sistema anterior',
};

/** "XML do administrador de 29/05/2026". */
export function suggestionSource(suggestion: ProfileSuggestion): string {
  const label = SOURCE_LABELS[suggestion.fonte] ?? suggestion.fonte;
  return `${label} de ${formatDate(suggestion.data_ref)}`;
}

/** "XML 29/05/2026": a marca curta que acompanha o valor ainda não salvo. */
export function suggestionTag(suggestion: ProfileSuggestion): string {
  const label = SOURCE_SHORT_LABELS[suggestion.fonte] ?? suggestion.fonte;
  return `${label} ${formatDate(suggestion.data_ref)}`;
}

/** O que a ficha tem de cada campo: o salvo e, na falta dele, o que a fonte sugere. */
export function effectiveValues(profile: InstrumentProfile): Record<string, ProfileValue> {
  const suggested = Object.fromEntries(
    Object.entries(profile.sugestoes).map(([key, suggestion]) => [key, suggestion.valor])
  );
  return { ...suggested, ...profile.valores };
}

/** O campo se aplica, dados os outros valores? (`% do indexador` não existe num prefixado.) */
export function appliesTo(field: ProfileField, values: Record<string, ProfileValue>): boolean {
  return field.aplica_quando.every((rule) => {
    const current = values[rule.campo];
    const value = current === undefined ? undefined : String(current);
    if (rule.em) return value !== undefined && rule.em.includes(value);
    if (rule.fora_de) return value === undefined || !rule.fora_de.includes(value);
    return true;
  });
}

type Group = InstrumentProfile['grupos'][number];

/** Os campos do grupo que se aplicam a este papel, na ficha como ela está (salvo mais sugestão). */
export function applicableFields(group: Group, profile: InstrumentProfile): ProfileField[] {
  const values = effectiveValues(profile);
  return group.campos.filter((field) => appliesTo(field, values));
}

/** A sugestão que ainda não virou ficha: o campo está vazio e a fonte traz valor. */
export function pendingSuggestion(
  profile: InstrumentProfile,
  key: string
): ProfileSuggestion | undefined {
  return profile.valores[key] === undefined ? profile.sugestoes[key] : undefined;
}

/** Quantos campos aplicáveis a ficha ainda não tem, mas a fonte já sugere. */
export function pendingCount(profile: InstrumentProfile): number {
  return profile.grupos
    .flatMap((group) => applicableFields(group, profile))
    .filter((field) => pendingSuggestion(profile, field.chave) !== undefined).length;
}

/** Quantos campos do grupo estão preenchidos (de verdade, não só sugeridos). */
export function filledCount(
  group: Group,
  profile: InstrumentProfile
): { filled: number; total: number } {
  const fields = applicableFields(group, profile);
  return {
    filled: fields.filter((field) => profile.valores[field.chave] !== undefined).length,
    total: fields.length,
  };
}

export interface SummaryGroup {
  id: string;
  nome: string;
  campos: ProfileField[];
}

/**
 * O que o Resumo da ficha mostra do tipo: só os campos essenciais que se aplicam, por grupo, na
 * ordem do catálogo. O grupo sem campo essencial não aparece. `filled` conta o salvo; `suggested`,
 * o que só a fonte traz; `total`, todos os essenciais aplicáveis.
 */
export function summaryOf(profile: InstrumentProfile): {
  groups: SummaryGroup[];
  filled: number;
  suggested: number;
  total: number;
} {
  const groups = profile.grupos
    .map((group) => ({
      id: group.id,
      nome: group.nome,
      campos: applicableFields(group, profile).filter((field) => field.essencial),
    }))
    .filter((group) => group.campos.length > 0);
  const fields = groups.flatMap((group) => group.campos);
  return {
    groups,
    filled: fields.filter((field) => profile.valores[field.chave] !== undefined).length,
    suggested: fields.filter((field) => pendingSuggestion(profile, field.chave) !== undefined)
      .length,
    total: fields.length,
  };
}

/* ------------------------------------------ formulário ----------------------------------------- */

/** O formulário guarda tudo em texto (ou sim/não); `''` = em branco. */
export type ProfileFormValue = string | boolean | null;

const NUMERIC = new Set(['integer', 'decimal', 'money', 'percent']);

/** O valor no formulário: número com vírgula decimal, como a pessoa digita. */
function toFormValue(field: ProfileField, value: ProfileValue | undefined): ProfileFormValue {
  if (field.tipo === 'boolean') return typeof value === 'boolean' ? value : null;
  if (value === undefined) return '';
  return NUMERIC.has(field.tipo) ? String(value).replace('.', ',') : String(value);
}

/**
 * Os valores iniciais do formulário: a ficha que vale e, no campo vazio, o que a fonte sugere
 * (a pessoa confere e edita; o XML pode vir errado).
 */
export function toFormValues(profile: InstrumentProfile): Record<string, ProfileFormValue> {
  const values = effectiveValues(profile);
  const form: Record<string, ProfileFormValue> = {};
  for (const field of profile.grupos.flatMap((group) => group.campos)) {
    form[field.chave] = toFormValue(field, values[field.chave]);
  }
  return form;
}

/** Converte o texto digitado ("1.500,25") para o valor que a API recebe. */
export function parseFormValue(
  field: ProfileField,
  raw: ProfileFormValue
): ProfileValue | null | string {
  if (raw === null || raw === '') return null;
  if (typeof raw === 'boolean') return raw;
  if (NUMERIC.has(field.tipo)) {
    // pt-BR: com vírgula, o ponto é milhar; sem vírgula, "1.500.000" também é milhar.
    const text = raw.trim();
    const normalized = text.includes(',')
      ? text.replace(/\./g, '').replace(',', '.')
      : /^\d{1,3}(\.\d{3})+$/.test(text)
        ? text.replace(/\./g, '')
        : text;
    const n = Number(normalized.trim());
    return Number.isFinite(n) ? n : raw;
  }
  return raw.trim();
}

/** Os valores que o formulário tem agora, já convertidos, sem os campos em branco. */
export function formValues(
  profile: InstrumentProfile,
  form: Record<string, ProfileFormValue>
): Record<string, ProfileValue> {
  const values: Record<string, ProfileValue> = {};
  for (const field of profile.grupos.flatMap((group) => group.campos)) {
    const parsed = parseFormValue(field, form[field.chave] ?? null);
    if (parsed !== null) values[field.chave] = parsed;
  }
  return values;
}

/**
 * Só o que mudou vai para a API (merge parcial): o campo apagado vai como `null`; o número
 * digitado vai como número. O campo que deixou de se aplicar (o `% do indexador` depois de
 * trocar para prefixado) vai como `null`, para não ficar valor que não vale. Valor que não
 * converte vai como veio, e a API explica o erro.
 */
export function profilePatch(
  profile: InstrumentProfile,
  form: Record<string, ProfileFormValue>
): Record<string, ProfileValue | null | string> {
  const values = formValues(profile, form);
  const patch: Record<string, ProfileValue | null | string> = {};
  for (const field of profile.grupos.flatMap((group) => group.campos)) {
    const next = appliesTo(field, values) ? parseFormValue(field, form[field.chave] ?? null) : null;
    const current = profile.valores[field.chave] ?? null;
    if (next !== current) patch[field.chave] = next;
  }
  return patch;
}

/**
 * O que a fonte diz de um campo, ao lado do que está no formulário: "Veio do XML…" quando o valor
 * é o sugerido e ainda não foi salvo; "XML … traz X" quando a pessoa pôs outro (ou a ficha já tem
 * outro). Nada quando o salvo é igual ao sugerido.
 */
export function suggestionNote(
  profile: InstrumentProfile,
  field: ProfileField,
  raw: ProfileFormValue
): string | null {
  const suggestion = profile.sugestoes[field.chave];
  if (!suggestion || profile.valores[field.chave] === suggestion.valor) return null;
  if (parseFormValue(field, raw) === suggestion.valor) {
    return `Veio do ${suggestionSource(suggestion)}.`;
  }
  return `${suggestionSource(suggestion)} traz ${formatProfileValue(field, suggestion.valor)}.`;
}

/* ----------------------------------------- remuneração ----------------------------------------- */

const percentText = (n: number): string => formatNumber(n, Number.isInteger(n) ? 0 : 2);

/**
 * Como a remuneração se lê, com os campos do jeito que estão: "IPCA + 7,25% a.a.", "110% do CDI",
 * "Prefixado 13,50% a.a.". Serve de conferência na tela: o mesmo número de `taxa` vale spread com
 * indexador e taxa cheia no prefixado, e a frase mostra qual dos dois foi entendido.
 */
export function remunerationText(
  values: Record<string, ProfileValue>,
  indexerLabel: (id: string) => string
): string | null {
  const indexer = values.indexador;
  const rate = typeof values.taxa === 'number' ? values.taxa : null;
  const pct = typeof values.percentual_indice === 'number' ? values.percentual_indice : null;
  if (typeof indexer !== 'string') return null;
  const spread = (n: number) => `${n < 0 ? '−' : '+'} ${formatNumber(Math.abs(n), 2)}% a.a.`;
  if (indexer === 'pre') return rate === null ? null : `Prefixado ${formatNumber(rate, 2)}% a.a.`;
  const name = indexerLabel(indexer);
  const base = pct !== null && pct !== 100 ? `${percentText(pct)}% do ${name}` : name;
  return rate === null ? base : `${base} ${spread(rate)}`;
}

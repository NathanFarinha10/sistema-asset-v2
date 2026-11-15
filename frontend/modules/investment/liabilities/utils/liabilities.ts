import { EMPTY_VALUE, formatNumber } from '@/shared/utils/format';

import {
  annulFormSchema,
  movementBodySchema,
  type ClassSummary,
  type MovementBody,
} from '../schemas/liabilities.schemas';

export const ROUTE = '/operacao/backoffice/passivo';

export type Tab = 'classes' | 'fila';
export const TABS: Tab[] = ['classes', 'fila'];

export const TAB_LABELS: Record<Tab, string> = {
  classes: 'Classes e cotistas',
  fila: 'Fila de resgates',
};

/** Lê a aba da URL; valor desconhecido cai em "classes". */
export function parseTab(raw: string | null): Tab {
  return TABS.find((tab) => tab === raw) ?? 'classes';
}

/** A página do cadastro onde o papel de cotista se atribui. */
export const PEOPLE_ROUTE = '/cadastro/pessoas';

/** A pessoa abre na lista de Pessoas pelo parâmetro `?pessoa=`. */
export function personHref(personId: string): string {
  return `${PEOPLE_ROUTE}?pessoa=${encodeURIComponent(personId)}`;
}

/** Percentual que a API já manda em % (0,0106 = 0,01%), com 2 casas. */
export function formatPct(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return EMPTY_VALUE;
  return `${formatNumber(value, 2)}%`;
}

/** Cotas com até 6 casas, sem zeros à direita. */
export function formatShares(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return EMPTY_VALUE;
  return value.toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: 6 });
}

/** O valor da cota, com 6 casas. */
export function formatQuota(value: number | null | undefined): string {
  return formatNumber(value, 6);
}

/** Herfindahl-Hirschman, com 3 casas. */
export function formatHhi(value: number | null | undefined): string {
  return formatNumber(value, 3);
}

export type ChipTone = 'alert' | 'soft' | 'muted';

export interface Chip {
  tone: ChipTone;
  label: string;
}

/** Sem carteira não há cobertura; cadastro parcial é terracota: o maior cotista é só o maior conhecido. */
export function coverageChip(
  row: Pick<ClassSummary, 'carteira' | 'cadastro_completo'>
): Chip | null {
  if (!row.carteira) return { tone: 'muted', label: 'sem carteira' };
  if (!row.cadastro_completo) return { tone: 'soft', label: 'cadastro parcial' };
  return null;
}

/** Classe sem papel de cotista e sem movimentação: nada a mostrar além da dica. */
export function isEmptyClass(row: ClassSummary): boolean {
  return row.cotistas_com_papel === 0 && row.movimentacoes === 0;
}

/** As classes com cotista primeiro; depois por fundo e por classe. */
export function sortClasses(rows: ClassSummary[]): ClassSummary[] {
  const rank = (row: ClassSummary) => (row.cotistas_com_papel > 0 ? 0 : 1);
  return [...rows].sort(
    (a, b) =>
      rank(a) - rank(b) ||
      a.fundo.localeCompare(b.fundo, 'pt-BR') ||
      a.classe.localeCompare(b.classe, 'pt-BR')
  );
}

/** Frase da cobertura parcial: só aparece quando há carteira e o cadastro não está completo. */
export function partialCoverageText(
  row: Pick<ClassSummary, 'carteira' | 'cadastro_completo'>
): string | null {
  if (!row.carteira || row.cadastro_completo) return null;
  return 'Cobertura parcial: o maior cotista é só o maior conhecido, porque nem todas as cotas do fundo estão lançadas.';
}

/** Números e datas */

/** Número digitado em pt-BR ("1.234,56") ou com ponto ("20.5"); vazio ou inválido vira nulo. */
export function parseDecimal(raw: string): number | null {
  const text = raw.trim();
  if (text === '') return null;
  const normalized = text.includes(',') ? text.replace(/\./g, '').replace(',', '.') : text;
  const value = Number(normalized);
  return Number.isFinite(value) ? value : null;
}

/** Vazio é "não informado" (nulo); texto que não é número vira NaN, que o Zod recusa. */
function numberOrNaN(raw: string): number | null {
  if (raw.trim() === '') return null;
  return parseDecimal(raw) ?? Number.NaN;
}

/** Só uma sugestão para a tela: valor ÷ cotas. Não vai para a API. */
export function suggestedQuota(sharesText: string, valueText: string): number | null {
  const shares = parseDecimal(sharesText);
  const value = parseDecimal(valueText);
  if (shares === null || value === null || shares <= 0 || value <= 0) return null;
  return value / shares;
}

type Failure = { ok: false; message: string };

function firstMessage(error: { issues: { message: string }[] }): Failure {
  return { ok: false, message: error.issues[0]?.message ?? 'Confira os campos.' };
}

/** Formulário de movimentação */

export interface MovementForm {
  classId: string;
  roleId: string;
  kind: string;
  quotation: string;
  settlement: string;
  shares: string;
  value: string;
  quota: string;
  note: string;
}

export function initialMovementForm(classId: string, today: string): MovementForm {
  return {
    classId,
    roleId: '',
    kind: 'aplicacao',
    quotation: today,
    settlement: '',
    shares: '',
    value: '',
    quota: '',
    note: '',
  };
}

/** Valida o formulário e monta o corpo de `POST /movements`. Opcional vazio não vai. */
export function buildMovementBody(
  form: MovementForm,
  today: string
): { ok: true; body: MovementBody } | Failure {
  if (form.quotation > today) {
    return { ok: false, message: 'A data de cotização não pode ser futura.' };
  }
  const settlement = form.settlement.trim();
  const note = form.note.trim();
  const quota = numberOrNaN(form.quota);
  const parsed = movementBodySchema.safeParse({
    papel_id: form.roleId,
    tipo: form.kind,
    data_de_cotizacao: form.quotation,
    ...(settlement ? { data_de_liquidacao: settlement } : {}),
    cotas: numberOrNaN(form.shares),
    valor: numberOrNaN(form.value),
    ...(quota !== null ? { cota: quota } : {}),
    ...(note ? { observacao: note } : {}),
  });
  return parsed.success ? { ok: true, body: parsed.data } : firstMessage(parsed.error);
}

export function buildAnnulReason(raw: string): { ok: true; reason: string } | Failure {
  const parsed = annulFormSchema.safeParse({ motivo: raw });
  return parsed.success ? { ok: true, reason: parsed.data.motivo } : firstMessage(parsed.error);
}

/** Data e hora de um instante ISO, no fuso de São Paulo. */
export function formatInstant(iso: string | null | undefined): string {
  if (!iso) return EMPTY_VALUE;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return EMPTY_VALUE;
  return date.toLocaleString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * A correção de boleta (15/12/2026): a boleta registrada se edita, e cada edição guarda como ela
 * era e como ficou. Puro: compara dois retratos e diz o que mudou.
 */

/** Os campos que a edição pode mexer, como o contrato os nomeia. */
export interface BoletaSnapshot {
  tipo: 'compra' | 'venda';
  data_operacao: string;
  data_liquidacao: string | null;
  classe_id: string;
  instrumento_id: string;
  quantidade: number;
  preco: number;
  custos: number;
  contraparte: string | null;
  descricao: string;
  documento: { tipo: string; numero: string | null; observacao: string | null } | null;
}

export type BoletaField = keyof BoletaSnapshot;

/** Os campos que não mudam depois que uma operação da esteira usa a boleta (a conferência já os leu). */
export const LINKED_LOCKED_FIELDS: readonly BoletaField[] = ['tipo', 'classe_id', 'instrumento_id'];

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/** O que mudou, com o valor de antes e o de depois (só os campos diferentes). */
export function boletaChanges(
  before: BoletaSnapshot,
  after: BoletaSnapshot,
): { fields: BoletaField[]; before: Partial<BoletaSnapshot>; after: Partial<BoletaSnapshot> } {
  const fields = (Object.keys(before) as BoletaField[]).filter(
    (field) => !same(before[field], after[field]),
  );
  const pick = (snapshot: BoletaSnapshot): Partial<BoletaSnapshot> =>
    Object.fromEntries(fields.map((field) => [field, snapshot[field]]));
  return { fields, before: pick(before), after: pick(after) };
}

/** Os campos de uma boleta ligada a uma operação que a edição quer mudar e não pode. */
export function lockedChanges(fields: readonly BoletaField[]): BoletaField[] {
  return fields.filter((field) => LINKED_LOCKED_FIELDS.includes(field));
}

export const BOLETA_FIELD_LABELS: Record<BoletaField, string> = {
  tipo: 'Tipo',
  data_operacao: 'Data da operação',
  data_liquidacao: 'Data de liquidação',
  classe_id: 'Subclasse',
  instrumento_id: 'Ativo',
  quantidade: 'Quantidade',
  preco: 'Preço',
  custos: 'Custos',
  contraparte: 'Contraparte',
  descricao: 'Descrição',
  documento: 'Documento',
};

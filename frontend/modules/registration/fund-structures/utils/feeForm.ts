import type { FeeFormData } from '../schemas/fundExtras.schemas';
import type { FeePayload } from '../services/fund.service';

/** O formulário da taxa vira o corpo da API: texto vazio é "sem valor" e não vai. */

const number = (value: string): number | null => (value === '' ? null : Number(value));

export const EMPTY_FEE_FORM = {
  tipo_id: '',
  classe_id: '',
  base: 'patrimonial' as const,
  taxa: '',
  minimo_mensal: '',
  inicial_meses: '',
  inicial_taxa: '',
  inicial_minimo_mensal: '',
  desde: '',
  observacoes: '',
};

export function toFeePayload(data: FeeFormData): FeePayload {
  return {
    tipo_id: data.tipo_id,
    ...(data.classe_id ? { classe_id: data.classe_id } : {}),
    base: data.base,
    taxa: number(data.taxa),
    minimo_mensal: number(data.minimo_mensal),
    inicial_meses: number(data.inicial_meses),
    inicial_taxa: number(data.inicial_taxa),
    inicial_minimo_mensal: number(data.inicial_minimo_mensal),
    ...(data.desde ? { desde: data.desde } : {}),
    ...(data.observacoes ? { observacoes: data.observacoes } : {}),
  };
}

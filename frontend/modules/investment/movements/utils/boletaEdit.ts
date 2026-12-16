import { formatCurrency, formatDate, formatNumber } from '@/shared/utils/format';

/** A boleta como o quadro a mostra: o ponto de partida da edição. */
export interface EditableBoleta {
  id: string;
  tipo: 'compra' | 'venda';
  classeId: string;
  instrumentoId: string | null;
  dataOperacao: string;
  dataLiquidacao: string | null;
  quantidade: number;
  preco: number;
  custos: number;
  contraparte: string | null;
}

/** O que a pessoa digitou (texto, como nos campos). */
export interface BoletaEditDraft {
  tipo: 'compra' | 'venda';
  classeId: string;
  instrumentoId: string | null;
  dataOperacao: string;
  dataLiquidacao: string;
  quantidade: number;
  preco: number;
  custos: number;
  contraparte: string;
}

export function draftOf(boleta: EditableBoleta): BoletaEditDraft {
  return {
    tipo: boleta.tipo,
    classeId: boleta.classeId,
    instrumentoId: boleta.instrumentoId,
    dataOperacao: boleta.dataOperacao,
    dataLiquidacao: boleta.dataLiquidacao ?? '',
    quantidade: boleta.quantidade,
    preco: boleta.preco,
    custos: boleta.custos,
    contraparte: boleta.contraparte ?? '',
  };
}

/** O corpo do PATCH: só o que mudou (ausente não muda, `null` limpa o que aceita). */
export function buildEditBody(
  original: EditableBoleta,
  draft: BoletaEditDraft
): Record<string, unknown> {
  const body: Record<string, unknown> = {};
  if (draft.tipo !== original.tipo) body.tipo = draft.tipo;
  if (draft.classeId !== original.classeId) body.classe_id = draft.classeId;
  if (draft.instrumentoId && draft.instrumentoId !== original.instrumentoId) {
    body.instrumento_id = draft.instrumentoId;
  }
  if (draft.dataOperacao !== original.dataOperacao) body.data_operacao = draft.dataOperacao;
  const settlement = draft.dataLiquidacao || null;
  if (settlement !== original.dataLiquidacao) body.data_liquidacao = settlement;
  if (draft.quantidade !== original.quantidade) body.quantidade = draft.quantidade;
  if (draft.preco !== original.preco) body.preco = draft.preco;
  if (draft.custos !== original.custos) body.custos = draft.custos;
  const counterparty = draft.contraparte.trim() || null;
  if (counterparty !== original.contraparte) body.contraparte = counterparty;
  return body;
}

const FIELD_LABELS: Record<string, string> = {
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

function formatValue(field: string, value: unknown): string {
  if (value === null || value === undefined || value === '') return '—';
  if (field === 'data_operacao' || field === 'data_liquidacao') return formatDate(String(value));
  if (field === 'quantidade') return formatNumber(Number(value), 6);
  if (field === 'preco') return formatNumber(Number(value), 8);
  if (field === 'custos') return formatCurrency(Number(value));
  if (field === 'tipo') return value === 'compra' ? 'Compra' : 'Venda';
  if (field === 'classe_id') return 'outra subclasse';
  if (field === 'instrumento_id') return 'outro ativo';
  if (field === 'documento' && typeof value === 'object') {
    const doc = value as { tipo?: string; numero?: string | null };
    return [doc.tipo, doc.numero].filter(Boolean).join(' nº ');
  }
  return String(value);
}

/** Uma linha por campo mudado: "Preço: 10,00 → 10,50". */
export function describeRevision(
  before: Record<string, unknown>,
  after: Record<string, unknown>
): { field: string; label: string; before: string; after: string }[] {
  return Object.keys(after).map((field) => ({
    field,
    label: FIELD_LABELS[field] ?? field,
    before: formatValue(field, before[field]),
    after: formatValue(field, after[field]),
  }));
}

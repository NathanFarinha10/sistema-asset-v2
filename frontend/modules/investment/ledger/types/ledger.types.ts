/** Rótulos do livro: o que a pessoa lê no lugar dos códigos da API. */

export const ENTRY_KIND_LABELS: Record<string, string> = {
  saldo_inicial: 'Saldo inicial',
  compra: 'Compra',
  venda: 'Venda',
  aplicacao: 'Aplicação',
  resgate: 'Resgate',
  provisao: 'Provisão',
  liquidacao: 'Liquidação',
  evento: 'Evento',
  ajuste: 'Ajuste',
  estorno: 'Estorno',
};

export const ACCOUNT_LABELS: Record<string, string> = {
  ativo: 'Ativo',
  caixa: 'Caixa',
  a_receber: 'A receber',
  a_pagar: 'A pagar',
  cotas: 'Cotas do fundo',
};

/** De onde veio o preço (e a cota oficial). */
export const PRICE_SOURCE_LABELS: Record<string, string> = {
  xml_anbima: 'Administrador (XML)',
  memoria_de_calculo: 'Memória de cálculo',
};

/** A fonte do preço numa célula de tabela. */
export const PRICE_SOURCE_SHORT: Record<string, string> = {
  xml_anbima: 'XML',
  memoria_de_calculo: 'Memória',
};

export const BOLETA_KINDS = [
  { id: 'compra', label: 'Compra' },
  { id: 'venda', label: 'Venda' },
  { id: 'aplicacao', label: 'Aplicação de cotista' },
  { id: 'resgate', label: 'Resgate de cotista' },
] as const;

export const DOCUMENT_KINDS = [
  { id: 'nota_de_corretagem', label: 'Nota de corretagem' },
  { id: 'boletim_de_subscricao', label: 'Boletim de subscrição' },
  { id: 'extrato', label: 'Extrato' },
  { id: 'ordem', label: 'Ordem' },
  { id: 'outro', label: 'Outro' },
] as const;

export const label = (labels: Record<string, string>, value: string | null) =>
  value === null ? '—' : (labels[value] ?? value);

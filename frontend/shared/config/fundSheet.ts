import { z } from 'zod';

import { formatNumber } from '@/shared/utils/format';

/**
 * A ficha completa do fundo e da subclasse (pacote pagina-fundo, decisão 4 de 17/11/2026): as
 * listas fechadas, os rótulos e os schemas da resposta. Está em `shared/` porque o Cadastro
 * (edição) e a página do fundo na Operação (leitura) usam os dois.
 */

export const ANBIMA_CLASS_LABELS: Record<string, string> = {
  renda_fixa: 'Renda fixa',
  acoes: 'Ações',
  multimercado: 'Multimercado',
  cambial: 'Cambial',
  fii: 'FII',
  fidc: 'FIDC',
  fiagro: 'Fiagro',
  fip: 'FIP',
  etf: 'ETF',
  previdencia: 'Previdência',
};

export const TARGET_AUDIENCE_LABELS: Record<string, string> = {
  geral: 'Público geral',
  qualificado: 'Investidor qualificado',
  profissional: 'Investidor profissional',
};

export const TAXATION_LABELS: Record<string, string> = {
  longo_prazo: 'Longo prazo',
  curto_prazo: 'Curto prazo',
  acoes: 'Ações',
  imobiliario: 'Imobiliário (FII e Fiagro)',
  participacoes: 'Participações (FIP)',
  isento_ou_outro: 'Isento ou outro',
};

export const HURDLE_KIND_LABELS: Record<string, string> = {
  indice: 'Índice',
  percentual: '% do índice',
  spread: 'Índice + spread',
};

export const PERFORMANCE_PERIOD_LABELS: Record<string, string> = {
  mensal: 'Mensal',
  trimestral: 'Trimestral',
  semestral: 'Semestral',
  anual: 'Anual',
};

export const PERFORMANCE_METHOD_LABELS: Record<string, string> = {
  ativo: 'Método do ativo',
  passivo: 'Método do passivo',
  ajuste: 'Método do ajuste',
};

export const ACCOUNT_KIND_LABELS: Record<string, string> = {
  bancaria: 'Bancária',
  liquidacao: 'Liquidação',
  margem: 'Margem',
  custodia: 'Custódia',
  exterior: 'Exterior',
  outra: 'Outra',
};

export const ACCOUNT_TYPE_LABELS: Record<string, string> = {
  corrente: 'Conta corrente',
  investimento: 'Conta investimento',
  pagamento: 'Conta de pagamento',
};

/* ------------------------------------ schemas ------------------------------------ */

export const performanceSchema = z
  .object({
    taxa: z.number(),
    regua: z
      .object({ forma: z.string(), indice: z.string().nullable(), valor: z.number().nullable() })
      .nullable(),
    periodicidade: z.string().nullable(),
    metodo: z.string().nullable(),
    linha_dagua: z.boolean().nullable(),
  })
  .nullable();
export type PerformanceView = z.infer<typeof performanceSchema>;

const termsSchema = z.object({
  aplicacao_cotizacao: z.number().nullable(),
  aplicacao_liquidacao: z.number().nullable(),
  resgate_cotizacao: z.number().nullable(),
  resgate_liquidacao: z.number().nullable(),
  contagem: z.string().nullable(),
});

export const fundSheetSchema = z.object({
  taxa_performance: performanceSchema,
  taxa_maxima_administracao: z.number().nullable(),
  taxa_saida: z.number().nullable(),
  classe_anbima: z.string().nullable(),
  publico_alvo: z.string().nullable(),
  tributacao: z.string().nullable(),
  agencia_rating: z.object({ cnpj: z.string(), nome: z.string().nullable() }).nullable(),
  minimos: z.object({
    aplicacao_inicial: z.number().nullable(),
    movimentacao: z.number().nullable(),
    saldo: z.number().nullable(),
  }),
  inicio: z.string().nullable(),
  observacoes: z.string().nullable(),
});
export type FundSheetView = z.infer<typeof fundSheetSchema>;

export const classSheetSchema = z.object({
  taxa_performance: performanceSchema,
  taxa_maxima_administracao: z.number().nullable(),
  taxa_saida: z.number().nullable(),
  publico_alvo: z.string().nullable(),
  tributacao: z.string().nullable(),
  prazos: termsSchema,
  observacoes: z.string().nullable(),
});
export type ClassSheetView = z.infer<typeof classSheetSchema>;

const effective = <T extends z.ZodType>(value: T) =>
  z.object({ valor: value, origem: z.enum(['classe', 'fundo']) });

/** A ficha que vale para a subclasse: cada campo com o valor e de onde veio (regra 4). */
export const effectiveSheetSchema = z.object({
  taxa_gestao: effective(z.number().nullable()),
  taxa_administracao: effective(z.number().nullable()),
  taxa_custodia: effective(z.number().nullable()),
  taxa_maxima_administracao: effective(z.number().nullable()),
  taxa_saida: effective(z.number().nullable()),
  publico_alvo: effective(z.string().nullable()),
  tributacao: effective(z.string().nullable()),
  taxa_performance: effective(performanceSchema),
  prazos: effective(termsSchema),
  observacoes: effective(z.string().nullable()),
});
export type EffectiveSheetView = z.infer<typeof effectiveSheetSchema>;

export const accountSchema = z.object({
  id: z.string(),
  classe_id: z.string().nullable(),
  rotulo: z.string(),
  tipo: z.string(),
  banco_codigo: z.string().nullable(),
  banco_nome: z.string().nullable(),
  agencia: z.string().nullable(),
  conta: z.string().nullable(),
  digito: z.string().nullable(),
  tipo_de_conta: z.string().nullable(),
  moeda: z.string(),
  identificador: z.string().nullable(),
  principal: z.boolean(),
  observacoes: z.string().nullable(),
  vigente_desde: z.string(),
});
export type AccountView = z.infer<typeof accountSchema>;

/* ------------------------------------ leitura ------------------------------------ */

/** "100% do CDI", "IPCA + 6% a.a.", "CDI". */
export function hurdleLabel(regua: NonNullable<PerformanceView>['regua']): string | null {
  if (!regua?.indice) return null;
  if (regua.forma === 'percentual' && regua.valor !== null) {
    return `${formatNumber(regua.valor, 0)}% do ${regua.indice}`;
  }
  if (regua.forma === 'spread' && regua.valor !== null) {
    return `${regua.indice} + ${formatNumber(regua.valor, 2)}% a.a.`;
  }
  return regua.indice;
}

/**
 * A taxa de performance numa frase: "20% do que exceder 100% do CDI, semestral, método do
 * passivo, com linha d'água". Nula quando não há taxa.
 */
export function performanceLabel(p: PerformanceView): string | null {
  if (!p) return null;
  const parts = [`${formatNumber(p.taxa, 2)}% do que exceder ${hurdleLabel(p.regua) ?? 'a régua'}`];
  if (p.periodicidade)
    parts.push(PERFORMANCE_PERIOD_LABELS[p.periodicidade]?.toLowerCase() ?? p.periodicidade);
  if (p.metodo) parts.push(PERFORMANCE_METHOD_LABELS[p.metodo]?.toLowerCase() ?? p.metodo);
  if (p.linha_dagua !== null) parts.push(p.linha_dagua ? "com linha d'água" : "sem linha d'água");
  return parts.join(', ');
}

/** "Itaú (341) · ag. 0001 · c/c 12345-6", ou o identificador da conta no exterior. */
export function accountLabel(a: AccountView): string {
  const bank = a.banco_nome ?? (a.banco_codigo ? `Banco ${a.banco_codigo}` : null);
  const parts = [
    bank && a.banco_codigo && a.banco_nome ? `${a.banco_nome} (${a.banco_codigo})` : bank,
    a.agencia ? `ag. ${a.agencia}` : null,
    a.conta ? `conta ${a.conta}${a.digito ? `-${a.digito}` : ''}` : null,
    a.identificador,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(' · ') : 'Sem dados bancários';
}

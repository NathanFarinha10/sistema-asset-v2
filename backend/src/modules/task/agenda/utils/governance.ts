import { z } from 'zod';

import { addBusinessDays } from '@shared/domain/calendar';
import type { RecurrenceRule } from '@shared/domain/recurrence';

/**
 * Agenda e governança do fundo (portado de `governanca-types` e `governanca-helpers`, com os
 * testes que se aplicam; pacote atividades). Puro.
 */

export const AGENDA_VERSION = '1.0.0';

/* ------------------------------------ obrigações ------------------------------------ */

export const OBLIGATION_CATEGORIES = [
  'auditoria',
  'assembleia',
  'regulatorio',
  'analise',
  'contratual',
  'operacional',
  'financeiro',
  'outro',
] as const;
export type ObligationCategory = (typeof OBLIGATION_CATEGORIES)[number];

export const OBLIGATION_CATEGORY_LABELS: Record<ObligationCategory, string> = {
  auditoria: 'Auditoria',
  assembleia: 'Assembleia',
  regulatorio: 'Regulatório (CVM/B3)',
  analise: 'Análise e rating',
  contratual: 'Contratos',
  operacional: 'Operacional',
  financeiro: 'Financeiro',
  outro: 'Outro',
};

/** A área dona padrão de cada categoria (a pessoa pode trocar). */
export const DEFAULT_AREA_BY_CATEGORY: Record<ObligationCategory, string> = {
  auditoria: 'backoffice',
  assembleia: 'gestao',
  regulatorio: 'backoffice',
  analise: 'monitoramento',
  contratual: 'gestao',
  operacional: 'backoffice',
  financeiro: 'backoffice',
  outro: 'gestao',
};

/** Antecedência padrão: o item abre na fila 10 dias úteis antes (decisão de 09/11/2026). */
export const DEFAULT_LEAD_DAYS = 10;

/* ------------------------------------ documentos ------------------------------------ */

export const COMMUNICATION_TYPES = [
  'fato_relevante',
  'comunicado_mercado',
  'convocacao',
  'ata_assembleia',
  'aviso_cotistas',
  'informe',
  'relatorio_gerencial',
  'outro_comunicado',
] as const;

export const MANAGEMENT_TYPES = [
  'regulamento',
  'contrato_administracao',
  'contrato_gestao',
  'contrato_custodia',
  'contrato_escrituracao',
  'contrato_distribuicao',
  'contrato_consultoria',
  'contrato_outro',
  'politica',
  'parecer_auditoria',
  'laudo',
  'outro_documento',
] as const;

export const DOCUMENT_TYPES = [...COMMUNICATION_TYPES, ...MANAGEMENT_TYPES] as const;
export type DocumentType = (typeof DOCUMENT_TYPES)[number];
export type DocumentGroup = 'comunicado' | 'gestao';

export const DOCUMENT_TYPE_LABELS: Record<DocumentType, string> = {
  fato_relevante: 'Fato relevante',
  comunicado_mercado: 'Comunicado ao mercado',
  convocacao: 'Convocação de assembleia',
  ata_assembleia: 'Ata de assembleia',
  aviso_cotistas: 'Aviso aos cotistas',
  informe: 'Informe periódico',
  relatorio_gerencial: 'Relatório gerencial',
  outro_comunicado: 'Outro comunicado',
  regulamento: 'Regulamento',
  contrato_administracao: 'Contrato de administração',
  contrato_gestao: 'Contrato de gestão',
  contrato_custodia: 'Contrato de custódia',
  contrato_escrituracao: 'Contrato de escrituração',
  contrato_distribuicao: 'Contrato de distribuição',
  contrato_consultoria: 'Contrato de consultoria',
  contrato_outro: 'Outro contrato',
  politica: 'Política / manual',
  parecer_auditoria: 'Parecer de auditoria',
  laudo: 'Laudo de avaliação',
  outro_documento: 'Outro documento',
};

/** Contrato tem prestador e vigência; o resto não. */
export const isContract = (type: DocumentType): boolean => type.startsWith('contrato_');

/** O grupo sai do tipo e nunca é escolhido à parte (regra 6). */
export const groupOfType = (type: DocumentType): DocumentGroup =>
  (COMMUNICATION_TYPES as readonly string[]).includes(type) ? 'comunicado' : 'gestao';

/** O documento que comprova cada categoria de obrigação (regra 5). */
export const EVIDENCE_BY_CATEGORY: Record<ObligationCategory, DocumentType> = {
  auditoria: 'parecer_auditoria',
  assembleia: 'ata_assembleia',
  regulatorio: 'informe',
  analise: 'outro_documento',
  contratual: 'contrato_outro',
  operacional: 'outro_documento',
  financeiro: 'aviso_cotistas',
  outro: 'outro_documento',
};

/** Só PDF, imagem e Office (HTML ou SVG executaria script no domínio), até 10 MB. */
export const ALLOWED_FILE_TYPES = [
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/msword',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
] as const;
export const ALLOWED_FILE_EXTENSIONS = [
  '.pdf',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.doc',
  '.docx',
  '.xls',
  '.xlsx',
  '.pptx',
];
export const MAX_FILE_BYTES = 10 * 1024 * 1024;

export const documentFieldsSchema = z
  .object({
    tipo: z.enum(DOCUMENT_TYPES, { message: 'Tipo de documento inválido' }),
    titulo: z.string().trim().min(1, 'Dê um título').max(200),
    data_ref: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data no formato AAAA-MM-DD'),
    vigencia_inicio: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .nullish()
      .transform((v) => v ?? null),
    vigencia_fim: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .nullish()
      .transform((v) => v ?? null),
  })
  .refine((d) => !d.vigencia_inicio || !d.vigencia_fim || d.vigencia_fim >= d.vigencia_inicio, {
    message: 'O fim da vigência é anterior ao início',
    path: ['vigencia_fim'],
  });

/* ------------------------------------ vigência ------------------------------------ */

export type ValidityStatus = 'vigente' | 'a_vencer' | 'vencido' | 'sem_prazo';

const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

/**
 * Situação do contrato pela data de fim (regra 8). "A vencer" é dentro da janela (60 dias):
 * o prazo para renegociar. O dia do vencimento ainda é vigente.
 */
export function validityStatus(
  end: string | null,
  today: string,
  windowDays = 60,
): { status: ValidityStatus; days: number | null } {
  if (!end) return { status: 'sem_prazo', days: null };
  const d = daysBetween(today, end);
  if (d < 0) return { status: 'vencido', days: d };
  if (d <= windowDays) return { status: 'a_vencer', days: d };
  return { status: 'vigente', days: d };
}

/** Compara textos sem caixa, acento nem pontuação. */
export function topicKey(s: string): string {
  return s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/* ------------------------------------ modelos ------------------------------------ */

export type FundProfile = 'FII' | 'FIDC' | 'MULTIMERCADO' | 'OUTRO';

/** O perfil do fundo pelo tipo ANBIMA do cadastro (o mesmo rótulo do Big Numbers). */
export function profileOfType(anbimaTypeCode: string | null): FundProfile {
  if (anbimaTypeCode === '1353' || anbimaTypeCode === '374') return 'FII';
  if (anbimaTypeCode === '348') return 'FIDC';
  if (anbimaTypeCode === '331') return 'MULTIMERCADO';
  return 'OUTRO';
}

export interface ObligationTemplate {
  key: string;
  title: string;
  category: ObligationCategory;
  rule: RecurrenceRule;
  hint: string;
  profiles?: FundProfile[];
}

const monthly = (interval = 1): RecurrenceRule => ({
  unit: 'mes',
  interval,
  anchor: 'mesmo_dia',
  offset: 0,
  adjust: 'anterior',
});
const yearly: RecurrenceRule = {
  unit: 'ano',
  interval: 1,
  anchor: 'mesmo_dia',
  offset: 0,
  adjust: 'anterior',
};

/**
 * Os 12 modelos do sistema anterior (`OBRIGACOES_MODELO`). São sugestão, a confirmar pelo
 * compliance (decisão de 09/11/2026): os prazos da dica são texto de ajuda, não regra.
 */
export const OBLIGATION_TEMPLATES: ObligationTemplate[] = [
  {
    key: 'auditoria_anual',
    title: 'Auditoria das demonstrações financeiras',
    category: 'auditoria',
    rule: yearly,
    hint: 'Parecer do auditor independente sobre o exercício.',
  },
  {
    key: 'ago',
    title: 'Assembleia geral ordinária — aprovação das contas',
    category: 'assembleia',
    rule: yearly,
    hint: 'Até 120 dias após o fim do exercício (a confirmar pelo compliance).',
  },
  {
    key: 'informe_mensal',
    title: 'Informe mensal (CVM)',
    category: 'regulatorio',
    rule: monthly(),
    hint: 'Envio pelo administrador; conferir os números.',
    profiles: ['FII', 'FIDC'],
  },
  {
    key: 'informe_trimestral',
    title: 'Informe trimestral (CVM)',
    category: 'regulatorio',
    rule: monthly(3),
    hint: 'Até 45 dias após o trimestre (a confirmar pelo compliance).',
    profiles: ['FII', 'FIDC'],
  },
  {
    key: 'informe_anual',
    title: 'Informe anual (CVM)',
    category: 'regulatorio',
    rule: yearly,
    hint: 'Até 90 dias após o exercício (a confirmar pelo compliance).',
    profiles: ['FII'],
  },
  {
    key: 'rendimentos',
    title: 'Distribuição de rendimentos',
    category: 'financeiro',
    rule: monthly(),
    hint: 'Anúncio e pagamento do rendimento mensal.',
    profiles: ['FII'],
  },
  {
    key: 'lamina',
    title: 'Lâmina e perfil mensal',
    category: 'regulatorio',
    rule: monthly(),
    hint: 'Atualização da lâmina e do perfil mensal.',
    profiles: ['MULTIMERCADO', 'OUTRO'],
  },
  {
    key: 'rating',
    title: 'Renovação do rating',
    category: 'analise',
    rule: yearly,
    hint: 'Revisão anual da agência de rating.',
    profiles: ['FIDC'],
  },
  {
    key: 'subordinacao',
    title: 'Verificação do índice de subordinação',
    category: 'analise',
    rule: monthly(),
    hint: 'Conferir a subordinação mínima do regulamento.',
    profiles: ['FIDC'],
  },
  {
    key: 'revisao_carteira',
    title: 'Revisão anual da carteira e dos limites',
    category: 'analise',
    rule: yearly,
    hint: 'Revisar política, limites e enquadramento.',
  },
  {
    key: 'laudo_imoveis',
    title: 'Reavaliação dos imóveis (laudo)',
    category: 'analise',
    rule: yearly,
    hint: 'Laudo de avaliação dos imóveis do fundo.',
    profiles: ['FII'],
  },
  {
    key: 'contratos_prestadores',
    title: 'Renovação de contratos de prestadores',
    category: 'contratual',
    rule: yearly,
    hint: 'Revisar vigência e condições dos contratos.',
  },
];

/** Os modelos do perfil que ainda não estão na agenda do fundo (pelo título, regra 3). */
export function suggestedTemplates(profile: FundProfile, existing: { title: string }[]) {
  const done = new Set(existing.map((e) => topicKey(e.title)));
  return OBLIGATION_TEMPLATES.filter(
    (t) => (!t.profiles || t.profiles.includes(profile)) && !done.has(topicKey(t.title)),
  );
}

/* ------------------------------------ janela da fila ------------------------------------ */

/** O dia em que o item da ocorrência abre na fila: N dias úteis antes do vencimento. */
export function opensOn(dueDate: string, leadDays: number): string {
  let d = dueDate;
  for (let counted = 0; counted < leadDays;) {
    const prev = new Date(`${d}T00:00:00Z`);
    prev.setUTCDate(prev.getUTCDate() - 1);
    d = prev.toISOString().slice(0, 10);
    if (addBusinessDays(d, 0) === d) counted += 1;
  }
  return d;
}

/** A ocorrência pendente deve ter item na fila hoje? (já entrou na janela e ainda não tem). */
export function needsQueueItem(
  occurrence: { dueDate: string; status: string; queueItemId: string | null },
  leadDays: number,
  today: string,
): boolean {
  return (
    occurrence.status === 'pendente' &&
    !occurrence.queueItemId &&
    opensOn(occurrence.dueDate, leadDays) <= today
  );
}

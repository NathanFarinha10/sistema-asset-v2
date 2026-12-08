import { z } from 'zod';

import { CHECK_STATUSES, TRACKS } from '../utils/prospectRules';

/** Os contratos de Novos Ativos (português, `snake_case`). */

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a data no formato AAAA-MM-DD');
const uuid = (label: string) => z.uuid(`Informe ${label} válido`);
const cnpj = z
  .string()
  .transform((v) => v.replace(/\D/g, ''))
  .refine((v) => v.length === 14, 'O CNPJ tem 14 dígitos');

/** O filtro por tipo de ativo é opcional: sem ele a lista traz todos (o quadro único). */
export const trackQuerySchema = z.object({
  esteira: z.enum(TRACKS, { message: 'Esteira inválida' }).optional(),
});
export const instrumentSearchQuerySchema = z.object({
  busca: z.string().trim().min(2, 'Digite ao menos 2 letras').max(80),
});

const fields = {
  titulo: z.string().trim().min(2, 'Dê um nome ao ativo').max(200),
  categoria: z.string().trim().min(1, 'Escolha a categoria').max(40),
  contraparte: z.string().trim().max(200).nullable().optional(),
  contraparte_cnpj: cnpj.nullable().optional(),
  codigo: z.string().trim().max(40).nullable().optional(),
  indexador: z.string().trim().max(40).nullable().optional(),
  taxa: z.number().min(-100).max(1000).nullable().optional(),
  vencimento: day.nullable().optional(),
  valor: z.number().min(0, 'O valor não pode ser negativo').max(1e13).nullable().optional(),
  responsavel_id: uuid('o responsável').nullable().optional(),
  observacoes: z.string().trim().max(4000).nullable().optional(),
};

export const createProspectBodySchema = z.object({
  esteira: z.enum(TRACKS, { message: 'Esteira inválida' }),
  ...fields,
});
export type CreateProspectBody = z.output<typeof createProspectBodySchema>;

/** Merge parcial: ausente não muda; `null` limpa. */
export const updateProspectBodySchema = z
  .object({
    ...fields,
    instrumento_id: uuid('o instrumento').nullable().optional(),
  })
  .partial()
  .refine((body) => Object.keys(body).length > 0, 'Nada a mudar');
export type UpdateProspectBody = z.output<typeof updateProspectBodySchema>;

export const moveProspectBodySchema = z.object({
  /** A etapa é conferida contra a esteira do ativo no service. */
  etapa: z.string().trim().min(1, 'Informe a etapa').max(40),
  motivo: z.string().trim().max(1000).optional(),
  /** Ao recomendar: a recomendação da mesa, que vira a tese da operação. */
  recomendacao: z.string().trim().max(4000).optional(),
  nota: z.string().trim().max(1000).optional(),
});
export type MoveProspectBody = z.output<typeof moveProspectBodySchema>;

export const updateCheckBodySchema = z.object({
  situacao: z.enum(CHECK_STATUSES, { message: 'Situação inválida' }),
  nota: z.string().trim().max(1000).optional(),
});
export type UpdateCheckBody = z.output<typeof updateCheckBodySchema>;

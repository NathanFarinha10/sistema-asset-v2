import { z } from 'zod';

import { ASSET_CLASSES, OPINION_STAGES, OPINION_VERDICTS } from '../utils/prospectRules';

/** Os contratos de Novos Ativos (português, `snake_case`). */

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a data no formato AAAA-MM-DD');
const uuid = (label: string) => z.uuid(`Informe ${label} válido`);
const cnpj = z
  .string()
  .transform((v) => v.replace(/\D/g, ''))
  .refine((v) => v.length === 14, 'O CNPJ tem 14 dígitos');

/** O filtro por classe de ativo é opcional: sem ele a lista traz todas (o quadro único). */
export const classQuerySchema = z.object({
  classe: z.enum(ASSET_CLASSES, { message: 'Classe de ativo inválida' }).optional(),
});
export const instrumentSearchQuerySchema = z.object({
  busca: z.string().trim().min(2, 'Digite ao menos 2 letras').max(80),
});

/** A ficha da classe: `{ campo: valor }`; o catálogo de campos é conferido no service. */
const detailsSchema = z.record(
  z.string().max(40),
  z.union([z.string().max(4000), z.number(), z.boolean(), z.null()]),
);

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
  ficha: detailsSchema.optional(),
};

export const createProspectBodySchema = z.object({
  classe: z.enum(ASSET_CLASSES, { message: 'Classe de ativo inválida' }),
  ...fields,
});
export type CreateProspectBody = z.output<typeof createProspectBodySchema>;

/** Merge parcial: ausente não muda; `null` limpa. Na ficha, só os campos enviados mudam. */
export const updateProspectBodySchema = z
  .object({
    ...fields,
    instrumento_id: uuid('o instrumento').nullable().optional(),
  })
  .partial()
  .refine((body) => Object.keys(body).length > 0, 'Nada a mudar');
export type UpdateProspectBody = z.output<typeof updateProspectBodySchema>;

export const moveProspectBodySchema = z.object({
  /** A etapa é conferida contra o fluxo no service. */
  etapa: z.string().trim().min(1, 'Informe a etapa').max(40),
  motivo: z.string().trim().max(1000).optional(),
  /** Ao aprovar: a recomendação da mesa, que vira a tese da operação. */
  recomendacao: z.string().trim().max(4000).optional(),
  nota: z.string().trim().max(1000).optional(),
});
export type MoveProspectBody = z.output<typeof moveProspectBodySchema>;

/** O parecer de uma etapa: o resultado e o texto de quem analisou. */
export const opinionBodySchema = z.object({
  etapa: z.enum(OPINION_STAGES, { message: 'Esta etapa não tem parecer' }),
  resultado: z.enum(OPINION_VERDICTS.map((v) => v.id) as [string, ...string[]], {
    message: 'Resultado inválido',
  }),
  texto: z.string().trim().min(1, 'Escreva o parecer').max(8000),
});
export type OpinionBody = z.output<typeof opinionBodySchema>;

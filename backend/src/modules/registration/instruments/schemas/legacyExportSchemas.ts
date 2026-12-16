import { z } from 'zod';

/**
 * A exportação do sistema anterior (`docs/migracao/pacotes/cadastro-mestre/exportacao/`) é
 * entrada externa: passa pelo Zod antes de virar plano de carga.
 */

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}/, 'Data no formato AAAA-MM-DD');
const cnpj = z.string().regex(/^\d{14}$/, 'CNPJ com 14 dígitos, sem pontuação');

export const legacyAppearanceSchema = z.object({
  fonte: z.string().min(1),
  classe_anbima: z.string().min(1),
  descricao: z.string(),
  isin: z.string().nullable(),
  codigo: z.string().nullable(),
  emissor_cnpj: cnpj.nullable(),
  posicoes: z.number().int().nonnegative(),
  desde: isoDate,
  ate: isoDate,
});

export const legacyInstrumentSchema = z.object({
  id_sistema_anterior: z.string().min(1),
  nome: z.string(),
  categoria: z.string().min(1),
  emissor_cnpj: cnpj.nullable(),
  criado_em: z.iso.datetime({ offset: true }),
  alterado_por: z.string().nullable(),
  aparicoes: z.array(legacyAppearanceSchema),
});

export const legacyInstrumentsSchema = z.array(legacyInstrumentSchema).min(1);

/** Só o que a carga de instrumentos usa dos fundos: os ISINs das subclasses da casa. */
export const legacyFundsSchema = z.array(
  z.object({
    cnpj,
    classes: z.array(z.object({ isin: z.string().nullable() })),
  }),
);

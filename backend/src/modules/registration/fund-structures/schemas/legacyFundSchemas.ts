import { z } from 'zod';

/** `fundos.json` da exportação do sistema anterior: entrada externa, passa pelo Zod. */

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}/, 'Data no formato AAAA-MM-DD');
const cnpj = z.string().regex(/^\d{14}$/, 'CNPJ com 14 dígitos, sem pontuação');
const party = z.object({ nome: z.string().nullable(), cnpj: cnpj.nullable() });

export const legacyFundsSchema = z
  .array(
    z.object({
      cnpj,
      nome_cadastro: z.string().nullable(),
      nomes_por_fonte: z.array(
        z.object({ nome: z.string(), fonte: z.string(), desde: isoDate, ate: isoDate }),
      ),
      prestadores_ultima_carteira: z
        .object({
          data: isoDate,
          fonte: z.string(),
          tipo_fundo: z.string().nullable(),
          administrador: party,
          gestor: party,
          custodiante: party,
        })
        .nullable(),
      ficha_manual: z
        .object({
          alterado_em: z.string(),
          alterado_por: z.string().nullable(),
          campos: z.record(z.string(), z.unknown()),
        })
        .nullable(),
      classes: z.array(
        z.object({
          chave: z.string(),
          chave_provisoria: z.boolean(),
          isin: z.string().nullable(),
          nomes: z.array(z.string()),
          fontes: z.array(z.string()),
          desde: isoDate,
          ate: isoDate,
          pl_ultimo: z.number().nullable(),
          ficha_manual: z
            .object({
              tipo: z.string().nullable(),
              alterado_em: z.string(),
              alterado_por: z.string().nullable(),
            })
            .nullable(),
        }),
      ),
    }),
  )
  .min(1);

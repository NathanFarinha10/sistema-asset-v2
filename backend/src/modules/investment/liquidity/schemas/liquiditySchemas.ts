import { z } from 'zod';

const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a data no formato AAAA-MM-DD');

export const idParamsSchema = z.object({ id: z.uuid('Informe um id válido') });

export const runBodySchema = z.object({
  data: isoDay.optional(),
  /** Só este fundo; sem ele, todos os fundos. */
  fundo_id: z.uuid('Informe um id válido').optional(),
  /** Quanto do giro diário o fundo captura ao vender (1 a 100); sem ele, o padrão da Liquidez. */
  participacao_pct: z
    .number({ message: 'Informe o percentual do giro como número' })
    .min(1, 'O percentual do giro vai de 1 a 100')
    .max(100, 'O percentual do giro vai de 1 a 100')
    .optional(),
});
export type RunBody = z.output<typeof runBodySchema>;

export const policyBodySchema = z.object({
  fundo_id: z.uuid('Escolha o fundo'),
  caixa_minimo_pct: z
    .number({ message: 'Informe o caixa mínimo em % do PL' })
    .min(0, 'O caixa mínimo não pode ser negativo')
    .max(100, 'O caixa mínimo é um percentual do PL, até 100'),
  caixa_manual: z
    .number()
    .nullish()
    .transform((v) => v ?? null),
  considerar_plano: z.boolean({ message: 'Diga se as entradas do plano de ação contam' }),
  nota: z.string().trim().min(5, 'Diga de onde vem a política').max(1000),
  vigencia_desde: isoDay,
});
export type PolicyBody = z.output<typeof policyBodySchema>;

export const profileBodySchema = z.object({
  instrumento_id: z.uuid('Escolha o instrumento'),
  giro_diario: z
    .number()
    .positive('O giro diário tem de ser positivo')
    .nullish()
    .transform((v) => v ?? null),
  prazo_de_resgate: z
    .number()
    .int('O prazo é em dias inteiros')
    .min(0, 'O prazo não pode ser negativo')
    .max(3650)
    .nullish()
    .transform((v) => v ?? null),
  nota: z.string().trim().min(5, 'Diga de onde vem o número').max(1000),
  vigencia_desde: isoDay,
});
export type ProfileBody = z.output<typeof profileBodySchema>;

export const endProfileBodySchema = z.object({ ate: isoDay });
export type EndProfileBody = z.output<typeof endProfileBodySchema>;

import { z } from 'zod';

/**
 * A validação da metodologia de crédito na borda. A metodologia é dado editável, então o schema
 * garante na entrada as invariantes que o motor assume: pesos que somam 1, bandas em ordem
 * decrescente, tetos que apontam para ratings que existem, régua sem buraco. Sem isso, uma edição
 * produziria um rating que o motor calcula sem reclamar e que não significa nada.
 */

const text = (max: number) => z.string().trim().min(1, 'Preencha o campo').max(max);
const weightsSumToOne = (items: { weight: number }[]) =>
  Math.abs(items.reduce((sum, item) => sum + item.weight, 0) - 1) < 1e-6;

const criterionSchema = z.object({
  id: text(60),
  name: text(160),
  weight: z.number().min(0).max(1),
  type: z.enum(['ltv', 'dscr', 'days_past_due', 'qualitative']),
  description: z.string().trim().max(600).optional(),
  levels: z
    .array(z.object({ score: z.number().min(0).max(100), description: text(300) }))
    .optional(),
});

const pillarSchema = z
  .object({
    id: text(60),
    name: text(160),
    weight: z.number().min(0).max(1),
    criteria: z.array(criterionSchema).min(1, 'Um pilar precisa de ao menos um critério'),
  })
  .refine((pillar) => weightsSumToOne(pillar.criteria), {
    message: 'Os pesos dos critérios do pilar precisam somar 100%',
  });

const bandSchema = z.object({
  min: z.number().min(0).max(100),
  rating: text(10),
  label: text(120),
  grade: text(60),
});

/** Âncoras `[x, nota]` com x crescente: a interpolação assume a ordem. */
const curveSchema = z
  .array(z.tuple([z.number(), z.number().min(0).max(100)]))
  .min(2, 'A curva precisa de ao menos duas âncoras')
  .refine((curve) => curve.every(([x], i) => i === 0 || x > curve[i - 1][0]), {
    message: 'As âncoras da curva precisam estar em ordem crescente',
  });

const ceilingSchema = z.object({
  group: text(40),
  metric: z.enum(['days_past_due', 'ltv', 'dscr', 'in_recovery', 'declared_default']),
  operator: z.enum(['gte', 'gt', 'lt', 'true']),
  value: z.number().optional(),
  rating: text(10),
  reason: text(200),
  forced: z.boolean().optional(),
});

export const methodologySchema = z
  .object({
    version: text(40),
    updatedOn: text(40),
    pillars: z.array(pillarSchema).min(1),
    bands: z.array(bandSchema).min(2),
    spreads: z.record(z.string(), z.number().nullable()),
    curves: z.object({ ltv: curveSchema, dscr: curveSchema, daysPastDue: curveSchema }),
    ceilings: z.array(ceilingSchema),
    eligibility: z.object({
      maxDaysPastDue: z.number().min(0),
      maxLtv: z.number().positive(),
    }),
    minimumCoverage: z.number().min(0, 'A cobertura vai de 0 a 100%').max(1),
  })
  .refine((m) => weightsSumToOne(m.pillars), {
    message: 'Os pesos dos pilares precisam somar 100%',
  })
  .refine((m) => m.bands.every((b, i) => i === 0 || b.min < m.bands[i - 1].min), {
    message: 'As bandas precisam estar em ordem decrescente de nota mínima',
  })
  .refine((m) => m.bands.every((b) => b.rating in m.spreads), {
    message: 'Toda banda precisa ter um spread definido, ainda que nulo',
  })
  .refine((m) => m.ceilings.every((c) => m.bands.some((b) => b.rating === c.rating)), {
    message: 'Todo teto precisa apontar para um rating da escala',
  })
  .refine((m) => m.ceilings.every((c) => c.operator === 'true' || c.value !== undefined), {
    message: 'Teto por limite precisa do valor do limite',
  });

const pddBandSchema = z.object({
  id: text(40),
  min: z.number().nullable(),
  max: z.number().nullable(),
  label: text(120),
  short: text(40),
  pct: z.number().min(0, 'O percentual vai de 0 a 100').max(100, 'O percentual vai de 0 a 100'),
});

const pddScaleSchema = z
  .array(pddBandSchema)
  .min(1)
  .refine(
    (scale) =>
      scale.every((band, i) => {
        if (i === 0) return true;
        const previousMax = scale[i - 1].max;
        return band.min !== null && previousMax !== null && band.min === previousMax + 1;
      }),
    { message: 'A régua não pode ter buraco nem sobreposição entre faixas' },
  )
  .refine((scale) => scale[scale.length - 1].max === null, {
    message: 'A última faixa precisa ser aberta, para cobrir qualquer atraso',
  });

export const creditConfigurationSchema = z
  .object({
    methodology: methodologySchema,
    pddScale: pddScaleSchema,
    contagionByVehicle: z.boolean(),
    vehicleScales: z.record(
      z.string(),
      z.object({
        noProvision: z.boolean().optional(),
        pcts: z.record(z.string(), z.number().min(0).max(100)).optional(),
      }),
    ),
  })
  .refine(
    (config) =>
      Object.values(config.vehicleScales).every((scale) =>
        Object.keys(scale.pcts ?? {}).every((id) => config.pddScale.some((band) => band.id === id)),
      ),
    { message: 'A régua de um veículo só pode trocar faixas que existem na régua padrão' },
  );

export type CreditConfigurationInput = z.input<typeof creditConfigurationSchema>;

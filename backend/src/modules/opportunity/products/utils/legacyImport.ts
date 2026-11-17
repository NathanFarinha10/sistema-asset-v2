import { z } from 'zod';

import { fromLegacy, summaryToContract, toPremissas } from './assumptionsMapping';
import { defaultAssumptions, runProjection } from './viabilityEngine';

/**
 * A importação das simulações do sistema anterior (pacote oportunidades, `simulacoes.json`).
 * Puro: lê a exportação, escolhe as simulações pedidas, converte as premissas e confere o
 * resultado do motor 1.0.0 contra o que o sistema anterior calculou. Só entra a que bate.
 */

const exportSchema = z.object({
  formato: z.string(),
  simulacoes: z.array(
    z.object({
      id: z.string(),
      nome: z.string(),
      tipo: z.enum(['FIDC', 'FII']),
      autor: z.string().nullable(),
      criada_em: z.string(),
      alterada_em: z.string(),
      premissas_gravadas: z.record(z.string(), z.unknown()),
      resultado: z.object({
        resumo: z.object({ pl_final: z.number(), tir_fundo_aa: z.number() }),
      }),
    }),
  ),
});

export interface LegacySimulationPlan {
  legacyId: string;
  name: string;
  author: string | null;
  createdAt: Date;
  changedAt: Date;
  premissas: ReturnType<typeof toPremissas>;
  summary: ReturnType<typeof summaryToContract>;
  /** O PL final e a TIR conferem com os do sistema anterior. */
  matches: boolean;
  check: { expectedPl: number; pl: number; expectedIrr: number; irr: number };
}

/** A decisão do usuário de 16/11/2026: só a simulação real. */
export const LEGACY_SIMULATIONS_TO_IMPORT = ['FIDC High Brave'];

export function planLegacyImport(raw: unknown, names = LEGACY_SIMULATIONS_TO_IMPORT) {
  const parsed = exportSchema.parse(raw);
  return parsed.simulacoes
    .filter((s) => names.includes(s.nome))
    .map((s): LegacySimulationPlan => {
      const startDate =
        typeof s.premissas_gravadas.start_date === 'string'
          ? s.premissas_gravadas.start_date
          : s.criada_em.slice(0, 10);
      const assumptions = fromLegacy(s.premissas_gravadas, defaultAssumptions(s.tipo, startDate));
      const result = runProjection(assumptions, '1.0.0');
      const check = {
        expectedPl: s.resultado.resumo.pl_final,
        pl: Math.round(result.summary.finalNetAssets * 100) / 100,
        expectedIrr: s.resultado.resumo.tir_fundo_aa,
        irr: result.summary.fundIrrAnnual,
      };
      return {
        legacyId: s.id,
        name: s.nome,
        author: s.autor,
        createdAt: new Date(s.criada_em),
        changedAt: new Date(s.alterada_em),
        premissas: toPremissas(assumptions),
        summary: summaryToContract(result.summary),
        matches:
          Math.abs(check.pl - check.expectedPl) <= 0.05 &&
          Math.abs(check.irr - check.expectedIrr) <= 1e-6,
        check,
      };
    });
}

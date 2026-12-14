import {
  FUND_CNPJ_FIELD,
  registryLiquidity,
  resolveProfile,
  type InvestedFundTerms,
  type ResolvedProfile,
} from '@shared/domain/liquidity/profiles';

import { prisma } from './prisma';

/**
 * O perfil de liquidez de cada instrumento no dia: o ajuste manual da Liquidez e o que o cadastro
 * diz (a ficha do instrumento e, na cota de fundo cadastrado, o fundo pelo CNPJ). Promovido a
 * `shared/` porque a Liquidez e o simulador do pré-trade leem o mesmo perfil.
 */

/** As categorias cuja ficha traz giro ou prazo de resgate. */
const CATEGORIES = ['cota_fii', 'cota_fidc', 'cota_fundo', 'acao'];

const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`);
const digits = (value: unknown) => (typeof value === 'string' ? value.replace(/\D/g, '') : '');

export async function liquidityProfilesAt(date: string): Promise<Map<string, ResolvedProfile>> {
  const at = day(date);
  const valid = { validFrom: { lte: at }, OR: [{ validTo: null }, { validTo: { gte: at } }] };
  const [manualRows, fichas, versions, funds] = await Promise.all([
    prisma.instrumentLiquidityProfile.findMany({ where: valid, orderBy: { validFrom: 'asc' } }),
    prisma.instrumentProfile.findMany({
      where: { knownTo: null, category: { in: CATEGORIES }, ...valid },
      orderBy: { validFrom: 'asc' },
      select: { instrumentId: true, fields: true },
    }),
    prisma.instrumentVersion.findMany({
      where: { knownTo: null, category: { in: CATEGORIES } },
      orderBy: { validFrom: 'asc' },
      select: { instrumentId: true, issuerCnpj: true },
    }),
    prisma.fundVersion.findMany({
      where: { knownTo: null, validTo: null },
      select: {
        condominium: true,
        redemptionSettlementDays: true,
        termsDayCount: true,
        fund: { select: { cnpj: true } },
      },
    }),
  ]);

  const manual = new Map(
    manualRows.map((r) => [
      r.instrumentId,
      {
        dailyVolume: r.dailyVolume === null ? null : Number(r.dailyVolume.toString()),
        redemptionDays: r.redemptionDays,
      },
    ]),
  );
  const fundByCnpj = new Map<string, InvestedFundTerms>(
    funds.map((f) => [
      f.fund.cnpj,
      {
        condominium: f.condominium,
        redemptionSettlementDays: f.redemptionSettlementDays,
        termsDayCount: f.termsDayCount,
      },
    ]),
  );
  const fichaOf = new Map(fichas.map((f) => [f.instrumentId, f.fields as Record<string, unknown>]));
  const issuerOf = new Map(versions.map((v) => [v.instrumentId, v.issuerCnpj]));

  const result = new Map<string, ResolvedProfile>();
  const ids = new Set([...manual.keys(), ...fichaOf.keys(), ...issuerOf.keys()]);
  for (const id of ids) {
    const fields = fichaOf.get(id) ?? {};
    const cnpj = digits(fields[FUND_CNPJ_FIELD]) || issuerOf.get(id) || '';
    const registry = registryLiquidity({ fields, fund: fundByCnpj.get(cnpj) ?? null });
    const profile = resolveProfile({ manual: manual.get(id) ?? null, registry, asOf: date });
    if (profile) result.set(id, profile);
  }
  return result;
}

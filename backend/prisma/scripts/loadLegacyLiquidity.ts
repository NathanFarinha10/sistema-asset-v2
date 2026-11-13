/**
 * Carrega os dados de liquidez digitados no sistema anterior (pacote controle, seção 4): a
 * política de caixa e o giro diário médio das cotas de fundo investido. O resto (regras,
 * configurações de risco e de liquidez, zeragem, resgates) tinha 0 linhas. Entram com
 * `origem = sistema_anterior`, a data e a nota originais. Carregar duas vezes não duplica: o
 * que já tem registro do sistema anterior é pulado. A ficha sem nenhum número fica de fora.
 *
 * Uso (com o banco no ar):
 *   npm run liquidity:load-legacy -- ../docs/migracao/pacotes/controle/exportacao/dados-manuais.json
 */
import { readFileSync } from 'node:fs';

import { z } from 'zod';

import * as repository from '../../src/modules/investment/liquidity/repositories/liquidityRepository';
import { prisma } from '../../src/shared/database/prisma';

const SOURCE = 'sistema_anterior';

const fileSchema = z.object({
  formato: z.literal('sistema-asset.controle-manual'),
  fund_cash_policies: z.array(
    z.object({
      fundCnpj: z.string().regex(/^\d{14}$/),
      minCashPct: z.coerce.number(),
      cashOverride: z.coerce.number().nullable(),
      considerPlan: z.boolean(),
      updatedAt: z.string(),
    }),
  ),
  invested_fund_tags: z.array(
    z.object({
      asset_key: z.string().min(1),
      liquidez_diaria_media: z.number().nullable(),
      cotizacao_resgate: z.number().nullable(),
      liquidacao_resgate: z.number().nullable(),
    }),
  ),
});

/** O instrumento pelo ticker, pelo ISIN ou, para cota de fundo, pelo CNPJ do emissor. */
async function instrumentOf(key: string): Promise<string | null> {
  const identifier = await prisma.instrumentIdentifier.findFirst({
    where: { value: key, knownTo: null, kind: { in: ['ticker', 'isin', 'cetip'] } },
    select: { instrumentId: true },
  });
  return identifier?.instrumentId ?? null;
}

async function main(): Promise<void> {
  const [path] = process.argv.slice(2);
  if (!path) throw new Error('Uso: <caminho do dados-manuais.json>');
  const data = fileSchema.parse(JSON.parse(readFileSync(path, 'utf8')));
  const now = new Date();

  for (const policy of data.fund_cash_policies) {
    const fund = await prisma.fund.findUnique({
      where: { cnpj: policy.fundCnpj },
      select: { id: true },
    });
    if (!fund) {
      console.log(`Política de caixa: fundo ${policy.fundCnpj} fora do cadastro, pulada.`);
      continue;
    }
    const done = await prisma.fundCashPolicy.count({ where: { fundId: fund.id, source: SOURCE } });
    if (done > 0) {
      console.log(`Política de caixa de ${policy.fundCnpj}: já importada.`);
      continue;
    }
    const at = new Date(policy.updatedAt);
    await repository.setPolicy({
      fundId: fund.id,
      minCashPct: policy.minCashPct,
      cashOverride: policy.cashOverride,
      considerPlan: policy.considerPlan,
      note: `Importada do sistema anterior (fund_cash_policies), gravada lá em ${at.toISOString().slice(0, 10).split('-').reverse().join('/')}.`,
      source: SOURCE,
      validFrom: at.toISOString().slice(0, 10),
      createdAt: at,
      by: null,
      now,
    });
    console.log(`Política de caixa de ${policy.fundCnpj}: ${policy.minCashPct}% do PL.`);
  }

  for (const tag of data.invested_fund_tags) {
    const redemptionDays =
      tag.cotizacao_resgate === null || tag.liquidacao_resgate === null
        ? null
        : tag.cotizacao_resgate + tag.liquidacao_resgate;
    if (tag.liquidez_diaria_media === null && redemptionDays === null) {
      console.log(`Ficha de ${tag.asset_key}: sem giro nem prazo, nada a importar.`);
      continue;
    }
    const instrumentId = await instrumentOf(tag.asset_key);
    if (!instrumentId) {
      console.log(`Ficha de ${tag.asset_key}: instrumento fora do cadastro, pulada.`);
      continue;
    }
    const done = await prisma.instrumentLiquidityProfile.count({
      where: { instrumentId, source: SOURCE },
    });
    if (done > 0) {
      console.log(`Ficha de ${tag.asset_key}: já importada.`);
      continue;
    }
    await repository.createProfile({
      instrumentId,
      dailyVolume: tag.liquidez_diaria_media,
      redemptionDays,
      note: 'Importado do sistema anterior (invested_fund_tags), sem data de origem.',
      source: SOURCE,
      validFrom: now.toISOString().slice(0, 10),
      by: null,
      now,
    });
    console.log(`Ficha de ${tag.asset_key}: giro ${tag.liquidez_diaria_media ?? '—'} por dia.`);
  }
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());

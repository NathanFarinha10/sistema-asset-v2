import { describe, expect, it } from 'vitest';

import { dailySubmissionSchema } from '../../schemas/dailyPortfolioSchemas';
import { parseAnbimaFile } from '../../utils/anbima/parser';
import { consolidateDailyPortfolio } from '../../utils/dailyConsolidation';
import { buildPositionDraft } from '../../utils/positionDraft';

import { fileXml, fundXml } from './anbimaXml';

function portfolio() {
  const parsed = parseAnbimaFile(
    fileXml(
      fundXml({
        patliq: 100,
        valorativos: 100,
        quantidade: 100,
        lines: [{ valor: 100, op: 'C' }],
      }),
    ),
  );
  if (parsed.status === 'recusado') throw new Error('XML da amostra recusado.');
  const [fund] = parsed.funds;
  if (!fund.block) throw new Error('Carteira da amostra ausente.');
  return buildPositionDraft(
    { ...fund, block: fund.block },
    {
      fundsByCnpj: new Map(),
      correspondence: { owners: new Map(), isinsOf: new Map() },
      houseClassIsins: new Set(),
    },
  );
}

describe('consolidação diária sobre o XML', () => {
  it('preserva os valores de origem e recalcula o PL e a cota do consolidado', () => {
    const source = portfolio();
    const adjusted = consolidateDailyPortfolio(
      source,
      [
        {
          tipo: 'linha',
          ordem: source.lines[0].order,
          valor: 120,
          quantidade: 100,
          preco: 1.2,
          motivo: 'Preço conferido',
        },
      ],
      new Map(),
    );
    expect(source.block.header.patliq).toBe(100);
    expect(source.lines[0].marketValue).toBe(100);
    expect(adjusted.block.header).toMatchObject({ patliq: 120, valorativos: 120, valorcota: 1.2 });
    expect(adjusted.reconciled).toBe(true);
  });

  it('exige motivo em cada ajuste', () => {
    expect(
      dailySubmissionSchema.safeParse({
        versao: 'a'.repeat(64),
        motivo: 'Encaminhamento',
        ajustes: [{ tipo: 'retirar', ordem: 1, motivo: ' ' }],
      }).success,
    ).toBe(false);
  });
});

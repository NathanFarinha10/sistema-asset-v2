import { describe, expect, it } from 'vitest';

import {
  activeTransfers,
  addMonths,
  describeCollateral,
  effectiveLtv,
  forcedSaleDiscount,
  forcedSaleLtv,
  hasRetention,
  propertyLtv,
  releasableExcess,
  requiredCollateral,
  safeFolderUrl,
  statement,
  type Transfer,
} from '../../utils/creditCollateral';

const transfer = (
  patch: Partial<Transfer> & Pick<Transfer, 'id' | 'date' | 'amount'>,
): Transfer => ({
  note: null,
  reversesId: null,
  ...patch,
});

describe('extrato de repasses', () => {
  it('ordena por data antes de acumular: o saldo é cronológico, não da ordem de digitação', () => {
    const { lines, retained } = statement(100_000, [
      transfer({ id: 'b', date: '2026-09-01', amount: 30_000 }),
      transfer({ id: 'a', date: '2026-08-01', amount: 20_000 }),
    ]);
    expect(lines.map((l) => [l.id, l.balance])).toEqual([
      ['a', 80_000],
      ['b', 50_000],
    ]);
    expect(retained).toBe(50_000);
  });

  it('o saldo nunca fica negativo', () => {
    expect(
      statement(10_000, [transfer({ id: 'a', date: '2026-08-01', amount: 99_000 })]).retained,
    ).toBe(0);
  });

  it('o estorno anula o repasse e some do extrato', () => {
    const list = [
      transfer({ id: 'a', date: '2026-08-01', amount: 20_000 }),
      transfer({ id: 'e', date: '2026-08-02', amount: 20_000, reversesId: 'a' }),
    ];
    expect(activeTransfers(list)).toEqual([]);
    expect(statement(100_000, list).retained).toBe(100_000);
  });
});

describe('colateral necessário e excedente', () => {
  it('saldo / alvo é a garantia exigida; o que o imóvel não cobre vem do colateral', () => {
    // 700.000 / 0,70 = 1.000.000 exigidos; o imóvel cobre 800.000, faltam 200.000.
    expect(requiredCollateral(700_000, 800_000, 70)).toBe(200_000);
  });

  it('imóvel que cobre tudo não exige colateral', () => {
    expect(requiredCollateral(700_000, 2_000_000, 70)).toBe(0);
  });

  it('sem saldo ou sem laudo não há o que exigir: nulo, nunca zero', () => {
    expect(requiredCollateral(null, 800_000, 70)).toBeNull();
    expect(requiredCollateral(700_000, null, 70)).toBeNull();
    expect(releasableExcess(50_000, null)).toBeNull();
  });

  it('o excedente é o retido acima do necessário', () => {
    expect(releasableExcess(300_000, 200_000)).toBe(100_000);
    expect(releasableExcess(100_000, 200_000)).toBe(0);
  });
});

describe('LTVs', () => {
  it('imóvel, imóvel com colateral e liquidação forçada', () => {
    expect(propertyLtv(700_000, 1_000_000)).toBe(70);
    expect(effectiveLtv(700_000, 1_000_000, 400_000)).toBe(50);
    expect(forcedSaleLtv(700_000, 800_000)).toBe(87.5);
    expect(forcedSaleDiscount(1_000_000, 800_000)).toBeCloseTo(20, 10);
  });

  it('vazio é nulo, não zero', () => {
    expect(propertyLtv(700_000, null)).toBeNull();
    expect(propertyLtv(700_000, 0)).toBeNull();
    expect(forcedSaleLtv(700_000, null)).toBeNull();
    expect(effectiveLtv(null, 1_000_000, 0)).toBeNull();
    expect(effectiveLtv(700_000, null, 0)).toBeNull();
  });
});

describe('marca de retenção', () => {
  it('a marca explícita vence, mesmo com tudo devolvido', () => {
    expect(hasRetention(true, 0, 0)).toBe(true);
    expect(hasRetention(false, 50_000, 2)).toBe(false);
  });

  it('sem marca, deduz do valor e dos repasses', () => {
    expect(hasRetention(null, 0, 0)).toBe(false);
    expect(hasRetention(null, 10, 0)).toBe(true);
    expect(hasRetention(null, 0, 1)).toBe(true);
  });
});

describe('datas e link', () => {
  it('soma meses sem estourar o fim do mês', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2026-11-24', 3)).toBe('2027-02-24');
    expect(addMonths('lixo', 1)).toBeNull();
  });

  it('só http e https viram link', () => {
    expect(safeFolderUrl('javascript:alert(1)')).toBeNull();
    expect(safeFolderUrl('drive.example.com/pasta')).toBe('https://drive.example.com/pasta');
    expect(safeFolderUrl('http://x.com/a')).toBe('http://x.com/a');
    expect(safeFolderUrl('  ')).toBeNull();
  });
});

describe('o colateral como a tela lê', () => {
  it('sem parâmetros usa o alvo e a janela padrão e não tem retenção', () => {
    const view = describeCollateral(null, [], { balance: 700_000, collateralValue: 1_000_000 });
    expect(view).toMatchObject({
      hasRetention: false,
      retained: 0,
      targetLtv: 70,
      reviewMonths: 3,
      required: 0,
      releasable: 0,
      propertyLtv: 70,
      effectiveLtv: 70,
    });
  });

  it('o retido é o inicial menos os repasses, e o LTV efetivo o conta', () => {
    const view = describeCollateral(
      {
        hasRetention: true,
        initialRetained: 300_000,
        targetLtv: 70,
        reviewMonths: 6,
        nextReview: null,
      },
      [transfer({ id: 'a', date: '2026-08-01', amount: 100_000 })],
      { balance: 700_000, collateralValue: 800_000 },
    );
    expect(view.retained).toBe(200_000);
    expect(view.required).toBe(200_000);
    expect(view.releasable).toBe(0);
    expect(view.effectiveLtv).toBe(70);
    expect(view.reviewMonths).toBe(6);
  });
});

import { describe, expect, it } from 'vitest';

import { carrierClassId, classStructure, type StructureClass } from '../../utils/classStructure';
import type { ClassPosition } from '../../utils/fundSummary';

const position = (date: string, netAssets: number, quotaValue = 1): ClassPosition => ({
  positionId: `p-${date}-${netAssets}`,
  date,
  source: 'memoria_de_calculo',
  reconstruction: true,
  netAssets,
  quotaValue,
  quotaCount: netAssets / quotaValue,
  reconciled: true,
});

const cls = (
  id: string,
  kind: string,
  pos: ClassPosition | null,
  lines = 0,
  closed = false,
): StructureClass => ({ id, name: id, kind, closed, position: pos, lines });

// FII HIGH em 23/09/2026 (pacote pagina-fundo, números de aceitação), com as classes certas.
const FII_HIGH = [
  cls('senior-i', 'senior', null, 0, true),
  cls('senior-v', 'senior', position('2026-09-23', 77_186_011.54)),
  cls('sub', 'subordinada', position('2026-09-23', 36_947_116.37), 4),
  cls('mz', 'mezanino', position('2026-09-23', 40_670_843.55)),
];

describe('classe que a página abre', () => {
  it('é a que carrega a carteira, não a de maior PL (FII HIGH abre na Subordinada)', () => {
    expect(carrierClassId(FII_HIGH)).toBe('sub');
  });

  it('sem linhas em nenhuma, a de carteira mais recente; empate pelo PL', () => {
    expect(
      carrierClassId([
        cls('a', 'senior', position('2026-09-01', 10)),
        cls('b', 'senior', position('2026-09-02', 5)),
      ]),
    ).toBe('b');
    expect(
      carrierClassId([
        cls('a', 'senior', position('2026-09-02', 10)),
        cls('b', 'senior', position('2026-09-02', 50)),
      ]),
    ).toBe('b');
  });

  it('a encerrada nunca é a padrão; sem carteira, a primeira viva', () => {
    expect(carrierClassId([cls('x', 'senior', position('2026-09-30', 9), 9, true)])).toBeNull();
    expect(carrierClassId([cls('nova', 'unica', null)])).toBe('nova');
  });
});

describe('estrutura de classes e subordinação', () => {
  it('FII HIGH: subordinação de 50,14% com as classes certas', () => {
    const s = classStructure(FII_HIGH)!;
    expect(s.rows.map((r) => r.id)).toEqual(['senior-v', 'mz', 'sub']);
    expect(s.total).toBeCloseTo(154_803_971.46, 2);
    expect(s.subordination).toBeCloseTo(0.5014, 4);
    expect(s.seniorRatio).toBeCloseTo(0.4986, 4);
    expect(s.overcollateralization).toBeCloseTo(2.0056, 4);
    expect(s.cushion).toBeCloseTo(77_617_959.92, 2);
    // Só a subordinada: R$ 36.947.116,37 ÷ R$ 154.803.971,46.
    expect(s.subordinatedOnly).toBeCloseTo(0.2387, 4);
    expect(s.sameDate).toBe(true);
  });

  it('a encerrada fica de fora; classe única não tem estrutura', () => {
    expect(classStructure([cls('u', 'unica', position('2026-09-23', 10))])).toBeNull();
    expect(
      classStructure([
        cls('u', 'unica', position('2026-09-23', 10)),
        cls('velha', 'senior', position('2025-02-07', 0), 0, true),
      ]),
    ).toBeNull();
  });

  it('sem sênior, a sobrecolateralização é nula; datas diferentes ficam marcadas', () => {
    const s = classStructure([
      cls('mz', 'mezanino', position('2026-09-22', 30)),
      cls('sub', 'subordinada', position('2026-09-23', 70)),
    ])!;
    expect(s.subordination).toBe(1);
    expect(s.subordinatedOnly).toBeCloseTo(0.7, 4);
    expect(s.overcollateralization).toBeNull();
    expect(s.sameDate).toBe(false);
  });
});

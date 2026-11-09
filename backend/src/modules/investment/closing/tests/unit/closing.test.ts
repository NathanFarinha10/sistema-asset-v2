import { describe, expect, it } from 'vitest';

import { buildClosing, daysBetween, type DayPosition, type KnownClass } from '../../utils/closing';

// Os 13 testes de `fechamento.test.ts` do sistema anterior (pacote dashboard-geral).

const known = (fundId: string, fundName: string, classId = `${fundId}|`): KnownClass => ({
  fundId,
  fundName,
  classId,
  className: null,
});
const position = (fundId: string, over: Partial<DayPosition> = {}): DayPosition => ({
  classId: `${fundId}|`,
  positionId: `s-${fundId}`,
  netAssets: 1000,
  reconciled: true,
  validated: true,
  ...over,
});

describe('fechamento do dia', () => {
  it('classe sem carteira na data aparece como ausente', () => {
    const f = buildClosing(
      '2026-08-11',
      [known('111', 'FII A'), known('222', 'FII B')],
      [position('111')],
      new Map(),
      null,
    );
    const b = f.lines.find((l) => l.fundId === '222');
    expect(b?.status).toBe('ausente');
    expect(b?.positionId).toBeNull();
    expect(f.byStatus.ausente).toBe(1);
  });

  it('carteira que não conciliou aparece como divergente', () => {
    const f = buildClosing(
      '2026-08-11',
      [known('111', 'FII A')],
      [position('111', { reconciled: false })],
      new Map(),
      null,
    );
    expect(f.lines[0].status).toBe('divergente');
  });

  it('conciliada e não validada fica a validar; validada fica fechada', () => {
    const a = buildClosing(
      '2026-08-11',
      [known('111', 'A')],
      [position('111', { validated: false })],
      new Map(),
      null,
    );
    const b = buildClosing(
      '2026-08-11',
      [known('111', 'A')],
      [position('111', { validated: true })],
      new Map(),
      null,
    );
    expect(a.lines[0].status).toBe('a_validar');
    expect(b.lines[0].status).toBe('validada');
  });

  it('conta como pendente tudo que exige ação, menos o que fechou', () => {
    const f = buildClosing(
      '2026-08-11',
      [known('1', 'A'), known('2', 'B'), known('3', 'C'), known('4', 'D')],
      [position('2', { reconciled: false }), position('3', { validated: false }), position('4')],
      new Map(),
      null,
    );
    expect(f.byStatus).toEqual({ ausente: 1, divergente: 1, a_validar: 1, validada: 1 });
    expect(f.pending).toBe(3);
    expect(f.total).toBe(4);
  });

  it('ordena pelo que exige ação primeiro', () => {
    const f = buildClosing(
      '2026-08-11',
      [known('1', 'Validado'), known('2', 'Divergente'), known('3', 'Ausente')],
      [position('1'), position('2', { reconciled: false })],
      new Map(),
      null,
    );
    expect(f.lines.map((l) => l.status)).toEqual(['ausente', 'divergente', 'validada']);
  });

  it('entre ausentes, o mais parado vem primeiro', () => {
    const last = new Map([
      ['1|', '2026-08-10'],
      ['2|', '2026-07-01'],
    ]);
    const f = buildClosing(
      '2026-08-11',
      [known('1', 'Recente'), known('2', 'Parado')],
      [],
      last,
      null,
    );
    expect(f.lines[0].fundName).toBe('Parado');
    expect(f.lines[0].daysWithout).toBe(41);
    expect(f.lines[1].daysWithout).toBe(1);
  });

  it('classe que nunca teve carteira não inventa contagem de dias', () => {
    const f = buildClosing('2026-08-11', [known('1', 'Novo')], [], new Map(), null);
    expect(f.lines[0].status).toBe('ausente');
    expect(f.lines[0].lastDate).toBeNull();
    expect(f.lines[0].daysWithout).toBeNull();
  });

  it('PL recebido soma só o que chegou', () => {
    const f = buildClosing(
      '2026-08-11',
      [known('1', 'A'), known('2', 'B')],
      [position('1', { netAssets: 1_500_000 })],
      new Map(),
      null,
    );
    expect(f.receivedNetAssets).toBe(1_500_000);
  });

  it('classes do mesmo fundo são linhas independentes', () => {
    const f = buildClosing(
      '2026-08-11',
      [known('999', 'FII HIGH', 'MZ'), known('999', 'FII HIGH', 'SUB')],
      [position('999', { classId: 'MZ', positionId: 's-mz' })],
      new Map(),
      null,
    );
    expect(f.total).toBe(2);
    expect(f.lines.find((l) => l.classId === 'MZ')?.status).toBe('validada');
    expect(f.lines.find((l) => l.classId === 'SUB')?.status).toBe('ausente');
  });

  it('sem classes conhecidas, o fechamento é vazio e não quebra', () => {
    const f = buildClosing('2026-08-11', [], [], new Map(), null);
    expect([f.total, f.pending, f.receivedNetAssets]).toEqual([0, 0, 0]);
  });
});

describe('dias entre datas', () => {
  it('conta dias corridos', () => {
    expect(daysBetween('2026-08-01', '2026-08-11')).toBe(10);
    expect(daysBetween('2026-08-11', '2026-08-11')).toBe(0);
  });

  it('atravessa virada de mês e de ano', () => {
    expect(daysBetween('2026-01-28', '2026-02-03')).toBe(6);
    expect(daysBetween('2025-12-30', '2026-01-02')).toBe(3);
  });

  it('data inválida não vira NaN', () => {
    expect(daysBetween('xx', '2026-08-11')).toBe(0);
  });
});

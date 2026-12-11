import { describe, expect, it } from 'vitest';

import {
  STARTER_TEMPLATES,
  balanceCheck,
  computeStatements,
  consolidateLines,
  materializeLines,
  periodKey,
  periodLabel,
  refreshAuto,
  templateProblems,
  type EntryLine,
  type LineDef,
} from '../../utils/statements';

/** Uma apuração a partir de um modelo-base, com os valores digitados por rótulo. */
function entryOf(templateKey: string, values: Record<string, number>): EntryLine[] {
  const template = STARTER_TEMPLATES.find((t) => t.key === templateKey)!;
  return materializeLines(template.lines, {}).map((l) =>
    l.kind === 'line' && values[l.label] !== undefined
      ? { ...l, value: values[l.label], edited: true }
      : l,
  );
}

const valueOf = (lines: ReturnType<typeof computeStatements>, label: string) =>
  lines.flatMap((s) => s.lines).find((l) => l.label === label)?.value;

describe('computeStatements (regra 16)', () => {
  it('soma valor × sinal por seção, e o total é a soma dos subtotais', () => {
    const lines = entryOf('credito_privado', {
      'Juros de ativos de crédito': 1000,
      'Resultado de marcação (não realizado)': 200,
      'Constituição de PDD': 100,
      'Taxa de administração': 50,
    });
    const computed = computeStatements(lines);
    expect(valueOf(computed, 'Total de receitas')).toBe(1200);
    expect(valueOf(computed, 'Total de despesas')).toBe(-150);
    expect(valueOf(computed, 'Resultado líquido do período')).toBe(1050);
    expect(computed.find((s) => s.statement === 'dre')?.total).toBe(1050);
  });

  it('o caso do DAMA 05/2026: só a taxa de administração na DRE', () => {
    const computed = computeStatements(entryOf('fii', { 'Taxa de administração': 49117.8 }));
    expect(valueOf(computed, 'Resultado líquido do período')).toBe(-49117.8);
  });

  it('linha de cabeçalho e linha sem valor não mexem no total', () => {
    const lines: EntryLine[] = materializeLines(
      [
        {
          statement: 'dre',
          section: 'A',
          code: null,
          label: 'Título',
          kind: 'header',
          sign: 1,
          autoSource: null,
        },
        {
          statement: 'dre',
          section: 'A',
          code: null,
          label: 'X',
          kind: 'line',
          sign: 1,
          autoSource: null,
        },
        {
          statement: 'dre',
          section: 'A',
          code: null,
          label: 'Sub',
          kind: 'subtotal',
          sign: 1,
          autoSource: null,
        },
      ],
      {},
    );
    expect(computeStatements(lines)[0].total).toBe(0);
  });

  it('arredonda a centavos, sem ruído de ponto flutuante', () => {
    const lines = entryOf('multimercado', {
      'Resultado de renda fixa': 0.1,
      'Resultado de renda variável': 0.2,
    });
    expect(valueOf(computeStatements(lines), 'Total de receitas')).toBe(0.3);
  });
});

describe('balanceCheck', () => {
  const bpOf = (values: Record<string, number>) =>
    balanceCheck(computeStatements(entryOf('fii', values)).find((s) => s.statement === 'bp'));

  it('fecha com os números do DAMA 05/2026', () => {
    const check = bpOf({
      'Carteira de ativos (a mercado)': 41277977.36,
      'Valores a receber': 13789.57,
      'Valores a pagar': 102378.6,
      'Patrimônio líquido': 41189388.33,
    });
    expect(check?.closes).toBe(true);
    expect(check?.assets).toBe(41291766.93);
    expect(check?.liabilities).toBe(102378.6);
    expect(check?.difference).toBe(0);
  });

  it('aponta a diferença quando o balanço não fecha', () => {
    const check = bpOf({ 'Carteira de ativos (a mercado)': 100, 'Patrimônio líquido': 90 });
    expect(check?.closes).toBe(false);
    expect(check?.difference).toBe(10);
  });

  it('não há conferência sem balanço', () => {
    expect(balanceCheck(undefined)).toBe(null);
    const dre = computeStatements(entryOf('fii', {})).find((s) => s.statement === 'dre');
    expect(balanceCheck(dre)).toBe(null);
  });
});

describe('consolidateLines', () => {
  const may = entryOf('fii', {
    'Receita de aluguéis': 100,
    'Taxa de administração': 10,
    'Carteira de ativos (a mercado)': 1000,
    'Patrimônio líquido': 1000,
  });
  const june = entryOf('fii', {
    'Receita de aluguéis': 150,
    'Taxa de administração': 20,
    'Carteira de ativos (a mercado)': 1200,
    'Patrimônio líquido': 1200,
  });

  it('a DRE soma os meses', () => {
    const lines = consolidateLines([may, june], 'dre');
    const computed = computeStatements(lines);
    expect(valueOf(computed, 'Receita de aluguéis')).toBe(250);
    expect(valueOf(computed, 'Resultado líquido do período')).toBe(220);
  });

  it('o balanço vale o do último mês, não a soma', () => {
    const lines = consolidateLines([may, june], 'bp');
    const computed = computeStatements(lines);
    expect(valueOf(computed, 'Patrimônio líquido')).toBe(1200);
    expect(valueOf(computed, 'Total do ativo')).toBe(1200);
  });

  it('casa as linhas por nome, não por posição, quando o modelo mudou', () => {
    const changed: LineDef[] = [
      {
        statement: 'dre',
        section: 'Receitas',
        code: null,
        label: 'Nova receita',
        kind: 'line',
        sign: 1,
        autoSource: null,
      },
      {
        statement: 'dre',
        section: 'Receitas',
        code: null,
        label: 'Receita de aluguéis',
        kind: 'line',
        sign: 1,
        autoSource: null,
      },
      {
        statement: 'dre',
        section: 'Receitas',
        code: null,
        label: 'Total de receitas',
        kind: 'subtotal',
        sign: 1,
        autoSource: null,
      },
    ];
    const july = materializeLines(changed, {}).map((l) =>
      l.label === 'Receita de aluguéis' ? { ...l, value: 30, edited: true } : l,
    );
    const computed = computeStatements(consolidateLines([may, july], 'dre'));
    expect(valueOf(computed, 'Receita de aluguéis')).toBe(130);
    expect(valueOf(computed, 'Nova receita')).toBe(0);
  });

  it('sem apuração, não há consolidado', () => {
    expect(consolidateLines([], 'dre')).toEqual([]);
  });
});

describe('períodos', () => {
  it('agrupa a competência por trimestre, semestre e ano', () => {
    expect(periodKey('2026-05', 'mensal')).toBe('2026-05');
    expect(periodKey('2026-05', 'trimestral')).toBe('2026-T2');
    expect(periodKey('2026-07', 'semestral')).toBe('2026-S2');
    expect(periodKey('2026-12', 'anual')).toBe('2026');
  });

  it('rotula o mês por extenso curto', () => {
    expect(periodLabel('2026-05', 'mensal')).toBe('mai/26');
    expect(periodLabel('2026-T2', 'trimestral')).toBe('2026-T2');
  });
});

describe('materializeLines e refreshAuto', () => {
  const template = STARTER_TEMPLATES[0].lines;

  it('começa na sugestão e deixa subtotal e total sem valor', () => {
    const lines = materializeLines(template, { pl_final: 500, a_pagar: 40 });
    const pl = lines.find((l) => l.label === 'Patrimônio líquido')!;
    expect(pl.value).toBe(500);
    expect(pl.autoValue).toBe(500);
    expect(pl.edited).toBe(false);
    expect(lines.find((l) => l.kind === 'subtotal')!.value).toBe(0);
  });

  it('sem sugestão, a linha começa em zero e a sugestão fica vazia', () => {
    const pl = materializeLines(template, {}).find((l) => l.label === 'Patrimônio líquido')!;
    expect(pl.value).toBe(0);
    expect(pl.autoValue).toBe(null);
  });

  it('a linha editada mantém o valor; a não editada acompanha a sugestão nova', () => {
    const first = materializeLines(template, { pl_final: 500, a_pagar: 40 }).map((l) =>
      l.label === 'Valores a pagar' ? { ...l, value: 45, edited: true } : l,
    );
    const next = refreshAuto(first, { pl_final: 520, a_pagar: 41 });
    expect(next.find((l) => l.label === 'Patrimônio líquido')!.value).toBe(520);
    const payables = next.find((l) => l.label === 'Valores a pagar')!;
    expect(payables.value).toBe(45);
    expect(payables.autoValue).toBe(41);
  });
});

describe('modelos-base e templateProblems', () => {
  it('os três modelos-base são válidos e têm DRE, fluxo e balanço', () => {
    expect(STARTER_TEMPLATES.length).toBe(3);
    for (const template of STARTER_TEMPLATES) {
      expect(templateProblems(template.lines)).toEqual([]);
      const kinds = new Set(template.lines.map((l) => l.statement));
      expect([...kinds].sort()).toEqual(['bp', 'dfc', 'dre']);
    }
  });

  it('recusa subtotal sem linhas e total duplicado', () => {
    const lines: LineDef[] = [
      {
        statement: 'dre',
        section: 'A',
        code: null,
        label: 'Sub',
        kind: 'subtotal',
        sign: 1,
        autoSource: null,
      },
      {
        statement: 'dre',
        section: 'B',
        code: null,
        label: 'T1',
        kind: 'total',
        sign: 1,
        autoSource: null,
      },
      {
        statement: 'dre',
        section: 'B',
        code: null,
        label: 'T2',
        kind: 'total',
        sign: 1,
        autoSource: null,
      },
    ];
    expect(templateProblems(lines).length).toBe(2);
  });
});

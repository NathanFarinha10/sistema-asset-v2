import { describe, expect, it } from 'vitest';

import {
  CONFERENCE_TOLERANCE,
  flowRowOf,
  planEquityImport,
  type LegacyEquityExport,
  type LegacyProjectRecord,
} from '../../utils/legacyImport';

const project = (over: Partial<LegacyProjectRecord> = {}): LegacyProjectRecord => ({
  projectId: 'p1',
  name: 'Santuá',
  code: '6.3',
  city: 'Goiânia',
  state: 'GO',
  phase: 'obras',
  vgv: 92_640_977.64,
  totalCost: 60_000_000,
  units: 200,
  startDate: '2021-12-01',
  ...over,
});

const base = (over: Partial<LegacyEquityExport> = {}): LegacyEquityExport => ({
  referenceDate: '2026-11-24',
  projects: [project()],
  flowRows: [],
  movements: [],
  valuations: [],
  measurements: [],
  projections: [],
  ...over,
});

const codes = (plan: ReturnType<typeof planEquityImport>) => plan.findings.map((f) => f.code);

describe('projetos', () => {
  it('entra pelo código da planilha, com os dados da fonte', () => {
    const plan = planEquityImport(base());
    expect(plan.projects).toHaveLength(1);
    expect(plan.projects[0]).toMatchObject({
      code: '6.3',
      name: 'Santuá',
      facts: { phase: 'obras', vgv: 92_640_977.64, units: 200, city: 'Goiânia', state: 'GO' },
    });
    expect(plan.counts.projects).toBe(1);
  });

  it('sem código não casa com o cadastro: pendência, e o projeto não entra', () => {
    const plan = planEquityImport(base({ projects: [project({ code: null })] }));
    expect(plan.projects).toHaveLength(0);
    expect(codes(plan)).toEqual(['projeto_sem_codigo']);
  });

  it('código repetido tira os dois: o código não diz qual é o projeto', () => {
    const plan = planEquityImport(
      base({
        projects: [project(), project({ projectId: 'p2', name: 'Outro Santuá', code: '6.3' })],
      }),
    );
    expect(plan.projects).toHaveLength(0);
    expect(codes(plan)).toContain('codigo_repetido');
  });

  it('ticket médio abaixo de R$ 1.000 acusa valor em milhares sem multiplicar', () => {
    // O VGV em milhares entra mil vezes menor (armadilha 13 do pacote).
    const plan = planEquityImport(base({ projects: [project({ vgv: 92_640.98, units: 200 })] }));
    expect(codes(plan)).toContain('escala_suspeita');
    expect(codes(planEquityImport(base()))).not.toContain('escala_suspeita');
  });

  it('zero em VGV, custo ou unidades é ausência: grava nulo, nunca um zero que parece medida', () => {
    // SPE Retiro e Nova Suíça vêm da planilha com VGV 0.
    const plan = planEquityImport(
      base({ projects: [project({ vgv: 0, totalCost: 0, units: 0 })] }),
    );
    expect(plan.projects[0].facts).toMatchObject({ vgv: null, totalCost: null, units: null });
  });

  it('dado de projeto sem unidades não acusa escala nem inventa ticket', () => {
    const plan = planEquityImport(base({ projects: [project({ units: null })] }));
    expect(codes(plan)).not.toContain('escala_suspeita');
  });
});

describe('fluxo por rubrica', () => {
  it('só mês de verdade entra: as linhas de total da aba não somam com os meses', () => {
    // As abas da planilha trazem totais nas linhas 512 e 513.
    const plan = planEquityImport(
      base({
        flowRows: [
          { projectId: 'p1', row: flowRowOf('2025-01', { unitRevenue: 100 }) },
          { projectId: 'p1', row: flowRowOf('Total', { unitRevenue: 99_999 }) },
          { projectId: 'p1', row: flowRowOf('2025-13', { unitRevenue: 5 }) },
        ],
      }),
    );
    expect(plan.projects[0].flowRows.map((r) => r.month)).toEqual(['2025-01']);
    expect(codes(plan).filter((c) => c === 'mes_invalido')).toHaveLength(2);
  });

  it('a linha-modelo de 2004 com um centésimo de centavo não ancora a série', () => {
    const plan = planEquityImport(
      base({
        flowRows: [
          { projectId: 'p1', row: flowRowOf('2004-02', { unitRevenue: 0.001 }) },
          { projectId: 'p1', row: flowRowOf('2023-01', { unitRevenue: 1000 }) },
        ],
      }),
    );
    expect(plan.projects[0].flowRows.map((r) => r.month)).toEqual(['2023-01']);
    expect(codes(plan)).toContain('linha_de_ruido');
  });

  it('o mês vazio de verdade fica (a planilha traz meses em branco no fim)', () => {
    const plan = planEquityImport(
      base({ flowRows: [{ projectId: 'p1', row: flowRowOf('2026-01') }] }),
    );
    expect(plan.projects[0].flowRows).toHaveLength(1);
  });

  it('a linha com marco não é ruído, mesmo com valores pequenos', () => {
    const plan = planEquityImport(
      base({
        flowRows: [{ projectId: 'p1', row: flowRowOf('2025-04', { event: 'Entrega', land: 0 }) }],
      }),
    );
    expect(plan.projects[0].flowRows).toHaveLength(1);
  });

  it('mês repetido é pendência: só o primeiro entra, e nada se soma em silêncio', () => {
    const plan = planEquityImport(
      base({
        flowRows: [
          { projectId: 'p1', row: flowRowOf('2025-01', { unitRevenue: 100 }) },
          { projectId: 'p1', row: flowRowOf('2025-01', { unitRevenue: 200 }) },
        ],
      }),
    );
    expect(plan.projects[0].flowRows).toHaveLength(1);
    expect(plan.projects[0].flowRows[0].unitRevenue).toBe(100);
    expect(codes(plan)).toContain('mes_repetido');
  });

  it('entra em ordem de calendário', () => {
    const plan = planEquityImport(
      base({
        flowRows: [
          { projectId: 'p1', row: flowRowOf('2025-03', { unitRevenue: 1 }) },
          { projectId: 'p1', row: flowRowOf('2025-01', { unitRevenue: 1 }) },
        ],
      }),
    );
    expect(plan.projects[0].flowRows.map((r) => r.month)).toEqual(['2025-01', '2025-03']);
  });

  it('dado de projeto desconhecido vira pendência, não erro', () => {
    const plan = planEquityImport(
      base({ flowRows: [{ projectId: 'zzz', row: flowRowOf('2025-01', { unitRevenue: 1 }) }] }),
    );
    expect(codes(plan)).toContain('projeto_desconhecido');
    expect(plan.counts.flowRows).toBe(0);
  });

  it('parcela que não soma o total é avisada (vale o total)', () => {
    const plan = planEquityImport(
      base({
        flowRows: [
          {
            projectId: 'p1',
            row: flowRowOf('2025-01', {
              constructionCost: -100,
              constructionFee: -30,
              construction: -50,
            }),
          },
        ],
      }),
    );
    expect(codes(plan)).toContain('parcela_nao_soma_o_total');
  });
});

describe('aportes e distribuições', () => {
  it('só até a data do arquivo: distribuição projetada para 2045 é projeção, não movimento', () => {
    const plan = planEquityImport(
      base({
        movements: [
          { projectId: 'p1', date: '2026-07-01', kind: 'aporte', value: 1000, note: null },
          { projectId: 'p1', date: '2045-12-01', kind: 'distribuicao', value: 9_999, note: null },
        ],
      }),
    );
    expect(plan.projects[0].movements).toHaveLength(1);
    expect(codes(plan)).toContain('movimento_apos_a_referencia');
  });

  it('valor zero, negativo ou data inválida não entra', () => {
    const plan = planEquityImport(
      base({
        movements: [
          { projectId: 'p1', date: '2026-01-01', kind: 'aporte', value: 0, note: null },
          { projectId: 'p1', date: '2026-01-01', kind: 'aporte', value: -5, note: null },
          { projectId: 'p1', date: 'ontem', kind: 'aporte', value: 5, note: null },
        ],
      }),
    );
    expect(plan.projects[0].movements).toHaveLength(0);
    expect(codes(plan).filter((c) => c === 'movimento_invalido')).toHaveLength(3);
  });

  it('entra em ordem de data, aporte antes de distribuição no mesmo dia', () => {
    const plan = planEquityImport(
      base({
        movements: [
          { projectId: 'p1', date: '2026-01-01', kind: 'distribuicao', value: 1, note: null },
          { projectId: 'p1', date: '2025-01-01', kind: 'aporte', value: 1, note: null },
          { projectId: 'p1', date: '2026-01-01', kind: 'aporte', value: 1, note: null },
        ],
      }),
    );
    expect(plan.projects[0].movements.map((m) => `${m.date}|${m.kind}`)).toEqual([
      '2025-01-01|aporte',
      '2026-01-01|aporte',
      '2026-01-01|distribuicao',
    ]);
  });
});

describe('marcações', () => {
  it('a marcação é a 100% do projeto, nunca a fatia do fundo', () => {
    const plan = planEquityImport(
      base({
        valuations: [
          {
            projectId: 'p1',
            date: '2023-12-01',
            method: 'laudo',
            value: 3_350_000,
            note: 'Valor Ativo RSM (100% do projeto)',
          },
        ],
      }),
    );
    expect(plan.projects[0].valuations[0]).toMatchObject({
      basis: 'projeto_100',
      value: 3_350_000,
    });
  });

  it('método fora da lista não entra', () => {
    const plan = planEquityImport(
      base({
        valuations: [
          { projectId: 'p1', date: '2023-12-01', method: 'chute', value: 1, note: null },
        ],
      }),
    );
    expect(plan.projects[0].valuations).toHaveLength(0);
    expect(codes(plan)).toContain('metodo_de_marcacao_invalido');
  });

  it('duas marcações do mesmo método e dia: a segunda não sobrescreve em silêncio', () => {
    const plan = planEquityImport(
      base({
        valuations: [
          { projectId: 'p1', date: '2023-12-01', method: 'laudo', value: 100, note: null },
          { projectId: 'p1', date: '2023-12-01', method: 'laudo', value: 200, note: null },
        ],
      }),
    );
    expect(plan.projects[0].valuations).toHaveLength(1);
    expect(plan.projects[0].valuations[0].value).toBe(100);
    expect(codes(plan)).toContain('marcacao_repetida');
  });

  it('o mesmo dia com métodos diferentes são duas marcações', () => {
    const plan = planEquityImport(
      base({
        valuations: [
          { projectId: 'p1', date: '2023-12-01', method: 'laudo', value: 100, note: null },
          { projectId: 'p1', date: '2023-12-01', method: 'dcf', value: 200, note: null },
        ],
      }),
    );
    expect(plan.projects[0].valuations).toHaveLength(2);
  });
});

describe('medições', () => {
  it('avanço fora de 0 a 100 fica vazio, com pendência', () => {
    const plan = planEquityImport(
      base({
        measurements: [
          {
            projectId: 'p1',
            date: '2026-07-01',
            constructionPct: 31.28,
            salesPct: 140,
            accumulatedRevenue: 1,
            accumulatedCost: null,
          },
        ],
      }),
    );
    expect(plan.projects[0].measurements[0]).toMatchObject({
      constructionPct: 31.28,
      salesPct: null,
    });
    expect(codes(plan)).toContain('medicao_fora_de_escala');
  });
});

describe('conferência das rubricas contra a projeção da planilha', () => {
  const flow = [
    {
      projectId: 'p1',
      row: flowRowOf('2025-01', { constructionCost: -300, financingDrawdown: 100 }),
    },
    { projectId: 'p1', row: flowRowOf('2025-02', { unitRevenue: 500 }) },
  ];

  it('as rubricas que reproduzem a projeção passam, com a diferença à mostra', () => {
    const plan = planEquityImport(
      base({
        flowRows: flow,
        projections: [
          { projectId: 'p1', month: '2025-01', beforeFinancing: -300, afterFinancing: -200 },
          { projectId: 'p1', month: '2025-02', beforeFinancing: 500, afterFinancing: 500 },
        ],
      }),
    );
    expect(plan.conference).toEqual([{ projectCode: '6.3', months: 2, maxDifference: 0 }]);
    expect(codes(plan)).not.toContain('rubrica_nao_reproduz_a_projecao');
  });

  it('o centavo de arredondamento da planilha não é pendência', () => {
    const plan = planEquityImport(
      base({
        flowRows: flow,
        projections: [
          { projectId: 'p1', month: '2025-01', beforeFinancing: -300.03, afterFinancing: -200 },
          { projectId: 'p1', month: '2025-02', beforeFinancing: 500, afterFinancing: 500 },
        ],
      }),
    );
    expect(plan.conference[0].maxDifference).toBeLessThanOrEqual(CONFERENCE_TOLERANCE);
    expect(codes(plan)).not.toContain('rubrica_nao_reproduz_a_projecao');
  });

  it('a diferença real é pendência e diz o tamanho', () => {
    const plan = planEquityImport(
      base({
        flowRows: flow,
        projections: [
          { projectId: 'p1', month: '2025-01', beforeFinancing: -300, afterFinancing: -200 },
          { projectId: 'p1', month: '2025-02', beforeFinancing: 650, afterFinancing: 500 },
        ],
      }),
    );
    expect(plan.conference[0].maxDifference).toBeCloseTo(150);
    expect(codes(plan)).toContain('rubrica_nao_reproduz_a_projecao');
  });

  it('mês que a planilha tem e as rubricas não tem conta como diferença', () => {
    const plan = planEquityImport(
      base({
        flowRows: flow,
        projections: [
          { projectId: 'p1', month: '2025-03', beforeFinancing: 100, afterFinancing: 100 },
        ],
      }),
    );
    expect(plan.conference[0].maxDifference).toBe(100);
  });

  it('sem projeção da planilha não há o que conferir', () => {
    expect(planEquityImport(base({ flowRows: flow })).conference).toEqual([]);
  });
});

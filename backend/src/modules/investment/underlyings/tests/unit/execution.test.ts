import { describe, expect, it } from 'vitest';

import {
  activeMarkers,
  currentStage,
  cycleOfStage,
  daysBetween,
  daysInStage,
  executionFlow,
  executionStatus,
  ORDINARY_STAGES,
  stageLabel,
  stagesOfCycle,
  targetDaysOf,
  type ExecutionMarker,
} from '../../utils/execution';

/** Portado de `tests/cci-execucao.test.ts` do sistema anterior (pacote gestao-de-ccis). */
const TODAY = '2026-09-22';

const step = (flow: ReturnType<typeof executionFlow>, key: string) => {
  const found = flow.find((item) => item.key === key);
  if (!found) throw new Error(`etapa ${key} não veio no fluxo`);
  return found;
};

const marker = (stage: string, date: string | null, extra: Partial<ExecutionMarker> = {}) => ({
  stage,
  date,
  ...extra,
});

describe('ciclo derivado da etapa', () => {
  it('sem etapa, a CCI está fora de execução', () => {
    expect(cycleOfStage(null)).toBe('none');
    expect(cycleOfStage('')).toBe('none');
  });

  it('etapa do rito é execução extrajudicial; judicial e negociação são caminhos próprios', () => {
    expect(cycleOfStage('notificacao')).toBe('ordinary');
    expect(cycleOfStage('leilao2')).toBe('ordinary');
    expect(cycleOfStage('judicial')).toBe('judicial');
    expect(cycleOfStage('negociacao')).toBe('negotiation');
  });

  it('texto que não é etapa não inventa ciclo', () => {
    // Situação antiga digitada à mão ("renegociado") desenharia um fluxo de sete etapas com
    // nenhuma delas atual, pior do que não desenhar nada.
    expect(cycleOfStage('renegociado')).toBe('none');
    expect(executionStatus('renegociado', [], TODAY).outsideFlow).toBe('renegociado');
  });

  it('cada ciclo oferece só as suas etapas', () => {
    expect(stagesOfCycle('ordinary')).toHaveLength(7);
    expect(stagesOfCycle('judicial').map((stage) => stage.key)).toEqual(['judicial']);
    expect(stagesOfCycle('none')).toEqual([]);
  });
});

describe('dias e meta', () => {
  it('a contagem é em dias corridos', () => {
    expect(daysBetween('2026-09-01', '2026-09-22')).toBe(21);
    expect(daysBetween('2026-09-22', '2026-09-22')).toBe(0);
    expect(daysBetween('lixo', '2026-09-22')).toBeNull();
  });

  it('os dias na etapa contam desde o último marco', () => {
    const markers = [marker('docs', '2026-08-01'), marker('notificacao', '2026-09-01')];
    expect(daysInStage(markers, TODAY)).toBe(21);
  });

  it('sem marco datado a resposta é "não sei", nunca um número de outra etapa', () => {
    expect(daysInStage([], TODAY)).toBeNull();
    // A carga do sistema anterior trouxe a etapa, mas nenhum marco (12 CCIs em execução, 0 datas).
    expect(daysInStage([marker('notificacao', null)], TODAY)).toBeNull();
    expect(executionStatus('notificacao', [marker('notificacao', null)], TODAY).days).toBeNull();
  });

  it('etapa sem marco correspondente não vira número', () => {
    // Mudar a etapa sem registrar o marco mediria a nova a partir da entrada na anterior.
    const markers = [marker('docs', '2026-08-01')];
    expect(executionStatus('notificacao', markers, TODAY).days).toBeNull();
    expect(executionStatus('docs', markers, TODAY).days).toBe(52);
  });

  it('a meta é por etapa, e o marco final não tem meta', () => {
    expect(targetDaysOf('docs')).toBe(5);
    expect(targetDaysOf('judicial')).toBe(365);
    expect(targetDaysOf('estoque')).toBeNull();
    expect(targetDaysOf('nada')).toBeNull();
  });
});

describe('marcos que valem', () => {
  it('o estorno tira o marco que ele anula, e os dois somem da conta', () => {
    const markers: ExecutionMarker[] = [
      marker('docs', '2026-08-01', { id: 'a' }),
      marker('notificacao', '2026-09-01', { id: 'b' }),
      marker('notificacao', null, { id: 'c', reversesId: 'b' }),
    ];
    expect(activeMarkers(markers).map((m) => m.stage)).toEqual(['docs']);
    expect(currentStage(markers)).toBe('docs');
  });

  it('o marco sem data vem antes de qualquer marco datado', () => {
    const markers = [marker('judicial', '2026-09-01'), marker('notificacao', null)];
    expect(currentStage(markers)).toBe('judicial');
  });

  it('sem marco, não há etapa atual', () => {
    expect(currentStage([])).toBeNull();
  });
});

describe('fluxo do rito ordinário', () => {
  const history = [
    marker('docs', '2026-07-01'),
    marker('notificacao', '2026-07-10'),
    marker('consolidacao', '2026-09-01'),
  ];
  const flow = executionFlow(history, TODAY);

  it('as sete etapas aparecem, em ordem', () => {
    expect(flow.map((item) => item.key)).toEqual(ORDINARY_STAGES.map((stage) => stage.key));
    expect(flow.map((item) => item.index)).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });

  it('o que passou é "done", a etapa da CCI é "current" e o resto é "pending"', () => {
    expect(step(flow, 'docs').state).toBe('done');
    expect(step(flow, 'consolidacao').state).toBe('current');
    expect(step(flow, 'leilao1').state).toBe('pending');
  });

  it('etapa concluída mostra quanto durou; a atual, quanto já leva', () => {
    expect(step(flow, 'docs').days).toBe(9);
    expect(step(flow, 'notificacao').days).toBe(53);
    expect(step(flow, 'consolidacao').days).toBe(21);
  });

  it('estouro é passar da meta, e só', () => {
    // docs levou 9 dias para uma meta de 5; notificação, 53 para 30.
    expect(step(flow, 'docs').overTarget).toBe(true);
    expect(step(flow, 'notificacao').overTarget).toBe(true);
    // consolidação está em 21 de 30: ainda dentro.
    expect(step(flow, 'consolidacao').overTarget).toBe(false);
  });

  it('etapa nunca visitada não tem data nem contagem', () => {
    const never = step(flow, 'leiloeiro');
    expect(never.since).toBeNull();
    expect(never.days).toBeNull();
    expect(never.overTarget).toBe(false);
  });

  it('o estoque é marco de finalização: sem dias e sem meta', () => {
    const end = executionFlow([...history, marker('estoque', '2026-09-10')], TODAY);
    const stock = step(end, 'estoque');
    expect(stock.state).toBe('current');
    expect(stock.days).toBeNull();
    expect(stock.targetDays).toBeNull();
  });

  it('etapa revisitada conta da última entrada', () => {
    // Voltar para a notificação depois de consolidar reabre o relógio.
    const roundTrip = [
      marker('notificacao', '2026-01-01'),
      marker('consolidacao', '2026-03-01'),
      marker('notificacao', '2026-09-12'),
    ];
    const revisited = executionFlow(roundTrip, TODAY);
    expect(step(revisited, 'notificacao').since).toBe('2026-09-12');
    expect(step(revisited, 'notificacao').days).toBe(10);
  });

  it('a ordem do histórico não importa: ele é ordenado por data', () => {
    const shuffled = executionFlow([...history].reverse(), TODAY);
    expect(shuffled.map((item) => item.days)).toEqual(flow.map((item) => item.days));
  });
});

describe('caminhos fora do rito', () => {
  it('judicial mostra só o próprio cartão, com a meta dele', () => {
    const flow = executionFlow([marker('judicial', '2026-09-01')], TODAY);
    expect(flow).toHaveLength(1);
    expect(flow[0].index).toBeNull();
    expect(flow[0].targetDays).toBe(365);
    expect(flow[0].days).toBe(21);
    expect(flow[0].overTarget).toBe(false);
  });

  it('fora de execução não há fluxo', () => {
    expect(executionFlow([], TODAY)).toEqual([]);
  });
});

describe('resumo da situação', () => {
  it('dentro da meta não reporta atraso', () => {
    const status = executionStatus('consolidacao', [marker('consolidacao', '2026-09-01')], TODAY);
    expect(status.cycle).toBe('ordinary');
    expect(status.stageLabel).toBe(stageLabel('consolidacao'));
    expect(status.days).toBe(21);
    expect(status.targetDays).toBe(30);
    expect(status.overBy).toBeNull();
  });

  it('acima da meta reporta o excedente, não o total', () => {
    const status = executionStatus('notificacao', [marker('notificacao', '2026-07-01')], TODAY);
    expect(status.days).toBe(83);
    expect(status.overBy).toBe(53);
  });

  it('sem execução, o rótulo diz isso', () => {
    const status = executionStatus(null, [], TODAY);
    expect(status.cycle).toBe('none');
    expect(status.stage).toBeNull();
    expect(status.stageLabel).toBe('Sem execução');
  });
});

import { describe, expect, it } from 'vitest';

import type { PendencyDraft } from '../../utils/fromLoadReports';
import { planPendencySync } from '../../utils/syncPlan';

const draft = (kind: PendencyDraft['kind'], discriminator: string): PendencyDraft => ({
  kind,
  subjectType: 'fundo',
  subjectId: null,
  subjectLabel: discriminator,
  fundId: null,
  details: {},
  area: 'backoffice',
  dedupeKey: `${kind}|${discriminator}`,
  origin: 'teste',
});

describe('sincronizar achados com a fila', () => {
  it('achado novo abre item com prazo em dias úteis e a prioridade do tipo', () => {
    const plan = planPendencySync([draft('arquivo_recusado', 'sha-1')], [], {
      today: '2026-11-19',
      covers: () => true,
    });
    // 20/11 é feriado: 1 dia útil depois de 19/11 é 23/11 (segunda).
    expect(plan.create).toMatchObject([
      { kind: 'arquivo_recusado', priority: 'HIGH', dueDate: '2026-11-23' },
    ]);
  });

  it('o mesmo achado não abre outro item: vira reencontro', () => {
    const plan = planPendencySync(
      [draft('fundo_sem_gestora', '66940344000199'), draft('fundo_sem_gestora', '66940344000199')],
      [{ id: 'q-1', kind: 'fundo_sem_gestora', dedupeKey: 'fundo_sem_gestora|66940344000199' }],
      { today: '2026-11-04', covers: () => true },
    );
    expect(plan.create).toEqual([]);
    expect(plan.reencounter.map((r) => r.id)).toEqual(['q-1']);
  });

  it('o que sumiu fecha, só dentro do que a regra cobre', () => {
    const open = [
      { id: 'q-cadastro', kind: 'emissor_sem_nome', dedupeKey: 'emissor_sem_nome|1' },
      { id: 'q-ingestao', kind: 'linha_sem_par', dedupeKey: 'linha_sem_par|x' },
    ];
    const plan = planPendencySync([], open, {
      today: '2026-11-04',
      covers: (item) => item.kind === 'emissor_sem_nome',
    });
    expect(plan.close.map((c) => c.id)).toEqual(['q-cadastro']);
  });
});

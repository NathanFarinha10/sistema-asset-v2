import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { ManagerScope } from '@shared/domain/managerScope';

/** O cadastro em memória: de que gestora (CNPJ) é cada fundo. `null` = a ficha não informa. */
const world = vi.hoisted(() => ({ managers: new Map<string, string | null>() }));

const repository = vi.hoisted(() => ({
  funds: vi.fn(),
  currentSettings: vi.fn(),
  lastRuns: vi.fn(),
  listBreaches: vi.fn(),
  findBreach: vi.fn(),
  rulesAt: vi.fn(),
  latestPortfolio: vi.fn(),
  listRules: vi.fn(),
  findRule: vi.fn(),
  endRule: vi.fn(),
  userNames: vi.fn(),
  closeOrphanBreaches: vi.fn(),
  addEvent: vi.fn(),
}));
vi.mock('../../repositories/complianceRepository', () => repository);

const approvals = vi.hoisted(() => ({
  openApprovalRequest: vi.fn(),
  pendingApprovalKeys: vi.fn(),
}));
vi.mock('@shared/database/approvalRequests', () => approvals);

vi.mock('@shared/database/managerScope', async () => {
  const domain = await import('@shared/domain/managerScope');
  const { AppError } = await import('@shared/errors');
  const allowed = (scope: ManagerScope, fundId: string) =>
    domain.managerInScope(scope, world.managers.get(fundId) ?? null);
  return {
    fundIdsInScope: async (scope: ManagerScope) =>
      scope.all ? null : new Set([...world.managers.keys()].filter((id) => allowed(scope, id))),
    assertFundsInScope: async (scope: ManagerScope, fundIds: readonly string[]) => {
      const outside = fundIds.some((id) => world.managers.has(id) && !allowed(scope, id));
      if (outside) {
        throw new AppError(domain.FUND_OUT_OF_SCOPE_MESSAGE, 403, { code: 'FORA_DA_GESTORA' });
      }
    },
  };
});

import { complianceService } from '../../services/complianceService';

const FUND_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const FUND_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const CLASS_A = 'a1a1a1a1-a1a1-4a1a-8a1a-a1a1a1a1a1a1';
const CLASS_B = 'b1b1b1b1-b1b1-4b1b-8b1b-b1b1b1b1b1b1';
const CNPJ_A = '11111111000111';
const CNPJ_B = '22222222000122';
const NOW = new Date('2026-12-16T15:00:00.000Z');
const REASON = 'Motivo com mais de dez caracteres';

const scopeOfA: ManagerScope = { userId: 'u1', all: false, managerCnpjs: [CNPJ_A] };
const scopeAll: ManagerScope = { userId: 'u2', all: true, managerCnpjs: [] };
const scopeNone: ManagerScope = { userId: 'u3', all: false, managerCnpjs: [] };

async function code(promise: Promise<unknown>): Promise<string | undefined> {
  try {
    await promise;
  } catch (error) {
    return (error as { code?: string }).code;
  }
  return undefined;
}

/** Os fundos que as bases (linhas do overview) cobrem. */
const fundsOf = (rows: { scope: { fundId: string } }[]) => rows.map((r) => r.scope.fundId);

const breach = (fundId: string) => ({
  id: `breach-${fundId}`,
  fundId,
  classId: null,
  scopeKey: fundId === FUND_A ? `classe:${CLASS_A}` : `classe:${CLASS_B}`,
  status: 'aberto',
  closedBy: null,
  exceptionBy: null,
  events: [],
  ruleName: 'Limite por emissor',
  source: 'regulamento',
  direction: 'max',
  limitPct: 10,
  actual: 12,
  severity: 'bloqueante',
  firstDate: new Date('2026-12-10T00:00:00.000Z'),
});

const rule = (fundId: string) => ({
  id: `rule-${fundId}`,
  fundId,
  validFrom: new Date('2026-01-01T00:00:00.000Z'),
  validTo: null,
  createdBy: null,
  endedBy: null,
});

beforeEach(() => {
  vi.resetAllMocks();
  world.managers = new Map([
    [FUND_A, CNPJ_A],
    [FUND_B, CNPJ_B],
  ]);
  repository.funds.mockResolvedValue([
    {
      fundId: FUND_A,
      fundName: 'Fundo A',
      typeCode: null,
      classes: [{ classId: CLASS_A, className: 'Sênior' }],
    },
    {
      fundId: FUND_B,
      fundName: 'Fundo B',
      typeCode: null,
      classes: [{ classId: CLASS_B, className: 'Sênior' }],
    },
  ]);
  repository.currentSettings.mockResolvedValue(new Map());
  repository.lastRuns.mockResolvedValue(new Map());
  repository.listBreaches.mockResolvedValue([]);
  repository.rulesAt.mockResolvedValue([]);
  repository.latestPortfolio.mockResolvedValue(null);
  repository.listRules.mockResolvedValue([]);
  repository.userNames.mockResolvedValue(new Map());
  repository.closeOrphanBreaches.mockResolvedValue(0);
  approvals.pendingApprovalKeys.mockResolvedValue(new Map());
});

describe('enquadramento: visão geral por gestora', () => {
  it('só as bases dos fundos da gestora, com os rompimentos pedidos já filtrados', async () => {
    const rows = await complianceService.overview(scopeOfA, NOW);

    expect(fundsOf(rows)).toEqual([FUND_A]);
    expect(repository.listBreaches).toHaveBeenCalledWith({ fundIds: [FUND_A] });
  });

  it('quem vê todas as gestoras recebe todos os fundos, sem filtro', async () => {
    const rows = await complianceService.overview(scopeAll, NOW);

    expect(fundsOf(rows)).toEqual([FUND_A, FUND_B]);
    expect(repository.listBreaches).toHaveBeenCalledWith({});
  });

  it('quem não tem vínculo nenhum não vê fundo: a lista some, sem erro', async () => {
    const rows = await complianceService.overview(scopeNone, NOW);

    expect(rows).toEqual([]);
  });

  it('fundo sem gestora conhecida só aparece para quem vê todas', async () => {
    world.managers.set(FUND_B, null);

    const scoped = await complianceService.overview(scopeOfA, NOW);
    const all = await complianceService.overview(scopeAll, NOW);

    expect(fundsOf(scoped)).toEqual([FUND_A]);
    expect(fundsOf(all)).toEqual([FUND_A, FUND_B]);
  });
});

describe('enquadramento: rompimentos por gestora', () => {
  it('a lista é pedida só com os fundos do escopo e junta o filtro da tela', async () => {
    await complianceService.breaches({ status: 'aberto', fundId: FUND_A }, scopeOfA, NOW);

    expect(repository.listBreaches).toHaveBeenLastCalledWith({
      status: 'aberto',
      fundId: FUND_A,
      fundIds: [FUND_A],
    });
  });

  it('quem vê todas as gestoras não leva filtro de fundo', async () => {
    await complianceService.breaches({}, scopeAll, NOW);

    expect(repository.listBreaches).toHaveBeenLastCalledWith({});
  });

  it('o detalhe do rompimento de um fundo de fora é recusado com 403', async () => {
    repository.findBreach.mockResolvedValue(breach(FUND_B));

    const outcome = await code(complianceService.detail('breach-b', scopeOfA, NOW));

    expect(outcome).toBe('FORA_DA_GESTORA');
  });

  it('o detalhe do rompimento do escopo é devolvido, e quem vê todas lê qualquer um', async () => {
    repository.findBreach.mockResolvedValueOnce(breach(FUND_A));
    repository.findBreach.mockResolvedValueOnce(breach(FUND_B));

    const own = await complianceService.detail('breach-a', scopeOfA, NOW);
    const other = await complianceService.detail('breach-b', scopeAll, NOW);

    expect(own.row.fundId).toBe(FUND_A);
    expect(other.row.fundId).toBe(FUND_B);
  });

  it('o rompimento que não existe continua sendo 404, não 403', async () => {
    repository.findBreach.mockResolvedValue(null);

    const outcome = await code(complianceService.detail('nao-existe', scopeOfA, NOW));

    expect(outcome).toBe('ROMPIMENTO_NAO_ENCONTRADO');
  });

  it('a exceção de um rompimento de fundo de fora não abre pedido', async () => {
    repository.findBreach.mockResolvedValue(breach(FUND_B));

    const outcome = await code(
      complianceService.requestException('breach-b', REASON, '2026-12-30', 'u1', scopeOfA, NOW),
    );

    expect(outcome).toBe('FORA_DA_GESTORA');
    expect(approvals.openApprovalRequest).not.toHaveBeenCalled();
    expect(repository.addEvent).not.toHaveBeenCalled();
  });

  it('a exceção de um rompimento que não existe é 404', async () => {
    repository.findBreach.mockResolvedValue(null);

    const outcome = await code(
      complianceService.requestException('x', REASON, '2026-12-30', 'u1', scopeOfA, NOW),
    );

    expect(outcome).toBe('ROMPIMENTO_NAO_ENCONTRADO');
  });

  it('a exceção de um rompimento do escopo abre o pedido de aprovação', async () => {
    repository.findBreach.mockResolvedValue(breach(FUND_A));
    approvals.openApprovalRequest.mockResolvedValue('req-1');

    const result = await complianceService.requestException(
      'breach-a',
      REASON,
      '2026-12-30',
      'u1',
      scopeOfA,
      NOW,
    );

    expect(result).toEqual({ requestId: 'req-1' });
    expect(approvals.openApprovalRequest).toHaveBeenCalledOnce();
  });
});

describe('enquadramento: regras e configuração por gestora', () => {
  beforeEach(() => {
    repository.listRules.mockResolvedValue([rule(FUND_A), rule(FUND_B)]);
  });

  it('as regras e a lista de fundos saem só com os fundos do escopo', async () => {
    const result = await complianceService.rules(undefined, scopeOfA, NOW);

    expect(result.rows.map((r) => r.fundId)).toEqual([FUND_A]);
    expect(result.funds.map((f) => f.fundId)).toEqual([FUND_A]);
  });

  it('quem vê todas as gestoras recebe todas as regras e todos os fundos', async () => {
    const result = await complianceService.rules(undefined, scopeAll, NOW);

    expect(result.rows.map((r) => r.fundId)).toEqual([FUND_A, FUND_B]);
    expect(result.funds.map((f) => f.fundId)).toEqual([FUND_A, FUND_B]);
  });

  it('a regra de um fundo de fora não é encerrada', async () => {
    repository.findRule.mockResolvedValue(rule(FUND_B));

    const outcome = await code(
      complianceService.endRule('rule-b', '2026-12-31', 'u1', scopeOfA, NOW),
    );

    expect(outcome).toBe('FORA_DA_GESTORA');
    expect(repository.endRule).not.toHaveBeenCalled();
  });

  it('a regra do escopo é encerrada', async () => {
    repository.findRule.mockResolvedValue(rule(FUND_A));

    await complianceService.endRule('rule-a', '2026-12-31', 'u1', scopeOfA, NOW);

    expect(repository.endRule).toHaveBeenCalledWith('rule-a', '2026-12-31', 'u1', NOW);
  });

  it('a regra que não existe continua sendo 404', async () => {
    repository.findRule.mockResolvedValue(null);

    const outcome = await code(complianceService.endRule('x', '2026-12-31', 'u1', scopeOfA, NOW));

    expect(outcome).toBe('REGRA_NAO_ENCONTRADA');
  });

  it('a configuração sai só dos fundos do escopo', async () => {
    const scoped = await complianceService.settings(scopeOfA, NOW);
    const all = await complianceService.settings(scopeAll, NOW);

    expect(scoped.map((s) => s.fund.fundId)).toEqual([FUND_A]);
    expect(all.map((s) => s.fund.fundId)).toEqual([FUND_A, FUND_B]);
  });
});

describe('enquadramento: avaliação por gestora', () => {
  const evaluatedClasses = () => repository.latestPortfolio.mock.calls.map(([classId]) => classId);

  it('a avaliação pedida por uma pessoa cobre só os fundos dela e não fecha bases órfãs', async () => {
    const result = await complianceService.runAll('2026-12-16', 'u1', { scope: scopeOfA }, NOW);

    expect(evaluatedClasses()).toEqual([CLASS_A]);
    expect(result.withoutPortfolio).toBe(1);
    expect(repository.closeOrphanBreaches).not.toHaveBeenCalled();
  });

  it('quem vê todas avalia todos os fundos e fecha as bases órfãs', async () => {
    await complianceService.runAll('2026-12-16', 'u2', { scope: scopeAll }, NOW);

    expect(evaluatedClasses().sort()).toEqual([CLASS_A, CLASS_B].sort());
    expect(repository.closeOrphanBreaches).toHaveBeenCalledOnce();
  });

  it('pedir o fundo de outra gestora não avalia nada', async () => {
    const options = { fundIds: [FUND_B], scope: scopeOfA };

    const result = await complianceService.runAll('2026-12-16', 'u1', options, NOW);

    expect(repository.latestPortfolio).not.toHaveBeenCalled();
    expect(result.withoutPortfolio).toBe(0);
  });

  it('a avaliação disparada pela carteira publicada (sem pessoa) segue a lista do evento', async () => {
    const options = { fundIds: [FUND_B], trigger: 'carteira' };

    await complianceService.runAll(null, null, options, NOW);

    expect(evaluatedClasses()).toEqual([CLASS_B]);
  });
});

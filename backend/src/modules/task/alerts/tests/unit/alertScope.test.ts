import { beforeEach, describe, expect, it, vi } from 'vitest';

const repository = vi.hoisted(() => ({
  openItemsOf: vi.fn(),
  pendingOccurrencesOf: vi.fn(),
  pendingApprovals: vi.fn(),
  decidedApprovalsOf: vi.fn(),
  remindersOf: vi.fn(),
  userNames: vi.fn(),
  findReminderForUser: vi.fn(),
  saveReminderState: vi.fn(),
}));
vi.mock('../../repositories/alertRepository', () => repository);

// O escopo por gestora lê o banco; o teste o troca por uma versão em memória.
const scopeDb = vi.hoisted(() => ({ fundIdsInScope: vi.fn() }));
vi.mock('@shared/database/managerScope', () => scopeDb);

import { registerApprovalExecutor } from '@shared/domain/approvals';
import type { ManagerScope } from '@shared/domain/managerScope';

import { alertService, type AlertActor } from '../../services/alertService';

const NOW = new Date('2026-12-16T15:00:00.000Z');
const SCOPE: ManagerScope = { userId: 'u1', all: false, managerCnpjs: ['11111111000111'] };
const ALL: ManagerScope = { userId: 'u2', all: true, managerCnpjs: [] };

const actor = (scope: ManagerScope): AlertActor => ({
  userId: scope.userId,
  permissions: ['Administrador'],
  scope,
});

const pending = (id: string, requestedBy: string) => ({
  id,
  kind: 'pedido_de_teste',
  subjectLabel: `Pedido ${id}`,
  requestedBy,
  requestedAt: NOW,
});

registerApprovalExecutor({
  kind: 'pedido_de_teste',
  label: 'Pedido de teste',
  capability: 'editar_cadastro',
  execute: async () => ({}),
});

beforeEach(() => {
  Object.values(repository).forEach((fn) => fn.mockReset());
  scopeDb.fundIdsInScope.mockReset();
  repository.openItemsOf.mockResolvedValue([]);
  repository.pendingOccurrencesOf.mockResolvedValue([]);
  repository.pendingApprovals.mockResolvedValue([]);
  repository.decidedApprovalsOf.mockResolvedValue([]);
  repository.remindersOf.mockResolvedValue([]);
  repository.userNames.mockResolvedValue(new Map());
});

describe('alertas de aprovação pendente por gestora', () => {
  it('pede só os pedidos dos fundos do escopo (e os que não são de fundo nenhum)', async () => {
    scopeDb.fundIdsInScope.mockResolvedValue(new Set(['a1', 'a2']));
    await alertService.list(actor(SCOPE), NOW);
    expect(repository.pendingApprovals).toHaveBeenCalledWith(['a1', 'a2']);
  });

  it('o vencimento da Agenda também só vale para os fundos do escopo', async () => {
    scopeDb.fundIdsInScope.mockResolvedValue(new Set(['a1']));
    await alertService.list(actor(SCOPE), NOW);
    const [userId, , fundIds] = repository.pendingOccurrencesOf.mock.calls[0];
    expect(userId).toBe('u1');
    expect(fundIds).toEqual(['a1']);
  });

  it('quem vê todas não filtra nada', async () => {
    scopeDb.fundIdsInScope.mockResolvedValue(null);
    await alertService.list(actor(ALL), NOW);
    expect(repository.pendingApprovals).toHaveBeenCalledWith(null);
    expect(repository.pendingOccurrencesOf.mock.calls[0][2]).toBeNull();
  });

  it('quem não tem fundo nenhum no escopo pede lista vazia, não "todos"', async () => {
    scopeDb.fundIdsInScope.mockResolvedValue(new Set());
    await alertService.list(actor(SCOPE), NOW);
    expect(repository.pendingApprovals).toHaveBeenCalledWith([]);
  });

  it('o pedido que o filtro deixou passar vira alerta; o da própria pessoa não', async () => {
    scopeDb.fundIdsInScope.mockResolvedValue(new Set(['a1']));
    repository.pendingApprovals.mockResolvedValue([pending('p1', 'outra'), pending('p2', 'u1')]);
    const alerts = await alertService.list(actor(SCOPE), NOW);
    expect(alerts.map((alert) => alert.id)).toEqual(['aprovacao:p1']);
  });
});

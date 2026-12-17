import { beforeEach, describe, expect, it, vi } from 'vitest';

const repo = vi.hoisted(() => ({
  fundExists: vi.fn(),
  documents: vi.fn(),
  occurrencesHistoryOfFund: vi.fn(),
  seriesLifecycleOfFund: vi.fn(),
  userNames: vi.fn(),
}));
const scopeDb = vi.hoisted(() => ({ managerCnpjOfFund: vi.fn(), fundIdsInScope: vi.fn() }));

vi.mock('../../repositories/agendaRepository', () => repo);
vi.mock('@shared/database/managerScope', () => scopeDb);

import type { ManagerScope } from '@shared/domain/managerScope';

import { agendaService } from '../../services/agendaService';

const NOW = new Date('2026-12-17T15:00:00.000Z');
const ALL: ManagerScope = { userId: 'adm', all: true, managerCnpjs: [] };
const MEMBER: ManagerScope = { userId: 'u1', all: false, managerCnpjs: ['11111111000111'] };

const document = (id: string, refDate: string, over: Record<string, unknown> = {}) => ({
  id,
  fundId: 'f1',
  classId: null,
  group: 'gestao',
  type: 'regulamento',
  title: 'Regulamento',
  refDate: new Date(`${refDate}T00:00:00.000Z`),
  summary: null,
  counterparty: null,
  validFrom: null,
  validTo: null,
  protocol: null,
  occurrenceId: null,
  fileName: null,
  fileSha256: null,
  fileSize: null,
  fileType: null,
  createdBy: 'u1',
  createdAt: new Date(`${refDate}T12:00:00.000Z`),
  withdrawnAt: null,
  withdrawReason: null,
  ...over,
});

beforeEach(() => {
  vi.resetAllMocks();
  repo.fundExists.mockResolvedValue(true);
  repo.documents.mockResolvedValue([]);
  repo.occurrencesHistoryOfFund.mockResolvedValue([]);
  repo.seriesLifecycleOfFund.mockResolvedValue([]);
  repo.userNames.mockResolvedValue(new Map([['u1', 'Ana']]));
});

describe('o histórico do fundo na Agenda', () => {
  it('pede todos os documentos, inclusive os retirados, e marca a versão antiga como substituída', async () => {
    repo.documents.mockResolvedValue([
      document('novo', '2026-06-01'),
      document('antigo', '2024-06-01'),
    ]);
    const entries = await agendaService.fundHistory('f1', ALL, NOW);
    expect(repo.documents).toHaveBeenCalledWith({ fundId: 'f1', includeWithdrawn: true });
    expect(entries.map((e) => [e.id, e.status])).toEqual([
      ['novo', 'sem_validade'],
      ['antigo', 'substituido'],
    ]);
    expect(entries[0].actor).toBe('Ana');
  });

  it('o fundo inexistente é 404', async () => {
    repo.fundExists.mockResolvedValue(false);
    await expect(agendaService.fundHistory('x', ALL, NOW)).rejects.toMatchObject({
      statusCode: 404,
    });
  });

  it('quem não alcança a gestora do fundo recebe 403 e nada é lido', async () => {
    scopeDb.managerCnpjOfFund.mockResolvedValue('99999999000199');
    await expect(agendaService.fundHistory('f1', MEMBER, NOW)).rejects.toMatchObject({
      statusCode: 403,
      code: 'FORA_DA_GESTORA',
    });
    expect(repo.documents).not.toHaveBeenCalled();
  });

  it('quem alcança a gestora do fundo lê o histórico', async () => {
    scopeDb.managerCnpjOfFund.mockResolvedValue('11111111000111');
    await expect(agendaService.fundHistory('f1', MEMBER, NOW)).resolves.toEqual([]);
  });
});

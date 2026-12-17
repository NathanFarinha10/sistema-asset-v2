import { beforeEach, describe, expect, it, vi } from 'vitest';

const repo = vi.hoisted(() => ({
  fundExists: vi.fn(),
  managerExists: vi.fn(),
  instrumentExists: vi.fn(),
  managerUnits: vi.fn(),
  documentsOfSubject: vi.fn(),
  occurrencesHistoryOf: vi.fn(),
  seriesLifecycleOf: vi.fn(),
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
  repo.managerExists.mockResolvedValue(true);
  repo.instrumentExists.mockResolvedValue(true);
  repo.documentsOfSubject.mockResolvedValue([]);
  repo.occurrencesHistoryOf.mockResolvedValue([]);
  repo.seriesLifecycleOf.mockResolvedValue([]);
  repo.userNames.mockResolvedValue(new Map([['u1', 'Ana']]));
});

describe('o histórico do fundo na Agenda', () => {
  it('pede todos os documentos, inclusive os retirados, e marca a versão antiga como substituída', async () => {
    repo.documentsOfSubject.mockResolvedValue([
      document('novo', '2026-06-01'),
      document('antigo', '2024-06-01'),
    ]);
    const entries = await agendaService.history({ kind: 'fundo', id: 'f1' }, ALL, NOW);
    expect(repo.documentsOfSubject).toHaveBeenCalledWith({ kind: 'fundo', id: 'f1' });
    expect(entries.map((e) => [e.id, e.status])).toEqual([
      ['novo', 'sem_validade'],
      ['antigo', 'substituido'],
    ]);
    expect(entries[0].actor).toBe('Ana');
  });

  it('o fundo inexistente é 404', async () => {
    repo.fundExists.mockResolvedValue(false);
    await expect(agendaService.history({ kind: 'fundo', id: 'x' }, ALL, NOW)).rejects.toMatchObject(
      {
        statusCode: 404,
      },
    );
  });

  it('quem não alcança a gestora do fundo recebe 403 e nada é lido', async () => {
    scopeDb.managerCnpjOfFund.mockResolvedValue('99999999000199');
    await expect(
      agendaService.history({ kind: 'fundo', id: 'f1' }, MEMBER, NOW),
    ).rejects.toMatchObject({
      statusCode: 403,
      code: 'FORA_DA_GESTORA',
    });
    expect(repo.documentsOfSubject).not.toHaveBeenCalled();
  });

  it('quem alcança a gestora do fundo lê o histórico', async () => {
    scopeDb.managerCnpjOfFund.mockResolvedValue('11111111000111');
    await expect(agendaService.history({ kind: 'fundo', id: 'f1' }, MEMBER, NOW)).resolves.toEqual(
      [],
    );
  });
});

describe('o histórico da gestora e do ativo na Agenda', () => {
  const managerDoc = (id: string, refDate: string, over: Record<string, unknown> = {}) =>
    document(id, refDate, {
      fundId: undefined,
      type: 'politica_risco',
      title: 'Política de risco',
      ...over,
    });

  it('a gestora fora do escopo da pessoa é 403, e a de dentro lê', async () => {
    repo.managerUnits.mockResolvedValue(
      new Map([['g1', { name: 'High', cnpj: '99999999000199' }]]),
    );
    await expect(
      agendaService.history({ kind: 'gestora', id: 'g1' }, MEMBER, NOW),
    ).rejects.toMatchObject({ statusCode: 403, code: 'FORA_DA_GESTORA' });
    expect(repo.documentsOfSubject).not.toHaveBeenCalled();

    repo.managerUnits.mockResolvedValue(
      new Map([['g1', { name: 'High', cnpj: '11111111000111' }]]),
    );
    await expect(
      agendaService.history({ kind: 'gestora', id: 'g1' }, MEMBER, NOW),
    ).resolves.toEqual([]);
  });

  it('a gestora inexistente é 404', async () => {
    repo.managerExists.mockResolvedValue(false);
    await expect(
      agendaService.history({ kind: 'gestora', id: 'x' }, ALL, NOW),
    ).rejects.toMatchObject({ statusCode: 404 });
  });

  it('o documento da gestora usa o vocabulário dela, e a versão antiga fica substituída', async () => {
    repo.documentsOfSubject.mockResolvedValue([
      managerDoc('novo', '2026-06-01'),
      managerDoc('antigo', '2024-06-01'),
    ]);
    const entries = await agendaService.history({ kind: 'gestora', id: 'g1' }, ALL, NOW);
    expect(entries.map((e) => [e.id, e.status, e.detail])).toEqual([
      ['novo', 'sem_validade', 'Política de risco'],
      ['antigo', 'substituido', 'Política de risco'],
    ]);
  });

  it('o ativo é visto por todos; ata e IPTU são fatos (publicado), laudo tem versões', async () => {
    repo.documentsOfSubject.mockResolvedValue([
      document('ata-1', '2026-05-01', { type: 'ata_assembleia', group: 'comunicado' }),
      document('ata-2', '2025-05-01', { type: 'ata_assembleia', group: 'comunicado' }),
      document('laudo-novo', '2026-02-01', { type: 'laudo_avaliacao', title: 'Laudo' }),
      document('laudo-velho', '2024-02-01', { type: 'laudo_avaliacao', title: 'Laudo' }),
    ]);
    const entries = await agendaService.history({ kind: 'ativo', id: 'a1' }, MEMBER, NOW);
    const status = Object.fromEntries(entries.map((e) => [e.id, e.status]));
    expect(status).toEqual({
      'ata-1': 'publicado',
      'ata-2': 'publicado',
      'laudo-novo': 'sem_validade',
      'laudo-velho': 'substituido',
    });
    expect(entries.find((e) => e.id === 'laudo-novo')?.detail).toBe('Laudo de avaliação');
    expect(repo.managerUnits).not.toHaveBeenCalled();
  });

  it('o ativo inexistente é 404', async () => {
    repo.instrumentExists.mockResolvedValue(false);
    await expect(agendaService.history({ kind: 'ativo', id: 'x' }, ALL, NOW)).rejects.toMatchObject(
      { statusCode: 404 },
    );
  });
});

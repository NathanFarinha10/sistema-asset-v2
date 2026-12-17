import { beforeEach, describe, expect, it, vi } from 'vitest';

const repo = vi.hoisted(() => ({
  fundExists: vi.fn(),
  managerExists: vi.fn(),
  instrumentExists: vi.fn(),
  managerUnits: vi.fn(),
  occurrenceSubject: vi.fn(),
  userNames: vi.fn(),
  createManagerDocument: vi.fn(),
  createInstrumentDocument: vi.fn(),
  createDocument: vi.fn(),
}));
const scopeDb = vi.hoisted(() => ({ managerCnpjOfFund: vi.fn(), fundIdsInScope: vi.fn() }));
const store = vi.hoisted(() => ({ put: vi.fn() }));

vi.mock('../../repositories/agendaRepository', () => repo);
vi.mock('@shared/database/managerScope', () => scopeDb);
vi.mock('@shared/storage/rawFileStore', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@shared/storage/rawFileStore')>()),
  rawFileStore: store,
}));

import type { ManagerScope } from '@shared/domain/managerScope';

import { agendaService } from '../../services/agendaService';

const ALL: ManagerScope = { userId: 'adm', all: true, managerCnpjs: [] };
const MEMBER: ManagerScope = { userId: 'u1', all: false, managerCnpjs: ['11111111000111'] };
const PDF = { bytes: Buffer.from('%PDF-1.4'), name: 'apolice.pdf', type: 'application/pdf' };

const input = (over: Record<string, unknown> = {}) => ({
  subject: { kind: 'gestora' as const, id: 'g1' },
  classId: null,
  type: 'seguro',
  title: 'Apólice',
  refDate: '2026-12-01',
  summary: null,
  counterparty: null,
  validFrom: null,
  validTo: null,
  protocol: null,
  occurrenceId: null,
  ...over,
});

beforeEach(() => {
  vi.resetAllMocks();
  repo.fundExists.mockResolvedValue(true);
  repo.managerExists.mockResolvedValue(true);
  repo.instrumentExists.mockResolvedValue(true);
  repo.managerUnits.mockResolvedValue(new Map([['g1', { name: 'High', cnpj: '11111111000111' }]]));
  repo.createManagerDocument.mockResolvedValue({ id: 'doc-g' });
  repo.createInstrumentDocument.mockResolvedValue({ id: 'doc-a' });
  store.put.mockResolvedValue(undefined);
});

const code = (promise: Promise<unknown>) =>
  promise.then(
    () => null,
    (e: { code?: string }) => e.code,
  );

describe('guardar documento da gestora e do ativo', () => {
  it('o arquivo é obrigatório, mesmo com protocolo e resumo', async () => {
    const result = await code(
      agendaService.createDocument(input({ protocol: '123', summary: 'x' }), null, 'u1', ALL),
    );
    expect(result).toBe('DOCUMENTO_VAZIO');
    expect(repo.createManagerDocument).not.toHaveBeenCalled();
  });

  it('subclasse e início de vigência são do fundo', async () => {
    expect(await code(agendaService.createDocument(input({ classId: 'c1' }), PDF, 'u1', ALL))).toBe(
      'CAMPO_SO_DO_FUNDO',
    );
    expect(
      await code(agendaService.createDocument(input({ validFrom: '2026-12-01' }), PDF, 'u1', ALL)),
    ).toBe('CAMPO_SO_DO_FUNDO');
  });

  it('a validade é opcional, mas não pode ser anterior à data do documento', async () => {
    expect(
      await code(agendaService.createDocument(input({ validTo: '2026-11-30' }), PDF, 'u1', ALL)),
    ).toBe('VALIDADE_INVALIDA');
    await agendaService.createDocument(input({ validTo: '2027-12-01' }), PDF, 'u1', ALL);
    expect(repo.createManagerDocument).toHaveBeenCalledWith(
      'g1',
      expect.objectContaining({ type: 'seguro', fileName: 'apolice.pdf', createdBy: 'u1' }),
    );
  });

  it('o documento do ativo vai para a tabela do instrumento', async () => {
    await agendaService.createDocument(
      input({ subject: { kind: 'ativo', id: 'a1' }, type: 'laudo_avaliacao' }),
      PDF,
      'u1',
      MEMBER,
    );
    expect(repo.createInstrumentDocument).toHaveBeenCalledWith(
      'a1',
      expect.objectContaining({ type: 'laudo_avaliacao' }),
    );
    expect(repo.createManagerDocument).not.toHaveBeenCalled();
  });

  it('a evidência tem de ser de um evento do mesmo sujeito', async () => {
    repo.occurrenceSubject.mockResolvedValue({
      fundId: 'f1',
      managerUnitId: null,
      instrumentId: null,
    });
    expect(
      await code(agendaService.createDocument(input({ occurrenceId: 'o1' }), PDF, 'u1', ALL)),
    ).toBe('EVIDENCIA_DE_OUTRO_SUJEITO');
    repo.occurrenceSubject.mockResolvedValue({
      fundId: null,
      managerUnitId: 'g1',
      instrumentId: null,
    });
    await agendaService.createDocument(input({ occurrenceId: 'o1' }), PDF, 'u1', ALL);
    expect(repo.createManagerDocument).toHaveBeenCalledWith(
      'g1',
      expect.objectContaining({ occurrenceId: 'o1' }),
    );
  });

  it('a gestora de outra gestora é 403 e inexistente é 404; o arquivo nem é gravado', async () => {
    repo.managerUnits.mockResolvedValue(new Map([['g1', { name: 'X', cnpj: '99999999000199' }]]));
    expect(await code(agendaService.createDocument(input(), PDF, 'u1', MEMBER))).toBe(
      'FORA_DA_GESTORA',
    );
    repo.managerExists.mockResolvedValue(false);
    await expect(agendaService.createDocument(input(), PDF, 'u1', ALL)).rejects.toMatchObject({
      statusCode: 404,
    });
    expect(store.put).not.toHaveBeenCalled();
  });
});

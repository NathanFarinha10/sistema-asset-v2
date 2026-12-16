import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { ManagerScope } from '@shared/domain/managerScope';

import {
  assertClassInScope,
  assertReviewInScope,
  dailyQueue,
} from '../../services/dailyPortfolioService';
import { ingestionReadService } from '../../services/ingestionReadService';

/** Fundos do teste e a gestora (CNPJ) de cada um; `fx` não tem gestora conhecida. */
const FUNDS = vi.hoisted(() => {
  const funds: Record<string, string | null> = {
    fa: '11111111000111',
    fb: '22222222000122',
    fx: null,
  };
  return funds;
});

const mocks = vi.hoisted(() => ({
  fundIdOfClass: vi.fn(),
  findReview: vi.fn(),
  listClasses: vi.fn(),
  recentReviews: vi.fn(),
  latestHistoryDates: vi.fn(),
  listFiles: vi.fn(),
  findFileDetail: vi.fn(),
  findFileForSummary: vi.fn(),
  findPositionDetail: vi.fn(),
  fundsOfFile: vi.fn(),
}));

vi.mock('@shared/database/managerScope', async () => {
  const { AppError } = await import('@shared/errors');
  const inScope = (scope: ManagerScope, fundId: string) => {
    const manager = FUNDS[fundId];
    return scope.all || (manager !== null && scope.managerCnpjs.includes(manager));
  };
  return {
    fundIdsInScope: async (scope: ManagerScope) =>
      scope.all ? null : new Set(Object.keys(FUNDS).filter((id) => inScope(scope, id))),
    assertFundsInScope: async (scope: ManagerScope, ids: readonly string[]) => {
      if (ids.some((id) => id in FUNDS && !inScope(scope, id))) {
        throw new AppError('Fundo de outra gestora.', 403, { code: 'FORA_DA_GESTORA' });
      }
    },
  };
});
vi.mock('@shared/database/approvalRequests', () => ({ openApprovalRequest: vi.fn() }));
vi.mock('@shared/events/domainEvents', () => ({ domainEvents: { emit: vi.fn() } }));
vi.mock('../../repositories/dailyPortfolioRepository', () => ({
  fundIdOfClass: mocks.fundIdOfClass,
  findReview: mocks.findReview,
  listDailyClasses: mocks.listClasses,
  recentReviews: mocks.recentReviews,
  latestHistoryDates: mocks.latestHistoryDates,
}));
vi.mock('../../repositories/ingestionRepository', () => ({}));
vi.mock('../../repositories/registryReadRepository', () => ({ loadRegistrySnapshot: vi.fn() }));
vi.mock('../../repositories/ingestionReadRepository', () => ({
  FILE_LIST_LIMIT: 500,
  FILE_POSITIONS_LIMIT: 50,
  listFiles: mocks.listFiles,
  findFileDetail: mocks.findFileDetail,
  findFileForSummary: mocks.findFileForSummary,
  findPositionDetail: mocks.findPositionDetail,
  fundsOfFile: mocks.fundsOfFile,
}));

const scopeOf = (...managerCnpjs: string[]): ManagerScope => ({
  userId: 'u',
  all: false,
  managerCnpjs,
});
const ALL: ManagerScope = { userId: 'adm', all: true, managerCnpjs: [] };
const A = scopeOf('11111111000111');
const NONE = scopeOf();

const classRow = (classId: string, fundId: string) => ({
  classId,
  name: `Subclasse ${classId}`,
  fundClass: { fundId, fund: { versions: [{ name: `Fundo ${fundId}` }] }, adminPositions: [] },
});

beforeEach(() => {
  vi.clearAllMocks();
});

describe('escopo por gestora: subclasses e carteiras do dia', () => {
  beforeEach(() => {
    mocks.listClasses.mockResolvedValue([
      classRow('ca', 'fa'),
      classRow('cb', 'fb'),
      classRow('cx', 'fx'),
    ]);
    mocks.recentReviews.mockResolvedValue([]);
    mocks.latestHistoryDates.mockResolvedValue([]);
  });

  it('a lista de subclasses traz só as dos fundos da gestora da pessoa', async () => {
    const result = await dailyQueue(new Date('2026-11-19T15:00:00Z'), A);
    expect(result.classes.map((row) => row.id)).toEqual(['ca']);
  });

  it('quem não tem vínculo nenhum não vê subclasse alguma', async () => {
    const result = await dailyQueue(new Date('2026-11-19T15:00:00Z'), NONE);
    expect(result.classes).toEqual([]);
  });

  it('quem vê todas as gestoras recebe a lista inteira, inclusive o fundo sem gestora', async () => {
    const result = await dailyQueue(new Date('2026-11-19T15:00:00Z'), ALL);
    expect(result.classes.map((row) => row.id)).toEqual(['ca', 'cb', 'cx']);
  });

  it('sem escopo (job interno) a lista não é filtrada', async () => {
    const result = await dailyQueue(new Date('2026-11-19T15:00:00Z'));
    expect(result.classes).toHaveLength(3);
  });

  it('recusa com 403 a subclasse de um fundo de outra gestora', async () => {
    mocks.fundIdOfClass.mockResolvedValue('fb');
    await expect(assertClassInScope(A, 'cb')).rejects.toMatchObject({
      statusCode: 403,
      code: 'FORA_DA_GESTORA',
    });
  });

  it('aceita a subclasse da própria gestora, a de quem vê todas e a que não existe', async () => {
    mocks.fundIdOfClass.mockResolvedValueOnce('fa');
    await expect(assertClassInScope(A, 'ca')).resolves.toBeUndefined();
    mocks.fundIdOfClass.mockResolvedValueOnce('fb');
    await expect(assertClassInScope(ALL, 'cb')).resolves.toBeUndefined();
    mocks.fundIdOfClass.mockResolvedValueOnce(null);
    await expect(assertClassInScope(NONE, 'inexistente')).resolves.toBeUndefined();
  });

  it('recusa a ação sobre a revisão de um fundo de outra gestora e deixa passar a inexistente', async () => {
    mocks.findReview.mockResolvedValueOnce({ id: 'r1', fundId: 'fb' });
    await expect(assertReviewInScope(A, 'r1')).rejects.toMatchObject({
      statusCode: 403,
      code: 'FORA_DA_GESTORA',
    });
    mocks.findReview.mockResolvedValueOnce({ id: 'r2', fundId: 'fa' });
    await expect(assertReviewInScope(A, 'r2')).resolves.toBeUndefined();
    mocks.findReview.mockResolvedValueOnce(null);
    await expect(assertReviewInScope(A, 'r3')).resolves.toBeUndefined();
  });

  it('a revisão de fundo sem gestora conhecida só passa para quem vê todas', async () => {
    mocks.findReview.mockResolvedValue({ id: 'r4', fundId: 'fx' });
    await expect(assertReviewInScope(A, 'r4')).rejects.toMatchObject({ code: 'FORA_DA_GESTORA' });
    await expect(assertReviewInScope(ALL, 'r4')).resolves.toBeUndefined();
  });
});

const EMPTY_SUMMARY_ROW = { runs: [{ positions: [] }] };

describe('escopo por gestora: arquivos e carteiras do administrador', () => {
  it('a lista de arquivos pede ao repositório só as carteiras dos fundos do escopo', async () => {
    mocks.listFiles.mockResolvedValue([]);
    await ingestionReadService.list({}, A);
    expect(mocks.listFiles).toHaveBeenLastCalledWith(new Set(['fa']));
  });

  it('quem vê todas não filtra a lista de arquivos', async () => {
    mocks.listFiles.mockResolvedValue([]);
    await ingestionReadService.list({}, ALL);
    expect(mocks.listFiles).toHaveBeenLastCalledWith(null);
  });

  it('o arquivo sem nenhuma carteira do escopo é recusado com 403', async () => {
    mocks.findFileDetail.mockResolvedValue({ runs: [{ _count: { positions: 0 } }] });
    mocks.findFileForSummary.mockResolvedValue(EMPTY_SUMMARY_ROW);
    await expect(ingestionReadService.fileDetail('arq', A)).rejects.toMatchObject({
      statusCode: 403,
      code: 'FORA_DA_GESTORA',
    });
  });

  it('o arquivo inexistente continua sendo 404, mesmo para quem tem escopo', async () => {
    mocks.findFileDetail.mockResolvedValue(null);
    mocks.findFileForSummary.mockResolvedValue(null);
    await expect(ingestionReadService.fileDetail('arq', A)).rejects.toMatchObject({
      statusCode: 404,
      code: 'ARQUIVO_NAO_ENCONTRADO',
    });
  });

  it('a carteira de outra gestora ou sem fundo casado é recusada; a de quem vê todas, não', async () => {
    mocks.findPositionDetail.mockResolvedValueOnce({ id: 'p', fundId: 'fb' });
    await expect(ingestionReadService.positionDetail('p', A)).rejects.toMatchObject({
      code: 'FORA_DA_GESTORA',
    });
    mocks.findPositionDetail.mockResolvedValueOnce({ id: 'p', fundId: null });
    await expect(ingestionReadService.positionDetail('p', A)).rejects.toMatchObject({
      code: 'FORA_DA_GESTORA',
    });
    mocks.findPositionDetail.mockResolvedValueOnce({ id: 'p', fundId: 'fa' });
    await expect(ingestionReadService.positionDetail('p', A)).resolves.toBeDefined();
    mocks.findPositionDetail.mockResolvedValueOnce({ id: 'p', fundId: null });
    await expect(ingestionReadService.positionDetail('p', ALL)).resolves.toBeDefined();
  });

  it('reprocessar exige alcançar todos os fundos do arquivo', async () => {
    mocks.fundsOfFile.mockResolvedValueOnce(['fa']);
    await expect(ingestionReadService.assertFileInScope('arq', A)).resolves.toBeUndefined();
    mocks.fundsOfFile.mockResolvedValueOnce(['fa', 'fb']);
    await expect(ingestionReadService.assertFileInScope('arq', A)).rejects.toMatchObject({
      code: 'FORA_DA_GESTORA',
    });
    mocks.fundsOfFile.mockResolvedValueOnce(['fa', null]);
    await expect(ingestionReadService.assertFileInScope('arq', A)).rejects.toMatchObject({
      code: 'FORA_DA_GESTORA',
    });
    mocks.fundsOfFile.mockResolvedValueOnce([]);
    await expect(ingestionReadService.assertFileInScope('arq', A)).rejects.toMatchObject({
      code: 'FORA_DA_GESTORA',
    });
  });

  it('o arquivo igual já recebido só aparece na prévia para quem alcança algum fundo dele', async () => {
    mocks.fundsOfFile.mockResolvedValueOnce(['fa', 'fb']);
    await expect(ingestionReadService.fileVisible('arq', A)).resolves.toBe(true);
    mocks.fundsOfFile.mockResolvedValueOnce(['fb']);
    await expect(ingestionReadService.fileVisible('arq', A)).resolves.toBe(false);
    mocks.fundsOfFile.mockResolvedValueOnce([null]);
    await expect(ingestionReadService.fileVisible('arq', A)).resolves.toBe(false);
    mocks.fundsOfFile.mockResolvedValueOnce(null);
    await expect(ingestionReadService.fileVisible('arq', A)).resolves.toBe(false);
    mocks.fundsOfFile.mockClear();
    await expect(ingestionReadService.fileVisible('arq', ALL)).resolves.toBe(true);
    expect(mocks.fundsOfFile).not.toHaveBeenCalled();
  });

  it('reprocessar: quem vê todas passa sem consultar, e o arquivo inexistente cai no 404 da rota', async () => {
    await expect(ingestionReadService.assertFileInScope('arq', ALL)).resolves.toBeUndefined();
    expect(mocks.fundsOfFile).not.toHaveBeenCalled();
    mocks.fundsOfFile.mockResolvedValueOnce(null);
    await expect(ingestionReadService.assertFileInScope('nao', A)).resolves.toBeUndefined();
  });
});

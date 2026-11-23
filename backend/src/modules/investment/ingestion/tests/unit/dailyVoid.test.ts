import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  dailyVoidExecutor,
  returnToReview,
  voidReview,
} from '../../services/dailyPortfolioService';

const mocks = vi.hoisted(() => ({
  findReview: vi.fn(),
  metadata: vi.fn(),
  withdraw: vi.fn(),
  voidDraft: vi.fn(),
  voidPublished: vi.fn(),
  openApproval: vi.fn(),
}));

vi.mock('@modules/investment/ledger/routes', () => ({ projectDailyPortfolio: vi.fn() }));
vi.mock('@modules/investment/reconciliation/routes', () => ({
  compareDailyPortfolios: vi.fn(),
  DAILY_COMPARISON_POLICY: {},
}));
vi.mock('@shared/database/approvalRequests', () => ({ openApprovalRequest: mocks.openApproval }));
vi.mock('../../repositories/dailyPortfolioRepository', () => ({
  findReview: mocks.findReview,
  reviewMetadata: mocks.metadata,
  withdrawPendingRequest: mocks.withdraw,
  voidUnpublishedReview: mocks.voidDraft,
  voidPublishedReview: mocks.voidPublished,
}));
vi.mock('../../repositories/ingestionRepository', () => ({}));
vi.mock('../../repositories/registryReadRepository', () => ({ loadRegistrySnapshot: vi.fn() }));

const review = (extra: Record<string, unknown> = {}) => ({
  id: 'r1',
  fundId: 'f',
  classId: 'c',
  runId: 'run',
  positionDate: new Date('2026-11-18T00:00:00Z'),
  publishedAt: null,
  voidedAt: null,
  publishedPositionId: null,
  ...extra,
});

describe('voltar etapa e anular a carteira diária', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.metadata.mockResolvedValue({ request: null, file: { id: 'a', originalName: 'x.xml' } });
  });

  it('volta para a revisão cancelando o pedido pendente de quem pediu', async () => {
    mocks.findReview.mockResolvedValue(review());
    mocks.withdraw.mockResolvedValue({ status: 'cancelado' });
    await expect(returnToReview('r1', 'corrigir', 'ana')).resolves.toEqual({ voltou: true });
  });

  it('só quem pediu cancela o pedido de aprovação', async () => {
    mocks.findReview.mockResolvedValue(review());
    mocks.withdraw.mockResolvedValue({ status: 'de_outra_pessoa' });
    await expect(returnToReview('r1', 'corrigir', 'bia')).rejects.toMatchObject({
      code: 'SO_QUEM_PEDIU',
    });
  });

  it('carteira publicada não volta: precisa ser anulada', async () => {
    mocks.findReview.mockResolvedValue(review({ publishedAt: new Date() }));
    await expect(returnToReview('r1', 'corrigir', 'ana')).rejects.toMatchObject({
      code: 'JA_PUBLICADA',
    });
  });

  it('anula na hora a carteira ainda não publicada, sem apagar o upload', async () => {
    mocks.findReview.mockResolvedValue(review());
    mocks.voidDraft.mockResolvedValue(true);
    await expect(voidReview('r1', 'arquivo errado', 'ana')).resolves.toEqual({
      anulada: true,
      pedido_id: null,
    });
    expect(mocks.openApproval).not.toHaveBeenCalled();
  });

  it('recusa anular enquanto o pedido de publicação aguarda aprovação', async () => {
    mocks.findReview.mockResolvedValue(review());
    mocks.metadata.mockResolvedValue({
      request: { status: 'pendente' },
      file: { id: 'a', originalName: 'x.xml' },
    });
    await expect(voidReview('r1', 'arquivo errado', 'ana')).rejects.toMatchObject({
      code: 'EM_APROVACAO',
    });
    expect(mocks.voidDraft).not.toHaveBeenCalled();
  });

  it('carteira publicada só é anulada por pedido aprovado por outra pessoa', async () => {
    mocks.findReview.mockResolvedValue(review({ publishedAt: new Date() }));
    mocks.openApproval.mockResolvedValue('pedido');
    await expect(voidReview('r1', 'dados errados', 'ana')).resolves.toEqual({
      anulada: false,
      pedido_id: 'pedido',
    });
    expect(mocks.openApproval).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'anulacao_de_carteira', requestedBy: 'ana' }),
    );
    expect(mocks.voidPublished).not.toHaveBeenCalled();
  });

  it('o executor aprovado fecha a versão publicada e é idempotente', async () => {
    mocks.findReview.mockResolvedValue(
      review({ publishedAt: new Date(), publishedPositionId: 'p' }),
    );
    mocks.voidPublished.mockResolvedValue('p');
    await dailyVoidExecutor.execute({
      subjectId: 'r1',
      payload: {},
      reason: 'dados errados',
      requestedBy: 'ana',
      approvedBy: 'bia',
    });
    expect(mocks.voidPublished).toHaveBeenCalledWith(
      'r1',
      'bia',
      'dados errados',
      expect.any(Date),
    );

    mocks.voidPublished.mockClear();
    mocks.findReview.mockResolvedValue(review({ voidedAt: new Date(), publishedPositionId: 'p' }));
    await dailyVoidExecutor.execute({
      subjectId: 'r1',
      payload: {},
      reason: 'x',
      requestedBy: 'ana',
      approvedBy: 'bia',
    });
    expect(mocks.voidPublished).not.toHaveBeenCalled();
  });
});

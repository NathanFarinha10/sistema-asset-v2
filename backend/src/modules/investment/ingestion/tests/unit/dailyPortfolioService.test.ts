import { describe, expect, it, vi } from 'vitest';

import {
  dailyPublicationExecutor,
  dailyReviewView,
  requestPublication,
  stageDailyXml,
} from '../../services/dailyPortfolioService';

import { fileXml, fundXml } from './anbimaXml';

const mocks = vi.hoisted(() => ({
  stage: vi.fn(),
  createRun: vi.fn(),
  finishRun: vi.fn(),
  publish: vi.fn(),
  queueApproval: vi.fn(),
  find: vi.fn(),
  findDaily: vi.fn(),
  previous: vi.fn(),
  metadata: vi.fn(),
  emit: vi.fn(),
}));

vi.mock('@modules/investment/ledger/routes', () => ({ projectDailyPortfolio: vi.fn() }));
vi.mock('@modules/investment/reconciliation/routes', () => ({
  compareDailyPortfolios: vi.fn(),
  DAILY_COMPARISON_POLICY: {},
}));
vi.mock('@shared/database/approvalRequests', () => ({ openApprovalRequest: mocks.queueApproval }));
vi.mock('@shared/events/domainEvents', () => ({ domainEvents: { emit: mocks.emit } }));
vi.mock('../../repositories/dailyPortfolioRepository', () => ({
  findReview: mocks.find,
  findDailyReview: mocks.findDaily,
  findPreviousPortfolio: mocks.previous,
  reviewMetadata: mocks.metadata,
}));
vi.mock('../../repositories/ingestionRepository', () => ({
  findFileBySha: async () => ({ id: 'arquivo' }),
  createRun: mocks.createRun,
  finishRun: mocks.finishRun,
  stageDailyPortfolio: mocks.stage,
  publishDailyPortfolio: mocks.publish,
}));
vi.mock('../../repositories/registryReadRepository', () => ({
  loadRegistrySnapshot: async () => ({
    fundsByCnpj: new Map([
      [
        '41778415000178',
        { fundId: 'fundo', classes: [{ classId: 'classe', isins: ['BR0E33CTF018'] }] },
      ],
    ]),
    correspondence: { owners: new Map(), isinsOf: new Map() },
    houseClassIsins: new Set(),
  }),
}));

describe('publicação diária', () => {
  it('registra a recusa de um XML ilegível e mantém o arquivo vinculado à ocorrência', async () => {
    const buffer = Buffer.from('<leiaute-incorreto/>');
    const file = {
      buffer,
      originalname: 'ilegivel.xml',
      size: buffer.length,
    } as Express.Multer.File;
    mocks.createRun.mockResolvedValue({ id: 'leitura recusada' });
    await expect(
      stageDailyXml(
        { classId: 'classe', date: '2026-11-18', file, userId: 'analista' },
        new Date('2026-11-19T15:00:00Z'),
      ),
    ).rejects.toMatchObject({ code: 'XML_RECUSADO' });
    expect(mocks.createRun).toHaveBeenCalledWith(expect.objectContaining({ fileId: 'arquivo' }));
    expect(mocks.finishRun).toHaveBeenCalledWith(
      'leitura recusada',
      expect.objectContaining({ status: 'REFUSED' }),
    );
  });

  it('guarda o XML em revisão, congela o pedido e publica só quando o executor aplica a aprovação', async () => {
    const buffer = Buffer.from(
      fileXml(
        fundXml({
          cnpj: '41778415000178',
          isin: 'BR0E33CTF018',
          dtposicao: '20261118',
          patliq: 100,
          valorativos: 100,
          quantidade: 100,
          lines: [{ valor: 100, op: 'C' }],
        }),
      ),
    );
    const file = {
      buffer,
      originalname: 'carteira.xml',
      size: buffer.length,
    } as Express.Multer.File;
    mocks.findDaily.mockResolvedValueOnce(null);
    mocks.stage.mockImplementation(async ({ draft }) => {
      const row = {
        id: 'revisao',
        input: draft,
        runId: 'leitura',
        classId: 'classe',
        fundId: 'fundo',
        positionDate: new Date('2026-11-18'),
      };
      mocks.find.mockResolvedValue(row);
      mocks.findDaily.mockResolvedValue(row);
      return row;
    });
    mocks.previous.mockResolvedValue(null);
    mocks.metadata.mockResolvedValue({
      file: { id: 'arquivo', originalName: 'carteira.xml' },
      request: null,
    });
    mocks.queueApproval.mockResolvedValue('pedido');
    mocks.publish.mockResolvedValue('publicada');

    expect(
      await stageDailyXml(
        { classId: 'classe', date: '2026-11-18', file, userId: 'analista' },
        new Date('2026-11-19T15:00:00Z'),
      ),
    ).toEqual({ id: 'revisao' });
    expect(mocks.publish).not.toHaveBeenCalled();
    const review = await dailyReviewView('classe', '2026-11-18', new Date('2026-11-19T15:00:00Z'));
    expect(review?.xml.pl).toBe(100);
    expect(review?.publicado_em).toBeNull();
    await expect(
      requestPublication(
        'revisao',
        {
          ajustes: [],
          motivo: 'Valores conferidos',
          versao: review!.versao,
        },
        'analista',
      ),
    ).resolves.toEqual({ pedido_id: 'pedido' });
    expect(mocks.publish).not.toHaveBeenCalled();
    const request = mocks.queueApproval.mock.calls[0][0];
    expect(request.payload.consolidado.pl).toBe(100);
    await expect(
      dailyPublicationExecutor.execute({
        subjectId: 'revisao',
        payload: request.payload,
        reason: request.reason,
        requestedBy: 'analista',
        approvedBy: 'controller',
      }),
    ).resolves.toEqual({ carteira_id: 'publicada' });
    expect(mocks.publish).toHaveBeenCalledWith(
      'revisao',
      expect.anything(),
      'controller',
      expect.any(Date),
    );
  });
});

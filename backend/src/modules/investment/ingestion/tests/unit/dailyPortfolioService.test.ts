import { describe, expect, it, vi } from 'vitest';

import {
  dailyPublicationExecutor,
  dailyReviewView,
  publishHistoricalXml,
  publishReview,
  readDailyXml,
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
  hasPublished: vi.fn(),
  boletas: vi.fn(),
  metadata: vi.fn(),
  emit: vi.fn(),
}));

vi.mock('@shared/database/approvalRequests', () => ({ openApprovalRequest: mocks.queueApproval }));
vi.mock('@shared/events/domainEvents', () => ({ domainEvents: { emit: mocks.emit } }));
vi.mock('../../repositories/dailyPortfolioRepository', () => ({
  findReview: mocks.find,
  findDailyReview: mocks.findDaily,
  findPreviousPortfolio: mocks.previous,
  hasPublishedPosition: mocks.hasPublished,
  boletasInWindow: mocks.boletas,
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

function xmlFile(name: string, dtposicao: string, cnpj = '41778415000178'): Express.Multer.File {
  const buffer = Buffer.from(
    fileXml(
      fundXml({
        cnpj,
        isin: 'BR0E33CTF018',
        dtposicao,
        patliq: 100,
        valorativos: 100,
        quantidade: 100,
        lines: [{ valor: 100, op: 'C' }],
      }),
    ),
  );
  return { buffer, originalname: name, size: buffer.length } as Express.Multer.File;
}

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

  it('guarda o XML em revisão e o analista publica na hora, sem pedido de aprovação', async () => {
    const file = xmlFile('carteira.xml', '20261118');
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
    mocks.boletas.mockResolvedValue([]);
    mocks.metadata.mockResolvedValue({
      file: { id: 'arquivo', originalName: 'carteira.xml' },
      request: null,
    });
    mocks.publish.mockResolvedValue('publicada');

    expect(
      await stageDailyXml(
        { classId: 'classe', date: '2026-11-18', file, userId: 'analista' },
        new Date('2026-11-19T15:00:00Z'),
      ),
    ).toEqual({ id: 'revisao', data: '2026-11-18' });
    expect(mocks.publish).not.toHaveBeenCalled();
    const review = await dailyReviewView('classe', '2026-11-18', new Date('2026-11-19T15:00:00Z'));
    expect(review?.xml.pl).toBe(100);
    expect(review?.publicado_em).toBeNull();
    expect(review?.origem).toEqual({ tipo: 'xml', data_xml: null });
    expect(review?.demonstrativo.balanco.find((row) => row.id === 'pl')?.atual).toBe(100);
    expect(review?.demonstrativo.ponte).toBeNull();

    await expect(
      publishReview(
        'revisao',
        { ajustes: [], movimentacoes: [], versao: review!.versao },
        'analista',
        new Date('2026-11-19T15:00:00Z'),
      ),
    ).resolves.toEqual({ carteira_id: 'publicada' });
    expect(mocks.queueApproval).not.toHaveBeenCalled();
    expect(mocks.publish).toHaveBeenCalledWith(
      'revisao',
      expect.anything(),
      'analista',
      expect.any(Date),
      expect.objectContaining({
        ajustes: [],
        consolidado: expect.objectContaining({ pl: 100 }),
        demonstrativo: expect.objectContaining({ versao: '1.0.0' }),
        movimentacoes: expect.objectContaining({ sugestoes: [], boletas: [] }),
      }),
      [],
      [],
      false,
    );
    expect(mocks.emit).toHaveBeenCalledWith(
      'ingestao.execucao_concluida',
      expect.objectContaining({ runId: 'leitura' }),
    );
  });

  it('o executor do pedido antigo ainda publica, com o aprovador', async () => {
    const review = await dailyReviewView('classe', '2026-11-18', new Date('2026-11-19T15:00:00Z'));
    mocks.publish.mockClear();
    await expect(
      dailyPublicationExecutor.execute({
        subjectId: 'revisao',
        payload: { ajustes: [], motivo: 'Valores conferidos', versao: review!.versao },
        reason: 'Valores conferidos',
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

  it('a quantidade que mudou vira sugestão de movimentação e só publica com a decisão do analista', async () => {
    const now = new Date('2026-11-19T15:00:00Z');
    const line = (quantity: number) => ({
      block: 'acoes',
      description: 'PETR4',
      isin: 'BRPETR4ACNOR0',
      code: 'PETR4',
      instrumentId: null,
      quantity,
      unitPrice: 10,
      marketValue: quantity * 10,
      operation: 'C',
    });
    mocks.previous.mockResolvedValue({
      id: 'anterior',
      positionDate: new Date('2026-11-17'),
      netAssets: 80,
      quotaValue: 1,
      quotaCount: 80,
      totalAssets: 80,
      receivables: 0,
      payables: 0,
      quotasToIssue: 0,
      quotasToRedeem: 0,
      lines: [line(80)],
    });
    mocks.publish.mockClear();
    const review = await dailyReviewView('classe', '2026-11-18', now);
    expect(review?.movimentacoes.sugestoes).toEqual([
      expect.objectContaining({
        sentido: 'compra',
        quantidade_anterior: 80,
        quantidade: 100,
        quantidade_movimentada: 20,
        decisao: null,
      }),
    ]);
    const [suggestion] = review!.movimentacoes.sugestoes;

    await expect(
      publishReview(
        'revisao',
        { ajustes: [], movimentacoes: [], versao: review!.versao },
        'a',
        now,
      ),
    ).rejects.toMatchObject({ code: 'MOVIMENTACAO_SEM_DECISAO' });
    expect(mocks.publish).not.toHaveBeenCalled();

    await publishReview(
      'revisao',
      {
        ajustes: [],
        movimentacoes: [{ chave: suggestion.chave, decisao: 'movimentacao' }],
        versao: review!.versao,
      },
      'analista',
      now,
    );
    expect(mocks.publish).toHaveBeenCalledWith(
      'revisao',
      expect.anything(),
      'analista',
      expect.any(Date),
      expect.objectContaining({
        movimentacoes: expect.objectContaining({
          sugestoes: [
            expect.objectContaining({ decisao: expect.objectContaining({ tipo: 'movimentacao' }) }),
          ],
        }),
      }),
      [
        expect.objectContaining({
          kind: 'compra',
          quantity: 20,
          assetLabel: 'PETR4',
          boletaId: null,
        }),
      ],
      [],
      false,
    );

    mocks.publish.mockClear();
    await publishReview(
      'revisao',
      {
        ajustes: [],
        movimentacoes: [
          {
            chave: suggestion.chave,
            decisao: 'evento',
            evento: 'bonificacao',
            nota: 'Bonificação',
          },
        ],
        versao: review!.versao,
      },
      'analista',
      now,
    );
    expect(mocks.publish).toHaveBeenCalledWith(
      'revisao',
      expect.anything(),
      'analista',
      expect.any(Date),
      expect.anything(),
      [],
      [expect.objectContaining({ kind: 'bonificacao', quantityBefore: 80, quantityAfter: 100 })],
      false,
    );
    mocks.previous.mockResolvedValue(null);
  });

  it('lê a data do próprio XML, sem guardar nada, e avisa se o dia já tem carteira', async () => {
    const file = xmlFile('carteira.xml', '20261105');
    mocks.findDaily.mockResolvedValueOnce({ publishedAt: new Date() });
    const result = await readDailyXml(
      { classId: 'classe', file },
      new Date('2026-11-19T15:00:00Z'),
    );
    expect(result.carteiras).toHaveLength(1);
    expect(result.carteiras[0]).toMatchObject({
      data: '2026-11-05',
      pl: 100,
      pronta: true,
      data_futura: false,
      fecha: true,
      situacao: 'publicada',
    });
    expect(mocks.stage).toHaveBeenCalledTimes(1);
  });

  it('recusa o XML de outra classe na leitura', async () => {
    const file = xmlFile('outra.xml', '20261105', '99999999000199');
    await expect(readDailyXml({ classId: 'classe', file })).rejects.toMatchObject({
      code: 'XML_FORA_DO_CONTEXTO',
    });
  });

  it('carteira manual: o XML de outra data vale para a data escolhida e fica marcado', async () => {
    mocks.stage.mockClear();
    mocks.findDaily.mockResolvedValueOnce(null);
    mocks.stage.mockResolvedValueOnce({ id: 'manual' });
    const file = xmlFile('modelo.xml', '20261001');
    await expect(
      stageDailyXml(
        { classId: 'classe', date: '2026-11-10', file, userId: 'analista', mode: 'manual' },
        new Date('2026-11-19T15:00:00Z'),
      ),
    ).resolves.toEqual({ id: 'manual', data: '2026-11-10' });
    const { draft } = mocks.stage.mock.calls[0][0];
    expect(draft.positionDate).toBe('2026-11-10');
    expect(draft.block.header.dtposicao).toBe('2026-11-10');
    expect(draft.manual).toEqual({ sourceDate: '2026-10-01', fileName: 'modelo.xml' });
    expect(draft.findings.some((f: { code: string }) => f.code === 'carteira_manual')).toBe(true);
  });

  it('o modo normal recusa o XML de data diferente da confirmada', async () => {
    const file = xmlFile('carteira.xml', '20261001');
    await expect(
      stageDailyXml(
        { classId: 'classe', date: '2026-11-10', file, userId: 'analista' },
        new Date('2026-11-19T15:00:00Z'),
      ),
    ).rejects.toMatchObject({ code: 'XML_PENDENTE' });
  });

  it('lote histórico: publica o que fecha, sem comparar, e deixa de fora o dia já publicado', async () => {
    mocks.stage.mockReset();
    mocks.publish.mockReset();
    mocks.findDaily.mockReset();
    mocks.stage.mockResolvedValue({ id: 'revisao-h', runId: 'leitura-h' });
    mocks.publish.mockResolvedValue('posicao-h');
    mocks.hasPublished.mockResolvedValue(true);
    mocks.findDaily.mockResolvedValueOnce(null).mockResolvedValueOnce({ publishedAt: new Date() });
    const now = new Date('2026-11-19T15:00:00Z');

    const first = await publishHistoricalXml(
      { classId: 'classe', file: xmlFile('a.xml', '20250102'), userId: 'analista' },
      now,
    );
    expect(first.resultados).toEqual([
      expect.objectContaining({
        data: '2025-01-02',
        situacao: 'publicada',
        mensagem: expect.stringContaining('ficou como anterior'),
      }),
    ]);
    expect(mocks.publish).toHaveBeenCalledWith(
      'revisao-h',
      expect.anything(),
      'analista',
      now,
      expect.objectContaining({ historico: true, ajustes: [] }),
    );

    const second = await publishHistoricalXml(
      { classId: 'classe', file: xmlFile('b.xml', '20250103'), userId: 'analista' },
      now,
    );
    expect(second.resultados[0]).toMatchObject({ situacao: 'ignorada' });
    expect(mocks.publish).toHaveBeenCalledTimes(1);

    const future = await publishHistoricalXml(
      { classId: 'classe', file: xmlFile('c.xml', '20301231'), userId: 'analista' },
      now,
    );
    expect(future.resultados[0]).toMatchObject({ situacao: 'recusada' });
    expect(mocks.publish).toHaveBeenCalledTimes(1);
  });

  it('lote histórico: a carteira que não fecha consigo mesma é publicada, marcada para ajuste', async () => {
    mocks.publish.mockClear();
    mocks.findDaily.mockResolvedValue(null);
    const broken = Buffer.from(
      fileXml(
        fundXml({
          cnpj: '41778415000178',
          isin: 'BR0E33CTF018',
          dtposicao: '20250104',
          patliq: 100,
          valorativos: 100,
          quantidade: 100,
          lines: [{ valor: 40, op: 'C' }],
        }),
      ),
    );
    const file = {
      buffer: broken,
      originalname: 'd.xml',
      size: broken.length,
    } as Express.Multer.File;
    const result = await publishHistoricalXml(
      { classId: 'classe', file, userId: 'analista' },
      new Date('2026-11-19T15:00:00Z'),
    );
    expect(result.resultados[0]).toMatchObject({
      data: '2025-01-04',
      situacao: 'publicada',
      fecha: false,
      mensagem: expect.stringContaining('Publicada, mas não fecha'),
    });
    expect(mocks.publish).toHaveBeenCalledWith(
      'revisao-h',
      expect.anything(),
      'analista',
      expect.any(Date),
      expect.objectContaining({ historico: true, fecha: false, ajustes: [] }),
    );
  });

  it('a carteira do lote publicada sem fechar volta para ajuste e é publicada de novo', async () => {
    const now = new Date('2026-11-19T15:00:00Z');
    mocks.findDaily.mockReset();
    mocks.find.mockReset();
    mocks.publish.mockReset();
    mocks.stage.mockReset();
    mocks.findDaily.mockResolvedValueOnce(null);
    mocks.stage.mockImplementation(async ({ draft }) => ({
      id: 'revisao-a',
      input: draft,
      runId: 'leitura-a',
      classId: 'classe',
      fundId: 'fundo',
      positionDate: new Date('2026-11-18'),
    }));
    await stageDailyXml(
      { classId: 'classe', date: '2026-11-18', file: xmlFile('a.xml', '20261118'), userId: 'a' },
      now,
    );
    const staged = (await mocks.stage.mock.results[0]!.value) as { input: object };
    const published = {
      id: 'revisao-a',
      input: { ...staged.input, publicacao: { historico: true, fecha: false, ajustes: [] } },
      runId: 'leitura-a',
      classId: 'classe',
      fundId: 'fundo',
      positionDate: new Date('2026-11-18'),
      publishedAt: new Date('2026-11-18T12:00:00Z'),
      publishedPositionId: 'posicao-a',
      voidedAt: null,
    };
    mocks.find.mockResolvedValue(published);
    mocks.findDaily.mockResolvedValue(published);
    mocks.previous.mockResolvedValue(null);
    mocks.boletas.mockResolvedValue([]);
    mocks.metadata.mockResolvedValue({
      file: { id: 'arquivo', originalName: 'a.xml' },
      request: null,
    });
    mocks.publish.mockResolvedValue('posicao-b');

    const view = await dailyReviewView('classe', '2026-11-18', now);
    expect(view).toMatchObject({ origem: { tipo: 'historico' }, ajustavel: true });

    await publishReview(
      'revisao-a',
      { ajustes: [], movimentacoes: [], versao: view!.versao },
      'analista',
      now,
    );
    expect(mocks.publish).toHaveBeenCalledWith(
      'revisao-a',
      expect.anything(),
      'analista',
      now,
      expect.objectContaining({ historico: true, fecha: true }),
      [],
      [],
      true,
    );

    // Uma carteira publicada que fechava não reabre.
    const closed = {
      ...published,
      input: { ...staged.input, publicacao: { historico: true, fecha: true } },
    };
    mocks.find.mockResolvedValue(closed);
    mocks.findDaily.mockResolvedValue(closed);
    const closedView = await dailyReviewView('classe', '2026-11-18', now);
    expect(closedView?.ajustavel).toBe(false);
    await expect(
      publishReview(
        'revisao-a',
        { ajustes: [], movimentacoes: [], versao: closedView!.versao },
        'analista',
        now,
      ),
    ).rejects.toMatchObject({ code: 'JA_PUBLICADA' });
  });
});

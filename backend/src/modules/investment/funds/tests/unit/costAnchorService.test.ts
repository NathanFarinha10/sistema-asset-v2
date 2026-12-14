import { beforeEach, describe, expect, it, vi } from 'vitest';

const repository = vi.hoisted(() => ({
  fundExists: vi.fn(),
  classBelongsToFund: vi.fn(),
  instrumentExists: vi.fn(),
  createCostAnchor: vi.fn(),
  findCostAnchor: vi.fn(),
  annulCostAnchor: vi.fn(),
}));
vi.mock('../../repositories/fundOverviewRepository', () => repository);

import {
  annulCostAnchorBodySchema,
  costAnchorParamsSchema,
  createCostAnchorBodySchema,
} from '../../schemas/fundOverviewSchemas';
import { fundOverviewService } from '../../services/fundOverviewService';

const FUND = '11111111-1111-4111-8111-111111111111';
const CLASS = '22222222-2222-4222-8222-222222222222';
const ASSET = '33333333-3333-4333-8333-333333333333';
const ANCHOR = '44444444-4444-4444-8444-444444444444';

const valid = {
  classe_id: CLASS,
  instrumento_id: ASSET,
  descricao: 'ARRI11',
  data_base: '2026-06-01',
  quantidade: 100,
  preco_medio: 9.5,
  motivo: 'Preço médio da nota de corretagem de 2024',
};

const create = (over: Partial<Parameters<typeof fundOverviewService.createCostAnchor>[0]> = {}) =>
  fundOverviewService.createCostAnchor({
    fundId: FUND,
    classId: CLASS,
    instrumentId: ASSET,
    description: 'ARRI11',
    date: '2026-06-01',
    quantity: 100,
    averagePrice: 9.5,
    reason: 'Nota de corretagem',
    by: 'u1',
    today: '2026-12-15',
    ...over,
  });

async function code(promise: Promise<unknown>): Promise<string | undefined> {
  try {
    await promise;
  } catch (error) {
    return (error as { code?: string }).code;
  }
  return undefined;
}

beforeEach(() => {
  vi.resetAllMocks();
  repository.fundExists.mockResolvedValue(true);
  repository.classBelongsToFund.mockResolvedValue(true);
  repository.instrumentExists.mockResolvedValue(true);
  repository.createCostAnchor.mockImplementation(async (input) => ({ id: ANCHOR, ...input }));
});

describe('preço médio informado: contrato', () => {
  it('aceita o lançamento completo', () => {
    expect(createCostAnchorBodySchema.parse(valid)).toMatchObject({
      quantidade: 100,
      preco_medio: 9.5,
    });
  });

  it('exige quantidade e preço médio maiores que zero, e o motivo', () => {
    expect(createCostAnchorBodySchema.safeParse({ ...valid, quantidade: 0 }).success).toBe(false);
    expect(createCostAnchorBodySchema.safeParse({ ...valid, preco_medio: -1 }).success).toBe(false);
    expect(createCostAnchorBodySchema.safeParse({ ...valid, motivo: '  ' }).success).toBe(false);
  });

  it('a data-base tem de existir no calendário', () => {
    expect(
      createCostAnchorBodySchema.safeParse({ ...valid, data_base: '2026-02-31' }).success,
    ).toBe(false);
    expect(
      createCostAnchorBodySchema.safeParse({ ...valid, data_base: '01/06/2026' }).success,
    ).toBe(false);
  });

  it('anular exige o motivo, e o id vem em UUID', () => {
    expect(annulCostAnchorBodySchema.safeParse({ motivo: 'x' }).success).toBe(false);
    expect(annulCostAnchorBodySchema.parse({ motivo: ' Número errado ' }).motivo).toBe(
      'Número errado',
    );
    expect(costAnchorParamsSchema.safeParse({ id: FUND, anchorId: 'abc' }).success).toBe(false);
  });
});

describe('preço médio informado: lançar', () => {
  it('grava com autor, a data-base e o motivo', async () => {
    await create();
    expect(repository.createCostAnchor).toHaveBeenCalledWith(
      expect.objectContaining({
        fundId: FUND,
        classId: CLASS,
        instrumentId: ASSET,
        anchorDate: '2026-06-01',
        quantity: 100,
        averagePrice: 9.5,
        reason: 'Nota de corretagem',
        by: 'u1',
      }),
    );
  });

  it('aceita a data-base de hoje e recusa a de amanhã', async () => {
    expect(await code(create({ date: '2026-12-15' }))).toBeUndefined();
    expect(await code(create({ date: '2026-12-16' }))).toBe('DATA_BASE_FUTURA');
  });

  it('recusa fundo, classe de outro fundo e ativo que não existem', async () => {
    repository.fundExists.mockResolvedValue(false);
    expect(await code(create())).toBe('FUNDO_NAO_ENCONTRADO');
    repository.fundExists.mockResolvedValue(true);
    repository.classBelongsToFund.mockResolvedValue(false);
    expect(await code(create())).toBe('CLASSE_NAO_ENCONTRADA');
    repository.classBelongsToFund.mockResolvedValue(true);
    repository.instrumentExists.mockResolvedValue(false);
    expect(await code(create())).toBe('ATIVO_NAO_ENCONTRADO');
    expect(repository.createCostAnchor).not.toHaveBeenCalled();
  });
});

describe('preço médio informado: anular', () => {
  const found = (over = {}) => ({ id: ANCHOR, fundId: FUND, annulledAt: null, ...over });

  it('anula com motivo e autor, sem apagar', async () => {
    repository.findCostAnchor.mockResolvedValue(found());
    repository.annulCostAnchor.mockResolvedValue({ id: ANCHOR });
    await fundOverviewService.annulCostAnchor({
      fundId: FUND,
      anchorId: ANCHOR,
      reason: 'Número errado',
      by: 'u1',
    });
    expect(repository.annulCostAnchor).toHaveBeenCalledWith(
      expect.objectContaining({ id: ANCHOR, reason: 'Número errado', by: 'u1' }),
    );
  });

  it('não acha o lançamento de outro fundo e não anula duas vezes', async () => {
    repository.findCostAnchor.mockResolvedValue(found({ fundId: 'outro' }));
    expect(
      await code(
        fundOverviewService.annulCostAnchor({
          fundId: FUND,
          anchorId: ANCHOR,
          reason: 'x',
          by: null,
        }),
      ),
    ).toBe('PRECO_MEDIO_NAO_ENCONTRADO');
    repository.findCostAnchor.mockResolvedValue(found({ annulledAt: new Date() }));
    expect(
      await code(
        fundOverviewService.annulCostAnchor({
          fundId: FUND,
          anchorId: ANCHOR,
          reason: 'x',
          by: null,
        }),
      ),
    ).toBe('PRECO_MEDIO_JA_ANULADO');
    expect(repository.annulCostAnchor).not.toHaveBeenCalled();
  });
});

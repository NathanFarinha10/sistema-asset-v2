import { beforeEach, describe, expect, it, vi } from 'vitest';

const repository = vi.hoisted(() => ({
  findClass: vi.fn(),
  findInstrument: vi.fn(),
  createBoleta: vi.fn(),
  findBoleta: vi.fn(),
  cancelBoleta: vi.fn(),
  listMovements: vi.fn(),
  findMovement: vi.fn(),
  annulMovement: vi.fn(),
}));
vi.mock('../../repositories/movementRepository', () => repository);

import { movementService } from '../../services/movementService';
import { createBoletaBodySchema, listMovementsQuerySchema } from '../../schemas/movementSchemas';

const NOW = new Date('2026-12-14T15:00:00.000Z');
const CLASS_ID = '11111111-1111-4111-8111-111111111111';
const INSTRUMENT_ID = '22222222-2222-4222-8222-222222222222';

const body = (change: Record<string, unknown> = {}) =>
  createBoletaBodySchema.parse({
    classe_id: CLASS_ID,
    tipo: 'compra',
    data_operacao: '2026-12-10',
    instrumento_id: INSTRUMENT_ID,
    quantidade: 100,
    preco: 10.5,
    documento: { tipo: 'nota_de_corretagem', numero: '123' },
    ...change,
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
  Object.values(repository).forEach((fn) => fn.mockReset());
  repository.findClass.mockResolvedValue({ id: CLASS_ID, fundId: 'fundo-1' });
  repository.findInstrument.mockResolvedValue({
    id: INSTRUMENT_ID,
    versions: [{ name: 'PETR4' }],
  });
  repository.createBoleta.mockResolvedValue({ id: 'b1' });
});

describe('registrar boleta', () => {
  it('grava a boleta registrada, manual, com o documento e a descrição padrão', async () => {
    const result = await movementService.createBoleta(body({ custos: 5 }), 'user-1', NOW);
    expect(result).toEqual({ id: 'b1' });
    const data = repository.createBoleta.mock.calls[0][0];
    expect(data).toMatchObject({
      fundId: 'fundo-1',
      classId: CLASS_ID,
      kind: 'compra',
      instrumentId: INSTRUMENT_ID,
      quantity: 100,
      unitPrice: 10.5,
      costs: 5,
      description: 'Compra de PETR4',
      source: 'manual',
      status: 'registrada',
      recordedBy: 'user-1',
      settlementDate: null,
    });
    expect(data.tradeDate).toEqual(new Date('2026-12-10T00:00:00.000Z'));
    expect(data.sourceRef).toEqual({
      documento: { tipo: 'nota_de_corretagem', numero: '123' },
    });
  });

  it('recusa data futura, classe e ativo que não existem', async () => {
    expect(
      await code(movementService.createBoleta(body({ data_operacao: '2026-12-15' }), 'u', NOW)),
    ).toBe('DATA_FUTURA');
    repository.findClass.mockResolvedValue(null);
    expect(await code(movementService.createBoleta(body(), 'u', NOW))).toBe(
      'CLASSE_NAO_ENCONTRADA',
    );
    repository.findClass.mockResolvedValue({ id: CLASS_ID, fundId: 'fundo-1' });
    repository.findInstrument.mockResolvedValue(null);
    expect(await code(movementService.createBoleta(body(), 'u', NOW))).toBe('ATIVO_NAO_ENCONTRADO');
    expect(repository.createBoleta).not.toHaveBeenCalled();
  });

  it('o corpo recusa aplicação, valores não positivos e liquidação antes da operação', () => {
    const parse = (change: Record<string, unknown>) =>
      createBoletaBodySchema.safeParse({
        classe_id: CLASS_ID,
        tipo: 'compra',
        data_operacao: '2026-12-10',
        instrumento_id: INSTRUMENT_ID,
        quantidade: 1,
        preco: 1,
        documento: { tipo: 'outro' },
        ...change,
      }).success;
    expect(parse({})).toBe(true);
    expect(parse({ tipo: 'aplicacao' })).toBe(false);
    expect(parse({ quantidade: 0 })).toBe(false);
    expect(parse({ preco: -1 })).toBe(false);
    expect(parse({ custos: -1 })).toBe(false);
    expect(parse({ data_liquidacao: '2026-12-09' })).toBe(false);
    expect(parse({ data_operacao: '2026-02-30' })).toBe(false);
  });
});

describe('cancelar boleta', () => {
  it('cancela a boleta registrada, com o motivo', async () => {
    repository.findBoleta.mockResolvedValue({ id: 'b1', status: 'registrada' });
    repository.cancelBoleta.mockResolvedValue(true);
    await expect(movementService.cancelBoleta('b1', 'Duplicada', 'u', NOW)).resolves.toEqual({
      cancelada: true,
    });
    expect(repository.cancelBoleta).toHaveBeenCalledWith('b1', 'u', 'Duplicada', NOW);
  });

  it('não cancela a que já foi cancelada nem a cumprida por movimentação', async () => {
    repository.findBoleta.mockResolvedValue({ id: 'b1', status: 'cancelada' });
    expect(await code(movementService.cancelBoleta('b1', 'Duplicada', 'u', NOW))).toBe(
      'BOLETA_CANCELADA',
    );
    repository.findBoleta.mockResolvedValue({ id: 'b1', status: 'cumprida' });
    expect(await code(movementService.cancelBoleta('b1', 'Duplicada', 'u', NOW))).toBe(
      'BOLETA_CUMPRIDA',
    );
    repository.findBoleta.mockResolvedValue(null);
    expect(await code(movementService.cancelBoleta('b1', 'Duplicada', 'u', NOW))).toBe(
      'BOLETA_NAO_ENCONTRADA',
    );
    expect(repository.cancelBoleta).not.toHaveBeenCalled();
  });

  it('avisa quando a boleta mudou de situação no meio do caminho', async () => {
    repository.findBoleta.mockResolvedValue({ id: 'b1', status: 'registrada' });
    repository.cancelBoleta.mockResolvedValue(false);
    expect(await code(movementService.cancelBoleta('b1', 'Duplicada', 'u', NOW))).toBe(
      'BOLETA_MUDOU',
    );
  });
});

describe('anular movimentação', () => {
  it('anula, com autor e motivo', async () => {
    repository.findMovement.mockResolvedValue({ id: 'm1', annulledAt: null });
    repository.annulMovement.mockResolvedValue(1);
    await expect(movementService.annul('m1', 'Lida errada', 'u', NOW)).resolves.toEqual({
      anulada: true,
    });
    expect(repository.annulMovement).toHaveBeenCalledWith('m1', 'u', 'Lida errada', NOW);
  });

  it('recusa a que não existe, a já anulada e a que mudou no meio do caminho', async () => {
    repository.findMovement.mockResolvedValue(null);
    expect(await code(movementService.annul('m1', 'Lida errada', 'u', NOW))).toBe(
      'MOVIMENTACAO_NAO_ENCONTRADA',
    );
    repository.findMovement.mockResolvedValue({ id: 'm1', annulledAt: NOW });
    expect(await code(movementService.annul('m1', 'Lida errada', 'u', NOW))).toBe('JA_ANULADA');
    repository.findMovement.mockResolvedValue({ id: 'm1', annulledAt: null });
    repository.annulMovement.mockResolvedValue(0);
    expect(await code(movementService.annul('m1', 'Lida errada', 'u', NOW))).toBe(
      'MOVIMENTACAO_MUDOU',
    );
  });
});

describe('listar movimentações', () => {
  it('traduz o filtro da consulta e esconde as anuladas por padrão', async () => {
    repository.listMovements.mockResolvedValue({ rows: [], truncated: false });
    await movementService.list(
      listMovementsQuerySchema.parse({ fundo_id: CLASS_ID, sentido: 'venda', de: '2026-12-01' }),
    );
    expect(repository.listMovements).toHaveBeenCalledWith({
      fundId: CLASS_ID,
      classId: undefined,
      instrumentId: undefined,
      from: '2026-12-01',
      to: undefined,
      kind: 'venda',
      includeAnnulled: false,
    });
  });

  it('recusa período invertido', () => {
    expect(
      listMovementsQuerySchema.safeParse({ de: '2026-12-10', ate: '2026-12-01' }).success,
    ).toBe(false);
  });
});

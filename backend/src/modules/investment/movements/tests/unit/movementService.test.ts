import { beforeEach, describe, expect, it, vi } from 'vitest';

const repository = vi.hoisted(() => ({
  findClass: vi.fn(),
  findInstrument: vi.fn(),
  createBoleta: vi.fn(),
  findBoleta: vi.fn(),
  cancelBoleta: vi.fn(),
  findBoletaForEdit: vi.fn(),
  reviseBoleta: vi.fn(),
  listRevisions: vi.fn(),
  listMovements: vi.fn(),
  findMovement: vi.fn(),
  annulMovement: vi.fn(),
}));
vi.mock('../../repositories/movementRepository', () => repository);

// O escopo por gestora lê o banco; o teste o troca por uma versão em memória.
const scopeDb = vi.hoisted(() => ({
  fundIdsInScope: vi.fn(),
  assertFundsInScope: vi.fn(),
}));
vi.mock('@shared/database/managerScope', () => scopeDb);

import type { ManagerScope } from '@shared/domain/managerScope';
import { AppError } from '@shared/errors';

import { movementService } from '../../services/movementService';
import {
  createBoletaBodySchema,
  editBoletaBodySchema,
  listMovementsQuerySchema,
} from '../../schemas/movementSchemas';

const NOW = new Date('2026-12-14T15:00:00.000Z');
const SCOPE: ManagerScope = { userId: 'u1', all: false, managerCnpjs: ['11111111000111'] };
const OUT_OF_SCOPE = 'fundo-de-fora';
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
  Object.values(scopeDb).forEach((fn) => fn.mockReset());
  // Só o fundo de fora é recusado, como a guarda do banco faria (403 `FORA_DA_GESTORA`).
  scopeDb.assertFundsInScope.mockImplementation(async (_scope: ManagerScope, ids: string[]) => {
    if (ids.includes(OUT_OF_SCOPE)) {
      throw new AppError('Fundo de outra gestora', 403, { code: 'FORA_DA_GESTORA' });
    }
  });
  scopeDb.fundIdsInScope.mockResolvedValue(null);
  repository.findClass.mockResolvedValue({ id: CLASS_ID, fundId: 'fundo-1' });
  repository.findInstrument.mockResolvedValue({
    id: INSTRUMENT_ID,
    versions: [{ name: 'PETR4' }],
  });
  repository.createBoleta.mockResolvedValue({ id: 'b1' });
});

describe('registrar boleta', () => {
  it('grava a boleta registrada, manual, com o documento e a descrição padrão', async () => {
    const result = await movementService.createBoleta(SCOPE, body({ custos: 5 }), 'user-1', NOW);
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
      await code(
        movementService.createBoleta(SCOPE, body({ data_operacao: '2026-12-15' }), 'u', NOW),
      ),
    ).toBe('DATA_FUTURA');
    repository.findClass.mockResolvedValue(null);
    expect(await code(movementService.createBoleta(SCOPE, body(), 'u', NOW))).toBe(
      'CLASSE_NAO_ENCONTRADA',
    );
    repository.findClass.mockResolvedValue({ id: CLASS_ID, fundId: 'fundo-1' });
    repository.findInstrument.mockResolvedValue(null);
    expect(await code(movementService.createBoleta(SCOPE, body(), 'u', NOW))).toBe(
      'ATIVO_NAO_ENCONTRADO',
    );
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
    repository.findBoleta.mockResolvedValue({ id: 'b1', fundId: 'fundo-1', status: 'registrada' });
    repository.cancelBoleta.mockResolvedValue(true);
    await expect(movementService.cancelBoleta(SCOPE, 'b1', 'Duplicada', 'u', NOW)).resolves.toEqual(
      {
        cancelada: true,
      },
    );
    expect(repository.cancelBoleta).toHaveBeenCalledWith('b1', 'u', 'Duplicada', NOW);
  });

  it('não cancela a que já foi cancelada nem a cumprida por movimentação', async () => {
    repository.findBoleta.mockResolvedValue({ id: 'b1', fundId: 'fundo-1', status: 'cancelada' });
    expect(await code(movementService.cancelBoleta(SCOPE, 'b1', 'Duplicada', 'u', NOW))).toBe(
      'BOLETA_CANCELADA',
    );
    repository.findBoleta.mockResolvedValue({ id: 'b1', fundId: 'fundo-1', status: 'cumprida' });
    expect(await code(movementService.cancelBoleta(SCOPE, 'b1', 'Duplicada', 'u', NOW))).toBe(
      'BOLETA_CUMPRIDA',
    );
    repository.findBoleta.mockResolvedValue(null);
    expect(await code(movementService.cancelBoleta(SCOPE, 'b1', 'Duplicada', 'u', NOW))).toBe(
      'BOLETA_NAO_ENCONTRADA',
    );
    expect(repository.cancelBoleta).not.toHaveBeenCalled();
  });

  it('avisa quando a boleta mudou de situação no meio do caminho', async () => {
    repository.findBoleta.mockResolvedValue({ id: 'b1', fundId: 'fundo-1', status: 'registrada' });
    repository.cancelBoleta.mockResolvedValue(false);
    expect(await code(movementService.cancelBoleta(SCOPE, 'b1', 'Duplicada', 'u', NOW))).toBe(
      'BOLETA_MUDOU',
    );
  });
});

describe('anular movimentação', () => {
  it('anula, com autor e motivo', async () => {
    repository.findMovement.mockResolvedValue({ id: 'm1', fundId: 'fundo-1', annulledAt: null });
    repository.annulMovement.mockResolvedValue(1);
    await expect(movementService.annul(SCOPE, 'm1', 'Lida errada', 'u', NOW)).resolves.toEqual({
      anulada: true,
    });
    expect(repository.annulMovement).toHaveBeenCalledWith('m1', 'u', 'Lida errada', NOW);
  });

  it('recusa a que não existe, a já anulada e a que mudou no meio do caminho', async () => {
    repository.findMovement.mockResolvedValue(null);
    expect(await code(movementService.annul(SCOPE, 'm1', 'Lida errada', 'u', NOW))).toBe(
      'MOVIMENTACAO_NAO_ENCONTRADA',
    );
    repository.findMovement.mockResolvedValue({ id: 'm1', fundId: 'fundo-1', annulledAt: NOW });
    expect(await code(movementService.annul(SCOPE, 'm1', 'Lida errada', 'u', NOW))).toBe(
      'JA_ANULADA',
    );
    repository.findMovement.mockResolvedValue({ id: 'm1', fundId: 'fundo-1', annulledAt: null });
    repository.annulMovement.mockResolvedValue(0);
    expect(await code(movementService.annul(SCOPE, 'm1', 'Lida errada', 'u', NOW))).toBe(
      'MOVIMENTACAO_MUDOU',
    );
  });
});

describe('listar movimentações', () => {
  it('traduz o filtro da consulta e esconde as anuladas por padrão', async () => {
    repository.listMovements.mockResolvedValue({ rows: [], truncated: false });
    await movementService.list(
      SCOPE,
      listMovementsQuerySchema.parse({ fundo_id: CLASS_ID, sentido: 'venda', de: '2026-12-01' }),
    );
    expect(repository.listMovements).toHaveBeenCalledWith({
      fundIds: [CLASS_ID],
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

describe('escopo por gestora (fase 2)', () => {
  const ALL: ManagerScope = { userId: 'u1', all: true, managerCnpjs: [] };

  it('a lista traz só os fundos do escopo quando a consulta não cita fundo', async () => {
    scopeDb.fundIdsInScope.mockResolvedValue(new Set(['fundo-1', 'fundo-2']));
    repository.listMovements.mockResolvedValue({ rows: [], truncated: false });
    await movementService.list(SCOPE, listMovementsQuerySchema.parse({}));
    expect(repository.listMovements.mock.calls[0][0].fundIds).toEqual(['fundo-1', 'fundo-2']);
  });

  it('quem vê todas as gestoras lista sem filtro de fundo', async () => {
    scopeDb.fundIdsInScope.mockResolvedValue(null);
    repository.listMovements.mockResolvedValue({ rows: [], truncated: false });
    await movementService.list(ALL, listMovementsQuerySchema.parse({}));
    expect(repository.listMovements.mock.calls[0][0].fundIds).toBeUndefined();
  });

  it('o fundo de fora citado na consulta resulta em lista vazia, nunca nos dados dele', async () => {
    scopeDb.fundIdsInScope.mockResolvedValue(new Set(['fundo-1']));
    repository.listMovements.mockResolvedValue({ rows: [], truncated: false });
    await movementService.list(
      SCOPE,
      listMovementsQuerySchema.parse({ fundo_id: '44444444-4444-4444-8444-444444444444' }),
    );
    expect(repository.listMovements.mock.calls[0][0].fundIds).toEqual([]);
  });

  it('registrar boleta numa subclasse de fundo de fora é recusado (403) e nada é gravado', async () => {
    repository.findClass.mockResolvedValue({ id: CLASS_ID, fundId: OUT_OF_SCOPE });
    expect(await code(movementService.createBoleta(SCOPE, body(), 'u', NOW))).toBe(
      'FORA_DA_GESTORA',
    );
    expect(repository.createBoleta).not.toHaveBeenCalled();
  });

  it('corrigir, cancelar e ver as revisões da boleta de fundo de fora é recusado', async () => {
    repository.findBoletaForEdit.mockResolvedValue({ id: 'b1', fundId: OUT_OF_SCOPE });
    repository.findBoleta.mockResolvedValue({
      id: 'b1',
      fundId: OUT_OF_SCOPE,
      status: 'registrada',
    });
    const edit = editBoletaBodySchema.parse({ motivo: 'Preço digitado errado', preco: 11 });
    expect(await code(movementService.editBoleta(SCOPE, 'b1', edit, 'u', NOW))).toBe(
      'FORA_DA_GESTORA',
    );
    expect(await code(movementService.cancelBoleta(SCOPE, 'b1', 'Duplicada', 'u', NOW))).toBe(
      'FORA_DA_GESTORA',
    );
    expect(await code(movementService.revisions(SCOPE, 'b1'))).toBe('FORA_DA_GESTORA');
    expect(repository.reviseBoleta).not.toHaveBeenCalled();
    expect(repository.cancelBoleta).not.toHaveBeenCalled();
    expect(repository.listRevisions).not.toHaveBeenCalled();
  });

  it('mudar a boleta para uma subclasse de fundo de fora é recusado', async () => {
    const other = '33333333-3333-4333-8333-333333333333';
    repository.findBoletaForEdit.mockResolvedValue({
      id: 'b1',
      fundId: 'fundo-1',
      classId: CLASS_ID,
      kind: 'compra',
      tradeDate: new Date('2026-12-10T00:00:00.000Z'),
      settlementDate: null,
      instrumentId: INSTRUMENT_ID,
      quantity: { toString: () => '100' },
      unitPrice: { toString: () => '10.5' },
      costs: { toString: () => '0' },
      description: 'Compra de PETR4',
      counterparty: null,
      sourceRef: null,
      status: 'registrada',
      booking: null,
    });
    repository.findClass.mockResolvedValue({ id: other, fundId: OUT_OF_SCOPE });
    const edit = editBoletaBodySchema.parse({ motivo: 'Subclasse errada', classe_id: other });
    expect(await code(movementService.editBoleta(SCOPE, 'b1', edit, 'u', NOW))).toBe(
      'FORA_DA_GESTORA',
    );
    expect(repository.reviseBoleta).not.toHaveBeenCalled();
  });

  it('anular a movimentação de fundo de fora é recusado; a de fundo do escopo segue', async () => {
    repository.findMovement.mockResolvedValue({ id: 'm1', fundId: OUT_OF_SCOPE, annulledAt: null });
    expect(await code(movementService.annul(SCOPE, 'm1', 'Lida errada', 'u', NOW))).toBe(
      'FORA_DA_GESTORA',
    );
    expect(repository.annulMovement).not.toHaveBeenCalled();
    repository.findMovement.mockResolvedValue({ id: 'm1', fundId: 'fundo-1', annulledAt: null });
    repository.annulMovement.mockResolvedValue(1);
    await expect(movementService.annul(SCOPE, 'm1', 'Lida errada', 'u', NOW)).resolves.toEqual({
      anulada: true,
    });
  });

  it('recurso que não existe segue sendo 404, não 403', async () => {
    repository.findMovement.mockResolvedValue(null);
    expect(await code(movementService.annul(SCOPE, 'm1', 'Lida errada', 'u', NOW))).toBe(
      'MOVIMENTACAO_NAO_ENCONTRADA',
    );
  });
});

describe('editar boleta (15/12/2026)', () => {
  const stored = (change: Record<string, unknown> = {}) => ({
    id: 'b1',
    fundId: 'fundo-1',
    classId: CLASS_ID,
    kind: 'compra',
    tradeDate: new Date('2026-12-10T00:00:00.000Z'),
    settlementDate: null,
    instrumentId: INSTRUMENT_ID,
    quantity: { toString: () => '100' },
    unitPrice: { toString: () => '10.5' },
    costs: { toString: () => '0' },
    description: 'Compra de PETR4',
    counterparty: null,
    sourceRef: { documento: { tipo: 'nota_de_corretagem', numero: '123', observacao: null } },
    status: 'registrada',
    booking: null,
    ...change,
  });
  const edit = (change: Record<string, unknown>) =>
    editBoletaBodySchema.parse({ motivo: 'Preço digitado errado', ...change });
  const revise = (change: Record<string, unknown>, by = 'u') =>
    movementService.editBoleta(SCOPE, 'b1', edit(change), by, NOW);

  beforeEach(() => {
    repository.findBoletaForEdit.mockResolvedValue(stored());
    repository.reviseBoleta.mockResolvedValue(true);
  });

  it('grava a correção com o antes e o depois só do que mudou, e o motivo', async () => {
    const result = await revise({ preco: 11, custos: 3 }, 'u1');
    expect(result).toEqual({ campos: ['preco', 'custos'] });
    const [id, data, revision, by, at] = repository.reviseBoleta.mock.calls[0];
    expect(id).toBe('b1');
    expect(data).toMatchObject({ unitPrice: 11, costs: 3, quantity: 100, kind: 'compra' });
    expect(revision).toEqual({
      before: { preco: 10.5, custos: 0 },
      after: { preco: 11, custos: 3 },
      reason: 'Preço digitado errado',
    });
    expect([by, at]).toEqual(['u1', NOW]);
  });

  it('trocar a classe leva o fundo junto; trocar o ativo confere o cadastro', async () => {
    const other = '33333333-3333-4333-8333-333333333333';
    repository.findClass.mockResolvedValue({ id: other, fundId: 'fundo-2' });
    await revise({ classe_id: other }, 'u1');
    expect(repository.reviseBoleta.mock.calls[0][1]).toMatchObject({
      classId: other,
      fundId: 'fundo-2',
    });

    repository.findClass.mockResolvedValue({ id: CLASS_ID, fundId: 'fundo-1' });
    repository.findInstrument.mockResolvedValue(null);
    expect(await code(revise({ instrumento_id: other }, 'u1'))).toBe('ATIVO_NAO_ENCONTRADO');
  });

  it('não edita a cancelada, a cumprida por movimentação nem a que não existe', async () => {
    repository.findBoletaForEdit.mockResolvedValue(stored({ status: 'cancelada' }));
    expect(await code(revise({ preco: 11 }))).toBe('BOLETA_CANCELADA');
    repository.findBoletaForEdit.mockResolvedValue(stored({ status: 'cumprida' }));
    expect(await code(revise({ preco: 11 }))).toBe('BOLETA_CUMPRIDA');
    repository.findBoletaForEdit.mockResolvedValue(null);
    expect(await code(revise({ preco: 11 }))).toBe('BOLETA_NAO_ENCONTRADA');
    expect(repository.reviseBoleta).not.toHaveBeenCalled();
  });

  it('recusa quando nada mudou, data futura e liquidação antes da operação', async () => {
    expect(await code(revise({ preco: 10.5 }))).toBe('SEM_ALTERACAO');
    expect(await code(revise({ data_operacao: '2026-12-15' }))).toBe('DATA_FUTURA');
    expect(await code(revise({ data_liquidacao: '2026-12-09' }))).toBe(
      'LIQUIDACAO_ANTES_DA_OPERACAO',
    );
  });

  it('a boleta que explica uma operação da esteira não muda de tipo, classe nem ativo', async () => {
    repository.findBoletaForEdit.mockResolvedValue(stored({ booking: { operationId: 'op1' } }));
    expect(await code(revise({ tipo: 'venda' }))).toBe('BOLETA_LIGADA');
    await revise({ quantidade: 90 });
    expect(repository.reviseBoleta).toHaveBeenCalledTimes(1);
  });

  it('avisa quando a boleta mudou de situação no meio do caminho', async () => {
    repository.reviseBoleta.mockResolvedValue(false);
    expect(await code(revise({ preco: 11 }))).toBe('BOLETA_MUDOU');
  });

  it('o corpo exige o motivo e ao menos um campo', () => {
    expect(editBoletaBodySchema.safeParse({ preco: 11 }).success).toBe(false);
    expect(editBoletaBodySchema.safeParse({ motivo: 'Preço digitado errado' }).success).toBe(false);
    expect(
      editBoletaBodySchema.safeParse({ preco: 0, motivo: 'Preço digitado errado' }).success,
    ).toBe(false);
    expect(
      editBoletaBodySchema.safeParse({ preco: 11, motivo: 'Preço digitado errado' }).success,
    ).toBe(true);
  });
});

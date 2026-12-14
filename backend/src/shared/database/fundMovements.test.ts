import type { Prisma } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';

import { annulFundMovements } from './fundMovements';

const NOW = new Date('2026-12-14T15:00:00.000Z');
const input = { by: 'u', reason: 'Lida errada', now: NOW };

function tx(movements: unknown[]) {
  const fake = {
    fundMovement: { findMany: vi.fn().mockResolvedValue(movements), update: vi.fn() },
    boleta: { update: vi.fn() },
  };
  return { fake, client: fake as unknown as Prisma.TransactionClient };
}

describe('annulFundMovements', () => {
  it('anula só as que ainda valem, sem apagar, e devolve a boleta cumprida para registrada', async () => {
    const { fake, client } = tx([
      { id: 'm1', boleta: { id: 'b1', source: 'manual', status: 'cumprida' } },
      { id: 'm2', boleta: null },
    ]);
    await expect(annulFundMovements(client, { fundId: 'f' }, input)).resolves.toBe(2);
    expect(fake.fundMovement.findMany.mock.calls[0][0].where).toEqual({
      fundId: 'f',
      annulledAt: null,
    });
    expect(fake.fundMovement.update).toHaveBeenCalledWith({
      where: { id: 'm1' },
      data: { annulledAt: NOW, annulledBy: 'u', annulReason: 'Lida errada' },
    });
    expect(fake.boleta.update).toHaveBeenCalledTimes(1);
    expect(fake.boleta.update).toHaveBeenCalledWith({
      where: { id: 'b1' },
      data: { status: 'registrada' },
    });
  });

  it('cancela a boleta que nasceu da própria leitura do XML', async () => {
    const { fake, client } = tx([
      { id: 'm1', boleta: { id: 'b1', source: 'leitura_do_xml', status: 'cumprida' } },
    ]);
    await annulFundMovements(client, { id: 'm1' }, input);
    expect(fake.boleta.update).toHaveBeenCalledWith({
      where: { id: 'b1' },
      data: {
        status: 'cancelada',
        cancelledAt: NOW,
        cancelledBy: 'u',
        cancelReason: 'Lida errada',
      },
    });
  });

  it('não mexe na boleta que já não está cumprida', async () => {
    const { fake, client } = tx([
      { id: 'm1', boleta: { id: 'b1', source: 'manual', status: 'cancelada' } },
    ]);
    await annulFundMovements(client, { id: 'm1' }, input);
    expect(fake.boleta.update).not.toHaveBeenCalled();
  });
});

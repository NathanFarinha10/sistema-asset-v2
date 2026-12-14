import type { Prisma } from '@prisma/client';

/**
 * Anula movimentações realizadas do fundo, sem apagar nada (corrigir não apaga): a movimentação
 * fica marcada com autor, momento e motivo. A boleta que ela cumpriu volta a `registrada`, a
 * menos que tenha nascido da própria movimentação (`leitura_do_xml`): essa é cancelada junto.
 *
 * Mora aqui porque quem anula é tanto a tela de Movimentações quanto a anulação da carteira que
 * confirmou a movimentação (módulos diferentes, mesma regra).
 */
export async function annulFundMovements(
  tx: Prisma.TransactionClient,
  where: Prisma.FundMovementWhereInput,
  input: { by: string; reason: string; now: Date },
): Promise<number> {
  const movements = await tx.fundMovement.findMany({
    where: { ...where, annulledAt: null },
    select: { id: true, boleta: { select: { id: true, source: true, status: true } } },
  });
  for (const movement of movements) {
    await tx.fundMovement.update({
      where: { id: movement.id },
      data: { annulledAt: input.now, annulledBy: input.by, annulReason: input.reason },
    });
    const boleta = movement.boleta;
    if (!boleta || boleta.status !== 'cumprida') continue;
    await tx.boleta.update({
      where: { id: boleta.id },
      data:
        boleta.source === 'leitura_do_xml'
          ? {
              status: 'cancelada',
              cancelledAt: input.now,
              cancelledBy: input.by,
              cancelReason: input.reason,
            }
          : { status: 'registrada' },
    });
  }
  return movements.length;
}

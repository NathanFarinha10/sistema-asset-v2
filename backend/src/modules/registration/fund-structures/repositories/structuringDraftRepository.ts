import { prisma } from '@shared/database/prisma';

import type { StructuringDraftSource } from '../utils/structuringDraft';

/**
 * Lê o fundo em estruturação de Oportunidades direto das tabelas (sem importar o módulo), para
 * o rascunho do Novo fundo: o nome, os participantes (da oportunidade e da estruturação) e a
 * taxa de gestão da viabilidade vigente.
 */
export async function structuringDraftSource(id: string): Promise<StructuringDraftSource | null> {
  const row = await prisma.structuringFund.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      fundId: true,
      participants: {
        where: { removedAt: null },
        orderBy: { addedAt: 'asc' },
        select: { role: true, personId: true },
      },
      opportunity: {
        select: {
          viabilities: {
            orderBy: { createdAt: 'desc' },
            take: 1,
            select: { managementFee: true },
          },
          participants: {
            where: { removedAt: null },
            orderBy: { addedAt: 'asc' },
            select: { role: true, personId: true },
          },
        },
      },
    },
  });
  if (!row) return null;
  // Os da estruturação primeiro: são os mais recentes, decididos depois da aprovação.
  const participants = [...row.participants, ...(row.opportunity?.participants ?? [])];
  const people = participants.length
    ? await prisma.personVersion.findMany({
        where: {
          personId: { in: participants.map((p) => p.personId) },
          knownTo: null,
          validTo: null,
        },
        select: { personId: true, name: true, person: { select: { document: true } } },
      })
    : [];
  const byId = new Map(people.map((p) => [p.personId, p]));
  const fee = row.opportunity?.viabilities[0]?.managementFee ?? null;
  return {
    id: row.id,
    name: row.name,
    fundId: row.fundId,
    managementFee: fee === null ? null : Number(fee.toString()),
    participants: participants.map((p) => ({
      role: p.role,
      name: byId.get(p.personId)?.name ?? null,
      document: byId.get(p.personId)?.person.document ?? null,
    })),
  };
}

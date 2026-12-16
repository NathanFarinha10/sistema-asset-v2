import { prisma } from '@shared/database/prisma';

/**
 * De que gestora é cada recurso do cadastro de gestoras (escopo por gestora). A gestora é a unidade
 * `gestora` da organização; o responsável e o documento apontam para ela. Recurso que não existe
 * devolve nulo; quem responde "não encontrado" é a rota de verdade.
 */

export const MANAGER_OWNED_KINDS = ['unit', 'officer', 'document'] as const;
export type ManagerOwnedKind = (typeof MANAGER_OWNED_KINDS)[number];

export async function unitIdOf(kind: ManagerOwnedKind, id: string): Promise<string | null> {
  switch (kind) {
    case 'unit': {
      const unit = await prisma.orgUnit.findFirst({
        where: { id, kind: 'gestora' },
        select: { id: true },
      });
      return unit?.id ?? null;
    }
    case 'officer': {
      const officer = await prisma.managerOfficer.findUnique({
        where: { id },
        select: { unitId: true },
      });
      return officer?.unitId ?? null;
    }
    case 'document': {
      const document = await prisma.managerDocument.findUnique({
        where: { id },
        select: { unitId: true },
      });
      return document?.unitId ?? null;
    }
  }
}

/** O CNPJ vigente da unidade; nulo quando a organização ainda não o informou. */
export async function currentCnpjOf(unitId: string): Promise<string | null> {
  const version = await prisma.orgUnitVersion.findFirst({
    where: { unitId, knownTo: null, validTo: null },
    orderBy: { validFrom: 'desc' },
    select: { cnpj: true },
  });
  return version?.cnpj ?? null;
}

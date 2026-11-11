import type { Prisma } from '@prisma/client';

import { addBusinessDays, dayInSaoPaulo } from '@shared/domain/calendar';
import { formatCnpj } from '@shared/domain/cnpj';

import { openWorkItem } from './workQueue';

/**
 * Garante que o CNPJ de emissor gravado num instrumento existe em Emissores (decisão do
 * usuário de 10/11/2026): se não existe, o emissor nasce só com o CNPJ, na transação de quem
 * chamou, e abre a pendência "Emissor sem nome" na fila. Promovido a `shared/` porque o módulo
 * de instrumentos não importa o de emissores.
 */

type Tx = Prisma.TransactionClient;

/** Prazo da pendência, em dias úteis (o mesmo das pendências do cadastro). */
const NAME_DUE_BUSINESS_DAYS = 5;

export async function ensureIssuer(
  tx: Tx,
  cnpj: string,
  by: string | null,
  now: Date,
): Promise<{ id: string; created: boolean }> {
  const existing = await tx.issuer.findUnique({ where: { cnpj }, select: { id: true } });
  if (existing) {
    // O emissor foi encerrado: volta a valer, porque um papel aponta para ele de novo.
    const open = await tx.issuerVersion.count({
      where: { issuerId: existing.id, knownTo: null, validTo: null },
    });
    if (open === 0) {
      await tx.issuerVersion.create({
        data: {
          issuerId: existing.id,
          fieldSources: {},
          validFrom: now,
          knownFrom: now,
          recordedBy: by,
        },
      });
    }
    return { id: existing.id, created: false };
  }
  const issuer = await tx.issuer.create({
    data: {
      cnpj,
      createdBy: by,
      versions: {
        create: { fieldSources: {}, validFrom: now, knownFrom: now, recordedBy: by },
      },
    },
    select: { id: true },
  });
  await openWorkItem(
    tx,
    {
      origin: 'cadastro',
      kind: 'emissor_sem_nome',
      title: 'Emissor sem nome',
      description:
        'O CNPJ foi gravado num instrumento e ainda não está em Emissores. Dê o nome em Cadastro › Emissores e grupos.',
      areaSlug: 'backoffice',
      priority: 'MEDIUM',
      dueDate: addBusinessDays(dayInSaoPaulo(now), NAME_DUE_BUSINESS_DAYS),
      subjectType: 'emissor',
      subjectId: issuer.id,
      subjectLabel: formatCnpj(cnpj),
      fundId: null,
      details: { cnpj, papeis: 1 },
      sourceRef: { regra: 'emissor criado pela edição de um instrumento' },
      // A mesma chave que a carga do cadastro usa: o mesmo CNPJ não abre duas pendências.
      dedupeKey: `emissor_sem_nome|${cnpj}`,
    },
    by,
    now,
  );
  return { id: issuer.id, created: true };
}

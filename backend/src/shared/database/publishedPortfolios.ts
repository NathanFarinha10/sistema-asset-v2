import { prisma } from './prisma';

/**
 * Os fundos cujas carteiras uma execução da ingestão publicou (casadas com fundo e subclasse do
 * cadastro). É o que os controles reavaliam quando a execução termina. Promovido a `shared/`
 * porque Enquadramento, Liquidez e Risco escutam o mesmo evento e um módulo não importa o outro.
 */
export async function fundsPublishedByRun(runId: string): Promise<string[]> {
  const rows = await prisma.adminPosition.findMany({
    where: { runId, status: 'publicada', fundId: { not: null }, classId: { not: null } },
    distinct: ['fundId'],
    select: { fundId: true },
  });
  return rows.map((r) => r.fundId as string);
}

import { prisma } from '@shared/database/prisma';

/**
 * O que o rascunho do "Novo instrumento" lê da carteira do administrador e do cadastro de
 * fundos, só leitura e sem importar os outros módulos.
 */

const iso = (date: Date | null): string | null => (date ? date.toISOString().slice(0, 10) : null);

/** Uma linha da carteira, com o fundo e a fonte da carteira. */
export async function carteiraLine(positionId: string, lineOrder: number) {
  const line = await prisma.adminPositionLine.findFirst({
    where: { positionId, lineOrder },
    select: {
      block: true,
      code: true,
      isin: true,
      description: true,
      issuerCnpj: true,
      indexer: true,
      maturity: true,
      marketValue: true,
      instrumentId: true,
      position: {
        select: { positionDate: true, source: true, fileFundName: true, fundId: true },
      },
    },
  });
  if (!line) return null;
  const fund = line.position.fundId
    ? await prisma.fundVersion.findFirst({
        where: { fundId: line.position.fundId, knownTo: null, validTo: null },
        select: { name: true },
      })
    : null;
  return {
    block: line.block,
    code: line.code,
    isin: line.isin,
    description: line.description,
    issuerCnpj: line.issuerCnpj,
    indexer: line.indexer,
    maturity: iso(line.maturity),
    marketValue: Number(line.marketValue.toString()),
    instrumentId: line.instrumentId,
    positionDate: iso(line.position.positionDate) as string,
    /** O fundo da carteira; nulo enquanto o casamento com o cadastro estiver pendente. */
    fundId: line.position.fundId,
    source: line.position.source,
    fundName: fund?.name ?? line.position.fileFundName ?? null,
  };
}

/** Os ISINs das subclasses dos fundos da casa (o ISIN de subclasse em título privado é suspeito). */
export async function houseClassIsins(): Promise<Set<string>> {
  const rows = await prisma.fundClassIdentifier.findMany({
    where: { kind: 'isin', knownTo: null },
    select: { value: true },
  });
  return new Set(rows.map((row) => row.value));
}

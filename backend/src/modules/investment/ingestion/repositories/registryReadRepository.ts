import { asOfWhere, type AsOf } from '@shared/database/bitemporal';
import { prisma } from '@shared/database/prisma';
import {
  DATA_SOURCES,
  IDENTIFIER_KINDS,
  ownerKey,
  type DataSource,
  type IdentifierKind,
} from '@shared/domain/identity';

import type { RegistrySnapshot } from '../utils/positionDraft';

const isIdentifierKind = (kind: string): kind is IdentifierKind =>
  (IDENTIFIER_KINDS as readonly string[]).includes(kind);
const isDataSource = (source: string): source is DataSource =>
  (DATA_SOURCES as readonly string[]).includes(source);

/**
 * O cadastro mestre como a ingestão o consulta, lido das tabelas do cadastro (só leitura).
 * A ingestão não importa o código do módulo de cadastro (módulo não importa módulo); as
 * regras de identidade são as mesmas, em `shared/domain/identity`.
 */
export async function loadRegistrySnapshot(asOf: AsOf): Promise<RegistrySnapshot> {
  const [funds, identifiers, quotaInstruments] = await Promise.all([
    prisma.fund.findMany({
      select: {
        id: true,
        cnpj: true,
        classes: {
          select: {
            id: true,
            // Toda vigência, como sabemos hoje: a carteira de 2022 de uma subclasse encerrada em
            // 2025 ainda é daquela subclasse.
            identifiers: {
              where: { kind: { in: ['isin', 'chave_provisoria'] }, knownTo: null },
              select: { kind: true, value: true },
            },
          },
        },
      },
    }),
    prisma.instrumentIdentifier.findMany({
      where: asOfWhere(asOf),
      select: { instrumentId: true, kind: true, value: true, source: true },
    }),
    // As cotas de fundo do cadastro, pelo CNPJ do fundo investido (o que vale hoje).
    prisma.instrumentVersion.findMany({
      where: {
        knownTo: null,
        validTo: null,
        category: { in: ['cota_fidc', 'cota_fii', 'cota_fundo'] },
        issuerCnpj: { not: null },
        // Instrumento sem nenhum identificador (resto da carga do sistema anterior, ex.: "Cota sem
        // subclasse identificada") não é alcançável por fonte nenhuma e não é candidato.
        instrument: { identifiers: { some: { knownTo: null } } },
      },
      select: { instrumentId: true, issuerCnpj: true },
    }),
  ]);

  const quotasByCnpj = new Map<string, string[]>();
  for (const quota of quotaInstruments) {
    if (!quota.issuerCnpj) continue;
    const list = quotasByCnpj.get(quota.issuerCnpj) ?? [];
    if (!list.includes(quota.instrumentId)) list.push(quota.instrumentId);
    quotasByCnpj.set(quota.issuerCnpj, list);
  }

  const fundsByCnpj = new Map(
    funds.map((fund) => [
      fund.cnpj,
      {
        fundId: fund.id,
        classes: fund.classes.map((fundClass) => ({
          classId: fundClass.id,
          isins: fundClass.identifiers.filter((i) => i.kind === 'isin').map((i) => i.value),
          provisionalKeys: fundClass.identifiers
            .filter((i) => i.kind === 'chave_provisoria')
            .map((i) => i.value),
        })),
      },
    ]),
  );

  const owners = new Map<string, string>();
  const isinsOf = new Map<string, Set<string>>();
  for (const identifier of identifiers) {
    if (!isIdentifierKind(identifier.kind)) continue;
    const source =
      identifier.kind === 'rotulo_fonte' && isDataSource(identifier.source)
        ? identifier.source
        : null;
    owners.set(
      ownerKey({ kind: identifier.kind, value: identifier.value, source }),
      identifier.instrumentId,
    );
    if (identifier.kind === 'isin') {
      const set = isinsOf.get(identifier.instrumentId) ?? new Set<string>();
      set.add(identifier.value);
      isinsOf.set(identifier.instrumentId, set);
    }
  }

  const houseClassIsins = new Set(
    [...fundsByCnpj.values()].flatMap((fund) => fund.classes.flatMap((c) => c.isins)),
  );

  return { fundsByCnpj, correspondence: { owners, isinsOf, quotasByCnpj }, houseClassIsins };
}

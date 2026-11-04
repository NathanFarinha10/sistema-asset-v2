import type { InitialLoadPlan, PlannedInstrument } from './initialLoad';

/** Fonte de um campo do cadastro: quem trouxe, quem fez e quando. */
// `type`, e não `interface`, para caber no JSON do Prisma.
export type FieldSource = {
  fonte: string;
  autor: string | null;
  em: string;
};

export interface InstrumentRow {
  id: string;
  legacyId: string;
  createdAt: Date;
}

export interface InstrumentVersionRow {
  id: string;
  instrumentId: string;
  name: string;
  category: string;
  mold: string;
  desk: string;
  issuerCnpj: string | null;
  fieldSources: Record<string, FieldSource>;
  validFrom: Date;
  validTo: null;
  knownFrom: Date;
  knownTo: null;
}

export interface InstrumentIdentifierRow {
  id: string;
  instrumentId: string;
  kind: string;
  value: string;
  source: string;
  firstSeenOn: Date;
  lastSeenOn: Date;
  validFrom: Date;
  validTo: null;
  knownFrom: Date;
  knownTo: null;
}

export interface UnionProposalRow {
  id: string;
  reason: string;
  targetInstrumentId: string | null;
}

export interface UnionMemberRow {
  proposalId: string;
  instrumentId: string;
  role: 'MEMBER' | 'CANDIDATE';
}

export interface InitialLoadRows {
  instruments: InstrumentRow[];
  versions: InstrumentVersionRow[];
  identifiers: InstrumentIdentifierRow[];
  proposals: UnionProposalRow[];
  members: UnionMemberRow[];
}

const day = (isoDate: string): Date => new Date(`${isoDate.slice(0, 10)}T00:00:00.000Z`);

/** Quando o papel passou a valer: a primeira aparição em qualquer fonte. */
const validSince = (instrument: PlannedInstrument): Date => {
  const first = instrument.identifiers.map((i) => i.firstSeen).sort()[0];
  return day(first ?? instrument.provenance.createdAt);
};

function fieldSources(instrument: PlannedInstrument): Record<string, FieldSource> {
  const legacy: FieldSource = {
    fonte: 'sistema_anterior',
    autor: instrument.provenance.author,
    em: instrument.provenance.createdAt,
  };
  const derived: FieldSource = {
    fonte: 'derivado_da_categoria',
    autor: null,
    em: instrument.provenance.createdAt,
  };
  return {
    name:
      instrument.name === instrument.legacyName
        ? legacy
        : { fonte: 'gerado_na_carga', autor: null, em: instrument.provenance.createdAt },
    category: legacy,
    mold: derived,
    desk: derived,
    ...(instrument.issuerCnpj
      ? {
          issuerCnpj:
            instrument.issuerSource === 'sistema_anterior'
              ? legacy
              : {
                  fonte: instrument.issuerSource,
                  autor: null,
                  em: instrument.provenance.createdAt,
                },
        }
      : {}),
  };
}

/**
 * Transforma o plano da carga inicial nas linhas das tabelas (função pura). Todas as linhas
 * nascem conhecidas em `knownAt` e vigentes a partir da primeira aparição do papel; nenhuma
 * tem fim. As propostas de união apontam para os UUIDs novos.
 */
export function toInitialLoadRows(
  plan: InitialLoadPlan,
  options: { knownAt: Date; newId: () => string },
): InitialLoadRows {
  const { knownAt, newId } = options;
  const rows: InitialLoadRows = {
    instruments: [],
    versions: [],
    identifiers: [],
    proposals: [],
    members: [],
  };
  const idOf = new Map<string, string>();

  for (const instrument of plan.instruments) {
    const instrumentId = newId();
    idOf.set(instrument.legacyId, instrumentId);
    rows.instruments.push({
      id: instrumentId,
      legacyId: instrument.legacyId,
      createdAt: new Date(instrument.provenance.createdAt),
    });
    rows.versions.push({
      id: newId(),
      instrumentId,
      name: instrument.name,
      category: instrument.category,
      mold: instrument.mold,
      desk: instrument.desk,
      issuerCnpj: instrument.issuerCnpj,
      fieldSources: fieldSources(instrument),
      validFrom: validSince(instrument),
      validTo: null,
      knownFrom: knownAt,
      knownTo: null,
    });
    for (const identifier of instrument.identifiers) {
      rows.identifiers.push({
        id: newId(),
        instrumentId,
        kind: identifier.kind,
        value: identifier.value,
        source: identifier.source,
        firstSeenOn: day(identifier.firstSeen),
        lastSeenOn: day(identifier.lastSeen),
        validFrom: day(identifier.firstSeen),
        validTo: null,
        knownFrom: knownAt,
        knownTo: null,
      });
    }
  }

  const resolve = (legacyId: string): string => {
    const id = idOf.get(legacyId);
    if (!id) throw new Error(`Proposta de união aponta para um ativo fora da carga: ${legacyId}`);
    return id;
  };

  for (const proposal of plan.unionProposals) {
    const proposalId = newId();
    rows.proposals.push({
      id: proposalId,
      reason: proposal.reason,
      targetInstrumentId: proposal.targetLegacyId ? resolve(proposal.targetLegacyId) : null,
    });
    const members = new Set(proposal.legacyIds);
    for (const legacyId of members) {
      rows.members.push({ proposalId, instrumentId: resolve(legacyId), role: 'MEMBER' });
    }
    for (const legacyId of proposal.candidates.filter((c) => !members.has(c))) {
      rows.members.push({ proposalId, instrumentId: resolve(legacyId), role: 'CANDIDATE' });
    }
  }
  return rows;
}

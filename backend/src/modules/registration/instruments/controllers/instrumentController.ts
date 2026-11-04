import type { RequestHandler } from 'express';

import type { InstrumentSnapshot } from '../repositories/instrumentRepository';
import type {
  InstrumentDetailQuery,
  ListInstrumentsQuery,
  ListUnionProposalsQuery,
} from '../schemas/instrumentSchemas';
import { instrumentService, type UnionProposalView } from '../services/instrumentService';
import type { QualityIssue } from '../utils/catalog';

const day = (date: Date | null): string | null => (date ? date.toISOString().slice(0, 10) : null);

const SITUACAO = { PENDING: 'pendente', APPROVED: 'aprovada', REJECTED: 'rejeitada' } as const;
const PAPEL = { MEMBER: 'membro', CANDIDATE: 'candidato' } as const;

const toIdentifier = (identifier: InstrumentSnapshot['identifiers'][number]) => ({
  tipo: identifier.kind,
  valor: identifier.value,
  fonte: identifier.source,
  visto_desde: day(identifier.firstSeenOn),
  visto_ate: day(identifier.lastSeenOn),
});

const toListItem = (instrument: InstrumentSnapshot & { issues: QualityIssue[] }) => ({
  id: instrument.id,
  nome: instrument.name,
  categoria: instrument.category,
  molde: instrument.mold,
  mesa: instrument.desk,
  emissor_cnpj: instrument.issuerCnpj,
  identificadores: instrument.identifiers.map(toIdentifier),
  pendencias: instrument.issues,
});

const toProposal = (proposal: UnionProposalView) => ({
  id: proposal.id,
  motivo: proposal.reason,
  situacao: SITUACAO[proposal.status],
  destino_id: proposal.targetInstrumentId,
  criada_em: proposal.createdAt.toISOString(),
  instrumentos: proposal.members.map((member) => ({
    id: member.instrumentId,
    nome: proposal.names[member.instrumentId],
    papel: PAPEL[member.role],
  })),
});

export const listInstruments: RequestHandler = async (req, res, next) => {
  try {
    const query = req.query as unknown as ListInstrumentsQuery;
    const result = await instrumentService.list(query, new Date());
    res.json({
      instrumentos: result.items.map(toListItem),
      pendencias: result.issueCounts,
      paginacao: {
        pagina: result.page,
        por_pagina: result.perPage,
        total: result.total,
        total_paginas: result.totalPages,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const getInstrument: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const query = req.query as unknown as InstrumentDetailQuery;
    const instrument = await instrumentService.detail(req.params.id, query, new Date());
    res.json({
      instrumento: {
        ...toListItem(instrument),
        observacoes: instrument.notes,
        id_sistema_anterior: instrument.legacyId,
        vigente_desde: day(instrument.validFrom),
        conhecido_desde: instrument.knownFrom.toISOString(),
        fontes_dos_campos: instrument.fieldSources,
        propostas_de_uniao: instrument.unionProposals.map(toProposal),
      },
    });
  } catch (error) {
    next(error);
  }
};

export const listUnionProposals: RequestHandler = async (req, res, next) => {
  try {
    const query = req.query as unknown as ListUnionProposalsQuery;
    const proposals = await instrumentService.unionProposals(query, new Date());
    res.json({ propostas: proposals.map(toProposal) });
  } catch (error) {
    next(error);
  }
};

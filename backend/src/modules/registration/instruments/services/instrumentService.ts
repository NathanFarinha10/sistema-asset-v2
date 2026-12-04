import type { UnionProposalStatus } from '@prisma/client';

import { asOfFromDates } from '@shared/database/bitemporal';
import { AppError } from '@shared/errors';

import {
  instrumentRepository,
  type InstrumentSnapshot,
  type UnionProposalSnapshot,
} from '../repositories/instrumentRepository';
import type {
  InstrumentDetailQuery,
  ListInstrumentsQuery,
  ListUnionProposalsQuery,
} from '../schemas/instrumentSchemas';
import { catalogPage, qualityIssues, type CatalogPage, type QualityIssue } from '../utils/catalog';

export interface UnionProposalView extends UnionProposalSnapshot {
  /** Nome de cada instrumento envolvido, na data pedida. */
  names: Record<string, string>;
}

export interface InstrumentDetail extends InstrumentSnapshot {
  /** O nome do emissor no cadastro de emissores, na data pedida; `null` se não há ou não tem nome. */
  issuerName: string | null;
  issues: QualityIssue[];
  unionProposals: UnionProposalView[];
}

const STATUS_OF: Record<ListUnionProposalsQuery['situacao'], UnionProposalStatus> = {
  pendente: 'PENDING',
  aprovada: 'APPROVED',
  rejeitada: 'REJECTED',
};

async function withNames(
  proposals: UnionProposalSnapshot[],
  asOf: ReturnType<typeof asOfFromDates>,
): Promise<UnionProposalView[]> {
  const ids = [...new Set(proposals.flatMap((p) => p.members.map((m) => m.instrumentId)))];
  const instruments = ids.length > 0 ? await instrumentRepository.findManyAsOf(ids, asOf) : [];
  const nameOf = new Map(instruments.map((i) => [i.id, i.name]));
  return proposals.map((proposal) => ({
    ...proposal,
    names: Object.fromEntries(
      proposal.members.map((m) => [m.instrumentId, nameOf.get(m.instrumentId) ?? '—']),
    ),
  }));
}

export const instrumentService = {
  /** A lista do cadastro, vigente na data e como sabíamos na data de conhecimento. */
  list: async (query: ListInstrumentsQuery, now: Date): Promise<CatalogPage> => {
    const asOf = asOfFromDates(query.data, query.conhecido, now);
    const instruments = await instrumentRepository.listAsOf(asOf);
    return catalogPage(instruments, {
      search: query.busca,
      category: query.categoria,
      desk: query.mesa,
      issuerCnpj: query.emissor,
      issue: query.pendencia,
      page: query.pagina,
      perPage: query.por_pagina,
    });
  },

  detail: async (
    id: string,
    query: InstrumentDetailQuery,
    now: Date,
  ): Promise<InstrumentDetail> => {
    const asOf = asOfFromDates(query.data, query.conhecido, now);
    const instrument = await instrumentRepository.findAsOf(id, asOf);
    if (!instrument) {
      throw new AppError('Instrumento não encontrado nesta data', 404, {
        code: 'INSTRUMENT_NOT_FOUND',
      });
    }
    const proposals = await instrumentRepository.listUnionProposals({ instrumentId: id });
    return {
      ...instrument,
      issuerName: instrument.issuerCnpj
        ? await instrumentRepository.issuerNameAsOf(instrument.issuerCnpj, asOf)
        : null,
      issues: qualityIssues(instrument),
      unionProposals: await withNames(proposals, asOf),
    };
  },

  unionProposals: async (
    query: ListUnionProposalsQuery,
    now: Date,
  ): Promise<UnionProposalView[]> => {
    const asOf = asOfFromDates(query.data, query.conhecido, now);
    const proposals = await instrumentRepository.listUnionProposals({
      status: STATUS_OF[query.situacao],
    });
    return withNames(proposals, asOf);
  },
};

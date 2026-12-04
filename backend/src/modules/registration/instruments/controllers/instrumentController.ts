import type { RequestHandler } from 'express';

import { AppError } from '@shared/errors';

import type { InstrumentSnapshot } from '../repositories/instrumentRepository';
import { prospectDraftSource } from '../repositories/prospectDraftRepository';
import { draftFromProspect } from '../utils/prospectDraft';

/** O rascunho do Novo instrumento a partir de um ativo em análise de Novos Ativos. */
export const getProspectDraft: RequestHandler = async (req, res, next) => {
  try {
    const { ativo } = req.query as unknown as { ativo: string };
    const source = await prospectDraftSource(ativo);
    if (!source) {
      throw new AppError('Ativo em análise não encontrado.', 404, { code: 'ATIVO_NAO_ENCONTRADO' });
    }
    if (source.instrumentId) {
      throw new AppError('Este ativo já tem instrumento no Cadastro.', 409, {
        code: 'ATIVO_COM_INSTRUMENTO',
      });
    }
    const d = draftFromProspect(source);
    res.json({
      ativo_id: d.prospectId,
      nome: d.name,
      categoria: d.category,
      mesa: d.desk,
      emissor_cnpj: d.issuerCnpj,
      identificadores: d.identifiers.map((i) => ({ tipo: i.kind, valor: i.value })),
    });
  } catch (error) {
    next(error);
  }
};
import type {
  InstrumentDetailQuery,
  LineDraftQuery,
  ListInstrumentsQuery,
  ListUnionProposalsQuery,
} from '../schemas/instrumentSchemas';
import { instrumentService, type UnionProposalView } from '../services/instrumentService';
import { lineDraftService } from '../services/lineDraftService';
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
        emissor_nome: instrument.issuerName,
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

/**
 * Cadastro › Instrumentos › Novo instrumento, aberto pela pendência "Papel do arquivo sem
 * cadastro": o rascunho com o que a linha da carteira trouxe, para o analista conferir.
 */
export const getLineDraft: RequestHandler = async (req, res, next) => {
  try {
    const query = req.query as unknown as LineDraftQuery;
    const { line, draft } = await lineDraftService.fromLine(query.carteira, query.linha);
    res.json({
      rascunho: {
        nome: draft.name,
        categoria: draft.category,
        emissor_cnpj: draft.issuerCnpj,
        identificadores: draft.identifiers.map((identifier) => ({
          tipo: identifier.kind,
          valor: identifier.value,
          fonte: identifier.source,
        })),
        isin_descartado: draft.discardedIsin,
      },
      origem: {
        carteira_id: query.carteira,
        linha: query.linha,
        fundo: line.fundName,
        data_carteira: line.positionDate,
        fonte: line.source,
        bloco: line.block,
        descricao: line.description,
        codigo: line.code,
        isin: line.isin,
        vencimento: line.maturity,
        indexador: line.indexer,
        valor: line.marketValue,
        ja_casada: line.instrumentId !== null,
      },
    });
  } catch (error) {
    next(error);
  }
};

import type { RequestHandler } from 'express';

import { domainEvents } from '@shared/events/domainEvents';

import type {
  CreateInstrumentBody,
  IdentifierBody,
  MergeBody,
  ProposalDecisionBody,
  UpdateInstrumentBody,
} from '../schemas/instrumentSchemas';
import { instrumentWriteService } from '../services/instrumentWriteService';
import { repointedCount, type MergeRecord } from '../utils/merge';

const actor = (req: Parameters<RequestHandler>[0]) => req.auth?.userId ?? null;
const day = (date: Date | null): string | null => (date ? date.toISOString().slice(0, 10) : null);

const toIdentifier = (i: { tipo: string; valor: string; fonte?: string }) => ({
  kind: i.tipo as IdentifierBody['tipo'],
  value: i.valor,
  source: i.fonte as IdentifierBody['fonte'],
});

export const createInstrument: RequestHandler = async (req, res, next) => {
  try {
    const body = req.body as CreateInstrumentBody;
    const id = await instrumentWriteService.create(
      {
        name: body.nome,
        category: body.categoria,
        desk: body.mesa,
        issuerCnpj: body.emissor_cnpj,
        notes: body.observacoes,
        validFrom: body.vigente_desde,
        identifiers: body.identificadores.map(toIdentifier),
      },
      actor(req),
    );
    if (body.ativo_id) {
      await domainEvents.emit('cadastro.instrumento_criado_do_ativo', {
        instrumentId: id,
        prospectId: body.ativo_id,
      });
    }
    res.status(201).json({ id });
  } catch (error) {
    next(error);
  }
};

export const updateInstrument: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const body = req.body as UpdateInstrumentBody;
    const result = await instrumentWriteService.update(
      req.params.id,
      {
        name: body.nome,
        category: body.categoria,
        desk: body.mesa,
        issuerCnpj: body.emissor_cnpj,
        notes: body.observacoes,
      },
      body.vigente_desde,
      actor(req),
    );
    res.json({ campos_alterados: result.changed });
  } catch (error) {
    next(error);
  }
};

export const addIdentifier: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const id = await instrumentWriteService.addIdentifier(
      req.params.id,
      toIdentifier(req.body as IdentifierBody),
      actor(req),
    );
    res.status(201).json({ id });
  } catch (error) {
    next(error);
  }
};

export const endIdentifier: RequestHandler<{ id: string; identifierId: string }> = async (
  req,
  res,
  next,
) => {
  try {
    await instrumentWriteService.endIdentifier(req.params.id, req.params.identifierId, actor(req));
    res.status(204).end();
  } catch (error) {
    next(error);
  }
};

/** A ficha de edição: identificadores com id, histórico, onde é usado e uniões. */
export const getRecord: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const r = await instrumentWriteService.record(req.params.id);
    const who = (id: string | null, people: Map<string, string>) =>
      id ? (people.get(id) ?? null) : null;
    res.json({
      ficha: {
        criado_a_mao: r.manual,
        identificadores: r.identifiers.map((i) => ({
          id: i.id,
          tipo: i.kind,
          valor: i.value,
          fonte: i.source,
        })),
        historico: r.history.versions.map((v) => ({
          nome: v.name,
          categoria: v.category,
          mesa: v.desk,
          emissor_cnpj: v.issuerCnpj,
          observacoes: v.notes,
          vigente_desde: day(v.validFrom),
          vigente_ate: day(v.validTo),
          conhecido_desde: v.knownFrom.toISOString(),
          conhecido_ate: v.knownTo?.toISOString() ?? null,
          por: who(v.recordedBy, r.history.people),
        })),
        historico_identificadores: r.history.identifiers.map((i) => ({
          tipo: i.kind,
          valor: i.value,
          fonte: i.source,
          vigente_desde: day(i.validFrom),
          vigente_ate: day(i.validTo),
          conhecido_desde: i.knownFrom.toISOString(),
          conhecido_ate: i.knownTo?.toISOString() ?? null,
          por: who(i.recordedBy, r.history.people),
        })),
        uso: {
          linhas_do_administrador: r.usage.adminLines,
          pernas_do_livro: r.usage.ledgerLegs,
          operacoes: r.usage.operations,
          itens_de_ata: r.usage.committeeItems,
        },
        unioes: r.merges.map((m) => ({
          id: m.id,
          papel: m.originInstrumentId === req.params.id ? 'saiu' : 'ficou',
          origem: { id: m.originInstrumentId, nome: r.names.get(m.originInstrumentId) ?? null },
          destino: { id: m.targetInstrumentId, nome: r.names.get(m.targetInstrumentId) ?? null },
          motivo: m.reason,
          unido_em: m.mergedAt.toISOString(),
          pedido_por: who(m.requestedBy, r.people),
          aprovado_por: who(m.approvedBy, r.people),
          referencias_movidas: repointedCount(m.moved as unknown as MergeRecord),
          desfeita_em: m.undoneAt?.toISOString() ?? null,
          motivo_da_separacao: m.undoReason,
        })),
      },
    });
  } catch (error) {
    next(error);
  }
};

export const requestMerge: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const body = req.body as MergeBody;
    const r = await instrumentWriteService.requestMerge(
      {
        originIds: [req.params.id],
        targetId: body.destino_id,
        proposalId: null,
        reason: body.motivo,
      },
      actor(req),
    );
    res.status(202).json({ pedido: { id: r.requestId } });
  } catch (error) {
    next(error);
  }
};

export const decideProposal: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const body = req.body as ProposalDecisionBody;
    const r = await instrumentWriteService.decideProposal(
      req.params.id,
      { decision: body.decisao, targetId: body.destino_id, reason: body.motivo },
      actor(req),
    );
    res.status(r.requestId ? 202 : 200).json({ pedido: r.requestId ? { id: r.requestId } : null });
  } catch (error) {
    next(error);
  }
};

export const requestSplit: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const r = await instrumentWriteService.requestSplit(
      req.params.id,
      (req.body as { motivo: string }).motivo,
      actor(req),
    );
    res.status(202).json({ pedido: { id: r.requestId } });
  } catch (error) {
    next(error);
  }
};

export const endInstrument: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    await instrumentWriteService.end(req.params.id, actor(req));
    res.status(204).end();
  } catch (error) {
    next(error);
  }
};

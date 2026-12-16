import type { RequestHandler } from 'express';

import { getManagerScope } from '../../../../api/middlewares';
import type { MinuteRow } from '../repositories/committeeRepository';
import type {
  CloseMinuteBody,
  ListMinutesQuery,
  MinutePatchBody,
  NewMinuteBody,
} from '../schemas/tradingSchemas';
import { committeeService } from '../services/committeeService';
import { SIDE_LABELS, type Side } from '../types/trading.types';
import {
  DECISION_LABELS,
  ESG_INTRO,
  ESG_PILLARS,
  esgLabel,
  esgPendingOnApproval,
  MINUTE_STATUS_LABELS,
  normalizeEsg,
  quorumProblems,
  VOTE_LABELS,
  type CastVote,
  type Decision,
  type MinuteStatus,
  type Vote,
  type VotingRole,
} from '../utils/committee';
import { normalizeImpact } from '../utils/pretrade';

const iso = (date: Date | null): string | null => (date ? date.toISOString().slice(0, 10) : null);

const votesOf = (row: MinuteRow): CastVote[] =>
  row.votes.map((v) => ({ userId: v.userId, role: v.role as VotingRole, vote: v.vote as Vote }));

const minuteOut = (row: MinuteRow, fundName: string, instruments: Map<string, string>) => {
  const esg = normalizeEsg(row.esg);
  const votes = votesOf(row);
  return {
    id: row.id,
    fundo_id: row.fundId,
    fundo_nome: fundName,
    data_reuniao: iso(row.meetingDate),
    titulo: row.title,
    pauta: row.agenda,
    situacao: row.status,
    situacao_nome: MINUTE_STATUS_LABELS[row.status as MinuteStatus],
    decisao: row.decision,
    decisao_nome: row.decision ? DECISION_LABELS[row.decision as Decision] : null,
    condicoes: row.conditions,
    notas: row.notes,
    versao: row.version,
    corrige: row.supersedes ? { id: row.supersedes.id, versao: row.supersedes.version } : null,
    corrigida_por: row.supersededBy
      ? {
          id: row.supersededBy.id,
          versao: row.supersededBy.version,
          situacao: row.supersededBy.status,
        }
      : null,
    sistema_anterior: row.legacy,
    esg: esg.map((r) => ({ ...r, ...ESG_PILLARS.find((p) => p.key === r.pillar) })),
    esg_resumo: esgLabel(esg),
    esg_pendente_para_aprovar: esgPendingOnApproval('aprovado', esg),
    impacto: normalizeImpact(row.impact),
    itens: row.items.map((i) => ({
      id: i.id,
      lado: i.side,
      lado_nome: SIDE_LABELS[i.side as Side],
      instrumento_id: i.instrumentId,
      instrumento_nome: i.instrumentId ? (instruments.get(i.instrumentId) ?? null) : null,
      ativo: i.assetLabel,
      valor_maximo: Number(i.maxAmount.toString()),
      observacao: i.notes,
      operacao: i.operation ? { id: i.operation.id, situacao: i.operation.status } : null,
    })),
    votos: row.votes.map((v) => ({
      usuario_id: v.userId,
      nome: v.user.name,
      papel: v.role,
      voto: v.vote,
      voto_nome: VOTE_LABELS[v.vote as Vote],
      observacao: v.note,
    })),
    quorum: {
      aprovar: row.legacy ? [] : quorumProblems('aprovado', votes),
      reprovar: row.legacy ? [] : quorumProblems('reprovado', votes),
    },
    criada_em: row.createdAt.toISOString(),
    fechada_em: row.closedAt?.toISOString() ?? null,
  };
};

export const listMinutes: RequestHandler = async (req, res, next) => {
  try {
    const query = req.query as unknown as ListMinutesQuery;
    const { rows, names } = await committeeService.list(
      { fundId: query.fundo_id, status: query.situacao },
      await getManagerScope(req),
    );
    res.json({
      atas: rows.map((row) => {
        const out = minuteOut(row, names.get(row.fundId) ?? row.fundId, new Map());
        return {
          id: out.id,
          fundo_id: out.fundo_id,
          fundo_nome: out.fundo_nome,
          data_reuniao: out.data_reuniao,
          titulo: out.titulo,
          situacao: out.situacao,
          situacao_nome: out.situacao_nome,
          decisao: out.decisao,
          decisao_nome: out.decisao_nome,
          versao: out.versao,
          sistema_anterior: out.sistema_anterior,
          esg_resumo: out.esg_resumo,
          itens: out.itens.length,
          itens_usados: out.itens.filter((i) => i.operacao).length,
          valor_total: out.itens.reduce((s, i) => s + i.valor_maximo, 0),
        };
      }),
    });
  } catch (error) {
    next(error);
  }
};

export const getMinute: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const d = await committeeService.detail(req.params.id, await getManagerScope(req));
    res.json({
      ata: {
        ...minuteOut(d.row, d.fundName, d.instruments),
        criada_por: d.row.createdBy ? (d.users.get(d.row.createdBy) ?? null) : null,
        fechada_por: d.row.closedBy ? (d.users.get(d.row.closedBy) ?? null) : null,
        legado: d.row.legacyRef,
      },
      esg_introducao: ESG_INTRO,
    });
  } catch (error) {
    next(error);
  }
};

export const listVoters: RequestHandler = async (_req, res, next) => {
  try {
    const rows = await committeeService.voters();
    res.json({ participantes: rows.map((r) => ({ id: r.id, nome: r.name, papeis: r.roles })) });
  } catch (error) {
    next(error);
  }
};

export const createMinute: RequestHandler = async (req, res, next) => {
  try {
    const body = req.body as NewMinuteBody;
    const row = await committeeService.create(
      {
        fundId: body.fundo_id,
        meetingDate: body.data_reuniao,
        title: body.titulo,
        agenda: body.pauta,
      },
      req.auth?.userId ?? null,
      await getManagerScope(req),
    );
    res.status(201).json({ ata: { id: row.id } });
  } catch (error) {
    next(error);
  }
};

export const patchMinute: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const body = req.body as MinutePatchBody;
    await committeeService.update(
      req.params.id,
      {
        title: body.titulo,
        meetingDate: body.data_reuniao,
        agenda: body.pauta,
        conditions: body.condicoes,
        notes: body.notas,
        esg: body.esg,
        items: body.itens?.map((i) => ({
          side: i.lado,
          instrumentId: i.instrumento_id,
          assetLabel: i.ativo,
          maxAmount: i.valor_maximo,
          notes: i.observacao,
        })),
        votes: body.votos?.map((v) => ({
          userId: v.usuario_id,
          role: v.papel,
          vote: v.voto,
          note: v.observacao,
        })),
      },
      await getManagerScope(req),
    );
    res.json({ ata: { id: req.params.id } });
  } catch (error) {
    next(error);
  }
};

export const closeMinute: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const body = req.body as CloseMinuteBody;
    await committeeService.close(
      req.params.id,
      body.decisao,
      req.auth?.userId ?? null,
      new Date(),
      await getManagerScope(req),
    );
    res.json({ ata: { id: req.params.id, situacao: 'fechada' } });
  } catch (error) {
    next(error);
  }
};

export const correctMinute: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const row = await committeeService.correct(
      req.params.id,
      req.auth?.userId ?? null,
      await getManagerScope(req),
    );
    res.status(201).json({ ata: { id: row.id, versao: row.version } });
  } catch (error) {
    next(error);
  }
};

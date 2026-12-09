import type { RequestHandler } from 'express';

import type {
  CreateContactBody,
  CreateInteractionBody,
  CreatePartyBody,
  DeleteBody,
  MovePartyBody,
  SetStatusBody,
  UpdateContactBody,
  UpdatePartyBody,
} from '../schemas/relationSchemas';
import { relationService } from '../services/relationService';
import {
  ALL_STAGES,
  AREAS,
  CLASSIFICATIONS,
  INSTITUTION_TYPES,
  INTERACTION_KINDS,
  isClosedStage,
  labelOf,
  LOST_STAGE,
  PARTY_STATUSES,
  partyStatus,
  PLAYER_TYPES,
  REGISTRIES,
  registryOf,
  RELATIONSHIP_STATUSES,
  stageLabel,
  WON_STAGE,
} from '../utils/relationRules';

type Req = Parameters<RequestHandler>[0];
const actor = (req: Req) => req.auth?.userId ?? null;

const handle =
  (fn: (req: Req, res: Parameters<RequestHandler>[1]) => Promise<void> | void): RequestHandler =>
  async (req, res, next) => {
    try {
      await fn(req, res);
    } catch (error) {
      next(error);
    }
  };

const stageName = (stage: string | null) => (stage ? stageLabel(stage) : null);
const statusLabel = (status: string | null) => labelOf(RELATIONSHIP_STATUSES, status);
const catalog = (list: { id: string; label: string }[]) =>
  list.map((i) => ({ id: i.id, nome: i.label }));

const tagsOf = (list: { id: string; label: string }[], ids: string[]) =>
  ids.map((id) => ({ id, nome: labelOf(list, id) }));

/** Os catálogos e os usuários que os formulários e filtros usam. */
export const getOptions = handle(async (_req, res) => {
  const { users } = await relationService.options();
  res.json({
    etapas: ALL_STAGES.map((s) => ({
      id: s.id,
      nome: s.label,
      coluna: s.id !== WON_STAGE && s.id !== LOST_STAGE,
    })),
    sucesso: WON_STAGE,
    perda: LOST_STAGE,
    status: PARTY_STATUSES.map((s) => ({ id: s.id, nome: s.label })),
    tipos_player: catalog(PLAYER_TYPES),
    instituicoes: catalog(INSTITUTION_TYPES),
    areas: catalog(AREAS),
    classificacoes: catalog(CLASSIFICATIONS),
    tipos_interacao: catalog(INTERACTION_KINDS),
    cadastros: catalog(REGISTRIES),
    situacoes: catalog(RELATIONSHIP_STATUSES),
    usuarios: users.map((u) => ({ id: u.id, nome: u.name })),
  });
});

export const searchPeople = handle(async (req, res) => {
  const rows = await relationService.searchPeople(
    (req.query as unknown as { busca: string }).busca,
  );
  res.json({
    pessoas: rows.map((p) => ({ id: p.personId, nome: p.name, documento: p.person.document })),
  });
});

export const searchParties = handle(async (req, res) => {
  const rows = await relationService.searchParties(
    (req.query as unknown as { busca: string }).busca,
  );
  res.json({
    relacoes: rows.map((p) => ({
      id: p.id,
      nome: p.name,
      tipo_player: p.playerType,
      documento: p.document,
    })),
  });
});

export const listParties = handle(async (req, res) => {
  const q = req.query as unknown as {
    etapa?: string;
    status?: 'aberto' | 'ganho' | 'perdido';
    funil?: 'sim';
    cadastro?: 'investidores' | 'parceiros';
    situacao?: 'ativo' | 'inativo';
    tipo?: string;
    instituicao?: string;
    area?: string;
    classificacao?: string;
    responsavel_id?: string;
  };
  const { rows, owners } = await relationService.list({
    stage: q.etapa,
    status: q.status,
    funnelOnly: q.funil === 'sim',
    registry: q.cadastro,
    relationshipStatus: q.situacao,
    playerType: q.tipo,
    institution: q.instituicao,
    area: q.area,
    classification: q.classificacao,
    ownerId: q.responsavel_id,
  });
  res.json({
    relacoes: rows.map((r) => {
      return {
        id: r.id,
        nome: r.name,
        documento: r.document,
        tipo_player: r.playerType,
        tipo_player_nome: labelOf(PLAYER_TYPES, r.playerType),
        instituicoes: tagsOf(INSTITUTION_TYPES, r.institutionTypes),
        areas: tagsOf(AREAS, r.areas),
        classificacao: r.classification,
        classificacao_nome: labelOf(CLASSIFICATIONS, r.classification),
        etapa: r.stage,
        etapa_nome: stageName(r.stage),
        status: r.stage ? partyStatus(r.stage) : null,
        cadastro: r.registeredAt ? registryOf(r.playerType) : null,
        no_cadastro_desde: r.registeredAt?.toISOString() ?? null,
        situacao: r.relationshipStatus,
        situacao_nome: statusLabel(r.relationshipStatus),
        motivo_inativacao: r.inactiveReason,
        contatos: r.contacts.length,
        responsavel: r.ownerId ? { id: r.ownerId, nome: owners.get(r.ownerId) ?? null } : null,
        ultima_interacao: r.interactions[0]?.occurredAt.toISOString() ?? null,
        motivo_perda: r.lostReason,
        atualizado_em: r.updatedAt.toISOString(),
      };
    }),
  });
});

export const getDashboard = handle(async (_req, res) => {
  const { summary: s, byId, owners } = await relationService.dashboard();
  res.json({
    metodologia: s.methodology,
    cadastradas: s.total,
    em_prospeccao: { quantidade: s.open.count },
    fechadas: s.won.count,
    perdidas: s.lost.count,
    por_etapa: s.byStage.map((e) => ({
      id: e.stage,
      nome: stageLabel(e.stage),
      quantidade: e.count,
      pct: e.sharePct,
    })),
    conversao_pct: s.conversionPct,
    encerradas_12m: { fechadas: s.closedInWindow.won, perdidas: s.closedInWindow.lost },
    ciclo_medio_dias: s.cycleDays,
    novas_30d: s.newInWindow,
    interacoes_30d: s.interactionsInWindow,
    cadastros: {
      investidores: {
        ativos: s.registry.investidores.active,
        inativos: s.registry.investidores.inactive,
      },
      parceiros: {
        ativos: s.registry.parceiros.active,
        inativos: s.registry.parceiros.inactive,
      },
    },
    paradas: {
      quantidade: s.stale.count,
      relacoes: s.stale.ids.slice(0, 8).flatMap((id) => {
        const p = byId.get(id);
        if (!p) return [];
        return [
          {
            id: p.id,
            nome: p.name,
            etapa_nome: stageName(p.stage),
            responsavel: p.ownerId ? (owners.get(p.ownerId) ?? null) : null,
            ultima_interacao: p.interactions[0]?.occurredAt.toISOString() ?? null,
          },
        ];
      }),
    },
    por_tipo_player: s.byPlayerType.map((i) => ({
      id: i.id,
      nome: labelOf(PLAYER_TYPES, i.id),
      quantidade: i.count,
      pct: i.sharePct,
    })),
    por_instituicao: s.byInstitution.map((i) => ({
      id: i.id,
      nome: labelOf(INSTITUTION_TYPES, i.id),
      quantidade: i.count,
      pct: i.sharePct,
    })),
    por_area: s.byArea.map((i) => ({
      id: i.id,
      nome: labelOf(AREAS, i.id),
      quantidade: i.count,
      pct: i.sharePct,
    })),
    por_classificacao: s.byClassification.map((i) => ({
      id: i.id,
      nome: i.id === 'sem' ? 'Sem classificação' : labelOf(CLASSIFICATIONS, i.id),
      quantidade: i.count,
      pct: i.sharePct,
    })),
  });
});

export const getParty = handle(async (req, res) => {
  const { row, users, personName } = await relationService.detail(req.params.id as string);
  const who = (id: string | null) => (id ? (users.get(id) ?? null) : null);
  res.json({
    relacao: {
      id: row.id,
      nome: row.name,
      documento: row.document,
      pessoa: row.personId ? { id: row.personId, nome: personName } : null,
      tipo_player: row.playerType,
      tipo_player_nome: labelOf(PLAYER_TYPES, row.playerType),
      instituicoes: tagsOf(INSTITUTION_TYPES, row.institutionTypes),
      areas: tagsOf(AREAS, row.areas),
      classificacao: row.classification,
      classificacao_nome: labelOf(CLASSIFICATIONS, row.classification),
      origem: row.source,
      site: row.website,
      cidade: row.city,
      etapa: row.stage,
      etapa_nome: stageName(row.stage),
      status: row.stage ? partyStatus(row.stage) : null,
      encerrada: row.stage ? isClosedStage(row.stage) : false,
      cadastro: row.registeredAt ? registryOf(row.playerType) : null,
      no_cadastro_desde: row.registeredAt?.toISOString() ?? null,
      situacao: row.relationshipStatus,
      situacao_nome: statusLabel(row.relationshipStatus),
      motivo_inativacao: row.inactiveReason,
      motivo_perda: row.lostReason,
      observacoes: row.notes,
      responsavel: row.ownerId ? { id: row.ownerId, nome: who(row.ownerId) } : null,
      criado_em: row.createdAt.toISOString(),
      fechado_em: row.closedAt?.toISOString() ?? null,
      contatos: row.contacts.map((c) => ({
        id: c.id,
        nome: c.name,
        cargo: c.role,
        email: c.email,
        telefone: c.phone,
        principal: c.isPrimary,
        observacoes: c.notes,
        encerrado_em: c.endedAt?.toISOString() ?? null,
      })),
      interacoes: row.interactions.map((i) => ({
        id: i.id,
        tipo: i.kind,
        tipo_nome: labelOf(INTERACTION_KINDS, i.kind),
        resumo: i.summary,
        contato: i.contactId
          ? { id: i.contactId, nome: row.contacts.find((c) => c.id === i.contactId)?.name ?? null }
          : null,
        em: i.occurredAt.toISOString(),
        por: who(i.createdBy),
      })),
      historico: row.stageEvents.map((e) => ({
        de: e.fromStage,
        de_nome: e.fromStage ? stageLabel(e.fromStage) : null,
        para: e.toStage,
        para_nome: stageLabel(e.toStage),
        nota: e.note,
        por: who(e.by),
        em: e.at.toISOString(),
      })),
    },
  });
});

export const createParty = handle(async (req, res) => {
  const id = await relationService.create(req.body as CreatePartyBody, actor(req));
  res.status(201).json({ id });
});

export const updateParty = handle(async (req, res) => {
  await relationService.update(req.params.id as string, req.body as UpdatePartyBody);
  res.status(204).end();
});

export const moveParty = handle(async (req, res) => {
  await relationService.move(req.params.id as string, req.body as MovePartyBody, actor(req));
  res.status(204).end();
});

export const setStatus = handle(async (req, res) => {
  await relationService.setStatus(req.params.id as string, req.body as SetStatusBody);
  res.status(204).end();
});

export const deleteParty = handle(async (req, res) => {
  await relationService.delete(req.params.id as string, req.body as DeleteBody, actor(req));
  res.status(204).end();
});

export const addContact = handle(async (req, res) => {
  const id = await relationService.addContact(
    req.params.id as string,
    req.body as CreateContactBody,
    actor(req),
  );
  res.status(201).json({ id });
});

export const updateContact = handle(async (req, res) => {
  await relationService.updateContact(req.params.id as string, req.body as UpdateContactBody);
  res.status(204).end();
});

export const endContact = handle(async (req, res) => {
  await relationService.endContact(req.params.id as string, actor(req));
  res.status(204).end();
});

export const addInteraction = handle(async (req, res) => {
  const id = await relationService.addInteraction(
    req.params.id as string,
    req.body as CreateInteractionBody,
    actor(req),
  );
  res.status(201).json({ id });
});

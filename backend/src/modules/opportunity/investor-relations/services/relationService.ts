import { AppError } from '@shared/errors';

import * as repository from '../repositories/relationRepository';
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
import { summarizeRelations } from '../utils/relationEngine';
import {
  checkDocument,
  PARTY_STAGES,
  planPartyMove,
  planRelationshipStatus,
} from '../utils/relationRules';

/**
 * Relações com Investidores (pedido do usuário de 9/12/2026). Escrever pede `gerir_oportunidades`
 * (na rota). A relação nasce no funil de prospecção ou direto no cadastro; ao fechar o funil, entra
 * no cadastro do seu tipo, como ativa.
 */

const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`);
const fail = (status: number, code: string, message: string) =>
  new AppError(message, status, { code });
const notFoundParty = () => fail(404, 'RELACAO_NAO_ENCONTRADA', 'Relação não encontrada.');
const notFoundContact = () => fail(404, 'CONTATO_NAO_ENCONTRADO', 'Contato não encontrado.');

const unique = (list: string[] | undefined) => (list ? [...new Set(list)] : undefined);

async function checkRefs(body: { pessoa_id?: string | null; responsavel_id?: string | null }) {
  if (body.pessoa_id && !(await repository.personExists(body.pessoa_id))) {
    throw fail(400, 'PESSOA_NAO_ENCONTRADA', 'A pessoa não existe no Cadastro.');
  }
  if (body.responsavel_id && !(await repository.userExists(body.responsavel_id))) {
    throw fail(400, 'RESPONSAVEL_NAO_ENCONTRADO', 'O responsável não existe ou está inativo.');
  }
}

function documentOf(text: string | null | undefined) {
  const check = checkDocument(text);
  if (!check.ok) throw fail(400, check.code, check.message);
  return check.document;
}

export const relationService = {
  options: async () => ({ users: await repository.activeUsers() }),

  searchPeople: (term: string) => repository.searchPeople(term),
  searchParties: (term: string) => repository.searchParties(term),

  /* ------------------------------------------ relações ----------------------------------------- */

  async list(filters: repository.PartyFilters) {
    const rows = await repository.listParties(filters);
    const owners = await repository.userNames(rows.flatMap((r) => (r.ownerId ? [r.ownerId] : [])));
    return { rows, owners };
  },

  /** O painel: o motor lê as relações e as interações e devolve os números. */
  async dashboard(now = new Date()) {
    const since = new Date(now.getTime() - 366 * 86_400_000);
    const { parties, interactions } = await repository.engineInputs(since);
    const summary = summarizeRelations(
      parties.map((p) => ({
        id: p.id,
        stage: p.stage,
        playerType: p.playerType,
        institutionTypes: p.institutionTypes,
        areas: p.areas,
        classification: p.classification,
        createdAt: p.createdAt,
        closedAt: p.closedAt,
        registeredAt: p.registeredAt,
        relationshipStatus: p.relationshipStatus,
        lastInteractionAt: p.interactions[0]?.occurredAt ?? null,
      })),
      interactions,
      now,
    );
    const byId = new Map(parties.map((p) => [p.id, p]));
    const owners = await repository.userNames(
      summary.stale.ids.slice(0, 8).flatMap((id) => {
        const owner = byId.get(id)?.ownerId;
        return owner ? [owner] : [];
      }),
    );
    return { summary, byId, owners };
  },

  async detail(id: string) {
    const row = await repository.findParty(id);
    if (!row) throw notFoundParty();
    const users = await repository.userNames(
      [
        row.ownerId,
        ...row.stageEvents.map((e) => e.by),
        ...row.interactions.map((i) => i.createdBy),
      ].filter((x): x is string => Boolean(x)),
    );
    const people = await repository.personNames(row.personId ? [row.personId] : []);
    return { row, users, personName: row.personId ? (people.get(row.personId) ?? null) : null };
  },

  async create(body: CreatePartyBody, by: string | null, now = new Date()) {
    await checkRefs(body);
    const direct = body.entrada === 'cadastro';
    return repository.createParty(
      {
        name: body.nome,
        document: documentOf(body.documento),
        personId: body.pessoa_id ?? null,
        playerType: body.tipo_player,
        institutionTypes: unique(body.instituicoes) ?? [],
        areas: unique(body.areas) ?? [],
        classification: body.classificacao ?? null,
        source: body.origem ?? null,
        website: body.site ?? null,
        city: body.cidade ?? null,
        ownerId: body.responsavel_id ?? by,
        notes: body.observacoes ?? null,
        createdBy: by,
        ...(direct ? { registeredAt: now, relationshipStatus: 'ativo' } : {}),
      },
      direct ? null : PARTY_STAGES[0].id,
    );
  },

  async update(id: string, body: UpdatePartyBody) {
    if (!(await repository.findParty(id))) throw notFoundParty();
    await checkRefs(body);
    await repository.updateParty(id, {
      ...(body.nome !== undefined ? { name: body.nome } : {}),
      ...(body.documento !== undefined ? { document: documentOf(body.documento) } : {}),
      ...(body.pessoa_id !== undefined ? { personId: body.pessoa_id } : {}),
      ...(body.tipo_player !== undefined ? { playerType: body.tipo_player } : {}),
      ...(body.instituicoes !== undefined ? { institutionTypes: unique(body.instituicoes) } : {}),
      ...(body.areas !== undefined ? { areas: unique(body.areas) } : {}),
      ...(body.classificacao !== undefined ? { classification: body.classificacao } : {}),
      ...(body.origem !== undefined ? { source: body.origem } : {}),
      ...(body.site !== undefined ? { website: body.site } : {}),
      ...(body.cidade !== undefined ? { city: body.cidade } : {}),
      ...(body.responsavel_id !== undefined ? { ownerId: body.responsavel_id } : {}),
      ...(body.observacoes !== undefined ? { notes: body.observacoes } : {}),
    });
  },

  async move(id: string, body: MovePartyBody, by: string | null, now = new Date()) {
    const row = await repository.findParty(id);
    if (!row) throw notFoundParty();
    const plan = planPartyMove(
      row.stage,
      body.etapa,
      { reason: body.motivo, registered: row.registeredAt !== null },
      now,
    );
    if (!plan.ok) throw fail(plan.code === 'MESMA_ETAPA' ? 409 : 400, plan.code, plan.message);
    await repository.moveParty({
      id,
      from: row.stage,
      to: body.etapa,
      closedAt: plan.closedAt,
      lostReason: plan.lostReason,
      registers: plan.registers,
      note: body.nota ?? null,
      by,
      now,
    });
  },

  /** Ativa ou inativa a relação já cadastrada; inativar pede o motivo. */
  async setStatus(id: string, body: SetStatusBody) {
    const row = await repository.findParty(id);
    if (!row) throw notFoundParty();
    const plan = planRelationshipStatus(row.relationshipStatus, body.situacao, {
      reason: body.motivo,
      registered: row.registeredAt !== null,
    });
    if (!plan.ok) {
      throw fail(plan.code === 'MESMA_SITUACAO' ? 409 : 400, plan.code, plan.message);
    }
    await repository.setRelationshipStatus(id, plan.status, plan.inactiveReason);
  },

  /**
   * Exclui a relação duplicada ou lançada por engano (9/12/2026). Exclusão lógica, com o motivo e
   * quem excluiu: sai das listas, das buscas e do painel; os contatos e interações ficam guardados.
   */
  async delete(id: string, body: DeleteBody, by: string | null, now = new Date()) {
    if (!(await repository.findParty(id))) throw notFoundParty();
    await repository.deleteParty(id, by, body.motivo, now);
  },

  /* ------------------------------------------- contatos ---------------------------------------- */

  async addContact(partyId: string, body: CreateContactBody, by: string | null) {
    if (!(await repository.findParty(partyId))) throw notFoundParty();
    return repository.createContact({
      partyId,
      name: body.nome,
      role: body.cargo ?? null,
      email: body.email ?? null,
      phone: body.telefone ?? null,
      isPrimary: body.principal ?? false,
      notes: body.observacoes ?? null,
      createdBy: by,
    });
  },

  async updateContact(id: string, body: UpdateContactBody) {
    const contact = await repository.findContact(id);
    if (!contact) throw notFoundContact();
    if (contact.endedAt) {
      throw fail(409, 'CONTATO_ENCERRADO', 'O contato está encerrado; cadastre outro.');
    }
    await repository.updateContact(id, contact.partyId, {
      ...(body.nome !== undefined ? { name: body.nome } : {}),
      ...(body.cargo !== undefined ? { role: body.cargo } : {}),
      ...(body.email !== undefined ? { email: body.email } : {}),
      ...(body.telefone !== undefined ? { phone: body.telefone } : {}),
      ...(body.principal !== undefined ? { isPrimary: body.principal } : {}),
      ...(body.observacoes !== undefined ? { notes: body.observacoes } : {}),
    });
  },

  async endContact(id: string, by: string | null, now = new Date()) {
    const contact = await repository.findContact(id);
    if (!contact) throw notFoundContact();
    if (contact.endedAt) throw fail(409, 'CONTATO_ENCERRADO', 'O contato já está encerrado.');
    await repository.endContact(id, by, now);
  },

  /* ------------------------------------------ interações --------------------------------------- */

  async addInteraction(
    partyId: string,
    body: CreateInteractionBody,
    by: string | null,
    now = new Date(),
  ) {
    if (!(await repository.findParty(partyId))) throw notFoundParty();
    if (body.contato_id) {
      const contact = await repository.findContact(body.contato_id);
      if (!contact || contact.partyId !== partyId) {
        throw fail(400, 'CONTATO_DE_OUTRA_RELACAO', 'O contato não é desta relação.');
      }
    }
    const occurredAt = body.data ? day(body.data) : now;
    if (occurredAt.getTime() > now.getTime() + 86_400_000) {
      throw fail(
        400,
        'DATA_FUTURA',
        'A interação não pode estar no futuro; registre-a quando acontecer.',
      );
    }
    return repository.createInteraction({
      partyId,
      contactId: body.contato_id ?? null,
      kind: body.tipo,
      summary: body.resumo,
      occurredAt,
      createdBy: by,
    });
  },
};

import { dayInSaoPaulo } from '@shared/domain/calendar';
import { type OrgUnitKind } from '@shared/domain/organization';
import { AppError } from '@shared/errors';

import * as repository from '../repositories/orgRepository';
import { parentProblem, slugFrom, uniqueSlug } from '../utils/orgRules';

const badRequest = (message: string, code: string) => new AppError(message, 400, { code });
const conflict = (message: string, code: string) => new AppError(message, 409, { code });
const notFound = (message: string, code: string) => new AppError(message, 404, { code });

export interface UnitInput {
  kind: OrgUnitKind;
  name: string;
  parentId: string | null;
  cnpj: string | null;
  areaKind: string | null;
  description: string | null;
}

/** As unidades vivas, por id. */
async function liveUnits() {
  const units = await repository.currentUnits();
  return new Map(units.filter((u) => !u.closed && u.version).map((u) => [u.id, u]));
}

/** Confere os campos do tipo e o lugar da unidade; devolve os campos a gravar. */
function checkFields(
  input: UnitInput,
  live: Map<string, repository.CurrentUnit>,
  selfId: string | null,
): repository.UnitFields {
  const name = input.name.trim();
  if (!name) throw badRequest('Dê um nome à unidade.', 'NOME_OBRIGATORIO');

  const parent = input.parentId ? live.get(input.parentId) : null;
  if (input.parentId && !parent) {
    throw badRequest('A unidade-mãe não existe ou foi encerrada.', 'MAE_INEXISTENTE');
  }
  const problem = parentProblem(input.kind, (parent?.kind as OrgUnitKind | undefined) ?? null);
  if (problem) throw badRequest(problem, 'LUGAR_INVALIDO');

  // Mover para debaixo de si mesma ou de uma descendente criaria um ciclo.
  if (selfId) {
    let cursor: string | null = input.parentId;
    while (cursor) {
      if (cursor === selfId) {
        throw badRequest('A unidade não pode ficar dentro dela mesma.', 'CICLO');
      }
      cursor = live.get(cursor)?.version?.parentId ?? null;
    }
  }

  const cnpj = input.kind === 'gestora' ? (input.cnpj?.replace(/\D/g, '') ?? '') : '';
  if (input.kind === 'gestora' && cnpj && cnpj.length !== 14) {
    throw badRequest('O CNPJ da gestora tem 14 dígitos.', 'CNPJ_INVALIDO');
  }
  if (input.kind === 'area' && !input.areaKind) {
    throw badRequest('Diga que tipo de área é.', 'TIPO_DE_AREA_OBRIGATORIO');
  }

  return {
    name,
    parentId: input.parentId,
    cnpj: cnpj || null,
    areaKind: input.kind === 'area' ? input.areaKind : null,
    description: input.description?.trim() || null,
  };
}

export const orgService = {
  /** A organização de hoje: unidades vivas, cargos e pessoas ligadas às unidades. */
  async snapshot() {
    const [units, titles, members] = await Promise.all([
      repository.currentUnits(),
      repository.jobTitles(),
      repository.activeMemberships(),
    ]);
    const live = units.filter((u) => !u.closed && u.version);
    // Quem estava ligado a uma unidade antiga (mesa) não aparece: a unidade já não existe aqui.
    const liveIds = new Set(live.map((u) => u.id));
    return { units: live, titles, members: members.filter((m) => liveIds.has(m.unitId)) };
  },

  async createUnit(input: UnitInput, userId: string | null) {
    const live = await liveUnits();
    if (input.kind === 'grupo' && [...live.values()].some((u) => u.kind === 'grupo')) {
      throw conflict('O grupo já existe: só há um.', 'GRUPO_JA_EXISTE');
    }
    const fields = checkFields(input, live, null);
    const slug = uniqueSlug(slugFrom(fields.name), await repository.slugs());
    return repository.createUnit({ kind: input.kind, slug, fields, userId });
  },

  /** Renomeia, move ou muda os campos da unidade, a partir de agora (o que era fica). */
  async updateUnit(
    unitId: string,
    change: Partial<Omit<UnitInput, 'kind'>>,
    userId: string | null,
  ) {
    const live = await liveUnits();
    const unit = live.get(unitId);
    if (!unit?.version)
      throw notFound('Unidade não encontrada ou encerrada.', 'UNIDADE_INEXISTENTE');
    const current = unit.version;
    const merged: UnitInput = {
      kind: unit.kind as OrgUnitKind,
      name: change.name ?? current.name,
      parentId: change.parentId !== undefined ? change.parentId : current.parentId,
      cnpj: change.cnpj !== undefined ? change.cnpj : current.cnpj,
      areaKind: change.areaKind !== undefined ? change.areaKind : current.areaKind,
      description: change.description !== undefined ? change.description : current.description,
    };
    const fields = checkFields(merged, live, unitId);
    await repository.changeUnit({ unitId, fields, userId });
    return unit;
  },

  /** Encerra a unidade: só vazia (sem unidades dentro e sem pessoas). */
  async closeUnit(unitId: string, userId: string | null) {
    const live = await liveUnits();
    const unit = live.get(unitId);
    if (!unit) throw notFound('Unidade não encontrada ou já encerrada.', 'UNIDADE_INEXISTENTE');
    if (unit.kind === 'grupo') throw badRequest('O grupo não se encerra.', 'GRUPO');
    const children = [...live.values()].filter((u) => u.version?.parentId === unitId).length;
    const links = await repository.openLinks(unitId);
    const pending = [
      children > 0 ? `${children} unidade(s) dentro dela` : null,
      links.people > 0 ? `${links.people} pessoa(s)` : null,
    ].filter(Boolean);
    if (pending.length > 0) {
      throw conflict(
        `A unidade ainda tem ${pending.join(', ')}. Mova ou tire antes de encerrar.`,
        'UNIDADE_EM_USO',
      );
    }
    await repository.changeUnit({ unitId, fields: null, userId });
  },

  /* ------------------------------ cargos ------------------------------ */

  async createJobTitle(
    input: { name: string; description: string | null; areaKind: string | null },
    userId: string | null,
  ) {
    const name = input.name.trim();
    if (await repository.findJobTitleByName(name)) {
      throw conflict('Já existe um cargo com este nome.', 'CARGO_JA_EXISTE');
    }
    return repository.createJobTitle({ ...input, name, userId });
  },

  async updateJobTitle(
    id: string,
    change: {
      name?: string;
      description?: string | null;
      areaKind?: string | null;
      active?: boolean;
    },
  ) {
    if (!(await repository.findJobTitle(id))) {
      throw notFound('Cargo não encontrado.', 'CARGO_INEXISTENTE');
    }
    if (change.name) {
      const other = await repository.findJobTitleByName(change.name.trim());
      if (other && other.id !== id) {
        throw conflict('Já existe um cargo com este nome.', 'CARGO_JA_EXISTE');
      }
    }
    return repository.updateJobTitle(id, {
      ...(change.name !== undefined ? { name: change.name.trim() } : {}),
      ...(change.description !== undefined ? { description: change.description } : {}),
      ...(change.areaKind !== undefined ? { areaKind: change.areaKind } : {}),
      ...(change.active !== undefined ? { active: change.active } : {}),
    });
  },

  /* ------------------------------ pessoas ------------------------------ */

  async addMember(
    input: { userId: string; unitId: string; jobTitleId: string; startedOn?: string },
    assignedBy: string | null,
  ) {
    const live = await liveUnits();
    if (!live.has(input.unitId)) {
      throw badRequest('A unidade não existe ou foi encerrada.', 'UNIDADE_INEXISTENTE');
    }
    if (!(await repository.userExists(input.userId))) {
      throw badRequest('A pessoa não está cadastrada.', 'PESSOA_INEXISTENTE');
    }
    const title = await repository.findJobTitle(input.jobTitleId);
    if (!title?.active) throw badRequest('O cargo não existe ou está inativo.', 'CARGO_INATIVO');
    if (await repository.findActiveMembership(input.userId, input.unitId)) {
      throw conflict('A pessoa já está nesta unidade.', 'JA_NA_UNIDADE');
    }
    return repository.createMembership({
      ...input,
      startedOn: input.startedOn ?? dayInSaoPaulo(new Date()),
      assignedBy,
    });
  },

  async endMember(id: string, endedOn: string | undefined, endedBy: string | null) {
    const membership = await repository.findMembership(id);
    if (!membership || membership.endedOn) {
      throw notFound('Ligação não encontrada ou já encerrada.', 'LIGACAO_INEXISTENTE');
    }
    const end = endedOn ?? dayInSaoPaulo(new Date());
    if (end < membership.startedOn.toISOString().slice(0, 10)) {
      throw badRequest('A saída não pode ser antes da entrada.', 'DATA_INVALIDA');
    }
    return repository.endMembership(id, end, endedBy);
  },
};

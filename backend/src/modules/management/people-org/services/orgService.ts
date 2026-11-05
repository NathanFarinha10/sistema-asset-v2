import { dayInSaoPaulo } from '@shared/domain/calendar';
import { type OrgUnitKind } from '@shared/domain/organization';
import { AppError } from '@shared/errors';

import * as repository from '../repositories/orgRepository';
import { parentProblem, shareProblem, slugFrom, uniqueSlug } from '../utils/orgRules';

const badRequest = (message: string, code: string) => new AppError(message, 400, { code });
const conflict = (message: string, code: string) => new AppError(message, 409, { code });
const notFound = (message: string, code: string) => new AppError(message, 404, { code });

export interface UnitInput {
  kind: OrgUnitKind;
  name: string;
  parentId: string | null;
  cnpj: string | null;
  areaKind: string | null;
  specialty: string | null;
  managerUnitId: string | null;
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
  if (input.kind === 'mesa' && !input.specialty) {
    throw badRequest('Escolha a especialidade da mesa.', 'ESPECIALIDADE_OBRIGATORIA');
  }
  if (input.kind === 'mesa' && input.managerUnitId) {
    if (live.get(input.managerUnitId)?.kind !== 'gestora') {
      throw badRequest('A mesa só se liga a uma gestora viva.', 'GESTORA_INEXISTENTE');
    }
  }

  return {
    name,
    parentId: input.parentId,
    cnpj: cnpj || null,
    areaKind: input.kind === 'area' ? input.areaKind : null,
    specialty: input.kind === 'mesa' ? input.specialty : null,
    managerUnitId: input.kind === 'mesa' ? input.managerUnitId : null,
    description: input.description?.trim() || null,
  };
}

export const orgService = {
  /** A organização de hoje: unidades vivas, cargos, pessoas e fundos ligados. */
  async snapshot() {
    const [units, titles, members, deskFunds] = await Promise.all([
      repository.currentUnits(),
      repository.jobTitles(),
      repository.activeMemberships(),
      repository.activeDeskFunds(),
    ]);
    return { units: units.filter((u) => !u.closed && u.version), titles, members, deskFunds };
  },

  /** As mesas vivas, para o seletor de mesa e os filtros. */
  async desks() {
    return (await repository.currentUnits()).filter(
      (u) => u.kind === 'mesa' && !u.closed && u.version,
    );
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
      specialty: change.specialty !== undefined ? change.specialty : current.specialty,
      managerUnitId:
        change.managerUnitId !== undefined ? change.managerUnitId : current.managerUnitId,
      description: change.description !== undefined ? change.description : current.description,
    };
    const fields = checkFields(merged, live, unitId);
    await repository.changeUnit({ unitId, fields, userId });
    return unit;
  },

  /** Encerra a unidade: só vazia (sem unidades dentro, sem pessoas, sem fundos). */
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
      links.funds > 0 ? `${links.funds} fundo(s) ligado(s)` : null,
    ].filter(Boolean);
    if (pending.length > 0) {
      throw conflict(
        `A unidade ainda tem ${pending.join(', ')}. Mova, tire ou desligue antes de encerrar.`,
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

  /* ------------------------------ fundos nas mesas ------------------------------ */

  async addDeskFund(
    input: {
      deskId: string;
      fundId: string;
      classId: string | null;
      role: string;
      sharePct: number | null;
      note: string | null;
      startedOn?: string;
    },
    assignedBy: string | null,
  ) {
    const live = await liveUnits();
    if (live.get(input.deskId)?.kind !== 'mesa') {
      throw badRequest('Escolha uma mesa viva.', 'MESA_INEXISTENTE');
    }
    if (!(await repository.fundExists(input.fundId))) {
      throw badRequest('O fundo não está no cadastro.', 'FUNDO_INEXISTENTE');
    }
    if (input.classId && !(await repository.classOfFund(input.classId, input.fundId))) {
      throw badRequest('A classe não é deste fundo.', 'CLASSE_DE_OUTRO_FUNDO');
    }
    if (await repository.findActiveDeskFund(input.deskId, input.fundId, input.classId)) {
      throw conflict('A mesa já está ligada a este fundo.', 'JA_LIGADO');
    }
    const problem = shareProblem(await repository.activeSharesOfFund(input.fundId), input.sharePct);
    if (problem) throw badRequest(problem, 'PARCELA_ACIMA_DE_100');
    return repository.createDeskFund({
      ...input,
      startedOn: input.startedOn ?? dayInSaoPaulo(new Date()),
      assignedBy,
    });
  },

  async endDeskFund(id: string, endedOn: string | undefined, endedBy: string | null) {
    const link = await repository.findDeskFund(id);
    if (!link || link.endedOn) {
      throw notFound('Ligação não encontrada ou já encerrada.', 'LIGACAO_INEXISTENTE');
    }
    const end = endedOn ?? dayInSaoPaulo(new Date());
    if (end < link.startedOn.toISOString().slice(0, 10)) {
      throw badRequest('O fim não pode ser antes do início.', 'DATA_INVALIDA');
    }
    return repository.endDeskFund(id, end, endedBy);
  },
};

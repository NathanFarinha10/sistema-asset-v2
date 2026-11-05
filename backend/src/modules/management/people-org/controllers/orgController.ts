import type { RequestHandler } from 'express';

import { AREA_KINDS, DESK_SPECIALTIES, ORG_UNIT_KINDS } from '@shared/domain/organization';

import type { CurrentUnit } from '../repositories/orgRepository';
import type {
  CreateUnitBody,
  DeskFundBody,
  EndBody,
  JobTitleBody,
  MembershipBody,
  UpdateJobTitleBody,
  UpdateUnitBody,
} from '../schemas/orgSchemas';
import { orgService, type UnitInput } from '../services/orgService';

const day = (date: Date | null) => (date ? date.toISOString().slice(0, 10) : null);
const userOf = (req: Parameters<RequestHandler>[0]) => req.auth?.userId ?? null;

const presentUnit = (unit: CurrentUnit) => ({
  id: unit.id,
  slug: unit.slug,
  tipo: unit.kind,
  nome: unit.version?.name ?? unit.slug,
  mae_id: unit.version?.parentId ?? null,
  cnpj: unit.version?.cnpj ?? null,
  tipo_area: unit.version?.areaKind ?? null,
  especialidade: unit.version?.specialty ?? null,
  gestora_id: unit.version?.managerUnitId ?? null,
  descricao: unit.version?.description ?? null,
  desde: unit.version?.validFrom.toISOString() ?? null,
});

/** O que o corpo traz, no vocabulário do service (ausente não muda; nulo limpa). */
const unitChange = (body: UpdateUnitBody): Partial<Omit<UnitInput, 'kind'>> => ({
  ...(body.nome !== undefined ? { name: body.nome } : {}),
  ...(body.mae_id !== undefined ? { parentId: body.mae_id } : {}),
  ...(body.cnpj !== undefined ? { cnpj: body.cnpj } : {}),
  ...(body.tipo_area !== undefined ? { areaKind: body.tipo_area } : {}),
  ...(body.especialidade !== undefined ? { specialty: body.especialidade } : {}),
  ...(body.gestora_id !== undefined ? { managerUnitId: body.gestora_id } : {}),
  ...(body.descricao !== undefined ? { description: body.descricao } : {}),
});

export const getOrganization: RequestHandler = async (_req, res, next) => {
  try {
    const { units, titles, members, deskFunds } = await orgService.snapshot();
    res.json({
      unidades: units.map(presentUnit),
      cargos: titles.map((t) => ({
        id: t.id,
        nome: t.name,
        descricao: t.description,
        tipo_area: t.areaKind,
        ativo: t.active,
      })),
      pessoas: members.map((m) => ({
        id: m.id,
        usuario_id: m.user.id,
        nome: m.user.name,
        email: m.user.email,
        unidade_id: m.unitId,
        cargo_id: m.jobTitle.id,
        cargo: m.jobTitle.name,
        inicio: day(m.startedOn),
      })),
      fundos: deskFunds.map((f) => ({
        id: f.id,
        mesa_id: f.deskId,
        fundo_id: f.fundId,
        fundo_nome: f.fund.versions[0]?.name ?? f.fund.cnpj,
        classe_id: f.classId,
        classe_nome: f.fundClass?.versions[0]?.name ?? null,
        papel: f.role,
        parcela: f.sharePct === null ? null : Number(f.sharePct.toString()),
        observacao: f.note,
        inicio: day(f.startedOn),
      })),
      catalogos: {
        tipos_de_unidade: ORG_UNIT_KINDS,
        tipos_de_area: AREA_KINDS,
        especialidades: DESK_SPECIALTIES,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const listDesks: RequestHandler = async (_req, res, next) => {
  try {
    const desks = await orgService.desks();
    res.json({
      mesas: desks.map((d) => ({
        id: d.id,
        slug: d.slug,
        nome: d.version?.name ?? d.slug,
        especialidade: d.version?.specialty ?? null,
        gestora_id: d.version?.managerUnitId ?? null,
      })),
    });
  } catch (error) {
    next(error);
  }
};

export const createUnit: RequestHandler = async (req, res, next) => {
  try {
    const body = req.body as CreateUnitBody;
    const unit = await orgService.createUnit(
      {
        kind: body.tipo,
        name: body.nome,
        parentId: body.mae_id ?? null,
        cnpj: body.cnpj ?? null,
        areaKind: body.tipo_area ?? null,
        specialty: body.especialidade ?? null,
        managerUnitId: body.gestora_id ?? null,
        description: body.descricao ?? null,
      },
      userOf(req),
    );
    res.status(201).json({ unidade: { id: unit.id, slug: unit.slug, tipo: unit.kind } });
  } catch (error) {
    next(error);
  }
};

export const updateUnit: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    await orgService.updateUnit(req.params.id, unitChange(req.body as UpdateUnitBody), userOf(req));
    res.status(204).send();
  } catch (error) {
    next(error);
  }
};

export const closeUnit: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    await orgService.closeUnit(req.params.id, userOf(req));
    res.status(204).send();
  } catch (error) {
    next(error);
  }
};

export const createJobTitle: RequestHandler = async (req, res, next) => {
  try {
    const body = req.body as JobTitleBody;
    const title = await orgService.createJobTitle(
      { name: body.nome, description: body.descricao ?? null, areaKind: body.tipo_area ?? null },
      userOf(req),
    );
    res.status(201).json({ cargo: { id: title.id, nome: title.name } });
  } catch (error) {
    next(error);
  }
};

export const updateJobTitle: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const body = req.body as UpdateJobTitleBody;
    await orgService.updateJobTitle(req.params.id, {
      name: body.nome,
      description: body.descricao,
      areaKind: body.tipo_area,
      active: body.ativo,
    });
    res.status(204).send();
  } catch (error) {
    next(error);
  }
};

export const addMember: RequestHandler = async (req, res, next) => {
  try {
    const body = req.body as MembershipBody;
    const membership = await orgService.addMember(
      {
        userId: body.usuario_id,
        unitId: body.unidade_id,
        jobTitleId: body.cargo_id,
        startedOn: body.inicio,
      },
      userOf(req),
    );
    res.status(201).json({ ligacao: { id: membership.id } });
  } catch (error) {
    next(error);
  }
};

export const endMember: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    await orgService.endMember(req.params.id, (req.body as EndBody).fim, userOf(req));
    res.status(204).send();
  } catch (error) {
    next(error);
  }
};

export const addDeskFund: RequestHandler = async (req, res, next) => {
  try {
    const body = req.body as DeskFundBody;
    const link = await orgService.addDeskFund(
      {
        deskId: body.mesa_id,
        fundId: body.fundo_id,
        classId: body.classe_id ?? null,
        role: body.papel,
        sharePct: body.parcela ?? null,
        note: body.observacao ?? null,
        startedOn: body.inicio,
      },
      userOf(req),
    );
    res.status(201).json({ ligacao: { id: link.id } });
  } catch (error) {
    next(error);
  }
};

export const endDeskFund: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    await orgService.endDeskFund(req.params.id, (req.body as EndBody).fim, userOf(req));
    res.status(204).send();
  } catch (error) {
    next(error);
  }
};

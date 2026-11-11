import type { RequestHandler } from 'express';

import type {
  CreateIssuerBody,
  GroupBody,
  IssuerDetailQuery,
  ListIssuersQuery,
  UpdateGroupBody,
  UpdateIssuerBody,
} from '../schemas/issuerSchemas';
import { issuerService } from '../services/issuerService';
import { issuerWriteService } from '../services/issuerWriteService';
import type { IssuerCatalogItem } from '../utils/issuerCatalog';
import type { IssuerPatch } from '../utils/issuerEdit';

const day = (date: Date | null): string | null => (date ? date.toISOString().slice(0, 10) : null);
const actor = (req: Parameters<RequestHandler>[0]) => req.auth?.userId ?? null;

const toListItem = (issuer: IssuerCatalogItem) => ({
  id: issuer.id,
  cnpj: issuer.cnpj,
  nome: issuer.name,
  fundo_da_casa_id: issuer.houseFundId,
  grupo: issuer.group ? { id: issuer.group.id, nome: issuer.group.name } : null,
  setor: issuer.sector ? { id: issuer.sector.id, nome: issuer.sector.name } : null,
  rating_publico: issuer.publicRating,
  rating_agencia: issuer.ratingAgency,
  rating_data: day(issuer.ratingDate),
  instrumentos: issuer.instrumentCount,
  pendencias: issuer.issues,
});

/** Do contrato para a edição: campo ausente continua ausente (não muda). */
const toPatch = (body: UpdateIssuerBody): IssuerPatch => ({
  name: body.nome,
  groupId: body.grupo_id,
  sectorNodeId: body.setor_id,
  publicRating: body.rating_publico,
  ratingAgency: body.rating_agencia,
  ratingDate: body.rating_data,
});

export const listIssuers: RequestHandler = async (req, res, next) => {
  try {
    const query = req.query as unknown as ListIssuersQuery;
    const result = await issuerService.list(query, new Date());
    res.json({ emissores: result.items.map(toListItem), pendencias: result.issueCounts });
  } catch (error) {
    next(error);
  }
};

export const getIssuer: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const query = req.query as unknown as IssuerDetailQuery;
    const issuer = await issuerService.detail(req.params.id, query, new Date());
    res.json({
      emissor: {
        ...toListItem(issuer),
        origem_do_nome: issuer.nameSource,
        vigente_desde: issuer.validFrom.toISOString().slice(0, 10),
        conhecido_desde: issuer.knownFrom.toISOString(),
        fontes_dos_campos: issuer.fieldSources,
      },
    });
  } catch (error) {
    next(error);
  }
};

/** As listas da tela: os grupos (com os emissores de cada um) e os setores. */
export const getOptions: RequestHandler = async (_req, res, next) => {
  try {
    const { groups, sectors } = await issuerWriteService.options();
    res.json({
      grupos: groups.map((g) => ({
        id: g.id,
        nome: g.name,
        observacoes: g.notes,
        desde: day(g.since),
        emissores: g.members.map((m) => ({ id: m.id, nome: m.name, cnpj: m.cnpj })),
      })),
      setores: sectors.map((s) => ({ id: s.id, nome: s.name })),
    });
  } catch (error) {
    next(error);
  }
};

export const createIssuer: RequestHandler = async (req, res, next) => {
  try {
    const body = req.body as CreateIssuerBody;
    const id = await issuerWriteService.create(body.cnpj, toPatch(body), actor(req));
    res.status(201).json({ id });
  } catch (error) {
    next(error);
  }
};

export const updateIssuer: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const body = req.body as UpdateIssuerBody;
    const result = await issuerWriteService.update(
      req.params.id,
      toPatch(body),
      body.vigente_desde ?? null,
      actor(req),
    );
    res.json({ campos_alterados: result.changed });
  } catch (error) {
    next(error);
  }
};

export const endIssuer: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    await issuerWriteService.end(req.params.id, actor(req));
    res.status(204).end();
  } catch (error) {
    next(error);
  }
};

export const getHistory: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const h = await issuerWriteService.history(req.params.id);
    res.json({
      criado_a_mao: h.manual,
      historico: h.versions.map((v) => ({
        nome: v.name,
        grupo: v.groupId ? (h.groups.get(v.groupId) ?? null) : null,
        setor: v.sectorNodeId ? (h.sectors.get(v.sectorNodeId) ?? null) : null,
        rating_publico: v.publicRating,
        rating_agencia: v.ratingAgency,
        vigente_desde: day(v.validFrom),
        vigente_ate: day(v.validTo),
        conhecido_desde: v.knownFrom.toISOString(),
        conhecido_ate: v.knownTo?.toISOString() ?? null,
        por: v.recordedBy ? (h.people.get(v.recordedBy) ?? null) : null,
      })),
    });
  } catch (error) {
    next(error);
  }
};

export const createGroup: RequestHandler = async (req, res, next) => {
  try {
    const body = req.body as GroupBody;
    const id = await issuerWriteService.createGroup(body.nome, body.observacoes, actor(req));
    res.status(201).json({ id });
  } catch (error) {
    next(error);
  }
};

export const updateGroup: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const body = req.body as UpdateGroupBody;
    await issuerWriteService.updateGroup(
      req.params.id,
      { name: body.nome, notes: body.observacoes },
      actor(req),
    );
    res.status(204).end();
  } catch (error) {
    next(error);
  }
};

export const endGroup: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    await issuerWriteService.endGroup(req.params.id, actor(req));
    res.status(204).end();
  } catch (error) {
    next(error);
  }
};

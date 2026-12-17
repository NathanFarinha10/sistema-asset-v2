import type { RequestHandler } from 'express';

import { getManagerScope } from '../../../../api/middlewares';
import type {
  DocumentBody,
  EndOfficerBody,
  ListManagersQuery,
  ManagerDetailQuery,
  OfficerBody,
  UpdateManagerBody,
} from '../schemas/managerSchemas';
import { managerService } from '../services/managerService';
import { CONTRACT_NAME, type ManagerFields, type ManagerPatch } from '../utils/managerRules';

type Req = Parameters<RequestHandler>[0];
const actor = (req: Req) => req.auth?.userId ?? null;
const day = (date: Date | null): string | null => (date ? date.toISOString().slice(0, 10) : null);

/** Do contrato para a edição: campo ausente continua ausente (não muda). */
const toPatch = (body: UpdateManagerBody): ManagerPatch => {
  const patch: ManagerPatch = {
    legalName: body.razao_social,
    cvmCode: body.codigo_cvm,
    anbimaCode: body.codigo_anbima,
    cvmCategory: body.categoria_cvm,
    authorizationRef: body.ato_autorizacao,
    authorizationDate: body.data_autorizacao,
    startedOn: body.inicio_atividades,
    status: body.situacao,
    website: body.site,
    email: body.email,
    phone: body.telefone,
    addressLine: body.endereco,
    city: body.cidade,
    state: body.uf,
    zip: body.cep,
    notes: body.observacoes,
  };
  for (const key of Object.keys(patch) as (keyof ManagerPatch)[]) {
    if (patch[key] === undefined) delete patch[key];
  }
  return patch;
};

/** Os campos da ficha com o nome do contrato. */
const fieldsOut = (f: ManagerFields) => ({
  razao_social: f.legalName,
  codigo_cvm: f.cvmCode,
  codigo_anbima: f.anbimaCode,
  categoria_cvm: f.cvmCategory,
  ato_autorizacao: f.authorizationRef,
  data_autorizacao: f.authorizationDate,
  inicio_atividades: f.startedOn,
  situacao: f.status,
  site: f.website,
  email: f.email,
  telefone: f.phone,
  endereco: f.addressLine,
  cidade: f.city,
  uf: f.state,
  cep: f.zip,
  observacoes: f.notes,
});

/** Cadastro › Gestoras: a lista, com o que falta em cada ficha. */
export const listManagers: RequestHandler = async (req, res, next) => {
  try {
    const q = req.query as unknown as ListManagersQuery;
    const r = await managerService.list(
      { search: q.busca, status: q.situacao, issue: q.pendencia },
      await getManagerScope(req),
    );
    res.json({
      total: r.total,
      total_na_busca: r.totalInSearch,
      com_pendencia: r.withIssues,
      contagem_pendencias: r.issueCounts,
      gestoras: r.items.map((m) => ({
        id: m.id,
        slug: m.slug,
        nome: m.name,
        cnpj: m.cnpj,
        razao_social: m.fields.legalName,
        situacao: m.fields.status,
        categoria_cvm: m.fields.cvmCategory,
        codigo_cvm: m.fields.cvmCode,
        codigo_anbima: m.fields.anbimaCode,
        diretor_gestao: m.headOfManagement,
        fundos: m.fundCount,
        classes_ativas: m.classCount,
        pendencias: m.issues,
      })),
    });
  } catch (error) {
    next(error);
  }
};

export const getManager: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const show = (req.query as unknown as ManagerDetailQuery).exibir;
    const d = await managerService.detail(req.params.id, new Date(), show);
    // A fonte de cada campo, com o nome do contrato (a base guarda o nome interno).
    const contractName: Record<string, string> = CONTRACT_NAME;
    res.json({
      gestora: {
        id: d.unit.id,
        slug: d.unit.slug,
        nome: d.unit.name,
        cnpj: d.unit.cnpj,
        na_organizacao_desde: day(d.unit.since),
      },
      tem_ficha: d.hasProfile,
      cadastro: fieldsOut(d.fields),
      fontes: Object.fromEntries(
        Object.entries(d.fieldSources).map(([key, source]) => [contractName[key] ?? key, source]),
      ),
      pendencias: d.issues,
      responsaveis: d.officers.map((o) => ({
        id: o.id,
        cargo: o.role,
        nome: o.name,
        email: o.email,
        telefone: o.phone,
        desde: day(o.validFrom),
        ate: day(o.validTo),
        vigente: o.validTo === null,
      })),
      fundos: d.funds.map((f) => ({
        id: f.id,
        nome: f.name,
        cnpj: f.cnpj,
        tipo_anbima: f.anbimaTypeCode,
        classes_ativas: f.activeClasses,
      })),
      fora_de_vigencia: d.outside,
      documentos: d.documents.map((doc) => ({
        id: doc.id,
        tipo: doc.type,
        titulo: doc.title,
        data_ref: day(doc.refDate),
        validade: day(doc.validTo),
        validade_situacao: doc.withdrawnAt ? null : d.documentState(doc.validTo),
        situacao: d.standingOf(doc.id),
        arquivo: doc.fileName,
        tamanho: doc.fileSize,
        enviado_por: doc.createdBy ? (d.people.get(doc.createdBy) ?? null) : null,
        enviado_em: doc.createdAt.toISOString(),
        retirado_em: doc.withdrawnAt?.toISOString() ?? null,
        retirado_por: doc.withdrawnBy ? (d.people.get(doc.withdrawnBy) ?? null) : null,
        motivo_retirada: doc.withdrawReason,
      })),
    });
  } catch (error) {
    next(error);
  }
};

export const updateManager: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const r = await managerService.update(
      req.params.id,
      toPatch(req.body as UpdateManagerBody),
      actor(req),
    );
    res.json({ campos_alterados: r.changed });
  } catch (error) {
    next(error);
  }
};

export const getHistory: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const h = await managerService.history(req.params.id);
    res.json({
      historico: h.versions.map((v) => ({
        razao_social: v.legalName,
        situacao: v.status,
        codigo_cvm: v.cvmCode,
        categoria_cvm: v.cvmCategory,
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

export const postOfficer: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const b = req.body as OfficerBody;
    const id = await managerService.addOfficer(
      req.params.id,
      {
        role: b.cargo,
        otherRole: b.outro_cargo,
        name: b.nome,
        email: b.email,
        phone: b.telefone,
        validFrom: b.desde,
      },
      actor(req),
    );
    res.status(201).json({ id });
  } catch (error) {
    next(error);
  }
};

export const postEndOfficer: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    await managerService.endOfficer(req.params.id, (req.body as EndOfficerBody).ate, actor(req));
    res.status(204).end();
  } catch (error) {
    next(error);
  }
};

export const postDocument: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const b = req.body as DocumentBody;
    const file = req.file
      ? { bytes: req.file.buffer, name: req.file.originalname, type: req.file.mimetype }
      : null;
    const id = await managerService.addDocument(
      req.params.id,
      { type: b.tipo, title: b.titulo, refDate: b.data_ref, validTo: b.validade },
      file,
      actor(req),
    );
    res.status(201).json({ id });
  } catch (error) {
    next(error);
  }
};

export const getDocumentFile: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const f = await managerService.documentFile(req.params.id);
    res.setHeader('Content-Type', f.type);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename*=UTF-8''${encodeURIComponent(f.name)}`,
    );
    res.send(f.bytes);
  } catch (error) {
    next(error);
  }
};

export const postWithdrawDocument: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    await managerService.withdrawDocument(
      req.params.id,
      (req.body as { motivo: string }).motivo,
      actor(req),
    );
    res.status(204).end();
  } catch (error) {
    next(error);
  }
};

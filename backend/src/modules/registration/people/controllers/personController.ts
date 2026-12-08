import type { RequestHandler } from 'express';

import { env } from '@shared/config/env';
import { hasCapability } from '@shared/domain/capabilities';
import { formatCnpj } from '@shared/domain/cnpj';
import { formatCpf, maskCpf } from '@shared/domain/cpf';

import type {
  CreatePersonBody,
  DocumentBody,
  EndRoleBody,
  ListPeopleQuery,
  RoleBody,
  UpdatePersonBody,
} from '../schemas/personSchemas';
import { personService } from '../services/personService';
import { INVESTOR_PROFILES, SUITABILITY_LEVELS, type PersonPatch } from '../utils/personRules';

type Req = Parameters<RequestHandler>[0];
const actor = (req: Req) => req.auth?.userId ?? null;
const day = (date: Date | null): string | null => (date ? date.toISOString().slice(0, 10) : null);

/** Quem edita o cadastro vê o CPF inteiro; os demais veem a máscara (dado pessoal). */
const seesFullDocument = (req: Req) =>
  env.authDisabled ||
  hasCapability(req.auth?.permissions ?? [], 'editar_cadastro', req.auth?.userId);

function documentOut(kind: string, document: string | null, full: boolean) {
  if (!document) return { documento: null, documento_mascarado: false };
  if (kind === 'pj') return { documento: formatCnpj(document), documento_mascarado: false };
  return full
    ? { documento: formatCpf(document), documento_mascarado: false }
    : { documento: maskCpf(document), documento_mascarado: true };
}

/** Do contrato para a edição: campo ausente continua ausente (não muda). */
const toPatch = (body: UpdatePersonBody): PersonPatch => {
  const patch: PersonPatch = {
    name: body.nome,
    tradeName: body.nome_fantasia,
    email: body.email,
    phone: body.telefone,
    notes: body.observacoes,
    kycStatus: body.kyc_situacao,
    kycDate: body.kyc_data,
    kycValidUntil: body.kyc_validade,
    riskLevel: body.risco,
    pep: body.pep,
  };
  for (const key of Object.keys(patch) as (keyof PersonPatch)[]) {
    if (patch[key] === undefined) delete patch[key];
  }
  return patch;
};

export const listPeople: RequestHandler = async (req, res, next) => {
  try {
    const q = req.query as unknown as ListPeopleQuery;
    const r = await personService.list({
      search: q.busca,
      role: q.papel,
      kind: q.tipo,
      issue: q.pendencia,
      page: q.pagina,
      pageSize: q.por_pagina,
    });
    const full = seesFullDocument(req);
    res.json({
      pessoas: r.items.map((p) => ({
        id: p.id,
        tipo: p.kind,
        ...documentOut(p.kind, p.document, full),
        nome: p.fields.name,
        nome_fantasia: p.fields.tradeName,
        papeis: [...new Set(p.openRoles)],
        kyc: p.kycState,
        kyc_validade: p.fields.kycValidUntil,
        risco: p.fields.riskLevel,
        pendencias: p.issues,
      })),
      por_papel: r.roleCounts,
      pendencias: r.issueCounts,
      com_pendencia: r.withIssues,
      total_na_busca: r.totalInSearch,
      paginacao: {
        pagina: q.pagina,
        por_pagina: q.por_pagina,
        total: r.total,
        total_paginas: Math.max(1, Math.ceil(r.total / q.por_pagina)),
      },
    });
  } catch (error) {
    next(error);
  }
};

export const getOptions: RequestHandler = async (_req, res, next) => {
  try {
    const o = await personService.options();
    res.json({
      fundos: o.funds.map((f) => ({
        id: f.id,
        nome: f.name,
        classes: o.classes
          .filter((c) => c.fundId === f.id)
          .map((c) => ({ id: c.id, nome: c.name })),
      })),
      perfis_de_investidor: INVESTOR_PROFILES,
      suitability: SUITABILITY_LEVELS,
    });
  } catch (error) {
    next(error);
  }
};

export const getPerson: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const d = await personService.detail(req.params.id);
    const f = d.current.data;
    res.json({
      pessoa: {
        id: d.person.id,
        tipo: d.person.kind,
        ...documentOut(d.person.kind, d.person.document, seesFullDocument(req)),
        nome: f.name,
        nome_fantasia: f.tradeName,
        email: f.email,
        telefone: f.phone,
        observacoes: f.notes,
        encerrada: d.ended,
        kyc: {
          situacao: d.kycState,
          registrada: f.kycStatus,
          data: f.kycDate,
          validade: f.kycValidUntil,
          risco: f.riskLevel,
          pep: f.pep,
        },
        pendencias: d.issues,
        papeis: d.roles.map((r) => ({
          id: r.id,
          papel: r.role,
          detalhe: r.detail,
          fundo: r.fundId ? { id: r.fundId, nome: d.fundNames.get(r.fundId) ?? null } : null,
          de_quem: r.relatedPersonId
            ? { id: r.relatedPersonId, nome: d.personNames.get(r.relatedPersonId) ?? null }
            : null,
          classe: r.classId ? { id: r.classId, nome: d.classNames.get(r.classId) ?? null } : null,
          distribuidor: r.distributorId
            ? { id: r.distributorId, nome: d.personNames.get(r.distributorId) ?? null }
            : null,
          conta: r.accountRef,
          perfil_investidor: r.investorProfile,
          suitability: r.suitability,
          suitability_data: day(r.suitabilityDate),
          desde: day(r.validFrom),
          ate: day(r.validTo),
          origem: r.source,
        })),
        contatos: d.contacts.map((c) => ({
          id: c.personId,
          nome: d.personNames.get(c.personId) ?? null,
          detalhe: c.detail,
          desde: day(c.validFrom),
        })),
        documentos: d.documents.map((doc) => ({
          id: doc.id,
          tipo: doc.type,
          titulo: doc.title,
          data_ref: day(doc.refDate),
          validade: day(doc.validTo),
          arquivo: { nome: doc.fileName, tamanho: doc.fileSize },
          guardado_por: doc.createdBy ? (d.userNames.get(doc.createdBy) ?? null) : null,
          guardado_em: doc.createdAt.toISOString(),
          retirado_em: doc.withdrawnAt?.toISOString() ?? null,
          retirado_por: doc.withdrawnBy ? (d.userNames.get(doc.withdrawnBy) ?? null) : null,
          motivo_da_retirada: doc.withdrawReason,
        })),
        no_cadastro: d.links
          ? {
              emissor: d.links.issuer ? { id: d.links.issuer.id, nome: d.links.issuer.name } : null,
              fundo: d.links.fund ? { id: d.links.fund.id, nome: d.links.fund.name } : null,
              prestador_de: d.links.providerOf.map((p) => ({
                fundo_id: p.fundId,
                fundo: p.fundName,
                servicos: p.services,
              })),
            }
          : null,
        vigente_desde: day(d.current.validFrom),
        conhecido_desde: d.current.knownFrom.toISOString(),
        fontes_dos_campos: f.fieldSources,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const createPerson: RequestHandler = async (req, res, next) => {
  try {
    const b = req.body as CreatePersonBody;
    const id = await personService.create(
      { kind: b.tipo, document: b.documento ?? null },
      toPatch({ ...b, documento: undefined }),
      actor(req),
    );
    res.status(201).json({ id });
  } catch (error) {
    next(error);
  }
};

export const updatePerson: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const b = req.body as UpdatePersonBody;
    const r = await personService.update(req.params.id, toPatch(b), b.documento, actor(req));
    res.json({ campos_alterados: r.changed });
  } catch (error) {
    next(error);
  }
};

export const endPerson: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    await personService.end(req.params.id);
    res.status(204).end();
  } catch (error) {
    next(error);
  }
};

export const getHistory: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const h = await personService.history(req.params.id);
    res.json({
      historico: h.versions.map((v) => ({
        nome: v.name,
        nome_fantasia: v.tradeName,
        kyc_situacao: v.kycStatus,
        kyc_validade: day(v.kycValidUntil),
        risco: v.riskLevel,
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

export const postRole: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const b = req.body as RoleBody;
    const id = await personService.addRole(
      req.params.id,
      {
        role: b.papel,
        detail: b.detalhe,
        fundId: b.fundo_id,
        relatedPersonId: b.de_quem_id,
        validFrom: b.desde,
        classId: b.classe_id,
        distributorId: b.distribuidor_id,
        account: b.conta,
        investorProfile: b.perfil_investidor,
        suitability: b.suitability,
        suitabilityDate: b.suitability_data,
      },
      actor(req),
    );
    res.status(201).json({ id });
  } catch (error) {
    next(error);
  }
};

export const postEndRole: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const b = req.body as EndRoleBody;
    await personService.endRole(req.params.id, b.ate, actor(req));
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
    const id = await personService.addDocument(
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
    const f = await personService.documentFile(req.params.id);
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
    await personService.withdrawDocument(
      req.params.id,
      (req.body as { motivo: string }).motivo,
      actor(req),
    );
    res.status(204).end();
  } catch (error) {
    next(error);
  }
};

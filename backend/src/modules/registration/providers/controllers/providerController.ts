import type { RequestHandler } from 'express';

import type {
  ContactBody,
  ContractBody,
  CreateProviderBody,
  DocumentBody,
  EndContactBody,
  ListProvidersQuery,
  TerminateContractBody,
  UpdateProviderBody,
} from '../schemas/providerSchemas';
import { providerService } from '../services/providerService';
import { CONTRACT_NAME, type ProviderFields, type ProviderPatch } from '../utils/providerRules';

type Req = Parameters<RequestHandler>[0];
const actor = (req: Req) => req.auth?.userId ?? null;
const day = (date: Date | null): string | null => (date ? date.toISOString().slice(0, 10) : null);

/** Do contrato para a edição: campo ausente continua ausente (não muda). */
const toPatch = (body: UpdateProviderBody): ProviderPatch => {
  const patch: ProviderPatch = {
    name: body.nome,
    legalName: body.razao_social,
    cvmCode: body.codigo_cvm,
    anbimaCode: body.codigo_anbima,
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
  for (const key of Object.keys(patch) as (keyof ProviderPatch)[]) {
    if (patch[key] === undefined) delete patch[key];
  }
  return patch;
};

/** Os campos da ficha com o nome do contrato. */
const fieldsOut = (f: ProviderFields) => ({
  nome: f.name,
  razao_social: f.legalName,
  codigo_cvm: f.cvmCode,
  codigo_anbima: f.anbimaCode,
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

/** Cadastro › Prestadores: a lista, com as funções e os fundos de cada um. */
export const listProviders: RequestHandler = async (req, res, next) => {
  try {
    const q = req.query as unknown as ListProvidersQuery;
    const r = await providerService.list({
      search: q.busca,
      role: q.funcao,
      status: q.situacao,
    });
    res.json({
      total: r.total,
      total_na_busca: r.totalInSearch,
      contagem_funcoes: r.roleCounts,
      prestadores: r.items.map((p) => ({
        cnpj: p.cnpj,
        nome: p.name,
        cadastrado: p.registered,
        razao_social: p.fields.legalName,
        situacao: p.fields.status,
        codigo_cvm: p.fields.cvmCode,
        funcoes: p.roles,
        fundos: p.fundCount,
        contratos_vigentes: p.liveContracts,
      })),
    });
  } catch (error) {
    next(error);
  }
};

export const getProvider: RequestHandler<{ cnpj: string }> = async (req, res, next) => {
  try {
    const d = await providerService.detail(req.params.cnpj);
    // A fonte de cada campo, com o nome do contrato (a base guarda o nome interno).
    const contractName: Record<string, string> = CONTRACT_NAME;
    res.json({
      prestador: {
        cnpj: d.cnpj,
        nome: d.name,
        cadastrado: d.registered,
        nomes_nos_fundos: d.namesInFunds,
        funcoes: d.roles,
      },
      tem_ficha: d.hasProfile,
      cadastro: fieldsOut(d.fields),
      fontes: Object.fromEntries(
        Object.entries(d.fieldSources).map(([key, source]) => [contractName[key] ?? key, source]),
      ),
      fundos: d.funds.map((f) => ({ id: f.id, nome: f.name, funcoes: f.roles })),
      contatos: d.contacts.map((c) => ({
        id: c.id,
        nome: c.name,
        cargo: c.role,
        email: c.email,
        telefone: c.phone,
        desde: day(c.validFrom),
        ate: day(c.validTo),
        vigente: c.validTo === null,
      })),
      contratos: d.contracts.map((c) => ({
        id: c.id,
        funcao: c.role,
        fundo_id: c.fundId,
        fundo: c.fundName,
        referencia: c.reference,
        inicio: day(c.validFrom),
        fim: day(c.validTo),
        aviso_previo_dias: c.noticeDays,
        nivel_de_servico: c.serviceLevel,
        observacoes: c.notes,
        situacao: c.state,
        rescindido_em: day(c.terminatedOn),
        motivo_rescisao: c.terminationReason,
        rescindido_por: c.terminatedBy ? (d.people.get(c.terminatedBy) ?? null) : null,
        criado_por: c.createdBy ? (d.people.get(c.createdBy) ?? null) : null,
      })),
      documentos: d.documents.map((doc) => ({
        id: doc.id,
        tipo: doc.type,
        titulo: doc.title,
        data_ref: day(doc.refDate),
        validade: day(doc.validTo),
        validade_situacao: doc.withdrawnAt ? null : d.documentState(doc.validTo),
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

export const postProvider: RequestHandler = async (req, res, next) => {
  try {
    const b = req.body as CreateProviderBody;
    const r = await providerService.create({ cnpj: b.cnpj, name: b.nome }, actor(req));
    res.status(201).json({ cnpj: r.cnpj });
  } catch (error) {
    next(error);
  }
};

export const updateProvider: RequestHandler<{ cnpj: string }> = async (req, res, next) => {
  try {
    const r = await providerService.update(
      req.params.cnpj,
      toPatch(req.body as UpdateProviderBody),
      actor(req),
    );
    res.json({ campos_alterados: r.changed });
  } catch (error) {
    next(error);
  }
};

export const getHistory: RequestHandler<{ cnpj: string }> = async (req, res, next) => {
  try {
    const h = await providerService.history(req.params.cnpj);
    res.json({
      historico: h.versions.map((v) => ({
        nome: v.name,
        razao_social: v.legalName,
        situacao: v.status,
        codigo_cvm: v.cvmCode,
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

export const postContact: RequestHandler<{ cnpj: string }> = async (req, res, next) => {
  try {
    const b = req.body as ContactBody;
    const id = await providerService.addContact(
      req.params.cnpj,
      { name: b.nome, role: b.cargo, email: b.email, phone: b.telefone, validFrom: b.desde },
      actor(req),
    );
    res.status(201).json({ id });
  } catch (error) {
    next(error);
  }
};

export const postEndContact: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    await providerService.endContact(req.params.id, (req.body as EndContactBody).ate, actor(req));
    res.status(204).end();
  } catch (error) {
    next(error);
  }
};

export const postContract: RequestHandler<{ cnpj: string }> = async (req, res, next) => {
  try {
    const b = req.body as ContractBody;
    const id = await providerService.addContract(
      req.params.cnpj,
      {
        role: b.funcao,
        otherRole: b.outra_funcao,
        fundId: b.fundo_id,
        reference: b.referencia,
        validFrom: b.inicio,
        validTo: b.fim,
        noticeDays: b.aviso_previo_dias,
        serviceLevel: b.nivel_de_servico,
        notes: b.observacoes,
      },
      actor(req),
    );
    res.status(201).json({ id });
  } catch (error) {
    next(error);
  }
};

export const postTerminateContract: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const b = req.body as TerminateContractBody;
    await providerService.terminateContract(
      req.params.id,
      { on: b.em, reason: b.motivo },
      actor(req),
    );
    res.status(204).end();
  } catch (error) {
    next(error);
  }
};

export const postDocument: RequestHandler<{ cnpj: string }> = async (req, res, next) => {
  try {
    const b = req.body as DocumentBody;
    const file = req.file
      ? { bytes: req.file.buffer, name: req.file.originalname, type: req.file.mimetype }
      : null;
    const id = await providerService.addDocument(
      req.params.cnpj,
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
    const f = await providerService.documentFile(req.params.id);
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
    await providerService.withdrawDocument(
      req.params.id,
      (req.body as { motivo: string }).motivo,
      actor(req),
    );
    res.status(204).end();
  } catch (error) {
    next(error);
  }
};

import type { RequestHandler } from 'express';

import type {
  CreateFeeBody,
  EndFeeBody,
  ExtraProviderBody,
  FundDocumentBody,
  FundDocumentsQuery,
} from '../schemas/fundExtrasSchemas';
import { fundExtrasService } from '../services/fundExtrasService';
import { describeSchedule } from '../utils/fundFees';

type Req = Parameters<RequestHandler>[0];
const actor = (req: Req) => req.auth?.userId ?? null;
const day = (date: Date | null): string | null => (date ? date.toISOString().slice(0, 10) : null);
const num = (value: { toNumber(): number } | null): number | null =>
  value === null ? null : value.toNumber();

/* ------------------------------------ tipos de taxa ------------------------------------ */

export const listFeeTypes: RequestHandler = async (_req, res, next) => {
  try {
    const types = await fundExtrasService.feeTypes();
    res.json({
      tipos: types.map((t) => ({
        id: t.id,
        codigo: t.code,
        nome: t.name,
        padrao: t.builtIn,
        ativo: t.active,
      })),
    });
  } catch (error) {
    next(error);
  }
};

export const postFeeType: RequestHandler = async (req, res, next) => {
  try {
    const id = await fundExtrasService.addFeeType((req.body as { nome: string }).nome, actor(req));
    res.status(201).json({ id });
  } catch (error) {
    next(error);
  }
};

export const patchFeeType: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const b = req.body as { nome?: string; ativo?: boolean };
    await fundExtrasService.updateFeeType(req.params.id, { name: b.nome, active: b.ativo });
    res.status(204).end();
  } catch (error) {
    next(error);
  }
};

/* ------------------------------------ taxas ------------------------------------ */

export const listFees: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const { fees, classNames } = await fundExtrasService.fees(req.params.id);
    res.json({
      taxas: fees.map((f) => {
        const rate = num(f.rate);
        const minMonthly = num(f.minMonthly);
        const steps = f.steps.map((s) => ({
          upToMonth: s.upToMonth,
          rate: num(s.rate),
          minMonthly: num(s.minMonthly),
        }));
        return {
          id: f.id,
          tipo: { id: f.type.id, codigo: f.type.code, nome: f.type.name },
          classe: f.classId ? { id: f.classId, nome: classNames.get(f.classId) ?? null } : null,
          taxa: rate,
          base: f.base,
          minimo_mensal: minMonthly,
          condicoes_iniciais: steps.map((s) => ({
            ate_mes: s.upToMonth,
            taxa: s.rate,
            minimo_mensal: s.minMonthly,
          })),
          descricao: describeSchedule({ rate, minMonthly, steps }),
          observacoes: f.notes,
          desde: day(f.validFrom),
          ate: day(f.validTo),
          vigente: f.validTo === null,
        };
      }),
    });
  } catch (error) {
    next(error);
  }
};

export const postFee: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const b = req.body as CreateFeeBody;
    const id = await fundExtrasService.addFee(
      req.params.id,
      {
        typeId: b.tipo_id,
        classId: b.classe_id,
        rate: b.taxa,
        base: b.base,
        minMonthly: b.minimo_mensal,
        steps: b.condicoes_iniciais.map((s) => ({
          upToMonth: s.ate_mes,
          rate: s.taxa,
          minMonthly: s.minimo_mensal,
        })),
        notes: b.observacoes,
        validFrom: b.desde,
      },
      actor(req),
    );
    res.status(201).json({ id });
  } catch (error) {
    next(error);
  }
};

export const postEndFee: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    await fundExtrasService.endFee(req.params.id, (req.body as EndFeeBody).ate, actor(req));
    res.status(204).end();
  } catch (error) {
    next(error);
  }
};

/* ------------------------------------ outros prestadores ------------------------------------ */

export const listExtraProviders: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const providers = await fundExtrasService.extraProviders(req.params.id);
    res.json({
      prestadores: providers.map((p) => ({
        id: p.id,
        cargo: p.role,
        cnpj: p.cnpj,
        nome: p.name,
        desde: day(p.validFrom),
        ate: day(p.validTo),
        vigente: p.validTo === null,
      })),
    });
  } catch (error) {
    next(error);
  }
};

export const postExtraProvider: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const b = req.body as ExtraProviderBody;
    const id = await fundExtrasService.addExtraProvider(
      req.params.id,
      { role: b.cargo, cnpj: b.cnpj, name: b.nome, validFrom: b.desde },
      actor(req),
    );
    res.status(201).json({ id });
  } catch (error) {
    next(error);
  }
};

export const postEndExtraProvider: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    await fundExtrasService.endExtraProvider(
      req.params.id,
      (req.body as EndFeeBody).ate,
      actor(req),
    );
    res.status(204).end();
  } catch (error) {
    next(error);
  }
};

/* ------------------------------------ documentos ------------------------------------ */

export const listFundDocuments: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const q = req.query as unknown as FundDocumentsQuery;
    const d = await fundExtrasService.documents(req.params.id, q.exibir);
    res.json({
      fora_de_vigencia: d.outside,
      documentos: d.documents.map((doc) => ({
        id: doc.id,
        tipo: doc.type,
        grupo: doc.group,
        situacao: d.standingOf(doc.id),
        titulo: doc.title,
        data_ref: day(doc.refDate),
        validade: day(doc.validTo),
        validade_situacao: doc.withdrawnAt ? null : d.stateOf(doc.validTo),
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

export const postFundDocument: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const b = req.body as FundDocumentBody;
    const file = req.file
      ? { bytes: req.file.buffer, name: req.file.originalname, type: req.file.mimetype }
      : null;
    const id = await fundExtrasService.addDocument(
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

export const getFundDocumentFile: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const f = await fundExtrasService.documentFile(req.params.id);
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

export const postWithdrawFundDocument: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    await fundExtrasService.withdrawDocument(
      req.params.id,
      (req.body as { motivo: string }).motivo,
      actor(req),
    );
    res.status(204).end();
  } catch (error) {
    next(error);
  }
};

import type { RequestHandler } from 'express';

import type {
  InstrumentDocumentBody,
  InstrumentDocumentsQuery,
  UpdateProfileBody,
} from '../schemas/instrumentSchemas';
import { instrumentProfileService } from '../services/instrumentProfileService';
import { INSTRUMENT_DOCUMENT_TYPE_LABELS } from '../types/instrument.types';
import { rangeOf } from '../utils/profileFields';

const NUMERIC_TYPES = new Set(['integer', 'decimal', 'money', 'percent']);

const actor = (req: Parameters<RequestHandler>[0]) => req.auth?.userId ?? null;
const day = (date: Date | null): string | null => (date ? date.toISOString().slice(0, 10) : null);

/** Cadastro › Instrumentos › ficha por tipo: o catálogo da categoria e os valores que valem. */
export const getProfile: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const p = await instrumentProfileService.profile(req.params.id);
    res.json({
      ficha: {
        categoria: p.category,
        tem_ficha: p.supported,
        vigente_desde: day(p.validFrom),
        grupos: p.groups.map((group) => ({
          id: group.id,
          nome: group.label,
          campos: group.fields.map((field) => ({
            chave: field.key,
            nome: field.label,
            tipo: field.type,
            opcoes: field.options?.map((o) => ({ id: o.id, nome: o.label })) ?? null,
            dica: field.hint ?? null,
            essencial: field.essential ?? false,
            faixa: NUMERIC_TYPES.has(field.type) ? rangeOf(field) : null,
            aplica_quando:
              field.appliesWhen?.map((rule) => ({
                campo: rule.field,
                em: rule.in ?? null,
                fora_de: rule.notIn ?? null,
              })) ?? [],
          })),
        })),
        valores: p.fields,
        fontes: p.fieldSources,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const updateProfile: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const body = req.body as UpdateProfileBody;
    const result = await instrumentProfileService.updateProfile(
      req.params.id,
      body.campos,
      body.vigente_desde ?? null,
      actor(req),
    );
    res.json({ campos_alterados: result.changed });
  } catch (error) {
    next(error);
  }
};

export const listDocuments: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const show = (req.query as unknown as InstrumentDocumentsQuery).exibir;
    const { documents: rows, outside } = await instrumentProfileService.documents(
      req.params.id,
      show,
    );
    res.json({
      fora_de_vigencia: outside,
      documentos: rows.map((d) => ({
        situacao: d.standing,
        id: d.id,
        tipo: d.type,
        tipo_nome:
          INSTRUMENT_DOCUMENT_TYPE_LABELS[d.type as keyof typeof INSTRUMENT_DOCUMENT_TYPE_LABELS] ??
          d.type,
        titulo: d.title,
        data_ref: day(d.refDate),
        validade: day(d.validTo),
        arquivo: d.fileName,
        tamanho: d.fileSize,
        enviado_por: d.createdByName,
        enviado_em: d.createdAt.toISOString(),
        retirado_em: d.withdrawnAt?.toISOString() ?? null,
        retirado_por: d.withdrawnByName,
        motivo_retirada: d.withdrawReason,
      })),
    });
  } catch (error) {
    next(error);
  }
};

export const postDocument: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const b = req.body as InstrumentDocumentBody;
    const file = req.file
      ? { bytes: req.file.buffer, name: req.file.originalname, type: req.file.mimetype }
      : null;
    const id = await instrumentProfileService.addDocument(
      req.params.id,
      { type: b.tipo, title: b.titulo, refDate: b.data_ref, validTo: b.validade ?? null },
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
    const f = await instrumentProfileService.documentFile(req.params.id);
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

export const withdrawDocument: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    await instrumentProfileService.withdrawDocument(
      req.params.id,
      (req.body as { motivo: string }).motivo,
      actor(req),
    );
    res.status(204).end();
  } catch (error) {
    next(error);
  }
};

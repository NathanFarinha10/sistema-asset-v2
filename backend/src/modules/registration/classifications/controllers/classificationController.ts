import type { Request, RequestHandler } from 'express';

import { TAXONOMY_AXES } from '@shared/domain/classification';

import type {
  CategoryDefaultBody,
  CreateNodeBody,
  FundClassificationBody,
  InstrumentClassificationBody,
  UpdateNodeBody,
} from '../schemas/classificationSchemas';
import { classificationService } from '../services/classificationService';

const userOf = (req: Request) => req.auth?.userId ?? null;

/** Responde 204 depois da ação, ou passa o erro adiante. */
const noContent =
  (work: (req: Request) => Promise<unknown>): RequestHandler =>
  async (req, res, next) => {
    try {
      await work(req);
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  };

export const getClassification: RequestHandler = async (_req, res, next) => {
  try {
    const s = await classificationService.snapshot();
    res.json({
      eixos: TAXONOMY_AXES,
      nos: s.live.map((n) => ({
        id: n.id,
        codigo: n.code,
        eixo: n.axis,
        nome: n.version?.name ?? n.code,
        mae_id: n.version?.parentId ?? null,
        descricao: n.version?.description ?? null,
        ordem: n.version?.sortOrder ?? 0,
        ativos: s.counts.get(n.id) ?? 0,
      })),
      padroes: s.defaults.map((d) => ({ categoria: d.category, no_id: d.nodeId })),
      ativos: s.resolved.map((i) => ({
        id: i.instrumentId,
        nome: i.name,
        categoria: i.category,
        classe_de_ativo_id: i.nodeId,
        origem: i.source,
      })),
      excecoes: s.exceptions.map((e) => ({
        id: e.id,
        instrumento_id: e.instrumentId,
        eixo: e.axis,
        no_id: e.nodeId,
        observacao: e.note,
        inicio: e.startedOn.toISOString().slice(0, 10),
      })),
      fundos: s.funds.map((f) => ({
        id: f.id,
        cnpj: f.cnpj,
        nome: f.name,
        tipo_anbima: f.anbimaTypeCode,
        classes: f.classes.map((c) => ({ id: c.id, nome: c.name })),
      })),
      mandatos: s.fundClasses.map((m) => ({
        id: m.id,
        fundo_id: m.fundId,
        classe_id: m.classId,
        eixo: m.axis,
        no_id: m.nodeId,
      })),
    });
  } catch (error) {
    next(error);
  }
};

export const createNode: RequestHandler = async (req, res, next) => {
  try {
    const body = req.body as CreateNodeBody;
    const node = await classificationService.createNode(
      {
        axis: body.eixo,
        name: body.nome,
        parentId: body.mae_id ?? null,
        description: body.descricao ?? null,
      },
      userOf(req),
    );
    res.status(201).json({ no: { id: node.id, codigo: node.code } });
  } catch (error) {
    next(error);
  }
};

export const updateNode = noContent((req) => {
  const body = req.body as UpdateNodeBody;
  return classificationService.updateNode(
    String(req.params.id),
    { name: body.nome, description: body.descricao },
    userOf(req),
  );
});

export const closeNode = noContent((req) =>
  classificationService.closeNode(String(req.params.id), userOf(req)),
);

export const setCategoryDefault = noContent((req) => {
  const body = req.body as CategoryDefaultBody;
  return classificationService.setCategoryDefault(body.categoria, body.no_id, userOf(req));
});

export const setInstrumentClassification = noContent((req) => {
  const body = req.body as InstrumentClassificationBody;
  return classificationService.setInstrumentClassification(
    {
      instrumentId: body.instrumento_id,
      axis: body.eixo,
      nodeId: body.no_id,
      note: body.observacao ?? null,
    },
    userOf(req),
  );
});

export const endInstrumentClassification = noContent((req) =>
  classificationService.endInstrumentClassification(String(req.params.id), userOf(req)),
);

export const setFundClassification = noContent((req) => {
  const body = req.body as FundClassificationBody;
  return classificationService.setFundClassification(
    { fundId: body.fundo_id, classId: body.classe_id ?? null, axis: body.eixo, nodeId: body.no_id },
    userOf(req),
  );
});

export const endFundClassification = noContent((req) =>
  classificationService.endFundClassification(String(req.params.id), userOf(req)),
);

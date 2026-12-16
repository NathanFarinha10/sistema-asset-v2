import type { RequestHandler } from 'express';

import { AppError } from '@shared/errors';

import { getManagerScope } from '../../../../api/middlewares';
import {
  assertClassInScope,
  assertReviewInScope,
  dailyQueue,
  dailyReviewView,
  previewConsolidation,
  publishHistoricalXml,
  publishReview,
  readDailyXml,
  returnToReview,
  stageDailyXml,
  voidReview,
} from '../services/dailyPortfolioService';

/** Só as subclasses dos fundos das gestoras da pessoa (escopo por gestora). */
export const getDailyClasses: RequestHandler = async (req, res) => {
  res.json(await dailyQueue(new Date(), await getManagerScope(req)));
};

export const getDailyReview: RequestHandler = async (req, res) => {
  const { classe, data } = req.query as { classe: string; data: string };
  await assertClassInScope(await getManagerScope(req), classe);
  res.json({ revisao: await dailyReviewView(classe, data) });
};

/** Lê o XML e devolve a(s) data(s) que ele traz, para o analista confirmar; não guarda nada. */
export const postDailyRead: RequestHandler = async (req, res) => {
  const { classe } = req.query as { classe: string };
  await assertClassInScope(await getManagerScope(req), classe);
  res.json(await readDailyXml({ classId: classe, file: req.file! }));
};

export const postDailyXml: RequestHandler = async (req, res) => {
  const userId = req.auth?.userId;
  if (!userId) throw new AppError('Sessão necessária.', 401, { code: 'UNAUTHENTICATED' });
  const { classe, data, modo, data_xml } = req.query as {
    classe: string;
    data: string;
    modo: 'xml' | 'manual';
    data_xml?: string;
  };
  await assertClassInScope(await getManagerScope(req), classe);
  res.status(201).json(
    await stageDailyXml({
      classId: classe,
      date: data,
      file: req.file!,
      userId,
      mode: modo,
      sourceDate: data_xml ?? null,
    }),
  );
};

/** Lote histórico: um arquivo por chamada; a tela envia um a um e mostra o resultado de cada. */
export const postDailyHistorical: RequestHandler = async (req, res) => {
  const userId = req.auth?.userId;
  if (!userId) throw new AppError('Sessão necessária.', 401, { code: 'UNAUTHENTICATED' });
  const { classe } = req.query as { classe: string };
  await assertClassInScope(await getManagerScope(req), classe);
  res.json(await publishHistoricalXml({ classId: classe, file: req.file!, userId }));
};

export const postDailyPreview: RequestHandler<{ id: string }> = async (req, res) => {
  await assertReviewInScope(await getManagerScope(req), req.params.id);
  res.json(await previewConsolidation(req.params.id, req.body));
};

export const postDailyReturn: RequestHandler<{ id: string }> = async (req, res) => {
  const userId = req.auth?.userId;
  if (!userId) throw new AppError('Sessão necessária.', 401, { code: 'UNAUTHENTICATED' });
  await assertReviewInScope(await getManagerScope(req), req.params.id);
  res.json(await returnToReview(req.params.id, req.body.motivo, userId));
};

export const postDailyVoid: RequestHandler<{ id: string }> = async (req, res) => {
  const userId = req.auth?.userId;
  if (!userId) throw new AppError('Sessão necessária.', 401, { code: 'UNAUTHENTICATED' });
  await assertReviewInScope(await getManagerScope(req), req.params.id);
  const result = await voidReview(req.params.id, req.body.motivo, userId);
  res.status(result.anulada ? 200 : 202).json(result);
};

export const postDailyPublish: RequestHandler<{ id: string }> = async (req, res) => {
  const userId = req.auth?.userId;
  if (!userId) throw new AppError('Sessão necessária.', 401, { code: 'UNAUTHENTICATED' });
  await assertReviewInScope(await getManagerScope(req), req.params.id);
  res.json(await publishReview(req.params.id, req.body, userId));
};

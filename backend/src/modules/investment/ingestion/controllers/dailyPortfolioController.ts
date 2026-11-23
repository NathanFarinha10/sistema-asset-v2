import type { RequestHandler } from 'express';

import { AppError } from '@shared/errors';

import {
  dailyQueue,
  dailyReviewView,
  previewConsolidation,
  requestPublication,
  returnToReview,
  stageDailyXml,
  voidReview,
} from '../services/dailyPortfolioService';

export const getDailyClasses: RequestHandler = async (_req, res) => {
  res.json(await dailyQueue());
};

export const getDailyReview: RequestHandler = async (req, res) => {
  const { classe, data } = req.query as { classe: string; data: string };
  res.json({ revisao: await dailyReviewView(classe, data) });
};

export const postDailyXml: RequestHandler = async (req, res) => {
  const userId = req.auth?.userId;
  if (!userId) throw new AppError('Sessão necessária.', 401, { code: 'UNAUTHENTICATED' });
  const { classe, data } = req.query as { classe: string; data: string };
  res
    .status(201)
    .json(await stageDailyXml({ classId: classe, date: data, file: req.file!, userId }));
};

export const postDailyPreview: RequestHandler<{ id: string }> = async (req, res) => {
  res.json({ consolidado: await previewConsolidation(req.params.id, req.body) });
};

export const postDailyReturn: RequestHandler<{ id: string }> = async (req, res) => {
  const userId = req.auth?.userId;
  if (!userId) throw new AppError('Sessão necessária.', 401, { code: 'UNAUTHENTICATED' });
  res.json(await returnToReview(req.params.id, req.body.motivo, userId));
};

export const postDailyVoid: RequestHandler<{ id: string }> = async (req, res) => {
  const userId = req.auth?.userId;
  if (!userId) throw new AppError('Sessão necessária.', 401, { code: 'UNAUTHENTICATED' });
  const result = await voidReview(req.params.id, req.body.motivo, userId);
  res.status(result.anulada ? 200 : 202).json(result);
};

export const postDailyApproval: RequestHandler<{ id: string }> = async (req, res) => {
  const userId = req.auth?.userId;
  if (!userId) throw new AppError('Sessão necessária.', 401, { code: 'UNAUTHENTICATED' });
  res.status(202).json(await requestPublication(req.params.id, req.body, userId));
};

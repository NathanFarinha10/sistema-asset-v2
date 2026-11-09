import type { RequestHandler } from 'express';

import { METRICS } from '@shared/domain/metrics';

import type { PanelRow } from '../repositories/panelRepository';
import type { NewPanelBody, PanelPatchBody } from '../schemas/panelSchemas';
import { panelService } from '../services/panelService';
import { CARD_METRICS } from '../utils/cards';

const summary = (p: PanelRow, userId: string | null) => ({
  id: p.id,
  nome: p.name,
  descricao: p.description,
  dono: { id: p.owner.id, nome: p.owner.name },
  meu: p.ownerId === userId,
  visibilidade: p.visibility,
  cartoes: p.cards.length,
  atualizado_em: p.updatedAt.toISOString(),
  arquivado_em: p.archivedAt?.toISOString() ?? null,
});

export const listPanels: RequestHandler = async (req, res, next) => {
  try {
    const userId = req.auth?.userId ?? null;
    const rows = await panelService.list(userId);
    res.json({ paineis: rows.map((p) => summary(p, userId)) });
  } catch (error) {
    next(error);
  }
};

/** As métricas que podem virar cartão, do catálogo. */
export const listCardTypes: RequestHandler = (_req, res, next) => {
  try {
    res.json({
      tipos: METRICS.filter((m) => (CARD_METRICS as string[]).includes(m.id)).map((m) => ({
        metrica: m.id,
        nome: m.name,
        definicao: m.definition,
        selo: m.seal,
      })),
    });
  } catch (error) {
    next(error);
  }
};

export const getPanel: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const userId = req.auth?.userId ?? null;
    const { panel, editable } = await panelService.detail(req.params.id, userId);
    res.json({
      painel: {
        ...summary(panel, userId),
        editavel: editable,
        copia_de: panel.copiedFromId,
        lista_cartoes: panel.cards.map((c) => ({
          id: c.id,
          metrica: c.metricId,
          parametros: c.params,
        })),
      },
    });
  } catch (error) {
    next(error);
  }
};

export const createPanel: RequestHandler = async (req, res, next) => {
  try {
    const body = req.body as NewPanelBody;
    const p = await panelService.create(
      { name: body.nome, description: body.descricao },
      req.auth?.userId ?? null,
    );
    res.status(201).json({ painel: { id: p.id } });
  } catch (error) {
    next(error);
  }
};

export const patchPanel: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const body = req.body as PanelPatchBody;
    await panelService.update(
      req.params.id,
      {
        name: body.nome,
        description: body.descricao,
        visibility: body.visibilidade,
        cards: body.cartoes?.map((c) => ({ metricId: c.metrica, params: c.parametros })),
      },
      req.auth?.userId ?? null,
    );
    res.json({ painel: { id: req.params.id } });
  } catch (error) {
    next(error);
  }
};

export const archivePanel: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    await panelService.archive(req.params.id, req.auth?.userId ?? null, new Date());
    res.json({ painel: { id: req.params.id, arquivado: true } });
  } catch (error) {
    next(error);
  }
};

export const duplicatePanel: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const p = await panelService.duplicate(req.params.id, req.auth?.userId ?? null);
    res.status(201).json({ painel: { id: p.id } });
  } catch (error) {
    next(error);
  }
};

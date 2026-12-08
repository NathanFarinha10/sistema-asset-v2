import type { RequestHandler } from 'express';

import { metricsCatalogService } from '../services/metricsCatalogService';

const UNIT_LABELS: Record<string, string> = {
  BRL: 'R$',
  pct: '%',
  pct_aa: '% a.a.',
  quantidade: 'quantidade',
  dias: 'dias',
};

/** Catálogo de métricas (só API, sem tela): cada número com nome, fórmula, unidade, fonte e dono. */
export const listMetrics: RequestHandler = (_req, res, next) => {
  try {
    res.json({
      metricas: metricsCatalogService.list().map((m) => ({
        id: m.id,
        nome: m.name,
        definicao: m.definition,
        formula: m.formula,
        unidade: UNIT_LABELS[m.unit] ?? m.unit,
        fonte: m.source,
        dono: m.owner,
        motor: m.engine,
        selo: m.seal,
        telas: m.screens,
        observacoes: m.notes,
      })),
    });
  } catch (error) {
    next(error);
  }
};

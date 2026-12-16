import type { RequestHandler } from 'express';

import type { CreateSimulationBody, RunBody, SaveVersionBody } from '../schemas/productSchemas';
import { productService } from '../services/productService';
import { CURRENT_VIABILITY_METHODOLOGY, VIABILITY_METHODOLOGIES } from '../utils/viabilityEngine';

const actor = (req: Parameters<RequestHandler>[0]) => req.auth?.userId ?? null;

const METHODOLOGY_NOTES: Record<string, string> = {
  '1.0.0': 'Igual ao sistema anterior (gabarito: FIDC High Brave).',
  '1.1.0':
    "Corrige a 1.0.0: perda também no FII, índice do fundo pela subclasse de referência, performance depois das despesas com marca d'água e perda além da subordinada atingindo a mezanino e a sênior.",
};

/** Oportunidades › Novos Produtos: as simulações, com a última versão resumida. */
export const listSimulations: RequestHandler = async (req, res, next) => {
  try {
    const archived = (req.query as unknown as { arquivadas: boolean }).arquivadas;
    const { rows, names } = await productService.list(archived);
    res.json({
      metodologias: VIABILITY_METHODOLOGIES.map((id) => ({
        id,
        atual: id === CURRENT_VIABILITY_METHODOLOGY,
        descricao: METHODOLOGY_NOTES[id],
      })),
      simulacoes: rows.map((r) => {
        const last = r.versions[0];
        return {
          id: r.id,
          nome: r.name,
          tipo: r.fundType,
          criada_em: r.createdAt.toISOString(),
          criada_por: r.createdBy ? (names.get(r.createdBy) ?? null) : r.legacyAuthor,
          arquivada: r.archivedAt !== null,
          origem: r.legacyId ? 'sistema_anterior' : 'plataforma',
          versao: last?.number ?? null,
          alterada_em: last?.recordedAt.toISOString() ?? null,
          resumo: last?.summary ?? null,
        };
      }),
    });
  } catch (error) {
    next(error);
  }
};

export const getDefaults: RequestHandler = (req, res, next) => {
  try {
    const { tipo } = req.query as unknown as { tipo: 'FIDC' | 'FII' };
    res.json({ premissas: productService.defaults(tipo) });
  } catch (error) {
    next(error);
  }
};

/** Roda o motor sem gravar (a prévia da tela). */
export const runSimulation: RequestHandler = (req, res, next) => {
  try {
    const body = req.body as RunBody;
    res.json({ projecao: productService.run(body.premissas, body.metodologia) });
  } catch (error) {
    next(error);
  }
};

export const createSimulation: RequestHandler = async (req, res, next) => {
  try {
    const body = req.body as CreateSimulationBody;
    const id = await productService.create(
      {
        name: body.nome,
        premissas: body.premissas,
        methodology: body.metodologia,
        note: body.nota,
      },
      actor(req),
    );
    res.status(201).json({ id, versao: 1 });
  } catch (error) {
    next(error);
  }
};

export const saveVersion: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const body = req.body as SaveVersionBody;
    const number = await productService.saveVersion(
      req.params.id,
      { premissas: body.premissas, methodology: body.metodologia, note: body.nota },
      actor(req),
    );
    res.status(201).json({ versao: number });
  } catch (error) {
    next(error);
  }
};

export const getSimulation: RequestHandler = async (req, res, next) => {
  try {
    const params = req.params as unknown as { id: string; numero?: number };
    const d = await productService.detail(params.id, params.numero);
    const who = (id: string | null) => (id ? (d.names.get(id) ?? null) : null);
    res.json({
      simulacao: {
        id: d.simulation.id,
        nome: d.simulation.name,
        tipo: d.simulation.fundType,
        criada_em: d.simulation.createdAt.toISOString(),
        criada_por: who(d.simulation.createdBy) ?? d.simulation.legacyAuthor,
        arquivada: d.simulation.archivedAt !== null,
        origem: d.simulation.legacyId ? 'sistema_anterior' : 'plataforma',
        versoes: d.simulation.versions.map((v) => ({
          numero: v.number,
          metodologia: v.methodology,
          nota: v.note,
          gravada_por:
            who(v.recordedBy) ?? (d.simulation.legacyId ? d.simulation.legacyAuthor : null),
          gravada_em: v.recordedAt.toISOString(),
          resumo: v.summary,
        })),
        versao: d.version.number,
        metodologia: d.methodology,
        premissas: d.premissas,
        projecao: d.projection,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const archiveSimulation: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    await productService.setArchived(req.params.id, true, actor(req));
    res.status(204).end();
  } catch (error) {
    next(error);
  }
};

export const unarchiveSimulation: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    await productService.setArchived(req.params.id, false, actor(req));
    res.status(204).end();
  } catch (error) {
    next(error);
  }
};

import type { RequestHandler } from 'express';

import { getManagerScope } from '../../../../api/middlewares';
import type { MovementRow } from '../repositories/movementRepository';
import type {
  CreateBoletaBody,
  EditBoletaBody,
  ListMovementsQuery,
  ReasonBody,
} from '../schemas/movementSchemas';
import { movementService } from '../services/movementService';

const iso = (date: Date): string => date.toISOString().slice(0, 10);
const num = (value: { toString(): string } | null): number | null =>
  value === null ? null : Number(value.toString());

const KIND_LABELS = { compra: 'Compra', venda: 'Venda' } as const;
const ORIGIN_LABELS: Record<string, string> = { leitura_do_xml: 'Leitura do XML' };

const movementOut = (row: MovementRow) => ({
  id: row.id,
  fundo_id: row.fundId,
  fundo_nome: row.fund.versions[0]?.name ?? row.fund.cnpj,
  classe_id: row.classId,
  classe_nome: row.fundClass.versions[0]?.name ?? null,
  instrumento_id: row.instrumentId,
  instrumento_nome: row.instrument?.versions[0]?.name ?? null,
  ativo: row.assetLabel,
  sentido: row.kind,
  sentido_nome: KIND_LABELS[row.kind as keyof typeof KIND_LABELS] ?? row.kind,
  data: iso(row.movementDate),
  quantidade: Number(row.quantity),
  preco: num(row.unitPrice),
  valor: num(row.amount),
  origem: row.origin,
  origem_nome: ORIGIN_LABELS[row.origin] ?? row.origin,
  boleta: row.boleta
    ? {
        id: row.boleta.id,
        descricao: row.boleta.description,
        origem: row.boleta.source,
        situacao: row.boleta.status,
      }
    : null,
  carteira_id: row.evidencePositionId,
  sugestao: row.suggestion,
  nota: row.note,
  registrada_em: row.recordedAt.toISOString(),
  anulada_em: row.annulledAt?.toISOString() ?? null,
  motivo_anulacao: row.annulReason,
});

export const postBoleta: RequestHandler = async (req, res, next) => {
  try {
    const result = await movementService.createBoleta(
      await getManagerScope(req),
      req.body as CreateBoletaBody,
      req.auth?.userId ?? 'sistema',
      new Date(),
    );
    res.status(201).json({ id: result.id });
  } catch (error) {
    next(error);
  }
};

export const patchBoleta: RequestHandler = async (req, res, next) => {
  try {
    res.json(
      await movementService.editBoleta(
        await getManagerScope(req),
        String(req.params.id),
        req.body as EditBoletaBody,
        req.auth?.userId ?? 'sistema',
        new Date(),
      ),
    );
  } catch (error) {
    next(error);
  }
};

export const getBoletaRevisions: RequestHandler = async (req, res, next) => {
  try {
    const rows = await movementService.revisions(await getManagerScope(req), String(req.params.id));
    res.json({
      revisoes: rows.map(({ row, by }) => ({
        id: row.id,
        motivo: row.reason,
        corrigida_por: by,
        corrigida_em: row.revisedAt.toISOString(),
        antes: row.before,
        depois: row.after,
      })),
    });
  } catch (error) {
    next(error);
  }
};

export const postCancelBoleta: RequestHandler = async (req, res, next) => {
  try {
    res.json(
      await movementService.cancelBoleta(
        await getManagerScope(req),
        String(req.params.id),
        (req.body as ReasonBody).motivo,
        req.auth?.userId ?? 'sistema',
        new Date(),
      ),
    );
  } catch (error) {
    next(error);
  }
};

export const getMovements: RequestHandler = async (req, res, next) => {
  try {
    const { rows, truncated } = await movementService.list(
      await getManagerScope(req),
      req.query as unknown as ListMovementsQuery,
    );
    res.json({ limitado: truncated, movimentacoes: rows.map(movementOut) });
  } catch (error) {
    next(error);
  }
};

export const postAnnulMovement: RequestHandler = async (req, res, next) => {
  try {
    res.json(
      await movementService.annul(
        await getManagerScope(req),
        String(req.params.id),
        (req.body as ReasonBody).motivo,
        req.auth?.userId ?? 'sistema',
        new Date(),
      ),
    );
  } catch (error) {
    next(error);
  }
};

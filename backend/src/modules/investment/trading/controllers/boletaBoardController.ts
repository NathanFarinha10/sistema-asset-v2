import type { RequestHandler } from 'express';

import { getManagerScope } from '../../../../api/middlewares';
import type { BoardQuery } from '../schemas/boletaBoardSchemas';
import { boletaBoardService } from '../services/boletaBoardService';
import { BOARD_KIND_LABELS, LINK_LABELS, SETTLEMENT_LABELS } from '../utils/boletaBoard';
import {
  SIDE_LABELS,
  OPERATION_STATUS_LABELS,
  type OperationStatus,
  type Side,
} from '../types/trading.types';

const iso = (date: Date): string => date.toISOString().slice(0, 10);

const SOURCE_LABELS: Record<string, string> = {
  manual: 'Lançada à mão',
  leitura_do_xml: 'Leitura do XML',
};

const DOCUMENT_LABELS: Record<string, string> = {
  nota_de_corretagem: 'Nota de corretagem',
  boletim_de_subscricao: 'Boletim de subscrição',
  extrato: 'Extrato',
  ordem: 'Ordem',
  outro: 'Outro',
};

export const getBoletaBoard: RequestHandler = async (req, res, next) => {
  try {
    const query = req.query as unknown as BoardQuery;
    const board = await boletaBoardService.board(
      { from: query.de, to: query.ate, fundId: query.fundo_id, link: query.vinculo },
      new Date(),
      await getManagerScope(req),
    );
    res.json({
      periodo: { de: board.from, ate: board.to },
      hoje: board.today,
      limitado: board.truncated,
      resumo: {
        boletas: board.summary.total,
        sem_operacao: board.summary.withoutOperation,
        a_liquidar: board.summary.toSettle,
        canceladas: board.summary.cancelled,
      },
      boletas: board.items.map((item) => {
        const ref = (item.row.sourceRef ?? {}) as {
          boleta?: string;
          documento?: { tipo?: string; numero?: string | null };
        };
        return {
          id: item.row.id,
          boleta: ref.boleta ?? null,
          tipo: item.kind,
          tipo_nome: BOARD_KIND_LABELS[item.kind],
          data_operacao: iso(item.row.tradeDate),
          data_liquidacao: item.settlementDate,
          liquidacao: item.settlement,
          liquidacao_nome: SETTLEMENT_LABELS[item.settlement],
          fundo_id: item.row.fundId,
          fundo_nome: item.row.fund.versions[0]?.name ?? item.row.fund.cnpj,
          classe_id: item.row.classId,
          classe_nome: item.row.fundClass.versions[0]?.name ?? null,
          instrumento_id: item.instrument?.id ?? null,
          instrumento_nome: item.instrument?.versions[0]?.name ?? null,
          descricao: item.row.description,
          quantidade: item.quantity,
          preco_unitario: Number(item.row.unitPrice),
          custos: Number(item.row.costs),
          valor_bruto: item.grossAmount,
          valor: item.netAmount,
          contraparte: item.row.counterparty,
          origem: item.row.source,
          origem_nome: SOURCE_LABELS[item.row.source] ?? item.row.source,
          documento: ref.documento?.tipo
            ? {
                tipo_nome: DOCUMENT_LABELS[ref.documento.tipo] ?? ref.documento.tipo,
                numero: ref.documento.numero ?? null,
              }
            : null,
          vinculo: item.link,
          vinculo_nome: LINK_LABELS[item.link],
          operacao: item.operation
            ? {
                id: item.operation.id,
                lado_nome: SIDE_LABELS[item.operation.side as Side],
                ativo: item.operation.assetLabel,
                situacao_nome: OPERATION_STATUS_LABELS[item.operation.status as OperationStatus],
              }
            : null,
          situacao: item.row.status,
          editavel: item.row.status === 'registrada',
          revisoes: item.row._count.revisions,
          registrada_em: item.row.recordedAt.toISOString(),
        };
      }),
    });
  } catch (error) {
    next(error);
  }
};

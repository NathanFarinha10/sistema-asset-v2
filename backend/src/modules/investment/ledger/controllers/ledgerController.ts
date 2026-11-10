import type { RequestHandler } from 'express';

import { asOfFromDates } from '@shared/database/bitemporal';
import { dayInSaoPaulo } from '@shared/domain/calendar';

import type { BoletaBody, BookQuery, ReverseBody } from '../schemas/ledgerSchemas';
import { ledgerService } from '../services/ledgerService';

const day = (date: Date | null): string | null => (date ? date.toISOString().slice(0, 10) : null);

const DOCUMENT_LABELS: Record<string, string> = {
  nota_de_corretagem: 'Nota de corretagem',
  boletim_de_subscricao: 'Boletim de subscrição',
  extrato: 'Extrato',
  ordem: 'Ordem',
  outro: 'Outro',
};

export const listBooks: RequestHandler = async (_req, res, next) => {
  try {
    const books = await ledgerService.books();
    res.json({
      livros: books.map((b) => ({
        classe_id: b.classId,
        fundo_id: b.fundId,
        fundo_cnpj: b.fundCnpj,
        fundo_nome: b.fundName,
        classe_nome: b.className,
        corte: b.cutoffDate,
        lancamentos: b.entries,
      })),
    });
  } catch (error) {
    next(error);
  }
};

export const getStatement: RequestHandler<{ classId: string }> = async (req, res, next) => {
  try {
    const rows = await ledgerService.statement(req.params.classId);
    res.json({
      lancamentos: rows.map((row) => {
        const ref = (row.sourceRef ?? {}) as {
          boleta?: string;
          documento?: Record<string, unknown>;
        };
        return {
          id: row.id,
          tipo: row.kind,
          data_operacao: day(row.tradeDate),
          data_liquidacao: day(row.settlementDate),
          descricao: row.description,
          origem: row.source,
          reconstrucao: row.reconstruction,
          boleta: ref.boleta ?? null,
          documento: ref.documento
            ? {
                ...ref.documento,
                tipo_nome: DOCUMENT_LABELS[String(ref.documento.tipo)] ?? ref.documento.tipo,
              }
            : null,
          estorna: row.reversesId,
          estornado_por: row.reversedBy
            ? { id: row.reversedBy.id, em: row.reversedBy.recordedAt.toISOString() }
            : null,
          estorno_pendente: row.pendingReversalId,
          registrado_em: row.recordedAt.toISOString(),
          pernas: row.legs.map((leg) => ({
            conta: leg.account,
            instrumento_id: leg.instrumentId,
            instrumento_nome: leg.instrument?.versions[0]?.name ?? null,
            quantidade: leg.quantity === null ? null : Number(leg.quantity),
            valor: Number(leg.amount),
            nota: leg.note,
          })),
        };
      }),
    });
  } catch (error) {
    next(error);
  }
};

export const getBook: RequestHandler<{ classId: string }> = async (req, res, next) => {
  try {
    const query = req.query as unknown as BookQuery;
    const now = new Date();
    const date = query.data ?? dayInSaoPaulo(now);
    const asOf = asOfFromDates(date, query.conhecido, now);
    const { cutoffDate, book, names } = await ledgerService.book(
      req.params.classId,
      date,
      asOf.knownAt,
    );
    res.json({
      livro: {
        data: date,
        conhecido_em: asOf.knownAt.toISOString(),
        corte: cutoffDate,
        antes_do_corte: date < cutoffDate,
        caixa: book.cash,
        a_receber: book.receivables,
        a_pagar: book.payables,
        cotas: book.quotas,
        lancamentos: book.entryCount,
        ativos: [...book.holdings]
          .map(([id, h]) => ({
            instrumento_id: id,
            instrumento_nome: names.get(id) ?? id,
            quantidade: h.quantity,
            custo: h.cost,
          }))
          .sort((a, b) => a.instrumento_nome.localeCompare(b.instrumento_nome, 'pt-BR')),
      },
    });
  } catch (error) {
    next(error);
  }
};

export const postBoleta: RequestHandler<{ classId: string }> = async (req, res, next) => {
  try {
    const body = req.body as BoletaBody;
    const description = [
      DOCUMENT_LABELS[body.documento.tipo],
      body.documento.numero ? `nº ${body.documento.numero}` : null,
      body.documento.observacao,
    ]
      .filter(Boolean)
      .join(' · ');
    const result = await ledgerService.postBoleta(
      req.params.classId,
      {
        kind: body.tipo,
        tradeDate: body.data_operacao,
        settlementDate: body.data_liquidacao,
        instrumentId: body.instrumento_id ?? null,
        quantity: body.quantidade,
        unitPrice: body.preco,
        costs: body.custos,
        description: `${body.tipo[0].toUpperCase()}${body.tipo.slice(1)} · ${description}`,
      },
      {
        tipo: body.documento.tipo,
        numero: body.documento.numero ?? null,
        observacao: body.documento.observacao ?? null,
      },
      req.auth?.userId ?? null,
    );
    res.status(201).json({
      boleta: {
        id: result.groupId,
        lancamentos: result.entryIds,
        valor_bruto: result.gross,
        valor_liquido: result.net,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const reverseEntry: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const body = req.body as ReverseBody;
    const result = await ledgerService.requestReversal(
      req.params.id,
      body.motivo,
      req.auth?.userId ?? null,
    );
    res.status(202).json({ pedido: { id: result.requestId, lancamentos: result.entries } });
  } catch (error) {
    next(error);
  }
};

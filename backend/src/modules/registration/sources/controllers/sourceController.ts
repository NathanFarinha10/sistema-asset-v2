import type { RequestHandler } from 'express';

import { areaLabel } from '@shared/domain/areas';
import { sourceName } from '@shared/domain/sources';

import type { CorrespondenceQuery } from '../schemas/sourceSchemas';
import { sourceService } from '../services/sourceService';

const day = (date: Date | null): string | null => (date ? date.toISOString().slice(0, 10) : null);

/** O contrato de cada fonte, com a saúde ao vivo. */
export const listSources: RequestHandler = async (_req, res, next) => {
  try {
    const sources = await sourceService.contracts();
    res.json({
      fontes: sources.map(({ contract, health }) => ({
        id: contract.id,
        nome: contract.name,
        situacao: contract.status,
        traz: contract.brings,
        quando: contract.cadence,
        papel: contract.role,
        dono: areaLabel(contract.ownerArea),
        entrada: contract.entry,
        leiaute: contract.layout,
        identificadores: contract.identifierKinds,
        precedencia: contract.precedence,
        saude: {
          tipo: contract.health,
          arquivos: health.files,
          carteiras: health.positions,
          ultima_carteira: day(health.lastPositionDate),
          ultima_chegada: health.lastArrival?.toISOString() ?? null,
          pendencias_abertas: health.openPendencies,
          correspondencias: health.correspondences,
        },
      })),
    });
  } catch (error) {
    next(error);
  }
};

/** A tabela de correspondência: como cada fonte chama cada instrumento, fundo e subclasse. */
export const listCorrespondences: RequestHandler = async (req, res, next) => {
  try {
    const query = req.query as unknown as CorrespondenceQuery;
    const page = await sourceService.correspondences({
      search: query.busca,
      source: query.fonte,
      kind: query.tipo,
      entityType: query.entidade,
      page: query.pagina,
      perPage: query.por_pagina,
    });
    res.json({
      correspondencias: page.items.map((row) => ({
        id: row.id,
        entidade_tipo: row.entityType,
        entidade_id: row.entityId,
        entidade_nome: row.entityName,
        tipo: row.kind,
        valor: row.value,
        fonte: row.source,
        fonte_nome: sourceName(row.source),
        visto_desde: day(row.firstSeenOn),
        visto_ate: day(row.lastSeenOn),
        vigente_desde: day(row.validFrom),
      })),
      por_fonte: Object.entries(page.bySource).map(([id, count]) => ({
        fonte: id,
        nome: sourceName(id),
        correspondencias: count,
      })),
      paginacao: {
        pagina: page.page,
        por_pagina: page.perPage,
        total: page.total,
        total_paginas: page.totalPages,
      },
    });
  } catch (error) {
    next(error);
  }
};

/** As linhas de carteira que não casaram com o cadastro e estão abertas na fila. */
export const listUnmatched: RequestHandler = async (_req, res, next) => {
  try {
    const lines = await sourceService.unmatched();
    res.json({
      linhas: lines.map((l) => ({
        item_fila_id: l.itemId,
        situacao: l.kind,
        fundo: l.fundLabel,
        mensagem: l.message,
        carteira_id: l.positionId,
        data_posicao: day(l.positionDate),
        fonte_da_carteira: l.positionSource,
        fonte_da_carteira_nome: l.positionSource ? sourceName(l.positionSource) : null,
        arquivo: l.file
          ? {
              id: l.file.id,
              nome: l.file.originalName,
              fonte: l.file.source,
              fonte_nome: sourceName(l.file.source),
            }
          : null,
        linha: l.line
          ? {
              ordem: l.line.lineOrder,
              bloco: l.line.block,
              codigo: l.line.code,
              isin: l.line.isin,
              descricao: l.line.description,
              emissor_cnpj: l.line.issuerCnpj,
              valor: l.line.marketValue.toNumber(),
            }
          : null,
        identificadores: l.identifiers.map((i) => ({ tipo: i.kind, valor: i.value })),
        em_disputa: l.disputed.map((d) => ({ id: d.id, nome: d.name })),
        ja_casou_com: l.matchedSince,
      })),
    });
  } catch (error) {
    next(error);
  }
};

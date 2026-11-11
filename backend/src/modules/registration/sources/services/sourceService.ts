import { SOURCES } from '@shared/domain/sources';

import * as repository from '../repositories/sourceRepository';
import {
  correspondencePage,
  lineOrderOf,
  parseLineIdentifier,
  type CorrespondenceFilter,
} from '../utils/correspondences';

/**
 * Cadastro › Fontes e correspondências: o contrato de cada fonte com a saúde ao vivo, a tabela
 * de correspondência de códigos e a bancada das linhas de carteira que não casaram.
 */

type Details = {
  caminho?: unknown;
  identificadores?: unknown;
  instrumentos?: unknown;
  mensagem?: unknown;
};

export const sourceService = {
  /** O catálogo de fontes com o que o banco sabe de cada uma agora. */
  async contracts() {
    const [arrivals, positions, collection, pendencies, rows] = await Promise.all([
      repository.fileArrivals(),
      repository.positionsBySource(),
      repository.lastMarketCollection(),
      repository.openPendenciesBySource(),
      repository.correspondences(),
    ]);
    const identifiers = new Map<string, number>();
    for (const row of rows) identifiers.set(row.source, (identifiers.get(row.source) ?? 0) + 1);
    return SOURCES.map((contract) => {
      const arrival = contract.health === 'arquivos' ? arrivals.get(contract.id) : undefined;
      return {
        contract,
        health: {
          files: arrival?.files ?? null,
          positions: positions.get(contract.id)?.positions ?? null,
          lastPositionDate: positions.get(contract.id)?.lastDate ?? null,
          lastArrival:
            contract.health === 'arquivos'
              ? (arrival?.last ?? null)
              : contract.health === 'coleta_de_mercado'
                ? (collection?.at ?? null)
                : null,
          openPendencies: pendencies.get(contract.id) ?? 0,
          correspondences: identifiers.get(contract.id) ?? 0,
        },
      };
    });
  },

  async correspondences(filter: CorrespondenceFilter) {
    return correspondencePage(await repository.correspondences(), filter);
  },

  /**
   * As linhas sem par e em conflito da fila, com a linha do arquivo e os identificadores que
   * ela carrega. Linha sem identificador não se liga por correspondência: precisa de decisão.
   */
  async unmatched() {
    const { items, positions } = await repository.unmatchedItems();
    const result = [];
    for (const item of items) {
      const details = (item.details ?? {}) as Details;
      const position = item.subjectId ? positions.get(item.subjectId) : undefined;
      const order = lineOrderOf(details.caminho);
      const line =
        position && order !== null ? await repository.positionLine(position.id, order) : null;
      const identifiers = (Array.isArray(details.identificadores) ? details.identificadores : [])
        .map(parseLineIdentifier)
        .filter((v): v is { kind: string; value: string } => v !== null);
      const disputed = Array.isArray(details.instrumentos)
        ? details.instrumentos.filter((v): v is string => typeof v === 'string')
        : [];
      const names = await repository.instrumentNames(disputed);
      result.push({
        itemId: item.id,
        kind: item.kind,
        fundLabel: item.subjectLabel,
        message: typeof details.mensagem === 'string' ? details.mensagem : null,
        positionId: position?.id ?? null,
        positionDate: position?.positionDate ?? null,
        positionSource: position?.source ?? null,
        file: position?.run.file ?? null,
        line,
        identifiers,
        disputed: disputed.map((id) => ({ id, name: names.get(id) ?? '—' })),
        // A linha já casou num reprocessamento, mas a fila ainda não sincronizou.
        matchedSince: line?.instrumentId ?? null,
      });
    }
    return result;
  },
};

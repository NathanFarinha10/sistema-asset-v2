import { AppError } from '@shared/errors';

import * as repository from '../repositories/ingestionReadRepository';
import type { ListFilesQuery } from '../schemas/ingestionSchemas';
import { FILE_FILTERS, matchesSearch, summarizeFile, type FileFilter } from '../utils/fileSummary';

/** Leitura da Ingestão: arquivos recebidos, execuções e carteiras. A tela só lê. */
export const ingestionReadService = {
  async list(query: ListFilesQuery) {
    const rows = await repository.listFiles();
    const summarized = rows
      .filter((row) => matchesSearch(row, query.busca))
      .map((row) => ({ row, summary: summarizeFile(row) }));

    const counts = Object.fromEntries(FILE_FILTERS.map((filter) => [filter, 0])) as Record<
      FileFilter,
      number
    >;
    for (const { summary } of summarized) {
      for (const filter of summary.filters) counts[filter] += 1;
    }

    const items = query.filtro
      ? summarized.filter(({ summary }) => summary.filters.includes(query.filtro as FileFilter))
      : summarized;
    return { items, counts, limit: repository.FILE_LIST_LIMIT, total: rows.length };
  },

  async fileDetail(id: string) {
    const [file, forSummary] = await Promise.all([
      repository.findFileDetail(id),
      repository.findFileForSummary(id),
    ]);
    if (!file || !forSummary)
      throw new AppError('Arquivo não encontrado.', 404, { code: 'ARQUIVO_NAO_ENCONTRADO' });
    return {
      file,
      summary: summarizeFile(forSummary),
      positionsShown: repository.FILE_POSITIONS_LIMIT,
    };
  },

  async positionDetail(id: string) {
    const position = await repository.findPositionDetail(id);
    if (!position) {
      throw new AppError('Carteira não encontrada.', 404, { code: 'CARTEIRA_NAO_ENCONTRADA' });
    }
    return position;
  },
};

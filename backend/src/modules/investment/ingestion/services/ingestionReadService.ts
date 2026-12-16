import { assertFundsInScope, fundIdsInScope } from '@shared/database/managerScope';
import { FUND_OUT_OF_SCOPE_MESSAGE, type ManagerScope } from '@shared/domain/managerScope';
import { AppError } from '@shared/errors';

import * as repository from '../repositories/ingestionReadRepository';
import type { ListFilesQuery } from '../schemas/ingestionSchemas';
import { FILE_FILTERS, matchesSearch, summarizeFile, type FileFilter } from '../utils/fileSummary';

const outOfScope = () => new AppError(FUND_OUT_OF_SCOPE_MESSAGE, 403, { code: 'FORA_DA_GESTORA' });

/**
 * Leitura da Ingestão: arquivos recebidos, execuções e carteiras. A tela só lê. Com escopo por
 * gestora, o arquivo do administrador (que pode trazer vários fundos) só aparece para quem alcança
 * ao menos um dos fundos dele, e só com as carteiras desses fundos; a carteira de um fundo fora do
 * escopo (ou sem fundo casado) é recusada com 403.
 */
export const ingestionReadService = {
  async list(query: ListFilesQuery, scope: ManagerScope) {
    const allowed = await fundIdsInScope(scope);
    const rows = await repository.listFiles(allowed);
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

  async fileDetail(id: string, scope: ManagerScope) {
    const allowed = await fundIdsInScope(scope);
    const [file, forSummary] = await Promise.all([
      repository.findFileDetail(id, allowed),
      repository.findFileForSummary(id, allowed),
    ]);
    if (!file || !forSummary)
      throw new AppError('Arquivo não encontrado.', 404, { code: 'ARQUIVO_NAO_ENCONTRADO' });
    if (allowed !== null && !file.runs.some((run) => run._count.positions > 0)) throw outOfScope();
    return {
      file,
      summary: summarizeFile(forSummary),
      positionsShown: repository.FILE_POSITIONS_LIMIT,
    };
  },

  async positionDetail(id: string, scope: ManagerScope) {
    const position = await repository.findPositionDetail(id);
    if (!position) {
      throw new AppError('Carteira não encontrada.', 404, { code: 'CARTEIRA_NAO_ENCONTRADA' });
    }
    if (!scope.all) {
      if (position.fundId === null) throw outOfScope();
      await assertFundsInScope(scope, [position.fundId]);
    }
    return position;
  },

  /**
   * O arquivo já recebido pode aparecer para quem o reenvia? Só se ele alcança ao menos um dos fundos
   * dele (a mesma regra da lista). Arquivo sem carteira casada é só de quem vê todas.
   */
  async fileVisible(id: string, scope: ManagerScope): Promise<boolean> {
    if (scope.all) return true;
    const [allowed, funds] = await Promise.all([fundIdsInScope(scope), repository.fundsOfFile(id)]);
    if (allowed === null) return true;
    return (funds ?? []).some((fundId) => fundId !== null && allowed.has(fundId));
  },

  /**
   * Reprocessar refaz as carteiras de todos os fundos do arquivo: só passa quem alcança todos eles
   * (e quando há ao menos um, já casado). Arquivo inexistente passa: o 404 é da rota.
   */
  async assertFileInScope(id: string, scope: ManagerScope) {
    if (scope.all) return;
    const funds = await repository.fundsOfFile(id);
    if (funds === null) return;
    const known = funds.filter((fundId): fundId is string => fundId !== null);
    if (known.length === 0 || known.length !== funds.length) throw outOfScope();
    await assertFundsInScope(scope, known);
  },
};

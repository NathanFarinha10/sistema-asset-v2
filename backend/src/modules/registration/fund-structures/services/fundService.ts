import { asOfFromDates } from '@shared/database/bitemporal';
import { fundIdsInScope } from '@shared/database/managerScope';
import { filterByFund, type ManagerScope } from '@shared/domain/managerScope';
import { AppError } from '@shared/errors';

import { fundReadRepository, type AccountSnapshot } from '../repositories/fundReadRepository';
import type { FundDetailQuery, ListFundsQuery } from '../schemas/fundSchemas';
import { fundCatalog, fundIssues, type FundCatalogItem } from '../utils/fundCatalog';

export const fundService = {
  /**
   * A lista de fundos vigentes na data, como sabíamos na data de conhecimento. Só os fundos das
   * gestoras da pessoa (escopo por gestora, pela gestora vigente do fundo); as contagens de
   * pendência valem no recorte do escopo.
   */
  list: async (query: ListFundsQuery, now: Date, scope: ManagerScope) => {
    const asOf = asOfFromDates(query.data, query.conhecido, now);
    const [all, allowed] = await Promise.all([
      fundReadRepository.listAsOf(asOf),
      fundIdsInScope(scope),
    ]);
    const funds = filterByFund(all, allowed, (fund) => fund.id);
    return {
      ...fundCatalog(funds, {
        search: query.busca,
        managerCnpj: query.gestora,
        issue: query.pendencia,
      }),
      validAt: asOf.validAt,
    };
  },

  detail: async (
    id: string,
    query: FundDetailQuery,
    now: Date,
  ): Promise<
    FundCatalogItem & {
      validAt: Date;
      accounts: AccountSnapshot[];
      portfolioManager: { id: string; name: string } | null;
    }
  > => {
    const asOf = asOfFromDates(query.data, query.conhecido, now);
    const fund = await fundReadRepository.findAsOf(id, asOf);
    if (!fund) {
      throw new AppError('Fundo não encontrado nesta data', 404, { code: 'FUND_NOT_FOUND' });
    }
    const [accounts, portfolioManager] = await Promise.all([
      fundReadRepository.accounts(id, asOf),
      fund.portfolioManagerUserId
        ? fundReadRepository.userById(fund.portfolioManagerUserId)
        : Promise.resolve(null),
    ]);
    return {
      ...fund,
      issues: fundIssues(fund),
      validAt: asOf.validAt,
      accounts,
      portfolioManager,
    };
  },

  /** Os usuários que se pode escolher como gestor do fundo. */
  users: () => fundReadRepository.selectableUsers(),
};

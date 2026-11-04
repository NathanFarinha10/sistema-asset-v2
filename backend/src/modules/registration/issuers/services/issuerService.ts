import { asOfFromDates } from '@shared/database/bitemporal';
import { AppError } from '@shared/errors';

import { issuerReadRepository } from '../repositories/issuerReadRepository';
import type { IssuerDetailQuery, ListIssuersQuery } from '../schemas/issuerSchemas';
import { issuerCatalog, issuerIssues, type IssuerCatalogItem } from '../utils/issuerCatalog';

export const issuerService = {
  list: async (query: ListIssuersQuery, now: Date) => {
    const asOf = asOfFromDates(query.data, query.conhecido, now);
    return issuerCatalog(await issuerReadRepository.listAsOf(asOf), {
      search: query.busca,
      issue: query.pendencia,
    });
  },

  detail: async (id: string, query: IssuerDetailQuery, now: Date): Promise<IssuerCatalogItem> => {
    const asOf = asOfFromDates(query.data, query.conhecido, now);
    const issuer = await issuerReadRepository.findAsOf(id, asOf);
    if (!issuer) {
      throw new AppError('Emissor não encontrado nesta data', 404, { code: 'ISSUER_NOT_FOUND' });
    }
    return { ...issuer, issues: issuerIssues(issuer) };
  },
};

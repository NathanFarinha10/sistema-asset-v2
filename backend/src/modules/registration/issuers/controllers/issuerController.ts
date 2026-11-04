import type { RequestHandler } from 'express';

import type { IssuerDetailQuery, ListIssuersQuery } from '../schemas/issuerSchemas';
import { issuerService } from '../services/issuerService';
import type { IssuerCatalogItem } from '../utils/issuerCatalog';

const toListItem = (issuer: IssuerCatalogItem) => ({
  id: issuer.id,
  cnpj: issuer.cnpj,
  nome: issuer.name,
  fundo_da_casa_id: issuer.houseFundId,
  instrumentos: issuer.instrumentCount,
  pendencias: issuer.issues,
});

export const listIssuers: RequestHandler = async (req, res, next) => {
  try {
    const query = req.query as unknown as ListIssuersQuery;
    const result = await issuerService.list(query, new Date());
    res.json({ emissores: result.items.map(toListItem), pendencias: result.issueCounts });
  } catch (error) {
    next(error);
  }
};

export const getIssuer: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const query = req.query as unknown as IssuerDetailQuery;
    const issuer = await issuerService.detail(req.params.id, query, new Date());
    res.json({
      emissor: {
        ...toListItem(issuer),
        origem_do_nome: issuer.nameSource,
        vigente_desde: issuer.validFrom.toISOString().slice(0, 10),
        conhecido_desde: issuer.knownFrom.toISOString(),
        fontes_dos_campos: issuer.fieldSources,
      },
    });
  } catch (error) {
    next(error);
  }
};

import { METRICS } from '@shared/domain/metrics';

/** O catálogo de métricas (ADR 0008). Hoje é código versionado; a edição com aprovação vem com Gestão › Metodologias. */
export const metricsCatalogService = {
  list: () => METRICS,
};

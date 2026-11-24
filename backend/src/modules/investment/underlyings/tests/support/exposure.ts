import { DEFAULT_CONFIGURATION, type CreditConfiguration } from '../../utils/creditMethodology';
import type { CreditExposure } from '../../utils/creditTypes';

/** Uma exposição vazia; cada teste preenche só o que a regra lê. */
export const exposure = (over: Partial<CreditExposure> & { id: string }): CreditExposure => ({
  code: over.id,
  debtor: null,
  vehicle: null,
  balance: null,
  collateralValue: null,
  retainedCollateral: null,
  overdueAmount: null,
  daysPastDue: null,
  rate: null,
  duration: null,
  indexer: null,
  dataBase: null,
  dscr: null,
  qualitative: {},
  declaredDefault: false,
  inRecovery: false,
  manualRating: null,
  manualEligible: null,
  ...over,
});

/** A configuração de fábrica (arrasto por veículo, sem régua de veículo). */
export const config: CreditConfiguration = DEFAULT_CONFIGURATION;

export const near = (a: number | null, b: number, tolerance = 1e-6): boolean =>
  a !== null && Math.abs(a - b) <= tolerance;

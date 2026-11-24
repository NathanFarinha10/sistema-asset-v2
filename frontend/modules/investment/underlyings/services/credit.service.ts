import { apiFetch } from '@/shared/lib/api';

import {
  creditDetailSchema,
  creditListSchema,
  decisionResultSchema,
  latestAssessmentSchema,
  methodologySchema,
  methodologyVersionsSchema,
  proposalResultSchema,
  seriesSchema,
  simulationSchema,
  type CreditDetail,
  type CreditList,
  type CreditSeries,
  type DecisionResult,
  type LatestAssessment,
  type Methodology,
  type MethodologyVersions,
  type ProposalResult,
  type Simulation,
} from '../schemas/credit.schemas';

const BASE = '/investment/underlyings';

const withQuery = (path: string, query?: URLSearchParams) => {
  const text = query?.toString();
  return `${BASE}${path}${text ? `?${text}` : ''}`;
};

/** As CCIs com o que a servicer diz delas e o rating e a provisão da última execução. */
export async function listCredits(query: URLSearchParams): Promise<CreditList> {
  const body = await apiFetch<unknown>(withQuery('', query), {
    fallbackError: 'Não foi possível carregar os lastros de crédito.',
  });
  return creditListSchema.parse(body);
}

export async function getCredit(id: string, query: URLSearchParams): Promise<CreditDetail> {
  const body = await apiFetch<unknown>(withQuery(`/${id}`, query), {
    fallbackError: 'Não foi possível carregar o lastro.',
  });
  return creditDetailSchema.parse(body);
}

/** O resumo da carteira na última execução do motor. */
export async function getLatestAssessment(): Promise<LatestAssessment> {
  const body = await apiFetch<unknown>(withQuery('/assessments/latest'), {
    fallbackError: 'Não foi possível carregar a última execução do motor de crédito.',
  });
  return latestAssessmentSchema.parse(body);
}

export async function getMethodology(): Promise<Methodology> {
  const body = await apiFetch<unknown>(withQuery('/methodology'), {
    fallbackError: 'Não foi possível carregar a metodologia de crédito.',
  });
  return methodologySchema.parse(body);
}

export async function getCreditSeries(query: URLSearchParams): Promise<CreditSeries> {
  const body = await apiFetch<unknown>(withQuery('/series', query), {
    fallbackError: 'Não foi possível carregar a série de inadimplência.',
  });
  return seriesSchema.parse(body);
}

export async function getMethodologyVersions(): Promise<MethodologyVersions> {
  const body = await apiFetch<unknown>(withQuery('/methodology/versions'), {
    fallbackError: 'Não foi possível carregar as versões da metodologia.',
  });
  return methodologyVersionsSchema.parse(body);
}

/* --------------------------------- escritas do analista --------------------------------- */

/** Os parâmetros que a proposta pode mudar; o que não vem não muda. */
export interface MethodologyProposal {
  versao: string;
  descricao?: string | null;
  motivo: string;
  cobertura_minima?: number;
  atraso_maximo_dias?: number;
  ltv_maximo?: number;
  arrasto_por_veiculo?: boolean;
  percentuais_da_regua?: Record<string, number>;
}

export async function proposeMethodology(input: MethodologyProposal): Promise<ProposalResult> {
  const body = await apiFetch<unknown>(withQuery('/methodology/proposals'), {
    method: 'POST',
    body: JSON.stringify(input),
    fallbackError: 'Não foi possível propor a metodologia.',
  });
  return proposalResultSchema.parse(body);
}

/** Uma decisão de análise; `valor: null` limpa. As que mudam o que se publica aguardam o segundo olho. */
export interface AnalysisInput {
  tipo: string;
  criterio?: string;
  valor: number | string | boolean | { nota: number; justificativa?: string } | null;
  motivo: string;
}

export async function recordAnalysis(id: string, input: AnalysisInput): Promise<DecisionResult> {
  const body = await apiFetch<unknown>(withQuery(`/${id}/analysis`), {
    method: 'POST',
    body: JSON.stringify(input),
    fallbackError: 'Não foi possível registrar a decisão.',
  });
  return decisionResultSchema.parse(body);
}

export async function registerStage(
  id: string,
  input: { etapa: string; data: string; nota?: string | null }
): Promise<void> {
  await apiFetch<unknown>(withQuery(`/${id}/execution`), {
    method: 'POST',
    body: JSON.stringify(input),
    fallbackError: 'Não foi possível registrar a etapa.',
  });
}

export async function reverseStage(id: string, eventId: string, motivo: string): Promise<void> {
  await apiFetch<unknown>(withQuery(`/${id}/execution/${eventId}/reversal`), {
    method: 'POST',
    body: JSON.stringify({ motivo }),
    fallbackError: 'Não foi possível estornar a etapa.',
  });
}

export async function correctField(
  id: string,
  input: { campo: string; valor: number | string; motivo: string }
): Promise<void> {
  await apiFetch<unknown>(withQuery(`/${id}/corrections`), {
    method: 'POST',
    body: JSON.stringify(input),
    fallbackError: 'Não foi possível gravar a correção.',
  });
}

export async function releaseCorrection(id: string, field: string): Promise<void> {
  await apiFetch<unknown>(withQuery(`/${id}/corrections/${field}/release`), {
    method: 'POST',
    fallbackError: 'Não foi possível soltar a correção.',
  });
}

/** Merge parcial: o que não vem não muda, `null` limpa. */
export interface CollateralInput {
  tem_retencao?: boolean | null;
  colateral_inicial?: number;
  ltv_alvo?: number | null;
  janela_meses?: number | null;
  proxima_reavaliacao?: string | null;
  valor_venda_forcada?: number | null;
  data_laudo?: string | null;
  uf?: string | null;
  localizacao?: string | null;
  tipologia?: string | null;
  area_m2?: number | null;
  pasta_url?: string | null;
  motivo?: string;
}

export async function saveCollateral(id: string, input: CollateralInput): Promise<void> {
  await apiFetch<unknown>(withQuery(`/${id}/collateral`), {
    method: 'PUT',
    body: JSON.stringify(input),
    fallbackError: 'Não foi possível gravar o colateral.',
  });
}

export async function addTransfer(
  id: string,
  input: { data: string; valor: number; nota?: string | null }
): Promise<void> {
  await apiFetch<unknown>(withQuery(`/${id}/collateral/transfers`), {
    method: 'POST',
    body: JSON.stringify(input),
    fallbackError: 'Não foi possível registrar o repasse.',
  });
}

export async function reverseTransfer(
  id: string,
  transferId: string,
  motivo: string
): Promise<void> {
  await apiFetch<unknown>(withQuery(`/${id}/collateral/transfers/${transferId}/reversal`), {
    method: 'POST',
    body: JSON.stringify({ motivo }),
    fallbackError: 'Não foi possível estornar o repasse.',
  });
}

/** Simula a provisão movendo devedores de faixa; não grava nada. */
export async function simulateProvision(scenarios: Record<string, string>): Promise<Simulation> {
  const body = await apiFetch<unknown>(withQuery('/simulation'), {
    method: 'POST',
    body: JSON.stringify({ cenarios: scenarios }),
    fallbackError: 'Não foi possível simular a provisão.',
  });
  return simulationSchema.parse(body);
}

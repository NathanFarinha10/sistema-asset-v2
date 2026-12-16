import { apiFetch, apiFetchBlob } from '@/shared/lib/api';

import {
  houseEvolutionResponseSchema,
  houseResponseSchema,
  type AumEvolution,
  type HouseOverview,
} from '../schemas/house.schemas';
import {
  managerRegistryResponseSchema,
  type ManagerRegistryItem,
} from '../schemas/manager.schemas';

import {
  analysisResponseSchema,
  classFeesResponseSchema,
  comparisonResponseSchema,
  costAnchorRecordSchema,
  costAnchorsResponseSchema,
  dayPortfolioResponseSchema,
  evolutionResponseSchema,
  fundDetailResponseSchema,
  fundListResponseSchema,
  provisionAliasResponseSchema,
  provisionsResponseSchema,
  registryResponseSchema,
  type ClassFees,
  type CostAnchorRecord,
  type CostAnchorsView,
  type DayPortfolio,
  type NewCostAnchor,
  type PortfolioComparison,
  type FundAnalysis,
  type FundDetail,
  type FundEvolution,
  type FundOverview,
  type FundRegistry,
  type ProvisionsView,
} from '../schemas/funds.schemas';

const suffix = (query: URLSearchParams) => (query.toString() ? `?${query.toString()}` : '');

export async function listFunds(query: URLSearchParams): Promise<FundOverview[]> {
  const body = await apiFetch<unknown>(`/investment/funds${suffix(query)}`, {
    fallbackError: 'Não foi possível carregar os fundos.',
  });
  return fundListResponseSchema.parse(body).fundos;
}

/** O relatório gerencial da subclasse, em PDF (a API gera o arquivo; nada se calcula aqui). */
export async function getFundReport(id: string, query: URLSearchParams): Promise<Blob> {
  return apiFetchBlob(`/investment/funds/${id}/reports/management${suffix(query)}`, {
    fallbackError: 'Não foi possível gerar o relatório do fundo.',
  });
}

export async function getFund(id: string, query: URLSearchParams): Promise<FundDetail> {
  const body = await apiFetch<unknown>(`/investment/funds/${id}${suffix(query)}`, {
    fallbackError: 'Não foi possível carregar o fundo.',
  });
  return fundDetailResponseSchema.parse(body).fundo;
}

/** A evolução do PL e da cota patrimonial de cada subclasse até a data (Panorama do fundo). */
export async function getFundEvolution(id: string, query: URLSearchParams): Promise<FundEvolution> {
  const body = await apiFetch<unknown>(`/investment/funds/${id}/evolution${suffix(query)}`, {
    fallbackError: 'Não foi possível carregar a evolução do fundo.',
  });
  return evolutionResponseSchema.parse(body);
}

/** Análise da subclasse: Composição e Vencimentos da última carteira até a data. */
export async function getFundAnalysis(id: string, query: URLSearchParams): Promise<FundAnalysis> {
  const body = await apiFetch<unknown>(`/investment/funds/${id}/analysis${suffix(query)}`, {
    fallbackError: 'Não foi possível carregar a análise da subclasse.',
  });
  return analysisResponseSchema.parse(body);
}

/** A carteira do dia: totais, identidade do PL, linhas e provisões (com a identificação do código). */
export async function getDayPortfolio(
  fundId: string,
  positionId: string,
  query: URLSearchParams
): Promise<DayPortfolio> {
  const body = await apiFetch<unknown>(
    `/investment/funds/${fundId}/positions/${positionId}${suffix(query)}`,
    { fallbackError: 'Não foi possível carregar a carteira do dia.' }
  );
  return dayPortfolioResponseSchema.parse(body);
}

export async function getFundRegistry(id: string, query: URLSearchParams): Promise<FundRegistry> {
  const body = await apiFetch<unknown>(`/registration/funds/${id}${suffix(query)}`, {
    fallbackError: 'Não foi possível carregar o cadastro do fundo.',
  });
  return registryResponseSchema.parse(body).fundo;
}

/** Os Big Numbers da casa (Dashboard Geral › Visão da gestora); nulo sem carteira nenhuma. */
export async function getHouse(query: URLSearchParams): Promise<HouseOverview | null> {
  const body = await apiFetch<unknown>(`/investment/funds/house${suffix(query)}`, {
    fallbackError: 'Não foi possível carregar a visão da gestora.',
  });
  return houseResponseSchema.parse(body).visao;
}

/** A carteira contra a anterior da mesma subclasse, linha a linha. */
export async function getComparison(
  fundId: string,
  positionId: string
): Promise<PortfolioComparison> {
  const body = await apiFetch<unknown>(
    `/investment/funds/${fundId}/positions/${positionId}/comparison`,
    { fallbackError: 'Não foi possível comparar a carteira com a anterior.' }
  );
  return comparisonResponseSchema.parse(body);
}

/** As provisões da carteira contra as da anterior da mesma subclasse, com a identificação de cada código. */
export async function getProvisions(fundId: string, positionId: string): Promise<ProvisionsView> {
  const body = await apiFetch<unknown>(
    `/investment/funds/${fundId}/positions/${positionId}/provisions`,
    { fallbackError: 'Não foi possível carregar as provisões da carteira.' }
  );
  return provisionsResponseSchema.parse(body);
}

/** Dá, troca ou limpa a identificação de um código de provisão do fundo (texto vazio limpa). */
export async function saveProvisionAlias(
  fundId: string,
  code: string,
  alias: string
): Promise<string | null> {
  const body = await apiFetch<unknown>(
    `/investment/funds/${fundId}/provision-aliases/${encodeURIComponent(code)}`,
    {
      method: 'PUT',
      body: JSON.stringify({ apelido: alias.trim() === '' ? null : alias.trim() }),
      fallbackError: 'Não foi possível salvar a identificação.',
    }
  );
  return provisionAliasResponseSchema.parse(body).apelido;
}

/** A previsão das taxas da subclasse na competência (taxa cadastrada × PL de base). */
export async function getClassFees(
  fundId: string,
  classId: string,
  query: URLSearchParams
): Promise<ClassFees> {
  const body = await apiFetch<unknown>(
    `/investment/funds/${fundId}/classes/${classId}/fees${suffix(query)}`,
    { fallbackError: 'Não foi possível calcular as taxas da subclasse.' }
  );
  return classFeesResponseSchema.parse(body);
}

/** A gestora no Cadastro, pelo CNPJ; nula quando ainda não foi cadastrada. */
export async function getManagerRegistry(cnpj: string): Promise<ManagerRegistryItem | null> {
  const body = await apiFetch<unknown>(`/registration/managers?busca=${encodeURIComponent(cnpj)}`, {
    fallbackError: 'Não foi possível carregar o cadastro da gestora.',
  });
  const { gestoras } = managerRegistryResponseSchema.parse(body);
  return gestoras.find((g) => g.cnpj === cnpj) ?? null;
}

/** A evolução do AUM mês a mês, total e por gestora; nula sem carteira nenhuma. */
export async function getHouseEvolution(query: URLSearchParams): Promise<AumEvolution | null> {
  const body = await apiFetch<unknown>(`/investment/funds/house/evolution${suffix(query)}`, {
    fallbackError: 'Não foi possível carregar a evolução do AUM.',
  });
  return houseEvolutionResponseSchema.parse(body).evolucao;
}

/** Carteira › Preço Médio: o custo de cada ativo da carteira e os lançamentos do analista. */
export async function getCostAnchors(fundId: string, positionId: string): Promise<CostAnchorsView> {
  const body = await apiFetch<unknown>(
    `/investment/funds/${fundId}/positions/${positionId}/cost-anchors`,
    { fallbackError: 'Não foi possível carregar o preço médio dos ativos.' }
  );
  return costAnchorsResponseSchema.parse(body);
}

/** O analista informa o preço médio de uma posição (`informar_preco_medio`). */
export async function createCostAnchor(
  fundId: string,
  input: NewCostAnchor
): Promise<CostAnchorRecord> {
  const body = await apiFetch<unknown>(`/investment/funds/${fundId}/cost-anchors`, {
    method: 'POST',
    body: JSON.stringify(input),
    fallbackError: 'Não foi possível salvar o preço médio.',
  });
  return costAnchorRecordSchema.parse(body);
}

/** Anula um preço médio informado, com motivo; ele fica no histórico. */
export async function annulCostAnchor(
  fundId: string,
  anchorId: string,
  reason: string
): Promise<CostAnchorRecord> {
  const body = await apiFetch<unknown>(
    `/investment/funds/${fundId}/cost-anchors/${anchorId}/annul`,
    {
      method: 'POST',
      body: JSON.stringify({ motivo: reason }),
      fallbackError: 'Não foi possível anular o preço médio.',
    }
  );
  return costAnchorRecordSchema.parse(body);
}

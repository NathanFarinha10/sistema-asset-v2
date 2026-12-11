import { apiFetch } from '@/shared/lib/api';

import {
  classHoldersResponseSchema,
  createdResponseSchema,
  fundDetailResponseSchema,
  overviewResponseSchema,
  profilesResponseSchema,
  runResultSchema,
  suggestedDatesSchema,
  type ClassHolders,
  type FundDetailData,
  type LiquidityOverview,
  type PolicyBody,
  type ProfileBody,
  type ProfilesCatalog,
  type RedemptionBody,
  type RunResult,
  type SuggestedDates,
} from '../schemas/liquidity.schemas';

const BASE = '/investment/liquidity';

const post = (path: string, body: unknown, fallbackError: string) =>
  apiFetch<unknown>(`${BASE}${path}`, {
    method: 'POST',
    body: JSON.stringify(body),
    fallbackError,
  });

export async function getOverview(): Promise<LiquidityOverview> {
  const body = await apiFetch<unknown>(`${BASE}/overview`, {
    fallbackError: 'Não foi possível carregar a liquidez.',
  });
  return overviewResponseSchema.parse(body).liquidez;
}

export async function runAssessment(
  date: string | null,
  fundId: string | null = null
): Promise<RunResult> {
  const body = await post(
    '/runs',
    { ...(date ? { data: date } : {}), ...(fundId ? { fundo_id: fundId } : {}) },
    'A avaliação não rodou.'
  );
  return runResultSchema.parse(body);
}

export async function getFund(id: string): Promise<FundDetailData> {
  const body = await apiFetch<unknown>(`${BASE}/funds/${encodeURIComponent(id)}`, {
    fallbackError: 'Não foi possível carregar o fundo.',
  });
  return fundDetailResponseSchema.parse(body).fundo;
}

export async function getSuggestedDates(
  fundId: string,
  order: string,
  shares: number | null
): Promise<SuggestedDates> {
  const query = new URLSearchParams({ pedido: order });
  if (shares !== null) query.set('cotas', String(shares));
  const body = await apiFetch<unknown>(
    `${BASE}/funds/${encodeURIComponent(fundId)}/suggested-dates?${query.toString()}`,
    { fallbackError: 'Não foi possível sugerir as datas.' }
  );
  return suggestedDatesSchema.parse(body);
}

export async function createRedemption(input: RedemptionBody): Promise<string> {
  const body = await post('/redemptions', input, 'O resgate não foi lançado.');
  return createdResponseSchema.parse(body).id;
}

/** Os cotistas do cadastro de uma classe (papel e nome), para apontar quem pede o resgate. */
export async function getClassHolders(classId: string): Promise<ClassHolders> {
  const path = `/investment/liabilities/classes/${encodeURIComponent(classId)}`;
  const body = await apiFetch<unknown>(path, {
    fallbackError: 'Não foi possível carregar os cotistas da classe.',
  });
  const parsed = classHoldersResponseSchema.parse(body).classe;
  const holders = [...parsed.cotistas, ...parsed.papeis_sem_posicao].flatMap((item) =>
    item.papel_id ? [{ id: item.papel_id, name: item.nome }] : []
  );
  return { seesNames: parsed.ve_nomes, holders };
}

export async function settleRedemption(id: string, note: string | null): Promise<void> {
  await post(
    `/redemptions/${encodeURIComponent(id)}/settle`,
    { nota: note },
    'A liquidação não foi registrada.'
  );
}

export async function cancelRedemption(id: string, reason: string): Promise<void> {
  await post(
    `/redemptions/${encodeURIComponent(id)}/cancel`,
    { motivo: reason },
    'O resgate não foi cancelado.'
  );
}

export async function savePolicy(input: PolicyBody): Promise<string> {
  const body = await post('/policies', input, 'A política de caixa não foi salva.');
  return createdResponseSchema.parse(body).id;
}

export async function getProfiles(): Promise<ProfilesCatalog> {
  const body = await apiFetch<unknown>(`${BASE}/profiles`, {
    fallbackError: 'Não foi possível carregar os perfis de liquidez.',
  });
  return profilesResponseSchema.parse(body);
}

export async function saveProfile(input: ProfileBody): Promise<string> {
  const body = await post('/profiles', input, 'O perfil não foi salvo.');
  return createdResponseSchema.parse(body).id;
}

export async function endProfile(id: string, until: string): Promise<void> {
  await post(
    `/profiles/${encodeURIComponent(id)}/end`,
    { ate: until },
    'O perfil não foi encerrado.'
  );
}

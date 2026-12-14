import { apiFetch } from '@/shared/lib/api';

import {
  createdResponseSchema,
  fundDetailResponseSchema,
  overviewResponseSchema,
  profilesResponseSchema,
  runResultSchema,
  type FundDetailData,
  type LiquidityOverview,
  type PolicyBody,
  type ProfileBody,
  type ProfilesCatalog,
  type RunResult,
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

/** Avalia a liquidez; `sharePct` é quanto do giro diário o fundo captura ao vender (1 a 100). */
export async function runAssessment(
  date: string | null,
  fundId: string | null = null,
  sharePct: number | null = null
): Promise<RunResult> {
  const body = await post(
    '/runs',
    {
      ...(date ? { data: date } : {}),
      ...(fundId ? { fundo_id: fundId } : {}),
      ...(sharePct === null ? {} : { participacao_pct: sharePct }),
    },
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

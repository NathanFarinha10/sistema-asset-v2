'use client';

import { useSearchParams } from 'next/navigation';

import { getDay } from '@/modules/investment/closing';
import { parseUrlContext } from '@/shared/lib/urlContext';
import { useRemote } from '@/shared/lib/useRemote';

import { getHouse } from '../services/funds.service';
import { houseSummary } from '../utils/houseView';

const loadHouse = (key: string) => getHouse(new URLSearchParams(key));
const loadDay = (key: string) => getDay(key.replace('dia#', '') || null);

/**
 * O resumo do topo do Dashboard Geral numa frase: o AUM da carteira mais recente e o dia da
 * operação (carteiras do dia, rompimentos, pressão de liquidez), lidos dos contratos públicos.
 */
export function HouseSummary() {
  const params = useSearchParams();
  const context = parseUrlContext(params);
  const query = new URLSearchParams();
  if (context.referenceDate) query.set('data', context.referenceDate);
  if (context.knownAt) query.set('conhecido', context.knownAt);
  const house = useRemote(query.toString(), loadHouse);
  const day = useRemote(`dia#${context.referenceDate ?? ''}`, loadDay);

  if (!house || house.status !== 'ready' || !house.data) {
    return <p className="mt-2 text-heading-lg opacity-80">Carregando o resumo do dia…</p>;
  }
  const snapshot = day && day.status === 'ready' ? day.data : null;
  return <p className="mt-2 text-heading-lg">{houseSummary(house.data, snapshot)}</p>;
}

'use client';

import { useSearchParams } from 'next/navigation';

import { parseUrlContext } from '@/shared/lib/urlContext';
import { useRemote } from '@/shared/lib/useRemote';

import { getHouse } from '../services/funds.service';
import { houseSummary } from '../utils/houseView';

const loadHouse = (key: string) => getHouse(new URLSearchParams(key));

/** O resumo do topo do Dashboard numa linha: o AUM bruto sob gestão na data escolhida. */
export function HouseSummary() {
  const params = useSearchParams();
  const context = parseUrlContext(params);
  const query = new URLSearchParams();
  if (context.referenceDate) query.set('data', context.referenceDate);
  if (context.knownAt) query.set('conhecido', context.knownAt);
  const house = useRemote(query.toString(), loadHouse);

  if (!house || house.status !== 'ready' || !house.data) {
    return <p className="mt-2 text-heading-lg opacity-80">Carregando o AUM…</p>;
  }
  return <p className="mt-2 text-heading-lg">{houseSummary(house.data)}</p>;
}

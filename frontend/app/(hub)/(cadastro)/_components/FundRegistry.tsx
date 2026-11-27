'use client';

import { useSearchParams } from 'next/navigation';

import { getHouse } from '@/modules/investment/funds';
import { FundCatalog } from '@/modules/registration/fund-structures';
import { parseUrlContext } from '@/shared/lib/urlContext';
import { useRemote } from '@/shared/lib/useRemote';

const load = (key: string) => getHouse(new URLSearchParams(key));

/**
 * Cadastro › Fundos com o PL de cada fundo. O PL é posição, não cadastro: vem da visão da casa (o
 * mesmo de Operação › Fundos, na data de referência da URL), e a casca junta os dois módulos porque
 * um módulo não lê o outro. A tela só mostra o número.
 */
export function FundRegistry({ canEdit }: { canEdit: boolean }) {
  const params = useSearchParams();
  const context = parseUrlContext(params);
  const query = new URLSearchParams();
  if (context.referenceDate) query.set('data', context.referenceDate);
  if (context.knownAt) query.set('conhecido', context.knownAt);
  const house = useRemote(query.toString(), load);

  const byFundId: Record<string, number> = {};
  if (house?.status === 'ready' && house.data) {
    for (const fund of house.data.fundos_no_aum) byFundId[fund.fundo_id] = fund.pl;
  }
  return <FundCatalog canEdit={canEdit} pl={{ loading: house?.status === 'loading', byFundId }} />;
}

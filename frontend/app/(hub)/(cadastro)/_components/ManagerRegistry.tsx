'use client';

import { useSearchParams } from 'next/navigation';

import { getHouse } from '@/modules/investment/funds';
import { ManagerCatalog } from '@/modules/registration/managers';
import { parseUrlContext } from '@/shared/lib/urlContext';
import { useRemote } from '@/shared/lib/useRemote';

const load = (key: string) => getHouse(new URLSearchParams(key));

/**
 * Cadastro › Gestoras com o PL de cada gestora. O PL é posição, não cadastro: vem da visão da casa
 * (Operação › Gestoras, o mesmo cálculo do Dashboard), e a casca junta os dois módulos porque um
 * módulo não lê o outro. A tela só mostra o número; na data de referência da URL, quando houver.
 */
export function ManagerRegistry({ canEdit }: { canEdit: boolean }) {
  const params = useSearchParams();
  const context = parseUrlContext(params);
  const query = new URLSearchParams();
  if (context.referenceDate) query.set('data', context.referenceDate);
  if (context.knownAt) query.set('conhecido', context.knownAt);
  const house = useRemote(query.toString(), load);

  const byCnpj: Record<string, number> = {};
  if (house?.status === 'ready' && house.data) {
    for (const manager of house.data.gestoras) {
      if (manager.cnpj) byCnpj[manager.cnpj] = manager.aum;
    }
  }
  return (
    <ManagerCatalog canEdit={canEdit} aum={{ loading: house?.status === 'loading', byCnpj }} />
  );
}

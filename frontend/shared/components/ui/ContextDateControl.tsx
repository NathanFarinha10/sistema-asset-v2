'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';

import { ReferenceDatePicker } from '@/shared/components/ui/ReferenceDatePicker';
import { parseUrlContext, todayIso } from '@/shared/lib/urlContext';

/**
 * A data de referência de uma página, guardada na URL em `?data=`: mostra os números oficiais
 * daquele dia, sem visão retroativa. Fica dentro das páginas em que a data muda o que se vê, como as de
 * carteira; não há mais um controle de data na faixa da seção.
 */
export function ContextDateControl() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const context = parseUrlContext(params);
  const today = todayIso();

  const change = (value: string | null) => {
    const next = new URLSearchParams(params.toString());
    if (value) next.set('data', value);
    else next.delete('data');
    router.replace(next.toString() ? `${pathname}?${next.toString()}` : pathname, {
      scroll: false,
    });
  };

  return (
    <ReferenceDatePicker
      value={context.referenceDate ?? today}
      today={today}
      onChange={(date) => change(date === today ? null : date)}
    />
  );
}

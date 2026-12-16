'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import type { ComponentType } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DateInput, Field, Select } from '@/shared/components/ui/Field';
import { FiguresBand } from '@/shared/components/ui/FiguresBand';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { parseUrlContext } from '@/shared/lib/urlContext';
import { useRemote } from '@/shared/lib/useRemote';
import { formatCurrency, formatMillions, formatNumber } from '@/shared/utils/format';

import type { HouseOverview as House } from '../schemas/house.schemas';
import { getHouse } from '../services/funds.service';
import { houseCsv } from '../utils/houseView';

import { AumEvolutionSection } from './AumEvolutionCard';
import { comparisonFigures, FundsCard, MonthlyCaptureCard, VariationsCard } from './HousePanels';

const load = (key: string) => getHouse(new URLSearchParams(key));

function download(h: House) {
  const blob = new Blob([`﻿${houseCsv(h)}`], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `aum-${h.data}${h.gestora ? `-${h.gestora}` : ''}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

export interface HouseOverviewProps {
  /**
   * A evolução da exposição por classe de ativo, que é de outro módulo: a casca passa o componente
   * (`AssetClassEvolutionCard`) e a página diz de quais fundos, quando há gestora escolhida.
   */
  ExposureEvolution?: ComponentType<{ fundIds?: string[] }>;
}

/**
 * Dashboard Geral › Visão da gestora (pacote dashboard-geral): o AUM bruto numa data e a sua
 * evolução, a composição por classe de ativo ao longo do tempo, a captação registrada nos fundos,
 * as maiores variações de cota e as carteiras que entraram. A composição do dia (por gestora,
 * tipo, administrador e classe de ativo) e a receita de gestão moram em Gestão › Gestoras.
 * Os números vêm prontos dos motores; a tela só mostra.
 */
export function HouseOverview({ ExposureEvolution }: HouseOverviewProps) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const context = parseUrlContext(params);
  const manager = params.get('gestora');

  const query = new URLSearchParams();
  if (context.referenceDate) query.set('data', context.referenceDate);
  if (context.knownAt) query.set('conhecido', context.knownAt);
  if (manager && /^(\d{14}|nao_informada)$/.test(manager)) query.set('gestora', manager);
  const remote = useRemote(query.toString(), load);

  const setManager = (value: string) => {
    const next = new URLSearchParams(params.toString());
    if (value) next.set('gestora', value);
    else next.delete('gestora');
    router.replace(next.toString() ? `${pathname}?${next.toString()}` : pathname, {
      scroll: false,
    });
  };

  const setDate = (value: string) => {
    if (!value) return;
    const next = new URLSearchParams(params.toString());
    next.set('data', value);
    router.replace(`${pathname}?${next.toString()}`, { scroll: false });
  };

  if (!remote || remote.status === 'loading') return <LoadingSkeleton variant="figures" />;
  if (remote.status === 'error') {
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  }
  const h = remote.data;
  if (!h) {
    return (
      <EmptyState title="Nenhuma carteira ainda">
        Os números aparecem quando a primeira carteira for carregada.
      </EmptyState>
    );
  }

  return (
    <section className="flex flex-col gap-6" aria-label="Visão da gestora">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <Field label="Gestora" className="min-w-64">
          <Select value={h.gestora ?? ''} onChange={(event) => setManager(event.target.value)}>
            <option value="">Todas as gestoras</option>
            {h.gestoras.map((g) => (
              <option key={g.chave} value={g.chave}>
                {g.nome} ({formatNumber(g.fundos)} fundos)
              </option>
            ))}
          </Select>
        </Field>
        <div className="flex flex-wrap items-end gap-3">
          {/* Abre no dia de hoje; o quadro de outro dia se escolhe pelo calendário. */}
          <Field label="Data">
            <DateInput value={h.data} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Button variant="secondary" onClick={() => download(h)}>
            Exportar
          </Button>
        </div>
      </div>

      <FiguresBand
        figures={[
          {
            label: 'AUM bruto',
            value: formatMillions(h.aum_bruto),
            context: formatCurrency(h.aum_bruto),
          },
          {
            label: 'Fundos',
            value: formatNumber(h.fundos),
            context: `${formatNumber(h.classes)} subclasses`,
          },
          ...comparisonFigures(h),
        ]}
      />

      <AumEvolutionSection manager={h.gestora} />

      {ExposureEvolution ? (
        <ExposureEvolution
          fundIds={h.gestora ? h.fundos_no_aum.map((f) => f.fundo_id) : undefined}
        />
      ) : null}

      <div className="grid gap-6 lg:grid-cols-2">
        <MonthlyCaptureCard h={h} />
        <VariationsCard h={h} />
      </div>

      <FundsCard h={h} />
    </section>
  );
}

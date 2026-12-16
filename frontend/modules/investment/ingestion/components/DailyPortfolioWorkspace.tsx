'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { Field, Select } from '@/shared/components/ui/Field';
import { FilterChips } from '@/shared/components/ui/FilterChips';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { formatDate } from '@/shared/utils/format';

import { loadDailyQueue, loadDailyReview } from '../services/dailyPortfolio.service';

import { DailyReviewPanel } from './DailyReviewPanel';
import { DailyXmlStart } from './DailyXmlStart';
import { HistoricalBatch } from './HistoricalBatch';
import { PortfolioHistory } from './PortfolioHistory';

type Mode = 'dia' | 'lote' | 'manual';

const loadReview = (key: string) => loadDailyReview(key.split('#')[0]);

/**
 * Nova Carteira (Backoffice). A data não se escolhe: vem do XML e o analista só a confirma. Três
 * jeitos de começar: a carteira do dia, o lote histórico (muitos XMLs, vale o XML) e a carteira
 * manual (um XML de qualquer data, ajustado à mão e aplicado ao dia escolhido).
 */
export function DailyPortfolioWorkspace({
  canUpload,
  canReview,
}: {
  canUpload: boolean;
  canReview: boolean;
}) {
  const [revision, setRevision] = useState(0);
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const queue = useRemote(String(revision), loadDailyQueue);
  const data = queue?.status === 'ready' ? queue.data : null;
  const classId = params.get('classe');
  const chosen = data?.classes.find((item) => item.id === classId);
  const date = params.get('dia') ?? '';
  const requested = params.get('modo');
  const mode: Mode = requested === 'lote' || requested === 'manual' ? requested : 'dia';
  const review = useRemote(chosen && date ? `${chosen.id}|${date}#${revision}` : null, loadReview);
  const funds = [
    ...new Map(data?.classes.map((item) => [item.fundo_id, item.fundo])).entries(),
  ].sort((a, b) => a[1].localeCompare(b[1], 'pt-BR'));
  const refresh = () => setRevision((previous) => previous + 1);

  function select(next: { classe?: string; day?: string | null; modo?: Mode | null }) {
    const query = new URLSearchParams(params.toString());
    if (next.classe !== undefined) {
      if (next.classe) query.set('classe', next.classe);
      else query.delete('classe');
      query.delete('dia');
      query.delete('modo');
    }
    if (next.day !== undefined) {
      if (next.day) query.set('dia', next.day);
      else query.delete('dia');
    }
    if (next.modo !== undefined) {
      if (next.modo && next.modo !== 'dia') query.set('modo', next.modo);
      else query.delete('modo');
    }
    router.replace(`${pathname}?${query}`, { scroll: false });
  }

  if (queue?.status === 'error') return <ErrorState>{queue.message}</ErrorState>;
  if (!data) return <LoadingSkeleton variant="table" rows={4} />;
  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Fundo">
          <Select
            value={chosen?.fundo_id ?? ''}
            onChange={(event) =>
              select({
                classe: data.classes.find((item) => item.fundo_id === event.target.value)?.id ?? '',
              })
            }
          >
            <option value="">Selecione um fundo</option>
            {funds.map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </Select>
        </Field>
        {chosen ? (
          <Field label="Subclasse">
            <Select value={chosen.id} onChange={(event) => select({ classe: event.target.value })}>
              {data.classes
                .filter((item) => item.fundo_id === chosen.fundo_id)
                .map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.classe}
                  </option>
                ))}
            </Select>
          </Field>
        ) : null}
      </div>
      {!chosen ? (
        <EmptyState title="Selecione um fundo">
          Escolha o fundo e a subclasse para subir uma carteira. A data vem do próprio XML.
        </EmptyState>
      ) : null}
      {chosen && !date ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            {canUpload ? (
              <FilterChips
                label="Como começar a carteira"
                value={mode}
                onChange={(next) => select({ modo: next })}
                options={[
                  { id: 'dia', label: 'Upload de Carteira' },
                  ...(canReview ? [{ id: 'lote' as const, label: 'Subir Lote Histórico' }] : []),
                  { id: 'manual', label: 'Carteira manual' },
                ]}
              />
            ) : (
              <span />
            )}
            <PortfolioHistory
              classe={chosen.id}
              portfolios={chosen.recentes}
              onOpen={(day) => select({ day })}
            />
          </div>
          {canUpload ? (
            <>
              {mode === 'lote' && canReview ? (
                <HistoricalBatch classe={chosen.id} onFinished={refresh} />
              ) : (
                <DailyXmlStart
                  key={`${chosen.id}|${mode}`}
                  classe={chosen.id}
                  today={data.hoje}
                  manual={mode === 'manual'}
                  onStaged={(day) => {
                    refresh();
                    select({ day });
                  }}
                />
              )}
            </>
          ) : (
            <p className="text-ink-secondary">Aguardando o XML do administrador.</p>
          )}
        </>
      ) : null}
      {chosen && date ? (
        <div>
          <Button variant="ghost" onClick={() => select({ day: null })}>
            Voltar às carteiras da subclasse
          </Button>
        </div>
      ) : null}
      {review?.status === 'loading' ? <LoadingSkeleton variant="table" rows={5} /> : null}
      {review?.status === 'error' ? <ErrorState>{review.message}</ErrorState> : null}
      {chosen && date && review?.status === 'ready' ? (
        review.data ? (
          <DailyReviewPanel
            key={`${review.data.id}|${revision}`}
            review={review.data}
            canReview={canReview}
            refresh={refresh}
          />
        ) : (
          <EmptyState title={`Sem carteira em ${formatDate(date)}`}>
            Não há carteira em revisão nem publicada neste dia. Volte e suba o XML.
          </EmptyState>
        )
      ) : null}
    </div>
  );
}

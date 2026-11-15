'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';

import { RedemptionQueuePanel } from '@/modules/investment/liquidity';
import { Button } from '@/shared/components/ui/Button';
import { FilterChips } from '@/shared/components/ui/FilterChips';
import { PageHeader } from '@/shared/components/ui/PageHeader';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';

import { useLastReady } from '../hooks/useLastReady';
import { getOverview } from '../services/liabilities.service';
import { parseTab, TAB_LABELS, TABS, type Tab } from '../utils/liabilities';

import { ClassDetail } from './ClassDetail';
import { ClassesTable } from './ClassesTable';
import { MovementModal } from './MovementModal';

/** A chave (`<versão>#<data>`) leva tudo o que define o recurso: escrever muda a versão. */
const loadOverview = (key: string) => {
  const [, asOf = ''] = key.split('#');
  return getOverview(asOf || null);
};

export interface LiabilitiesWorkspaceProps {
  title: string;
  question: string;
  /** Lançar e anular movimentação de cotista (`gerir_passivo`). */
  canWrite: boolean;
  /** Lançar, liquidar e cancelar resgates da fila (`gerir_liquidez`). */
  canWriteQueue: boolean;
  /** A data de referência da faixa (`?data=`), enviada nas leituras. */
  asOf: string | null;
}

/**
 * Operação › Backoffice › Passivo: quem aplicou e resgatou, e o que está para sair. As classes
 * com a cobertura e a concentração, e o detalhe de cotistas e movimentações da classe aberta.
 */
export function LiabilitiesWorkspace({
  title,
  question,
  canWrite,
  canWriteQueue,
  asOf,
}: LiabilitiesWorkspaceProps) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const tab = parseTab(params.get('aba'));
  const fundId = params.get('fundo') ?? '';
  const openId = params.get('classe') ?? '';
  const [version, setVersion] = useState(0);
  const [launching, setLaunching] = useState(false);

  const remote = useRemote(`${version}#${asOf ?? ''}`, loadOverview);
  const overview = useLastReady(remote);

  const go = (change: Record<string, string | null>) => {
    const next = new URLSearchParams(params.toString());
    for (const [key, value] of Object.entries(change)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    const text = next.toString();
    router.replace(text ? `${pathname}?${text}` : pathname, { scroll: false });
  };
  const reload = () => setVersion((v) => v + 1);

  const known = overview?.classes.some((item) => item.classe_id === openId) ?? false;

  return (
    <section className="flex flex-col gap-6" aria-label="Passivo">
      <PageHeader
        title={title}
        question={question}
        actions={
          canWrite ? (
            <Button variant="primary" disabled={!overview} onClick={() => setLaunching(true)}>
              Lançar movimentação
            </Button>
          ) : undefined
        }
      />

      <p className="rounded-lg border border-hairline bg-canvas-soft px-4 py-3 text-body-md text-ink-secondary">
        A posição dos cotistas é derivada das movimentações lançadas aqui, até o arquivo do
        escriturador existir. A cobertura mostra quanto das cotas do fundo está lançado: abaixo de
        100%, o maior cotista é só o maior conhecido.
      </p>

      {tab === 'classes' && !overview && remote?.status === 'loading' ? (
        <LoadingSkeleton variant="page" />
      ) : null}
      {tab === 'classes' && !overview && remote?.status === 'error' ? (
        <ErrorState code={remote.code}>{remote.message}</ErrorState>
      ) : null}
      {tab === 'classes' && overview && remote?.status === 'error' ? (
        <p role="alert" className="text-body-md text-destructive">
          {remote.message}
        </p>
      ) : null}

      <FilterChips<Tab>
        label="Mostrar"
        value={tab}
        onChange={(next) => go({ aba: next === 'classes' ? null : next })}
        options={TABS.map((id) => ({ id, label: TAB_LABELS[id] }))}
      />

      {tab === 'fila' ? (
        <RedemptionQueuePanel
          canWrite={canWriteQueue}
          fundId={fundId || null}
          onFundChange={(next) => go({ fundo: next })}
        />
      ) : null}

      {tab === 'classes' && overview ? (
        <div className="flex flex-col gap-4">
          <ClassesTable
            classes={overview.classes}
            selectedId={known ? openId : ''}
            onSelect={(classId) => go({ classe: classId })}
          />

          {known ? (
            <ClassDetail
              key={openId}
              classId={openId}
              asOf={asOf}
              version={version}
              canWrite={canWrite}
              onClose={() => go({ classe: null })}
              onChanged={reload}
            />
          ) : (
            <p className="text-caption text-ink-mute">
              Clique numa classe para ver os cotistas, os papéis sem posição e as movimentações.
            </p>
          )}
        </div>
      ) : null}

      {launching && overview ? (
        <MovementModal
          classes={overview.classes}
          kinds={overview.tipos}
          initialClassId={known ? openId : ''}
          asOf={asOf}
          onClose={() => setLaunching(false)}
          onDone={reload}
        />
      ) : null}
    </section>
  );
}

'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { Field, Select, TextInput } from '@/shared/components/ui/Field';
import { FilterChips } from '@/shared/components/ui/FilterChips';
import { Modal } from '@/shared/components/ui/Modal';
import { Pill } from '@/shared/components/ui/Pill';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { cn } from '@/shared/utils/cn';
import { formatDate, formatMillions } from '@/shared/utils/format';

import type { SimulationListItem } from '../schemas/product.schemas';
import { createSimulation, getDefaults, listSimulations } from '../services/product.service';
import { parseProductsState, pct, withProductsState } from '../utils/productView';

import { SimulationDetail } from './SimulationDetail';

const loadList = (key: string) => listSimulations(key.startsWith('true'));

function SimulationCard({
  row,
  selected,
  onOpen,
}: {
  row: SimulationListItem;
  selected: boolean;
  onOpen: () => void;
}) {
  const s = row.resumo;
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-current={selected ? 'true' : undefined}
      className={cn(
        'flex w-full flex-col gap-2 rounded-lg border bg-canvas p-4 text-left shadow-level-1 transition-colors hover:bg-canvas-soft',
        selected ? 'border-primary' : 'border-hairline'
      )}
    >
      <span className="flex items-start justify-between gap-2">
        <span className="text-heading-sm text-ink-heading">{row.nome}</span>
        <span className="flex gap-1">
          <Pill>{row.tipo}</Pill>
          {row.origem === 'sistema_anterior' ? <Pill tone="gold">Sistema anterior</Pill> : null}
        </span>
      </span>
      {s ? (
        <span className="grid grid-cols-3 gap-2 text-caption">
          <span className="flex flex-col">
            <span className="text-ink-mute">PL final</span>
            <span className="tnum text-body-md text-ink">{formatMillions(s.pl_final)}</span>
          </span>
          <span className="flex flex-col">
            <span className="text-ink-mute">TIR</span>
            <span className="tnum text-body-md text-ink">{pct(s.tir_fundo_aa)}</span>
          </span>
          <span className="flex flex-col">
            <span className="text-ink-mute">Retorno a.a.</span>
            <span className="tnum text-body-md text-ink">{pct(s.retorno_aa)}</span>
          </span>
        </span>
      ) : null}
      <span className="tnum text-caption text-ink-mute">
        Versão {row.versao ?? '—'}
        {row.alterada_em ? ` · ${formatDate(row.alterada_em.slice(0, 10))}` : ''}
        {row.criada_por ? ` · ${row.criada_por}` : ''}
      </span>
    </button>
  );
}

function NewSimulationModal({
  onClose,
  onCreated,
  methodology,
}: {
  onClose: () => void;
  onCreated: (id: string) => void;
  methodology: string;
}) {
  const [name, setName] = useState('');
  const [type, setType] = useState<'FIDC' | 'FII'>('FIDC');
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });
  const submit = async () => {
    if (!name.trim()) {
      setState({ busy: false, error: 'Dê um nome à simulação.' });
      return;
    }
    setState({ busy: true, error: null });
    try {
      const premissas = await getDefaults(type);
      onCreated(await createSimulation(name.trim(), premissas, methodology));
    } catch (error) {
      setState({
        busy: false,
        error: error instanceof Error ? error.message : 'A simulação não foi criada.',
      });
    }
  };
  return (
    <Modal
      title="Nova simulação"
      subtitle="Começa com as premissas padrão do tipo; ajuste na aba Premissas e salve uma versão."
      open
      onClose={onClose}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={state.busy}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={() => void submit()} disabled={state.busy}>
            {state.busy ? 'Criando…' : 'Criar simulação'}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <Field label="Nome">
          <TextInput value={name} onChange={(event) => setName(event.target.value)} />
        </Field>
        <Field label="Tipo de fundo">
          <Select
            value={type}
            onChange={(event) => setType(event.target.value === 'FII' ? 'FII' : 'FIDC')}
          >
            <option value="FIDC">FIDC</option>
            <option value="FII">FII</option>
          </Select>
        </Field>
        {state.error ? (
          <p role="alert" className="text-body-md text-destructive">
            {state.error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}

/**
 * Oportunidades › Novos Produtos (pacote oportunidades): as simulações de viabilidade de fundos
 * novos, em cartões, e a simulação aberta embaixo, com resultado, premissas e versões.
 */
export function ProductsWorkspace({ canSave }: { canSave: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const state = parseProductsState(params);
  const [version, setVersion] = useState(0);
  const [creating, setCreating] = useState(false);
  const remote = useRemote(`${state.archived}#${version}`, loadList);

  const go = (change: Parameters<typeof withProductsState>[1]) => {
    const query = withProductsState(new URLSearchParams(params.toString()), change).toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };
  const data = remote?.status === 'ready' ? remote.data : null;
  const current = data?.metodologias.find((m) => m.atual)?.id ?? '1.1.0';

  return (
    <section className="flex flex-col gap-6" aria-label="Novos Produtos">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <FilterChips<'ativas' | 'arquivadas'>
          label="Mostrar"
          value={state.archived ? 'arquivadas' : 'ativas'}
          onChange={(value) => go({ archived: value === 'arquivadas', simulationId: null })}
          options={[
            { id: 'ativas', label: 'Ativas', count: null },
            { id: 'arquivadas', label: 'Arquivadas', count: null },
          ]}
        />
        {canSave ? (
          <Button variant="primary" onClick={() => setCreating(true)}>
            Nova simulação
          </Button>
        ) : null}
      </div>

      {remote?.status === 'loading' ? <LoadingSkeleton variant="figures" /> : null}
      {remote?.status === 'error' ? (
        <ErrorState code={remote.code}>{remote.message}</ErrorState>
      ) : null}
      {data ? (
        data.simulacoes.length === 0 ? (
          <EmptyState title={state.archived ? 'Nenhuma simulação arquivada' : 'Nenhuma simulação'}>
            A simulação projeta um fundo novo mês a mês: captação por classe, carteira, taxas,
            cascata entre as classes, DRE e TIR.
          </EmptyState>
        ) : (
          <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {data.simulacoes.map((row) => (
              <li key={row.id}>
                <SimulationCard
                  row={row}
                  selected={row.id === state.simulationId}
                  onOpen={() => go({ simulationId: row.id })}
                />
              </li>
            ))}
          </ul>
        )
      ) : null}

      {state.simulationId && data ? (
        <SimulationDetail
          key={state.simulationId}
          id={state.simulationId}
          tab={state.tab}
          tabHref={(tab) => {
            const query = withProductsState(new URLSearchParams(params.toString()), {
              tab,
            }).toString();
            return query ? `${pathname}?${query}` : pathname;
          }}
          methodologies={data.metodologias}
          canSave={canSave}
          onChanged={() => setVersion((v) => v + 1)}
        />
      ) : null}

      {creating ? (
        <NewSimulationModal
          methodology={current}
          onClose={() => setCreating(false)}
          onCreated={(id) => {
            setCreating(false);
            setVersion((v) => v + 1);
            go({ simulationId: id, tab: 'premissas' });
          }}
        />
      ) : null}
    </section>
  );
}

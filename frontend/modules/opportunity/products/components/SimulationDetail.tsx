'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { Card } from '@/shared/components/ui/Card';
import { DataTable } from '@/shared/components/ui/DataTable';
import { Field, Select, TextInput } from '@/shared/components/ui/Field';
import { Pill } from '@/shared/components/ui/Pill';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { Tabs } from '@/shared/components/ui/Tabs';
import { useRemote } from '@/shared/lib/useRemote';
import { formatCurrency, formatDate, formatNumber } from '@/shared/utils/format';

import type {
  Methodology,
  Premissas,
  Projection,
  ProjectionSummary,
  SimulationDetail as Detail,
} from '../schemas/product.schemas';
import { getSimulation, runPreview, saveVersion, setArchived } from '../services/product.service';
import { PRODUCT_TABS, pct, type ProductTab } from '../utils/productView';

import { AssumptionsForm } from './AssumptionsForm';
import { ProjectionView } from './ProjectionView';

/** A chave leva o id, a versão vista e a recarga: `<id>|<versão>#<n>`. */
const loadDetail = (key: string) => {
  const [id, version] = key.split('#')[0].split('|');
  return getSimulation(id, version ? Number(version) : undefined);
};

const errorText = (error: unknown, fallback: string) =>
  error instanceof Error ? error.message : fallback;

const COMPARE_ROWS: {
  label: string;
  pick: (s: ProjectionSummary) => number;
  format: (n: number) => string;
}[] = [
  { label: 'PL final', pick: (s) => s.pl_final, format: formatCurrency },
  { label: 'TIR do fundo', pick: (s) => s.tir_fundo_aa, format: (n) => pct(n, true) },
  { label: 'Retorno a.a.', pick: (s) => s.retorno_aa, format: (n) => pct(n, true) },
  { label: 'Retorno acumulado', pick: (s) => s.retorno_acumulado, format: (n) => pct(n) },
  {
    label: 'Subordinação final',
    pick: (s) => s.subordinacao_final_pct,
    format: (n) => `${formatNumber(n, 2)}%`,
  },
  { label: 'Distribuído', pick: (s) => s.total_distribuido, format: formatCurrency },
];

function VersionsTab({ detail, onView }: { detail: Detail; onView: (version: number) => void }) {
  const numbers = detail.versoes.map((v) => v.numero);
  const [a, setA] = useState(numbers[1] ?? numbers[0]);
  const [b, setB] = useState(numbers[0]);
  const va = detail.versoes.find((v) => v.numero === a);
  const vb = detail.versoes.find((v) => v.numero === b);
  return (
    <div className="flex flex-col gap-6">
      <Card
        title="Versões"
        description="Salvar cria uma versão nova; a anterior fica, com quem gravou e a metodologia usada."
      >
        <DataTable
          caption="Versões da simulação"
          rows={detail.versoes}
          getRowKey={(row) => String(row.numero)}
          selectedKey={String(detail.versao)}
          onRowClick={(row) => onView(row.numero)}
          columns={[
            {
              key: 'n',
              header: 'Versão',
              render: (row) => <span className="tnum">{row.numero}</span>,
            },
            {
              key: 'em',
              header: 'Gravada',
              render: (row) => (
                <span>
                  <span className="tnum">{formatDate(row.gravada_em.slice(0, 10))}</span>
                  <span className="text-ink-mute"> · {row.gravada_por ?? 'sistema'}</span>
                </span>
              ),
            },
            { key: 'm', header: 'Metodologia', render: (row) => row.metodologia },
            {
              key: 'pl',
              header: 'PL final',
              numeric: true,
              render: (row) => formatCurrency(row.resumo.pl_final),
            },
            {
              key: 'tir',
              header: 'TIR',
              numeric: true,
              render: (row) => pct(row.resumo.tir_fundo_aa),
            },
            { key: 'nota', header: 'Nota', render: (row) => row.nota ?? '' },
          ]}
        />
        <p className="mt-3 text-caption text-ink-mute">Clique numa versão para vê-la.</p>
      </Card>
      {detail.versoes.length > 1 && va && vb ? (
        <Card title="Comparar versões">
          <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Versão A">
              <Select value={a} onChange={(event) => setA(Number(event.target.value))}>
                {numbers.map((n) => (
                  <option key={n} value={n}>
                    Versão {n}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Versão B">
              <Select value={b} onChange={(event) => setB(Number(event.target.value))}>
                {numbers.map((n) => (
                  <option key={n} value={n}>
                    Versão {n}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <DataTable
            caption="Comparação entre versões"
            rows={COMPARE_ROWS}
            getRowKey={(row) => row.label}
            columns={[
              { key: 'l', header: 'Indicador', render: (row) => row.label },
              {
                key: 'a',
                header: `Versão ${a}`,
                numeric: true,
                render: (row) => row.format(row.pick(va.resumo)),
              },
              {
                key: 'b',
                header: `Versão ${b}`,
                numeric: true,
                render: (row) => row.format(row.pick(vb.resumo)),
              },
            ]}
          />
        </Card>
      ) : null}
    </div>
  );
}

function PremissasTab({
  detail,
  methodologies,
  canSave,
  onPreview,
  onSaved,
}: {
  detail: Detail;
  methodologies: Methodology[];
  canSave: boolean;
  onPreview: (preview: { projection: Projection; methodology: string } | null) => void;
  onSaved: () => void;
}) {
  const current = methodologies.find((m) => m.atual)?.id ?? detail.metodologia;
  const [draft, setDraft] = useState<Premissas>(detail.premissas);
  const [methodology, setMethodology] = useState(detail.metodologia);
  const [note, setNote] = useState('');
  const [state, setState] = useState<{ busy: boolean; error: string | null; info: string | null }>({
    busy: false,
    error: null,
    info: null,
  });
  const editable = canSave && !detail.arquivada;

  const preview = async () => {
    setState({ busy: true, error: null, info: null });
    try {
      const projection = await runPreview(draft, methodology);
      onPreview({ projection, methodology });
      setState({ busy: false, error: null, info: 'Prévia calculada: veja na aba Resultado.' });
    } catch (error) {
      setState({ busy: false, error: errorText(error, 'Não foi possível calcular.'), info: null });
    }
  };
  const save = async () => {
    setState({ busy: true, error: null, info: null });
    try {
      await saveVersion(detail.id, draft, methodology, note);
      setNote('');
      onPreview(null);
      onSaved();
    } catch (error) {
      setState({ busy: false, error: errorText(error, 'A versão não foi salva.'), info: null });
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <AssumptionsForm value={draft} onChange={setDraft} disabled={!editable} />
      <Card title="Calcular e salvar">
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field
              label="Metodologia do motor"
              hint={methodologies.find((m) => m.id === methodology)?.descricao}
            >
              <Select value={methodology} onChange={(event) => setMethodology(event.target.value)}>
                {methodologies.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.id}
                    {m.id === current ? ' (atual)' : ''}
                  </option>
                ))}
              </Select>
            </Field>
            {editable ? (
              <Field label="Nota da versão" hint="Opcional: o que mudou e por quê.">
                <TextInput value={note} onChange={(event) => setNote(event.target.value)} />
              </Field>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button disabled={state.busy} onClick={() => void preview()}>
              Calcular prévia
            </Button>
            {editable ? (
              <Button variant="primary" disabled={state.busy} onClick={() => void save()}>
                Salvar como versão {(detail.versoes[0]?.numero ?? 0) + 1}
              </Button>
            ) : null}
          </div>
          {state.info ? <p className="text-body-md text-ink-secondary">{state.info}</p> : null}
          {state.error ? (
            <p role="alert" className="text-body-md text-destructive">
              {state.error}
            </p>
          ) : null}
          {!canSave ? (
            <p className="text-caption text-ink-mute">
              Seu papel calcula a prévia, mas não salva versão.
            </p>
          ) : null}
        </div>
      </Card>
    </div>
  );
}

/**
 * A simulação aberta: o resumo, e as abas Resultado, Premissas e Versões. A prévia roda o motor
 * sem gravar; salvar cria uma versão nova (a anterior fica).
 */
export function SimulationDetail({
  id,
  tab,
  tabHref,
  methodologies,
  canSave,
  onChanged,
}: {
  id: string;
  tab: ProductTab;
  tabHref: (tab: ProductTab) => string;
  methodologies: Methodology[];
  canSave: boolean;
  onChanged: () => void;
}) {
  const [version, setVersion] = useState<number | null>(null);
  const [reload, setReload] = useState(0);
  const [preview, setPreview] = useState<{ projection: Projection; methodology: string } | null>(
    null
  );
  const [archiveError, setArchiveError] = useState<string | null>(null);
  const remote = useRemote(`${id}|${version ?? ''}#${reload}`, loadDetail);

  if (!remote || remote.status === 'loading') return <LoadingSkeleton variant="page" rows={6} />;
  if (remote.status === 'error')
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  const detail = remote.data;
  const latest = detail.versoes[0]?.numero ?? detail.versao;

  const toggleArchive = async () => {
    setArchiveError(null);
    try {
      await setArchived(detail.id, !detail.arquivada);
      setReload((n) => n + 1);
      onChanged();
    } catch (error) {
      setArchiveError(errorText(error, 'Não foi possível mudar o arquivamento.'));
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <Card
        title={detail.nome}
        description={`Versão ${detail.versao} de ${latest} · metodologia ${detail.metodologia} · criada em ${formatDate(detail.criada_em.slice(0, 10))}${detail.criada_por ? ` por ${detail.criada_por}` : ''}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Pill>{detail.tipo}</Pill>
            {detail.origem === 'sistema_anterior' ? (
              <Pill tone="gold">Sistema anterior</Pill>
            ) : null}
            {detail.arquivada ? <Pill>Arquivada</Pill> : null}
            {canSave ? (
              <Button size="sm" variant="ghost" onClick={() => void toggleArchive()}>
                {detail.arquivada ? 'Desarquivar' : 'Arquivar'}
              </Button>
            ) : null}
          </div>
        }
      >
        {detail.versao !== latest ? (
          <p className="text-body-md text-ink-secondary">
            Vendo uma versão antiga.{' '}
            <button
              type="button"
              className="text-primary underline-offset-2 hover:underline"
              onClick={() => setVersion(null)}
            >
              Voltar à última
            </button>
          </p>
        ) : null}
        {archiveError ? (
          <p role="alert" className="text-body-md text-destructive">
            {archiveError}
          </p>
        ) : null}
      </Card>

      <Tabs
        label="Simulação"
        activeId={tab}
        items={PRODUCT_TABS.map((item) => ({
          id: item.id,
          label: item.label,
          href: tabHref(item.id),
        }))}
      />

      {tab === 'resultado' ? (
        <div className="flex flex-col gap-4">
          {preview ? (
            <p
              role="status"
              className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-canvas-cream px-4 py-3 text-body-md text-ink"
            >
              <span>
                Prévia não salva, com a metodologia {preview.methodology}. Salve na aba Premissas
                para virar versão.
              </span>
              <Button size="sm" variant="ghost" onClick={() => setPreview(null)}>
                Descartar prévia
              </Button>
            </p>
          ) : null}
          <ProjectionView projection={preview?.projection ?? detail.projecao} />
        </div>
      ) : null}
      {tab === 'premissas' ? (
        <PremissasTab
          key={`${detail.id}|${detail.versao}`}
          detail={detail}
          methodologies={methodologies}
          canSave={canSave}
          onPreview={setPreview}
          onSaved={() => {
            setVersion(null);
            setReload((n) => n + 1);
            onChanged();
          }}
        />
      ) : null}
      {tab === 'versoes' ? <VersionsTab detail={detail} onView={(n) => setVersion(n)} /> : null}
    </div>
  );
}

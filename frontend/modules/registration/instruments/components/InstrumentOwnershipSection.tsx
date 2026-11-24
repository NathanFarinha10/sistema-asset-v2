'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DataTable } from '@/shared/components/ui/DataTable';
import { DateInput, Field, Select, TextInput } from '@/shared/components/ui/Field';
import { FactList, PanelSection } from '@/shared/components/ui/FactList';
import { Modal } from '@/shared/components/ui/Modal';
import { SearchPicker } from '@/shared/components/ui/SearchPicker';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { formatDate } from '@/shared/utils/format';

import type { InstrumentOwnership } from '../schemas/ownership.schemas';
import {
  getInstrumentOwnership,
  searchInstruments,
  updateInstrumentOwnership,
} from '../services/instrument.service';
import { CATEGORY_LABELS, SOURCE_LABELS, type InstrumentCategory } from '../types/instrument.types';
import {
  draftSum,
  emptyHolder,
  flattenHoldings,
  formatStake,
  toDrafts,
  toPayload,
  type HolderDraft,
} from '../utils/ownershipView';

const loadOwnership = (key: string) => getInstrumentOwnership(key.split('#')[0]);

const categoryLabel = (category: string) =>
  category in CATEGORY_LABELS ? CATEGORY_LABELS[category as InstrumentCategory] : category;

function OwnershipModal({
  instrumentId,
  instrumentName,
  ownership,
  onClose,
  onSaved,
}: {
  instrumentId: string;
  instrumentName: string;
  ownership: InstrumentOwnership;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [drafts, setDrafts] = useState<HolderDraft[]>(() => {
    const current = toDrafts(ownership);
    return current.length > 0 ? current : [emptyHolder()];
  });
  const [from, setFrom] = useState('');
  const [reason, setReason] = useState('');
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });
  const sum = draftSum(drafts);
  const change = (index: number, patch: Partial<HolderDraft>) =>
    setDrafts((rows) => rows.map((row, i) => (i === index ? { ...row, ...patch } : row)));

  const submit = async () => {
    const checked = toPayload(drafts);
    if (!checked.ok) {
      setState({ busy: false, error: checked.message });
      return;
    }
    setState({ busy: true, error: null });
    try {
      await updateInstrumentOwnership(instrumentId, {
        socios: checked.payload,
        vigente_desde: from || null,
        motivo: reason.trim() || null,
      });
      onSaved();
    } catch (error) {
      setState({
        busy: false,
        error: error instanceof Error ? error.message : 'O quadro não foi salvo.',
      });
    }
  };

  return (
    <Modal
      title="Editar quadro societário"
      subtitle={`${instrumentName}: a lista abaixo substitui o quadro que vale; o anterior fica no histórico.`}
      open
      onClose={onClose}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={state.busy}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={() => void submit()} disabled={state.busy}>
            {state.busy ? 'Salvando…' : 'Salvar'}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-5">
        <div className="flex flex-col gap-4">
          {drafts.map((draft, index) => (
            <fieldset
              key={index}
              className="grid grid-cols-1 gap-3 rounded-lg border border-hairline p-3 sm:grid-cols-[10rem_1fr_7rem_auto] sm:items-end"
            >
              <legend className="px-1 text-caption text-ink-mute">Sócio {index + 1}</legend>
              <Field label="O sócio é">
                <Select
                  value={draft.mode}
                  onChange={(event) =>
                    change(index, { mode: event.target.value === 'name' ? 'name' : 'instrument' })
                  }
                >
                  <option value="instrument">Instrumento do cadastro</option>
                  <option value="name">Só um nome (de fora)</option>
                </Select>
              </Field>
              {draft.mode === 'instrument' ? (
                <div className="flex flex-col gap-1.5">
                  <span className="text-body-md font-medium text-ink-secondary">Instrumento</span>
                  <SearchPicker
                    label="Buscar o sócio no cadastro"
                    placeholder="Nome ou código"
                    value={draft.instrument}
                    search={searchInstruments}
                    emptyMessage="Nenhum instrumento com esse termo."
                    onChange={(instrument) => change(index, { instrument })}
                  />
                </div>
              ) : (
                <Field label="Nome do sócio">
                  <TextInput
                    value={draft.name}
                    maxLength={200}
                    onChange={(event) => change(index, { name: event.target.value })}
                  />
                </Field>
              )}
              <Field label="Participação (%)">
                <TextInput
                  className="tnum"
                  inputMode="decimal"
                  value={draft.pct}
                  onChange={(event) => change(index, { pct: event.target.value })}
                />
              </Field>
              <Button
                variant="ghost"
                size="sm"
                aria-label={`Tirar o sócio ${index + 1}`}
                onClick={() => setDrafts((rows) => rows.filter((_, i) => i !== index))}
              >
                Tirar
              </Button>
            </fieldset>
          ))}
          <div className="flex items-center justify-between gap-3">
            <Button size="sm" onClick={() => setDrafts((rows) => [...rows, emptyHolder()])}>
              Acrescentar sócio
            </Button>
            <p className="tnum text-caption text-ink-mute">
              Soma informada: {formatStake(Math.round(sum * 10_000) / 10_000)}
            </p>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Vale a partir de" hint="Em branco, a partir de agora.">
            <DateInput value={from} onChange={(event) => setFrom(event.target.value)} />
          </Field>
          <Field label="Motivo" hint="Ex.: diluição por aporte, correção da fonte.">
            <TextInput
              value={reason}
              maxLength={500}
              onChange={(event) => setReason(event.target.value)}
            />
          </Field>
        </div>
        <p className="text-caption text-ink-mute">
          Sem percentual, o sócio entra como &quot;não informado&quot;, nunca como zero. A soma não
          pode passar de 100%.
        </p>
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
 * A aba Participação da ficha do instrumento (pacote real-estate-equity): quem detém o instrumento
 * e quanto, o que ele detém (a cadeia para baixo, com o percentual efetivo de cada nível) e o
 * histórico das trocas do quadro. O percentual efetivo some onde um degrau não tem percentual:
 * ausente nunca vale zero.
 */
export function InstrumentOwnershipSection({
  instrumentId,
  instrumentName,
  canEdit,
}: {
  instrumentId: string;
  instrumentName: string;
  canEdit: boolean;
}) {
  const [version, setVersion] = useState(0);
  const [editing, setEditing] = useState(false);
  const remote = useRemote(`${instrumentId}#${version}`, loadOwnership);
  if (!remote || remote.status === 'loading') return <LoadingSkeleton variant="page" rows={4} />;
  if (remote.status === 'error')
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  const ownership = remote.data;
  const { quadro } = ownership;
  const rows = flattenHoldings(ownership.detem);
  const hasQuadro = quadro.socios.length > 0;

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-caption text-ink-mute">
          {hasQuadro && quadro.vigente_desde
            ? `Quadro valendo desde ${formatDate(quadro.vigente_desde)}.`
            : 'Nenhum quadro societário registrado.'}
        </p>
        {canEdit ? (
          <Button size="sm" onClick={() => setEditing(true)}>
            {hasQuadro ? 'Editar quadro' : 'Registrar quadro'}
          </Button>
        ) : null}
      </div>

      <PanelSection title="Quem detém este instrumento">
        <DataTable
          caption="Sócios diretos do instrumento"
          rows={quadro.socios}
          getRowKey={(row) => `${row.instrumento_id ?? 'nome'}|${row.nome}`}
          maxHeight={320}
          emptyMessage="Sem sócios registrados."
          columns={[
            {
              key: 'socio',
              header: 'Sócio',
              render: (row) => (
                <span className="flex flex-col">
                  <span>{row.nome ?? 'Instrumento sem nome vigente'}</span>
                  <span className="text-caption text-ink-mute">
                    {row.instrumento_id
                      ? `No cadastro${row.categoria ? ` · ${categoryLabel(row.categoria)}` : ''}`
                      : 'De fora do cadastro'}
                  </span>
                </span>
              ),
            },
            {
              key: 'pct',
              header: 'Participação direta',
              numeric: true,
              render: (row) =>
                row.percentual === null ? (
                  <span className="text-ink-mute">Não informado</span>
                ) : (
                  formatStake(row.percentual)
                ),
            },
          ]}
        />
        {hasQuadro ? (
          <FactList
            items={[
              [
                'Soma informada',
                <span key="s" className="tnum">
                  {formatStake(quadro.soma)}
                </span>,
              ],
              [
                quadro.falta_para_100 === null ? 'Sem percentual' : 'Falta para 100%',
                quadro.falta_para_100 === null ? (
                  `${quadro.sem_percentual} sócio${quadro.sem_percentual === 1 ? '' : 's'}`
                ) : (
                  <span key="f" className="tnum">
                    {formatStake(quadro.falta_para_100)}
                  </span>
                ),
              ],
              ['Fonte', quadro.fonte ? (SOURCE_LABELS[quadro.fonte] ?? quadro.fonte) : null],
              ['Observação', quadro.observacao],
            ]}
          />
        ) : null}
      </PanelSection>

      {rows.length > 0 ? (
        <PanelSection title="O que este instrumento detém">
          <DataTable
            caption="Cadeia de participações abaixo deste instrumento"
            rows={rows}
            getRowKey={(row) => row.key}
            maxHeight={420}
            columns={[
              {
                key: 'nome',
                header: 'Instrumento',
                render: (row) => (
                  <span style={{ paddingLeft: `${row.depth * 16}px` }}>
                    {row.node.nome ?? 'Instrumento sem nome vigente'}
                  </span>
                ),
              },
              {
                key: 'direta',
                header: 'Direta',
                numeric: true,
                render: (row) =>
                  row.node.percentual === null ? (
                    <span className="text-ink-mute">Não informado</span>
                  ) : (
                    formatStake(row.node.percentual)
                  ),
              },
              {
                key: 'efetiva',
                header: 'Efetiva',
                numeric: true,
                render: (row) =>
                  row.node.percentual_efetivo === null ? (
                    <span
                      className="text-ink-mute"
                      title="Algum degrau da cadeia não tem percentual"
                    >
                      Incompleta
                    </span>
                  ) : (
                    formatStake(row.node.percentual_efetivo)
                  ),
              },
            ]}
          />
          <p className="text-caption text-ink-mute">
            A participação efetiva é o produto dos percentuais ao longo do caminho; fica incompleta
            onde um degrau não tem percentual.
          </p>
        </PanelSection>
      ) : null}

      {ownership.historico.length > 1 || (ownership.historico.length === 1 && !hasQuadro) ? (
        <PanelSection title="Histórico do quadro">
          <DataTable
            caption="Trocas do quadro societário"
            rows={ownership.historico}
            getRowKey={(row) => row.id}
            maxHeight={280}
            columns={[
              {
                key: 'desde',
                header: 'Vale desde',
                numeric: true,
                render: (row) => formatDate(row.vigente_desde),
              },
              {
                key: 'socios',
                header: 'Sócios',
                numeric: true,
                render: (row) => row.socios,
              },
              {
                key: 'fonte',
                header: 'Fonte',
                render: (row) => SOURCE_LABELS[row.fonte] ?? row.fonte,
              },
              { key: 'por', header: 'Registrado por', render: (row) => row.registrado_por },
              { key: 'obs', header: 'Motivo', render: (row) => row.observacao },
            ]}
          />
        </PanelSection>
      ) : null}

      {editing ? (
        <OwnershipModal
          instrumentId={instrumentId}
          instrumentName={instrumentName}
          ownership={ownership}
          onClose={() => setEditing(false)}
          onSaved={() => {
            setEditing(false);
            setVersion((v) => v + 1);
          }}
        />
      ) : null}
    </div>
  );
}

'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DataTable } from '@/shared/components/ui/DataTable';
import { Field, Select } from '@/shared/components/ui/Field';
import { Pill } from '@/shared/components/ui/Pill';
import { SearchBox } from '@/shared/components/ui/SearchBox';
import { CATEGORY_LABELS, vocabularyLabel } from '@/shared/config/instruments';
import { formatCnpj, formatDate, formatNumber } from '@/shared/utils/format';

import type { Classification } from '../schemas/classification.schemas';
import {
  endDeskOverride,
  endFundClassification,
  endInstrumentClassification,
  setCategoryDefault,
  setDeskOverride,
  setFundClassification,
  setInstrumentClassification,
} from '../services/classification.service';
import { assetClassOptions, nodeLabel, ORIGIN_LABELS } from '../utils/classificationView';

import { useAction } from './useAction';

interface SectionProps {
  data: Classification;
  canEdit: boolean;
  onChanged: () => void;
}

const normalize = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

function ErrorLine({ error }: { error: string | null }) {
  return error ? (
    <p role="alert" className="text-body-md text-destructive">
      {error}
    </p>
  ) : null;
}

/** A subclasse padrão de cada categoria de instrumento (o ativo pode ter exceção). */
export function CategoryDefaultsSection({ data, canEdit, onChanged }: SectionProps) {
  const action = useAction(onChanged);
  const options = assetClassOptions(data.nos);
  const categories = [
    ...new Set([...Object.keys(CATEGORY_LABELS), ...data.padroes.map((p) => p.categoria)]),
  ];
  const rows = categories.map((categoria) => ({
    categoria,
    no_id: data.padroes.find((p) => p.categoria === categoria)?.no_id ?? '',
    ativos: data.ativos.filter((a) => a.categoria === categoria).length,
  }));
  return (
    <div className="flex flex-col gap-3">
      <DataTable
        caption="Classe de ativo padrão por categoria"
        rows={rows}
        getRowKey={(row) => row.categoria}
        density="dense"
        columns={[
          {
            key: 'categoria',
            header: 'Categoria',
            render: (row) => vocabularyLabel(CATEGORY_LABELS, row.categoria),
          },
          {
            key: 'ativos',
            header: 'Ativos',
            numeric: true,
            render: (row) => formatNumber(row.ativos),
          },
          {
            key: 'padrao',
            header: 'Classe de ativo padrão',
            render: (row) => (
              <Select
                aria-label={`Classe de ativo padrão de ${vocabularyLabel(CATEGORY_LABELS, row.categoria)}`}
                className="h-8 min-h-8 py-0"
                value={row.no_id}
                disabled={!canEdit || action.busy}
                onChange={(e) =>
                  void action.run(() => setCategoryDefault(row.categoria, e.target.value || null))
                }
              >
                <option value="">Sem padrão</option>
                {options.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
              </Select>
            ),
          },
        ]}
      />
      <ErrorLine error={action.error} />
    </div>
  );
}

/** Cada ativo com a classe de ativo que resulta, de onde ela veio, e a exceção. */
export function AssetsSection({ data, canEdit, onChanged }: SectionProps) {
  const [search, setSearch] = useState('');
  const action = useAction(onChanged);
  const options = assetClassOptions(data.nos);
  const term = normalize(search);
  const rows = data.ativos
    .filter((a) => !term || normalize(a.nome).includes(term))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  const exceptionOf = (id: string) =>
    data.excecoes.find((e) => e.instrumento_id === id && e.eixo === 'classe_de_ativo') ?? null;
  return (
    <div className="flex flex-col gap-3">
      <SearchBox
        initial={search}
        onSubmit={setSearch}
        hint="Parte do nome"
        placeholder="Ex.: RECD11"
      />
      <DataTable
        caption="Ativos e a classe de ativo de cada um"
        rows={rows}
        getRowKey={(row) => row.id}
        density="dense"
        maxHeight={560}
        columns={[
          {
            key: 'ativo',
            header: 'Ativo',
            render: (row) => (
              <span className="flex flex-col">
                <span>{row.nome}</span>
                <span className="text-caption text-ink-mute">
                  {vocabularyLabel(CATEGORY_LABELS, row.categoria)}
                </span>
              </span>
            ),
          },
          {
            key: 'classe',
            header: 'Classe de ativo',
            render: (row) => (
              <span className="flex flex-col">
                <span>{nodeLabel(data.nos, row.classe_de_ativo_id)}</span>
                {row.origem ? (
                  <span className="text-caption text-ink-mute">{ORIGIN_LABELS[row.origem]}</span>
                ) : (
                  <span className="text-caption text-overdue">Sem padrão nem exceção</span>
                )}
              </span>
            ),
          },
          ...(canEdit
            ? [
                {
                  key: 'excecao',
                  header: 'Exceção',
                  render: (row: Classification['ativos'][number]) => {
                    const exception = exceptionOf(row.id);
                    return (
                      <span className="flex flex-wrap items-center gap-2">
                        <Select
                          aria-label={`Exceção de classe de ativo de ${row.nome}`}
                          className="h-8 min-h-8 w-64 py-0"
                          value={exception?.no_id ?? ''}
                          disabled={action.busy}
                          onChange={(e) => {
                            const nodeId = e.target.value;
                            void action.run(() =>
                              nodeId
                                ? setInstrumentClassification({
                                    instrumento_id: row.id,
                                    eixo: 'classe_de_ativo',
                                    no_id: nodeId,
                                  })
                                : exception
                                  ? endInstrumentClassification(exception.id)
                                  : Promise.resolve()
                            );
                          }}
                        >
                          <option value="">Segue o padrão</option>
                          {options.map((o) => (
                            <option key={o.id} value={o.id}>
                              {o.label}
                            </option>
                          ))}
                        </Select>
                      </span>
                    );
                  },
                },
              ]
            : []),
        ]}
      />
      <ErrorLine error={action.error} />
    </div>
  );
}

/** O mandato de cada fundo na classe de ativo, ao lado do tipo ANBIMA. */
export function FundMandatesSection({ data, canEdit, onChanged }: SectionProps) {
  const action = useAction(onChanged);
  const options = assetClassOptions(data.nos);
  const mandateOf = (fundId: string) =>
    data.mandatos.find(
      (m) => m.fundo_id === fundId && m.classe_id === null && m.eixo === 'classe_de_ativo'
    ) ?? null;
  return (
    <div className="flex flex-col gap-3">
      <DataTable
        caption="Mandato dos fundos"
        rows={[...data.fundos].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))}
        getRowKey={(row) => row.id}
        density="dense"
        columns={[
          {
            key: 'fundo',
            header: 'Fundo',
            render: (row) => (
              <span className="flex flex-col">
                <span>{row.nome}</span>
                <span className="tnum text-caption text-ink-mute">{formatCnpj(row.cnpj)}</span>
              </span>
            ),
          },
          {
            key: 'anbima',
            header: 'Tipo ANBIMA',
            render: (row) => (row.tipo_anbima ? <Pill>{row.tipo_anbima}</Pill> : '—'),
          },
          {
            key: 'mandato',
            header: 'Classe de ativo do mandato',
            render: (row) => {
              const mandate = mandateOf(row.id);
              return (
                <Select
                  aria-label={`Classe de ativo do mandato de ${row.nome}`}
                  className="h-8 min-h-8 w-64 py-0"
                  value={mandate?.no_id ?? ''}
                  disabled={!canEdit || action.busy}
                  onChange={(e) => {
                    const nodeId = e.target.value;
                    void action.run(() =>
                      nodeId
                        ? setFundClassification({
                            fundo_id: row.id,
                            eixo: 'classe_de_ativo',
                            no_id: nodeId,
                          })
                        : mandate
                          ? endFundClassification(mandate.id)
                          : Promise.resolve()
                    );
                  }}
                >
                  <option value="">Não classificado</option>
                  {options.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.label}
                    </option>
                  ))}
                </Select>
              );
            },
          },
        ]}
      />
      <ErrorLine error={action.error} />
    </div>
  );
}

/** As exceções de mesa: o ativo que, neste fundo, é de outra mesa que não a da regra. */
export function DeskOverridesSection({ data, canEdit, onChanged }: SectionProps) {
  const [pick, setPick] = useState({ fundo_id: '', instrumento_id: '', mesa_id: '' });
  const action = useAction(() => {
    setPick({ fundo_id: '', instrumento_id: '', mesa_id: '' });
    onChanged();
  });
  const fundName = (id: string) => data.fundos.find((f) => f.id === id)?.nome ?? id;
  const assetName = (id: string) => data.ativos.find((a) => a.id === id)?.nome ?? id;
  const deskName = (id: string) => data.mesas.find((m) => m.id === id)?.nome ?? id;
  const assets = [...data.ativos].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  return (
    <div className="flex flex-col gap-4">
      <DataTable
        caption="Exceções de mesa por posição"
        rows={data.excecoes_de_mesa}
        getRowKey={(row) => row.id}
        density="dense"
        emptyMessage="Nenhuma exceção: toda posição segue a regra da classe de ativo."
        columns={[
          { key: 'fundo', header: 'Fundo', render: (row) => fundName(row.fundo_id) },
          { key: 'ativo', header: 'Ativo', render: (row) => assetName(row.instrumento_id) },
          { key: 'mesa', header: 'Mesa', render: (row) => deskName(row.mesa_id) },
          {
            key: 'desde',
            header: 'Desde',
            numeric: true,
            render: (row) => formatDate(row.inicio),
          },
          ...(canEdit
            ? [
                {
                  key: 'acao',
                  header: '',
                  render: (row: Classification['excecoes_de_mesa'][number]) => (
                    <Button
                      variant="ghost"
                      disabled={action.busy}
                      aria-label={`Tirar a exceção de ${assetName(row.instrumento_id)} em ${fundName(row.fundo_id)}`}
                      onClick={() => void action.run(() => endDeskOverride(row.id))}
                    >
                      Tirar
                    </Button>
                  ),
                },
              ]
            : []),
        ]}
      />
      {canEdit ? (
        <div className="grid gap-3 md:grid-cols-[1fr_1fr_1fr_auto] md:items-end">
          <Field label="Fundo">
            <Select
              value={pick.fundo_id}
              onChange={(e) => setPick({ ...pick, fundo_id: e.target.value })}
            >
              <option value="">Escolha</option>
              {data.fundos.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.nome}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Ativo">
            <Select
              value={pick.instrumento_id}
              onChange={(e) => setPick({ ...pick, instrumento_id: e.target.value })}
            >
              <option value="">Escolha</option>
              {assets.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.nome}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Mesa neste fundo">
            <Select
              value={pick.mesa_id}
              onChange={(e) => setPick({ ...pick, mesa_id: e.target.value })}
            >
              <option value="">Escolha</option>
              {data.mesas.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.nome}
                </option>
              ))}
            </Select>
          </Field>
          <Button
            variant="secondary"
            disabled={action.busy || !pick.fundo_id || !pick.instrumento_id || !pick.mesa_id}
            onClick={() => void action.run(() => setDeskOverride(pick))}
          >
            Pôr exceção
          </Button>
        </div>
      ) : null}
      <ErrorLine error={action.error} />
    </div>
  );
}

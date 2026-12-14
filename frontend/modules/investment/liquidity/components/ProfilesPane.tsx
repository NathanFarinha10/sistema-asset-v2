'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DataTable, type DataTableColumn } from '@/shared/components/ui/DataTable';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { formatCurrency, formatDate } from '@/shared/utils/format';

import { useLastReady } from '../hooks/useLastReady';
import type { Profile, ShareHolding } from '../schemas/liquidity.schemas';
import { getProfiles } from '../services/liquidity.service';
import { termLabel } from '../utils/liquidity';

import { EndProfileModal } from './EndProfileModal';
import { ProfileModal } from './ProfileModal';
import { ToneBadge } from './ToneBadge';

const loadProfiles = () => getProfiles();

const ORIGIN_LABELS = { cadastro: 'cadastro', manual: 'ajuste' } as const;

/** O valor que vale e, embaixo dele, de onde vem: o cadastro do instrumento ou o ajuste feito aqui. */
function resolvedValue(
  value: number | null | undefined,
  origin: 'cadastro' | 'manual' | null | undefined,
  format: (value: number) => string
) {
  if (value === null || value === undefined) return null;
  return (
    <span className="flex flex-col items-end">
      <span>{format(value)}</span>
      {origin ? <span className="text-caption text-ink-mute">{ORIGIN_LABELS[origin]}</span> : null}
    </span>
  );
}

export interface ProfilesPaneProps {
  /** O nome do fundo: só as cotas que ele detém entram. */
  fundName: string;
  canWrite: boolean;
  version: number;
  onChanged: () => void;
}

/**
 * A liquidez das cotas e das ações que o fundo detém: o giro diário e o prazo de resgate vêm do
 * cadastro do instrumento (e, nas cotas de fundo cadastrado, do próprio fundo); o ajuste daqui
 * vale só quando o cadastro ainda não tem o dado.
 */
export function ProfilesPane({ fundName, canWrite, version, onChanged }: ProfilesPaneProps) {
  const remote = useRemote(`profiles#${version}`, loadProfiles);
  const catalog = useLastReady(remote);
  const [informing, setInforming] = useState<ShareHolding | null>(null);
  const [ending, setEnding] = useState<Profile | null>(null);

  if (!catalog && remote?.status === 'error') {
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  }
  if (!catalog) return <LoadingSkeleton variant="table" rows={6} />;

  const holdings = catalog.cotas_nas_carteiras.filter((row) => row.fundos.includes(fundName));
  const heldIds = new Set(holdings.map((row) => row.instrumento_id));
  const profiles = catalog.perfis.filter((row) => heldIds.has(row.instrumento_id));

  const holdingColumns: DataTableColumn<ShareHolding>[] = [
    { key: 'instrumento', header: 'Instrumento', render: (row) => row.instrumento },
    {
      key: 'valor',
      header: 'Valor nas carteiras',
      numeric: true,
      render: (row) => formatCurrency(row.valor_nas_carteiras),
    },
    {
      key: 'natureza',
      header: 'Tipo',
      render: (row) => (row.natureza === 'acao' ? 'Ação' : 'Cota'),
    },
    {
      key: 'giro',
      header: 'Giro diário',
      numeric: true,
      render: (row) => resolvedValue(row.giro_diario, row.origem_do_giro, formatCurrency),
    },
    {
      key: 'prazo',
      header: 'Prazo de resgate',
      numeric: true,
      render: (row) => resolvedValue(row.prazo_de_resgate, row.origem_do_prazo, termLabel),
    },
    {
      key: 'perfil',
      header: 'Situação',
      render: (row) =>
        row.tem_perfil ? null : <ToneBadge tone="soft">sem giro nem prazo</ToneBadge>,
    },
    ...(canWrite
      ? [
          {
            key: 'acao',
            header: 'Ação',
            render: (row: ShareHolding) => (
              <Button
                size="sm"
                variant="ghost"
                aria-label={`Ajustar o perfil de ${row.instrumento}`}
                onClick={() => setInforming(row)}
              >
                Ajustar
              </Button>
            ),
          },
        ]
      : []),
  ];

  const profileColumns: DataTableColumn<Profile>[] = [
    { key: 'instrumento', header: 'Instrumento', render: (row) => row.instrumento },
    {
      key: 'giro',
      header: 'Giro diário',
      numeric: true,
      render: (row) =>
        row.giro_diario === null || row.giro_diario === undefined
          ? null
          : formatCurrency(row.giro_diario),
    },
    {
      key: 'prazo',
      header: 'Prazo de resgate',
      numeric: true,
      render: (row) =>
        row.prazo_de_resgate === null || row.prazo_de_resgate === undefined
          ? null
          : termLabel(row.prazo_de_resgate),
    },
    { key: 'nota', header: 'Nota', render: (row) => row.nota },
    {
      key: 'origem',
      header: 'Origem',
      render: (row) => (row.origem === 'sistema_anterior' ? 'sistema anterior' : 'manual'),
    },
    {
      key: 'vigencia',
      header: 'Vigência',
      numeric: true,
      render: (row) =>
        `${formatDate(row.vigencia_desde)} – ${row.vigencia_ate ? formatDate(row.vigencia_ate) : 'vigente'}`,
    },
    { key: 'por', header: 'Por', render: (row) => row.encerrado_por ?? row.criado_por },
    ...(canWrite
      ? [
          {
            key: 'acao',
            header: 'Ação',
            render: (row: Profile) =>
              row.vigencia_ate === null || row.vigencia_ate === undefined ? (
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={`Encerrar o perfil de ${row.instrumento}`}
                  onClick={() => setEnding(row)}
                >
                  Encerrar
                </Button>
              ) : null,
          },
        ]
      : []),
  ];

  return (
    <div className="flex flex-col gap-6">
      <section aria-label="Cotas e ações nas carteiras" className="flex flex-col gap-3">
        <h4 className="text-heading-md text-ink-heading">Cotas e ações nas carteiras</h4>
        <p className="text-caption text-ink-mute">
          Giro e prazo são lidos do cadastro do instrumento, então valem para todos os fundos que o
          detêm. Onde faltam, preencha no cadastro; o ajuste daqui cobre só o intervalo até lá.
        </p>
        <DataTable<ShareHolding>
          caption="Cotas e ações que o fundo detém, com o giro e o prazo de resgate que a liquidez usa"
          rows={holdings}
          getRowKey={(row) => row.instrumento_id}
          maxHeight={420}
          emptyMessage="Este fundo não detém cotas nem ações."
          columns={holdingColumns}
        />
      </section>

      <section aria-label="Perfis de liquidez" className="flex flex-col gap-3">
        <h4 className="text-heading-md text-ink-heading">Perfis de liquidez</h4>
        <DataTable<Profile>
          caption="Perfis de liquidez cadastrados das cotas do fundo"
          rows={profiles}
          getRowKey={(row) => row.id}
          maxHeight={420}
          emptyMessage="Nenhum perfil cadastrado para as cotas do fundo."
          columns={profileColumns}
        />
      </section>

      {informing ? (
        <ProfileModal
          instrumentId={informing.instrumento_id}
          instrumentName={informing.instrumento}
          onClose={() => setInforming(null)}
          onDone={onChanged}
        />
      ) : null}
      {ending ? (
        <EndProfileModal profile={ending} onClose={() => setEnding(null)} onDone={onChanged} />
      ) : null}
    </div>
  );
}

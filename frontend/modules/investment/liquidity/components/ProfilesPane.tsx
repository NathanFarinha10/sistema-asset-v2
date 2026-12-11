'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DataTable, type DataTableColumn } from '@/shared/components/ui/DataTable';
import { Pill } from '@/shared/components/ui/Pill';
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

export interface ProfilesPaneProps {
  /** O nome do fundo: só as cotas que ele detém entram. */
  fundName: string;
  canWrite: boolean;
  version: number;
  onChanged: () => void;
}

/** O perfil de liquidez das cotas que o fundo detém: giro diário e prazo de resgate. */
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
      key: 'perfil',
      header: 'Tem perfil',
      render: (row) =>
        row.tem_perfil ? <Pill>com perfil</Pill> : <ToneBadge tone="soft">sem perfil</ToneBadge>,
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
                aria-label={`Informar perfil de ${row.instrumento}`}
                onClick={() => setInforming(row)}
              >
                {row.tem_perfil ? 'Atualizar perfil' : 'Informar perfil'}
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
      <p className="max-w-3xl text-body-md text-ink-secondary">
        O giro diário faz a cota desmontar aos poucos; o prazo de resgate a põe num dia. Prazo 0 é
        caixa de hoje. Sem os dois, a cota entra em 30 dias e a avaliação avisa.
      </p>

      <section aria-label="Cotas nas carteiras" className="flex flex-col gap-3">
        <h4 className="text-heading-md text-ink-heading">Cotas nas carteiras</h4>
        <DataTable<ShareHolding>
          caption="Cotas de outros fundos que o fundo detém e se têm perfil de liquidez"
          rows={holdings}
          getRowKey={(row) => row.instrumento_id}
          maxHeight={420}
          emptyMessage="Este fundo não detém cotas de outros fundos."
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

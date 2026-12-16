'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { FactList, PanelSection } from '@/shared/components/ui/FactList';
import { Pill } from '@/shared/components/ui/Pill';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { formatDate } from '@/shared/utils/format';

import type { FundDetail } from '../schemas/fund.schemas';
import type { FundFee } from '../schemas/fundExtras.schemas';
import { endFee, listFeeTypes, listFees } from '../services/fund.service';
import { FEE_BASE_LABELS } from '../types/fund.types';
import { feesOnlyInSheet } from '../utils/feeForm';

import { FeeDialog } from './FeeDialog';
import { FeeTypesDialog } from './FeeTypesDialog';

const loadFees = (key: string) => listFees(key.split('#')[0]);
const loadTypes = () => listFeeTypes();

function FeeRow({
  fee,
  canEdit,
  onChanged,
}: {
  fee: FundFee;
  canEdit: boolean;
  onChanged: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const end = async () => {
    if (!confirming) {
      setConfirming(true);
      setError(null);
      return;
    }
    try {
      await endFee(fee.id);
      setConfirming(false);
      onChanged();
    } catch (failure) {
      setConfirming(false);
      setError(failure instanceof Error ? failure.message : 'A taxa não foi encerrada.');
    }
  };
  return (
    <li className="flex flex-col gap-1 border-l-2 border-hairline pl-3">
      <div className="flex items-start justify-between gap-3">
        <div className={fee.vigente ? 'text-ink' : 'text-ink-mute'}>
          <span className="text-body-md">{fee.tipo.nome}</span>
          <Pill className="ml-2">{FEE_BASE_LABELS[fee.base] ?? fee.base}</Pill>
          {fee.classe ? (
            <Pill tone="tag" className="ml-1">
              Subclasse: {fee.classe.nome ?? '—'}
            </Pill>
          ) : null}
        </div>
        {canEdit && fee.vigente ? (
          <Button
            size="sm"
            variant={confirming ? 'destructive' : 'ghost'}
            onClick={() => void end()}
          >
            {confirming ? 'Confirmar: encerrar' : 'Encerrar'}
          </Button>
        ) : null}
      </div>
      <span className="tnum text-body-md text-ink-secondary">{fee.descricao}</span>
      {fee.observacoes ? (
        <span className="text-caption text-ink-mute">{fee.observacoes}</span>
      ) : null}
      <span className="tnum text-caption text-ink-mute">
        Desde {formatDate(fee.desde)}
        {fee.ate ? ` até ${formatDate(fee.ate)}` : ' · vigente'}
      </span>
      {error ? (
        <p role="alert" className="text-caption text-destructive">
          {error}
        </p>
      ) : null}
    </li>
  );
}

/**
 * O cronograma de taxas do fundo (27/11/2026): cada taxa com tipo, taxa ao ano, base (cota
 * patrimonial ou a mercado), mínimo mensal e condição dos primeiros meses, com vigência. Os tipos de
 * taxa são um catálogo que a pessoa amplia. A taxa normal de gestão, administração e custódia do
 * fundo é espelhada na ficha, de onde os cálculos de receita a leem por ora; só o que veio da carga
 * inicial (ou da estruturação) e ainda não está no cronograma aparece à parte.
 */
export function FeeSchedule({ fund, canEdit }: { fund: FundDetail; canEdit: boolean }) {
  const [version, setVersion] = useState(0);
  const [typesVersion, setTypesVersion] = useState(0);
  const [dialog, setDialog] = useState<'taxa' | 'tipos' | null>(null);
  const fees = useRemote(`${fund.id}#${version}`, loadFees);
  const types = useRemote(`tipos#${typesVersion}`, loadTypes);

  const changed = () => setVersion((v) => v + 1);
  const rows = fees?.status === 'ready' ? fees.data : [];
  const current = rows.filter((f) => f.vigente);
  const past = rows.filter((f) => !f.vigente);
  const activeTypes = types?.status === 'ready' ? types.data.filter((t) => t.ativo) : [];
  const classes = fund.classes.filter((c) => !c.encerrada).map((c) => ({ id: c.id, nome: c.nome }));
  const initialLoad = feesOnlyInSheet(fund.taxas, current);

  return (
    <>
      <PanelSection title="Cronograma de taxas">
        {fees?.status === 'loading' ? <LoadingSkeleton variant="page" rows={2} /> : null}
        {fees?.status === 'error' ? <ErrorState code={fees.code}>{fees.message}</ErrorState> : null}
        {fees?.status === 'ready' && current.length === 0 ? (
          <p className="text-body-md text-ink-mute">Nenhuma taxa registrada no cronograma.</p>
        ) : null}
        {current.length > 0 ? (
          <ul className="flex flex-col gap-4">
            {current.map((fee) => (
              <FeeRow key={fee.id} fee={fee} canEdit={canEdit} onChanged={changed} />
            ))}
          </ul>
        ) : null}
        {canEdit ? (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" disabled={activeTypes.length === 0} onClick={() => setDialog('taxa')}>
              Nova taxa
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setDialog('tipos')}>
              Tipos de taxa
            </Button>
          </div>
        ) : null}
      </PanelSection>
      {fees?.status === 'ready' && initialLoad.length > 0 ? (
        <PanelSection title="Taxas fora do cronograma">
          <FactList
            items={initialLoad.map(([name, value]) => [
              name,
              <span key={name} className="tnum">
                {value}
              </span>,
            ])}
          />
          <p className="text-caption text-ink-mute">
            Vieram da carga inicial ou da estruturação e ainda não estão no cronograma. Registre-as
            em Nova taxa para ganharem base, mínimo e vigência.
          </p>
        </PanelSection>
      ) : null}
      {past.length > 0 ? (
        <details className="text-caption text-ink-mute">
          <summary className="w-fit cursor-pointer">Encerradas ({past.length})</summary>
          <ul className="mt-3 flex flex-col gap-3">
            {past.map((fee) => (
              <FeeRow key={fee.id} fee={fee} canEdit={false} onChanged={changed} />
            ))}
          </ul>
        </details>
      ) : null}

      {dialog === 'taxa' ? (
        <FeeDialog
          fundId={fund.id}
          fundName={fund.nome.toUpperCase()}
          types={activeTypes}
          classes={classes}
          onClose={() => setDialog(null)}
          onSaved={() => {
            setDialog(null);
            changed();
          }}
        />
      ) : null}
      {dialog === 'tipos' ? (
        <FeeTypesDialog
          canEdit={canEdit}
          onClose={() => setDialog(null)}
          onChanged={() => setTypesVersion((v) => v + 1)}
        />
      ) : null}
    </>
  );
}

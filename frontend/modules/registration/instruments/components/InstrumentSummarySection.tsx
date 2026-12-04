'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';

import { FactList, PanelSection } from '@/shared/components/ui/FactList';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { DESKS } from '@/shared/config/navigation';
import { useRemote } from '@/shared/lib/useRemote';
import { formatCnpj } from '@/shared/utils/format';

import type { InstrumentDetail } from '../schemas/instrument.schemas';
import { getInstrumentProfile } from '../services/instrument.service';
import { CATEGORY_LABELS, IDENTIFIER_KIND_LABELS } from '../types/instrument.types';
import { formatProfileValue, summaryOf } from '../utils/profileView';

const loadProfile = (key: string) => getInstrumentProfile(key.split('#')[0]);

const deskLabel = (id: string) => DESKS.find((desk) => desk.id === id)?.label ?? id;

/** Os identificadores mais fortes primeiro: é por eles que a pessoa reconhece o papel. */
const KIND_ORDER = ['isin', 'cetip', 'ticker', 'selic_vencimento', 'matricula', 'rotulo_fonte'];
const IDENTIFIERS_SHOWN = 4;

function Identifiers({ instrument }: { instrument: InstrumentDetail }) {
  const sorted = [...instrument.identificadores].sort(
    (a, b) => KIND_ORDER.indexOf(a.tipo) - KIND_ORDER.indexOf(b.tipo)
  );
  if (sorted.length === 0) return <span className="text-overdue">Nenhum</span>;
  const rest = sorted.length - IDENTIFIERS_SHOWN;
  return (
    <ul className="flex flex-col gap-0.5">
      {sorted.slice(0, IDENTIFIERS_SHOWN).map((identifier) => (
        <li key={`${identifier.tipo}|${identifier.fonte}|${identifier.valor}`}>
          <span className="text-caption text-ink-mute">
            {IDENTIFIER_KIND_LABELS[identifier.tipo as keyof typeof IDENTIFIER_KIND_LABELS] ??
              identifier.tipo}{' '}
          </span>
          <span className="tnum">{identifier.valor}</span>
        </li>
      ))}
      {rest > 0 ? (
        <li className="text-caption text-ink-mute">e mais {rest} na aba Identificadores</li>
      ) : null}
    </ul>
  );
}

function Issuer({ instrument }: { instrument: InstrumentDetail }) {
  if (!instrument.emissor_cnpj) return <span className="text-ink-mute">Sem emissor</span>;
  return (
    <span className="flex flex-col gap-0.5">
      {instrument.emissor_nome ? <span>{instrument.emissor_nome}</span> : null}
      <span className="tnum text-ink-secondary">{formatCnpj(instrument.emissor_cnpj)}</span>
    </span>
  );
}

/** O que o papel é, em qualquer categoria: de onde vem a ficha antes dos campos do tipo. */
function GeneralInfo({ instrument }: { instrument: InstrumentDetail }) {
  const items: [string, ReactNode][] = [
    ['Categoria', CATEGORY_LABELS[instrument.categoria as keyof typeof CATEGORY_LABELS]],
    ['Mesa', deskLabel(instrument.mesa)],
    ['Emissor', <Issuer key="emissor" instrument={instrument} />],
    ['Identificadores', <Identifiers key="ids" instrument={instrument} />],
  ];
  if (instrument.observacoes) items.push(['Observações', instrument.observacoes]);
  return (
    <PanelSection title="Informações gerais">
      <FactList items={items} />
    </PanelSection>
  );
}

/** As informações essenciais do tipo de ativo, lidas da ficha por tipo (aba Características). */
function SpecificInfo({
  instrument,
  characteristicsHref,
}: {
  instrument: InstrumentDetail;
  characteristicsHref: string;
}) {
  const remote = useRemote(instrument.id, loadProfile);
  if (!remote || remote.status === 'loading') return <LoadingSkeleton variant="page" rows={3} />;
  if (remote.status === 'error') {
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  }
  const profile = remote.data;
  const summary = summaryOf(profile);
  if (summary.total === 0) return null;
  const missing = summary.total - summary.filled;
  const category =
    CATEGORY_LABELS[instrument.categoria as keyof typeof CATEGORY_LABELS] ?? instrument.categoria;
  const note =
    missing > 0
      ? `Faltam ${missing} de ${summary.total} informações essenciais deste tipo.`
      : 'Todas as informações essenciais deste tipo estão preenchidas.';
  const linkLabel = missing > 0 ? 'Preencher em Características' : 'Ver todas as características';
  return (
    <PanelSection title={`Informações específicas · ${category}`}>
      {summary.groups.map((group) => (
        <div key={group.id} className="flex flex-col gap-2">
          <h4 className="text-heading-sm text-ink-heading">{group.nome}</h4>
          <FactList
            items={group.campos.map((field) => {
              const value = profile.valores[field.chave];
              return [
                field.nome,
                value === undefined ? null : (
                  <span key={field.chave} className="tnum">
                    {formatProfileValue(field, value)}
                  </span>
                ),
              ];
            })}
          />
        </div>
      ))}
      <p className="text-caption text-ink-mute">
        {note}{' '}
        <Link
          className="text-primary underline-offset-2 hover:underline"
          href={characteristicsHref}
        >
          {linkLabel}
        </Link>
      </p>
    </PanelSection>
  );
}

/**
 * Aba Resumo da ficha do ativo (pedido do usuário de 3/12/2026): primeiro as informações
 * gerais, depois as específicas do tipo (de crédito, ação, cota de fundo…), só o essencial. O
 * resto, e a edição, ficam em Características.
 */
export function InstrumentSummarySection({
  instrument,
  characteristicsHref,
}: {
  instrument: InstrumentDetail;
  characteristicsHref: string;
}) {
  return (
    <div className="flex flex-col gap-8">
      <GeneralInfo instrument={instrument} />
      <SpecificInfo instrument={instrument} characteristicsHref={characteristicsHref} />
    </div>
  );
}

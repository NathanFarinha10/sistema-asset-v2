'use client';

import Link from 'next/link';
import { useState, type ReactNode } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DataTable, type DataTableColumn } from '@/shared/components/ui/DataTable';
import { FactList } from '@/shared/components/ui/FactList';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { StatusSeal } from '@/shared/components/ui/StatusSeal';
import { useRemote } from '@/shared/lib/useRemote';
import { formatCurrency, formatDate } from '@/shared/utils/format';

import { useLastReady } from '../hooks/useLastReady';
import type { Holder, Movement, RoleWithoutPosition } from '../schemas/liabilities.schemas';
import { getClassDetail } from '../services/liabilities.service';
import {
  formatHhi,
  formatInstant,
  formatPct,
  formatQuota,
  formatShares,
  partialCoverageText,
  personHref,
} from '../utils/liabilities';

import { AnnulModal } from './AnnulModal';
import { ToneBadge } from './ToneBadge';

/** A chave (`<classe>#<versão>#<data>`) leva tudo o que define o recurso. */
const loadClass = (key: string) => {
  const [classId = '', , asOf = ''] = key.split('#');
  return getClassDetail(classId, asOf || null);
};

const SOURCE_LABELS: Record<string, string> = { manual: 'Manual' };

const LINK_CLASS =
  'text-primary underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';

function HolderName({ item, canOpen }: { item: Holder | RoleWithoutPosition; canOpen: boolean }) {
  if (canOpen && item.pessoa_id) {
    return (
      <Link className={LINK_CLASS} href={personHref(item.pessoa_id)}>
        {item.nome}
      </Link>
    );
  }
  return <span>{item.nome}</span>;
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3" aria-label={title}>
      <h4 className="text-body-md font-medium text-ink-heading">{title}</h4>
      {children}
    </section>
  );
}

export interface ClassDetailProps {
  classId: string;
  asOf: string | null;
  version: number;
  canWrite: boolean;
  onClose: () => void;
  onChanged: () => void;
}

/** A classe aberta: resumo da concentração, cotistas, papéis sem posição e movimentações. */
export function ClassDetail({
  classId,
  asOf,
  version,
  canWrite,
  onClose,
  onChanged,
}: ClassDetailProps) {
  const [annulling, setAnnulling] = useState<Movement | null>(null);
  const remote = useRemote(`${classId}#${version}#${asOf ?? ''}`, loadClass);
  const detail = useLastReady(remote);
  const current = detail && detail.classe_id === classId ? detail : null;

  if (!current) {
    if (remote?.status === 'error') {
      return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
    }
    return <LoadingSkeleton variant="table" rows={6} />;
  }

  const seesNames = current.ve_nomes;
  const partial = partialCoverageText(current);

  const holderColumns: DataTableColumn<Holder>[] = [
    {
      key: 'nome',
      header: 'Cotista',
      render: (row) => <HolderName item={row} canOpen={seesNames} />,
    },
    ...(seesNames
      ? ([
          { key: 'documento', header: 'Documento', numeric: true, render: (row) => row.documento },
          { key: 'distribuidor', header: 'Distribuidor', render: (row) => row.distribuidor },
          { key: 'conta', header: 'Conta', numeric: true, render: (row) => row.conta },
          {
            key: 'perfil',
            header: 'Perfil',
            render: (row) =>
              [row.perfil_investidor, row.suitability].filter(Boolean).join(' · ') || null,
          },
        ] satisfies DataTableColumn<Holder>[])
      : []),
    {
      key: 'cotas',
      header: 'Cotas',
      numeric: true,
      render: (row) => (
        <span className="inline-flex items-center gap-2">
          {formatShares(row.cotas)}
          <StatusSeal status="manual" compact />
        </span>
      ),
    },
    {
      key: 'valor',
      header: 'Valor',
      numeric: true,
      render: (row) => formatCurrency(row.valor),
    },
    { key: 'pct', header: '% das cotas', numeric: true, render: (row) => formatPct(row.pct) },
    {
      key: 'aplicado',
      header: 'Aplicado',
      numeric: true,
      render: (row) => formatCurrency(row.aplicado),
    },
    {
      key: 'resgatado',
      header: 'Resgatado',
      numeric: true,
      render: (row) => formatCurrency(row.resgatado),
    },
    {
      key: 'come_cotas',
      header: 'Come-cotas',
      numeric: true,
      render: (row) => formatCurrency(row.come_cotas),
    },
    {
      key: 'primeira',
      header: 'Primeira mov.',
      numeric: true,
      render: (row) => formatDate(row.primeira),
    },
    {
      key: 'ultima',
      header: 'Última mov.',
      numeric: true,
      render: (row) => formatDate(row.ultima),
    },
  ];

  const struck = (row: Movement, content: ReactNode): ReactNode =>
    row.anulada ? <span className="text-ink-mute line-through">{content}</span> : content;

  const movementColumns: DataTableColumn<Movement>[] = [
    {
      key: 'tipo',
      header: 'Tipo',
      render: (row) => struck(row, row.tipo_nome ?? row.tipo),
    },
    {
      key: 'cotista',
      header: 'Cotista',
      render: (row) => struck(row, row.cotista),
    },
    {
      key: 'cotizacao',
      header: 'Cotização',
      numeric: true,
      render: (row) => struck(row, formatDate(row.data_de_cotizacao)),
    },
    {
      key: 'liquidacao',
      header: 'Liquidação',
      numeric: true,
      render: (row) => struck(row, formatDate(row.data_de_liquidacao)),
    },
    {
      key: 'cotas',
      header: 'Cotas',
      numeric: true,
      render: (row) => struck(row, formatShares(row.cotas)),
    },
    {
      key: 'valor',
      header: 'Valor',
      numeric: true,
      render: (row) => struck(row, formatCurrency(row.valor)),
    },
    {
      key: 'cota',
      header: 'Cota',
      numeric: true,
      render: (row) => struck(row, formatQuota(row.cota)),
    },
    {
      key: 'fonte',
      header: 'Fonte',
      render: (row) => struck(row, row.fonte ? (SOURCE_LABELS[row.fonte] ?? row.fonte) : null),
    },
    {
      key: 'lancada',
      header: 'Lançada por',
      render: (row) => (
        <span className="flex flex-col">
          {struck(row, row.lancada_por ?? 'carga inicial')}
          <span className="tnum text-caption text-ink-mute">{formatInstant(row.lancada_em)}</span>
        </span>
      ),
    },
    {
      key: 'situacao',
      header: 'Situação',
      render: (row) =>
        row.anulada ? (
          <span className="flex flex-col text-caption text-overdue">
            <span>
              Anulada por {row.anulada_por ?? 'sistema'} em{' '}
              <span className="tnum">{formatInstant(row.anulada_em)}</span>
            </span>
            {row.motivo_da_anulacao ? <span>{row.motivo_da_anulacao}</span> : null}
          </span>
        ) : null,
    },
    ...(canWrite
      ? ([
          {
            key: 'acao',
            header: 'Ação',
            render: (row) =>
              row.anulada ? null : (
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={`Anular a movimentação de ${row.cotista ?? 'cotista'} de ${formatDate(row.data_de_cotizacao)}`}
                  onClick={() => setAnnulling(row)}
                >
                  Anular
                </Button>
              ),
          },
        ] satisfies DataTableColumn<Movement>[])
      : []),
  ];

  return (
    <section
      aria-label={`Detalhe da classe ${current.classe}`}
      className="flex flex-col gap-6 rounded-lg border border-hairline bg-canvas p-5"
    >
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-heading-md text-ink-heading">
            {current.fundo} › {current.classe}
          </h3>
          <StatusSeal status="manual" />
          {current.carteira ? (
            <span className="tnum text-caption text-ink-mute">
              carteira de {formatDate(current.carteira.data)}
            </span>
          ) : null}
        </div>
        <Button size="sm" variant="ghost" onClick={onClose}>
          Fechar detalhe
        </Button>
      </header>

      {remote?.status === 'error' ? (
        <p role="alert" className="text-body-md text-destructive">
          {remote.message}
        </p>
      ) : null}

      <Section title="Resumo">
        <FactList
          items={[
            [
              'Cotas da carteira',
              <span key="c" className="tnum">
                {current.carteira ? formatShares(current.carteira.cotas) : 'sem carteira'}
              </span>,
            ],
            [
              'Cotas lançadas',
              <span key="l" className="tnum">
                {formatShares(current.cotas_lancadas)}
              </span>,
            ],
            [
              'Cobertura',
              <span key="cb" className="tnum">
                {current.carteira ? formatPct(current.cobertura_pct) : 'sem carteira'}
              </span>,
            ],
            [
              'Maior cotista',
              <span key="m" className="tnum">
                {formatPct(current.maior_pct)}
              </span>,
            ],
            [
              '5 maiores',
              <span key="t" className="tnum">
                {formatPct(current.top5_pct)}
              </span>,
            ],
            [
              'HHI',
              <span key="h" className="tnum">
                {formatHhi(current.hhi)}
              </span>,
            ],
          ]}
        />
        {partial ? (
          <p className="flex flex-wrap items-center gap-2 text-body-md text-overdue">
            <ToneBadge tone="soft">cadastro parcial</ToneBadge>
            {partial}
          </p>
        ) : null}
      </Section>

      <Section title="Cotistas">
        {!seesNames ? (
          <p className="text-body-md text-ink-mute">
            Seu papel não permite ver os nomes nem as movimentações dos cotistas.
          </p>
        ) : null}
        <DataTable<Holder>
          caption={`Cotistas de ${current.classe} com posição`}
          rows={current.cotistas}
          getRowKey={(row) => row.papel_id ?? row.nome}
          emptyMessage="Nenhum cotista com posição nesta classe."
          columns={holderColumns}
        />
      </Section>

      {current.papeis_sem_posicao.length > 0 ? (
        <Section title="Papéis sem posição">
          <p className="text-caption text-ink-mute">
            Têm o papel de cotista na classe, mas nenhuma movimentação lançada.
          </p>
          <ul className="flex flex-col gap-1">
            {current.papeis_sem_posicao.map((item) => (
              <li key={item.papel_id ?? item.nome} className="text-body-md text-ink">
                <HolderName item={item} canOpen={seesNames} />
                {item.documento ? (
                  <span className="tnum ml-2 text-caption text-ink-mute">{item.documento}</span>
                ) : null}
                {item.papel_desde ? (
                  <span className="tnum ml-2 text-caption text-ink-mute">
                    papel desde {formatDate(item.papel_desde)}
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      {seesNames ? (
        <Section title="Movimentações">
          <DataTable<Movement>
            caption={`Movimentações de ${current.classe}`}
            rows={current.movimentacoes}
            getRowKey={(row) => row.id}
            emptyMessage="Nenhuma movimentação lançada nesta classe."
            columns={movementColumns}
          />
        </Section>
      ) : null}

      {annulling ? (
        <AnnulModal movement={annulling} onClose={() => setAnnulling(null)} onDone={onChanged} />
      ) : null}
    </section>
  );
}

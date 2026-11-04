'use client';

import { DataTable } from '@/shared/components/ui/DataTable';
import { FactList, PanelSection } from '@/shared/components/ui/FactList';
import { PendencyTags } from '@/shared/components/ui/PendencyTags';
import { Pill } from '@/shared/components/ui/Pill';
import { SidePanel } from '@/shared/components/ui/SidePanel';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { formatCnpj, formatDate } from '@/shared/utils/format';

import type { FundDetail } from '../schemas/fund.schemas';
import { getFund } from '../services/fund.service';
import {
  CLASS_IDENTIFIER_LABELS,
  CLASS_KIND_LABELS,
  FIELD_LABELS,
  FUND_ISSUE_LABELS,
  KIND_SOURCE_LABELS,
  SOURCE_LABELS,
} from '../types/fund.types';
import { formatFee } from '../utils/fundQuery';

const label = (labels: Record<string, string>, value: string) => labels[value] ?? value;

const loadDetail = (key: string) => {
  const [id, query = ''] = key.split('?');
  return getFund(id, new URLSearchParams(query));
};

const party = (value: FundDetail['gestora']) =>
  value ? (
    <span>
      {value.nome ?? '—'}
      {value.cnpj ? <span className="tnum text-ink-mute"> · {formatCnpj(value.cnpj)}</span> : null}
    </span>
  ) : null;

function ClassTable({ fund }: { fund: FundDetail }) {
  return (
    <DataTable
      caption="Classes do fundo"
      rows={fund.classes}
      getRowKey={(row) => row.id}
      maxHeight={320}
      emptyMessage="O fundo ainda não tem classe cadastrada."
      columns={[
        {
          key: 'nome',
          header: 'Classe',
          render: (row) => (
            <span className="flex items-center gap-2">
              {row.nome}
              {row.encerrada ? <Pill>encerrada</Pill> : null}
            </span>
          ),
        },
        {
          key: 'tipo',
          header: 'Tipo',
          render: (row) => (
            <span title={label(KIND_SOURCE_LABELS, row.origem_do_tipo)}>
              {label(CLASS_KIND_LABELS, row.tipo)}
              {row.origem_do_tipo === 'nome' ? (
                <span className="text-caption text-overdue"> · a confirmar</span>
              ) : null}
            </span>
          ),
        },
        {
          key: 'id',
          header: 'Identificador',
          render: (row) => {
            const main = row.identificadores.find((i) => i.tipo !== 'rotulo_fonte');
            return main ? (
              <span className="flex items-baseline gap-1.5">
                <span className="text-caption text-ink-mute">
                  {label(CLASS_IDENTIFIER_LABELS, main.tipo)}
                </span>
                <span className="tnum">{main.valor}</span>
              </span>
            ) : null;
          },
        },
        {
          key: 'vigencia',
          header: 'Vigência',
          numeric: true,
          render: (row) =>
            row.vigente_ate
              ? `${formatDate(row.vigente_desde)} – ${formatDate(row.vigente_ate)}`
              : `desde ${formatDate(row.vigente_desde)}`,
        },
      ]}
    />
  );
}

function DetailBody({ fund }: { fund: FundDetail }) {
  const fees = [
    ['Gestão', formatFee(fund.taxas.gestao)],
    ['Administração', formatFee(fund.taxas.administracao)],
    ['Custódia', formatFee(fund.taxas.custodia)],
  ].filter(([, value]) => value !== null) as [string, string][];

  return (
    <div className="flex flex-col gap-8">
      <PendencyTags labels={fund.pendencias.map((issue) => label(FUND_ISSUE_LABELS, issue))} />

      <PanelSection title="Quem é">
        <FactList
          items={[
            [
              'CNPJ',
              <span key="cnpj" className="tnum">
                {formatCnpj(fund.cnpj)}
              </span>,
            ],
            ['Gestora', party(fund.gestora)],
            ['Administrador', party(fund.administrador)],
            ['Custodiante', party(fund.custodiante)],
            [
              'Tipo ANBIMA',
              fund.tipo_anbima ? (
                <span key="t" className="tnum">
                  {fund.tipo_anbima}
                </span>
              ) : null,
            ],
            ['Listado', fund.listado === null ? null : fund.listado ? 'Sim' : 'Não'],
            ['Ticker', fund.ticker],
            ['Condomínio', fund.condominio],
            [
              'Vigente desde',
              <span key="v" className="tnum">
                {formatDate(fund.vigente_desde)}
              </span>,
            ],
          ]}
        />
      </PanelSection>

      <PanelSection title="Classes">
        <ClassTable fund={fund} />
      </PanelSection>

      <PanelSection title="Taxas">
        {fees.length > 0 ? (
          <FactList
            items={fees.map(([name, value]) => [
              name,
              <span key={name} className="tnum">
                {value}
              </span>,
            ])}
          />
        ) : (
          <p className="text-body-md text-ink-mute">Nenhuma taxa cadastrada.</p>
        )}
      </PanelSection>

      <PanelSection title="Como cada fonte chama o fundo">
        <ul className="flex flex-col gap-1 text-body-md">
          {fund.nomes_por_fonte.map((name) => (
            <li key={`${name.fonte}|${name.nome}`} className="flex flex-wrap items-baseline gap-2">
              <span className="text-ink">{name.nome}</span>
              <span className="text-caption text-ink-mute">
                {label(SOURCE_LABELS, name.fonte)} ·{' '}
                <span className="tnum">
                  {formatDate(name.visto_desde)} – {formatDate(name.visto_ate)}
                </span>
              </span>
            </li>
          ))}
        </ul>
      </PanelSection>

      <PanelSection title="De onde vem cada campo">
        <FactList
          items={Object.entries(fund.fontes_dos_campos).map(([field, source]) => [
            label(FIELD_LABELS, field),
            <span key={field}>
              {label(SOURCE_LABELS, source.fonte)}
              {source.autor ? ` · ${source.autor}` : ''}
              {source.em ? (
                <span className="tnum text-ink-mute"> · {formatDate(source.em.slice(0, 10))}</span>
              ) : null}
            </span>,
          ])}
        />
      </PanelSection>
    </div>
  );
}

export interface FundDetailPanelProps {
  id: string | null;
  contextQuery: string;
  fallbackTitle?: string;
  onClose: () => void;
}

/** O fundo aberto sobre a lista: quem é, as classes (com as encerradas), taxas e fontes. */
export function FundDetailPanel({
  id,
  contextQuery,
  fallbackTitle,
  onClose,
}: FundDetailPanelProps) {
  const remote = useRemote(id ? `${id}?${contextQuery}` : null, loadDetail);
  if (!id || !remote) return null;
  const title = remote.status === 'ready' ? remote.data.nome : (fallbackTitle ?? 'Fundo');
  return (
    <SidePanel title={title} open onClose={onClose}>
      {remote.status === 'loading' ? <LoadingSkeleton variant="page" rows={4} /> : null}
      {remote.status === 'error' ? (
        <ErrorState code={remote.code}>{remote.message}</ErrorState>
      ) : null}
      {remote.status === 'ready' ? <DetailBody fund={remote.data} /> : null}
    </SidePanel>
  );
}

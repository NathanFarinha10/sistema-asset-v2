'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DataTable } from '@/shared/components/ui/DataTable';
import { FactList, PanelSection } from '@/shared/components/ui/FactList';
import { PendencyTags } from '@/shared/components/ui/PendencyTags';
import { Pill } from '@/shared/components/ui/Pill';
import { SidePanel } from '@/shared/components/ui/SidePanel';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { formatCnpj, formatDate, formatNumber } from '@/shared/utils/format';

import type { FundClass, FundDetail, FundHistory } from '../schemas/fund.schemas';
import { endFund, getFund, getFundHistory } from '../services/fund.service';
import {
  CLASS_IDENTIFIER_LABELS,
  CLASS_KIND_LABELS,
  FIELD_LABELS,
  FUND_ISSUE_LABELS,
  KIND_SOURCE_LABELS,
  PROVIDERS,
  SOURCE_LABELS,
} from '../types/fund.types';
import { formatFee } from '../utils/fundQuery';

import { ClassDialog } from './ClassDialog';
import { FundFormModal } from './FundFormModal';

const label = (labels: Record<string, string>, value: string) => labels[value] ?? value;

/** A chave leva o id, o contexto (`data`, `conhecido`) e a versão: `<id>?<query>#<n>`. */
const loadDetail = (key: string) => {
  const [id, query = ''] = key.split('#')[0].split('?');
  return getFund(id, new URLSearchParams(query));
};
const loadHistory = (key: string) => getFundHistory(key.split('#')[0]);

const instant = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

const party = (value: FundDetail['gestora']) =>
  value ? (
    <span>
      {value.nome ?? '—'}
      {value.cnpj ? <span className="tnum text-ink-mute"> · {formatCnpj(value.cnpj)}</span> : null}
    </span>
  ) : null;

const COUNT_LABELS: Record<string, string> = { uteis: 'dias úteis', corridos: 'dias corridos' };

/** "D+30" quando há prazo; vazio quando não há. */
const term = (days: number | null) =>
  days === null ? null : <span className="tnum">D+{formatNumber(days)}</span>;

function ClassTable({ fund, onOpen }: { fund: FundDetail; onOpen?: (row: FundClass) => void }) {
  return (
    <DataTable
      caption="Classes do fundo"
      rows={fund.classes}
      getRowKey={(row) => row.id}
      onRowClick={onOpen}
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
          key: 'taxa',
          header: 'Taxa de gestão',
          numeric: true,
          render: (row) => formatFee(row.taxas.gestao),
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

function HistorySection({ history }: { history: FundHistory }) {
  return (
    <PanelSection title="Histórico">
      <ol className="flex flex-col gap-3">
        {history.historico.map((version, index) => (
          <li
            key={`${version.conhecido_desde}|${version.vigente_desde ?? ''}|${index}`}
            className="flex flex-col gap-0.5 border-l-2 border-hairline pl-3"
          >
            <span className="text-body-md text-ink">
              {[
                version.nome,
                version.gestora ? `gestora ${version.gestora}` : null,
                version.taxas.gestao === null ? null : `gestão ${formatFee(version.taxas.gestao)}`,
              ]
                .filter(Boolean)
                .join(' · ')}
              {version.conhecido_ate ? <span className="text-ink-mute"> (substituída)</span> : null}
            </span>
            <span className="tnum text-caption text-ink-mute">
              Valeu de {formatDate(version.vigente_desde)} a{' '}
              {version.vigente_ate ? formatDate(version.vigente_ate) : 'hoje'}
            </span>
            <span className="text-caption text-ink-mute">
              Registrado por {version.por ?? 'carga inicial'} em{' '}
              <span className="tnum">{instant(version.conhecido_desde)}</span>
            </span>
          </li>
        ))}
      </ol>
    </PanelSection>
  );
}

function DetailBody({
  fund,
  history,
  onOpenClass,
}: {
  fund: FundDetail;
  history: FundHistory | null;
  onOpenClass?: (row: FundClass) => void;
}) {
  const fees = [
    ['Gestão', formatFee(fund.taxas.gestao)],
    ['Administração', formatFee(fund.taxas.administracao)],
    ['Custódia', formatFee(fund.taxas.custodia)],
  ].filter(([, value]) => value !== null) as [string, string][];
  const { prazos } = fund;
  const hasTerms = [
    prazos.aplicacao_cotizacao,
    prazos.aplicacao_liquidacao,
    prazos.resgate_cotizacao,
    prazos.resgate_liquidacao,
  ].some((days) => days !== null);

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

      <PanelSection title="Prestadores">
        <FactList items={PROVIDERS.map(({ key, label: name }) => [name, party(fund[key])])} />
      </PanelSection>

      <PanelSection title="Classes">
        <ClassTable fund={fund} onOpen={onOpenClass} />
        {onOpenClass ? (
          <p className="text-caption text-ink-mute">
            Clique numa classe para editar, encerrar ou pedir a mudança de tipo.
          </p>
        ) : null}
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

      <PanelSection title="Prazos">
        {hasTerms ? (
          <FactList
            items={[
              ['Aplicação: cotização', term(prazos.aplicacao_cotizacao)],
              ['Aplicação: liquidação', term(prazos.aplicacao_liquidacao)],
              ['Resgate: cotização', term(prazos.resgate_cotizacao)],
              ['Resgate: liquidação', term(prazos.resgate_liquidacao)],
              ['Contagem', prazos.contagem ? label(COUNT_LABELS, prazos.contagem) : null],
            ]}
          />
        ) : (
          <p className="text-body-md text-ink-mute">Nenhum prazo cadastrado.</p>
        )}
      </PanelSection>

      <PanelSection title="Como cada fonte chama o fundo">
        {fund.nomes_por_fonte.length === 0 ? (
          <p className="text-body-md text-ink-mute">Nenhuma fonte trouxe este fundo ainda.</p>
        ) : (
          <ul className="flex flex-col gap-1 text-body-md">
            {fund.nomes_por_fonte.map((name) => (
              <li
                key={`${name.fonte}|${name.nome}`}
                className="flex flex-wrap items-baseline gap-2"
              >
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
        )}
      </PanelSection>

      <PanelSection title="De onde vem cada campo">
        <FactList
          items={Object.entries(fund.fontes_dos_campos).map(([field, source]) => [
            label(FIELD_LABELS, field),
            <span key={field}>
              {label(SOURCE_LABELS, source.fonte)}
              {source.em ? (
                <span className="tnum text-ink-mute"> · {formatDate(source.em.slice(0, 10))}</span>
              ) : null}
            </span>,
          ])}
        />
      </PanelSection>

      {history ? <HistorySection history={history} /> : null}
    </div>
  );
}

export interface FundDetailPanelProps {
  id: string | null;
  contextQuery: string;
  fallbackTitle?: string;
  /** Editar o cadastro (`editar_cadastro`). */
  canEdit: boolean;
  onClose: () => void;
  /** O cadastro mudou: a lista recarrega. */
  onChanged: () => void;
}

type Dialog = { kind: 'fundo' } | { kind: 'classe'; fundClass?: FundClass } | null;

/**
 * O fundo aberto sobre a lista: quem é, os prestadores, as classes (com as encerradas), taxas,
 * prazos, fontes e histórico. Editar vale na hora; o tipo de uma classe muda por aprovação.
 */
export function FundDetailPanel({
  id,
  contextQuery,
  fallbackTitle,
  canEdit,
  onClose,
  onChanged,
}: FundDetailPanelProps) {
  const [version, setVersion] = useState(0);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [ending, setEnding] = useState<{ confirm: boolean; error: string | null }>({
    confirm: false,
    error: null,
  });
  const remote = useRemote(id ? `${id}?${contextQuery}#${version}` : null, loadDetail);
  const history = useRemote(id ? `${id}#${version}` : null, loadHistory);
  if (!id || !remote) return null;

  const fund = remote.status === 'ready' ? remote.data : null;
  const record = history?.status === 'ready' ? history.data : null;
  const changed = () => {
    setDialog(null);
    setVersion((v) => v + 1);
    onChanged();
  };
  const end = async () => {
    if (!ending.confirm) {
      setEnding({ confirm: true, error: null });
      return;
    }
    try {
      await endFund(id);
      setEnding({ confirm: false, error: null });
      onChanged();
      onClose();
    } catch (error) {
      setEnding({
        confirm: false,
        error: error instanceof Error ? error.message : 'O fundo não foi encerrado.',
      });
    }
  };

  return (
    <>
      <SidePanel
        title={fund?.nome ?? fallbackTitle ?? 'Fundo'}
        open
        onClose={onClose}
        footer={
          canEdit && fund ? (
            <div className="flex flex-col gap-2">
              {ending.error ? (
                <p role="alert" className="text-body-md text-destructive">
                  {ending.error}
                </p>
              ) : null}
              <div className="flex flex-wrap justify-end gap-2">
                {record?.criado_a_mao ? (
                  <Button
                    variant={ending.confirm ? 'destructive' : 'ghost'}
                    onClick={() => void end()}
                  >
                    {ending.confirm ? 'Confirmar: encerrar o fundo' : 'Encerrar fundo'}
                  </Button>
                ) : null}
                <Button onClick={() => setDialog({ kind: 'classe' })}>Nova classe</Button>
                <Button variant="primary" onClick={() => setDialog({ kind: 'fundo' })}>
                  Editar
                </Button>
              </div>
            </div>
          ) : null
        }
      >
        {remote.status === 'loading' ? <LoadingSkeleton variant="page" rows={4} /> : null}
        {remote.status === 'error' ? (
          <ErrorState code={remote.code}>{remote.message}</ErrorState>
        ) : null}
        {fund ? (
          <DetailBody
            fund={fund}
            history={record}
            onOpenClass={
              canEdit ? (fundClass) => setDialog({ kind: 'classe', fundClass }) : undefined
            }
          />
        ) : null}
      </SidePanel>
      {dialog?.kind === 'fundo' && fund ? (
        <FundFormModal fund={fund} onClose={() => setDialog(null)} onSaved={changed} />
      ) : null}
      {dialog?.kind === 'classe' && fund ? (
        <ClassDialog
          fundId={fund.id}
          fundName={fund.nome}
          fundClass={dialog.fundClass}
          onClose={() => setDialog(null)}
          onChanged={changed}
        />
      ) : null}
    </>
  );
}

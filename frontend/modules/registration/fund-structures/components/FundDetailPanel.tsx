'use client';

import { useState, type ReactNode } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { FactList, PanelSection } from '@/shared/components/ui/FactList';
import { FilterChips } from '@/shared/components/ui/FilterChips';
import { PendencyTags } from '@/shared/components/ui/PendencyTags';
import { Pill } from '@/shared/components/ui/Pill';
import { SidePanel } from '@/shared/components/ui/SidePanel';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { Tabs } from '@/shared/components/ui/Tabs';
import type { AccountView } from '@/shared/config/fundSheet';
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
import { formatFee, FUND_RECORD_TABS, type FundRecordTab } from '../utils/fundQuery';

import type { SheetActions } from './SheetTabs';

import { ClassDialog } from './ClassDialog';
import { FundFormModal } from './FundFormModal';
import { SheetTab, AccountsTab } from './SheetTabs';
import { AccountModal, ClassSheetModal, FundSheetModal } from './SheetDialogs';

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

/** Uma classe num cartão: tipo, identificador, taxa e vigência, legíveis na largura do painel. */
function ClassCard({ row, onOpen }: { row: FundClass; onOpen?: (row: FundClass) => void }) {
  const main = row.identificadores.find((i) => i.tipo !== 'rotulo_fonte');
  const fee = formatFee(row.taxas.gestao);
  const body = (
    <>
      <span className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-body-md text-ink">{row.nome}</span>
        <span className="flex items-center gap-2 text-caption">
          <Pill>{label(CLASS_KIND_LABELS, row.tipo)}</Pill>
          {row.origem_do_tipo === 'nome' ? (
            <span className="text-overdue" title={label(KIND_SOURCE_LABELS, row.origem_do_tipo)}>
              tipo a confirmar
            </span>
          ) : null}
        </span>
      </span>
      <span className="flex flex-wrap gap-x-4 gap-y-0.5 text-caption text-ink-mute">
        {main ? (
          <span>
            {label(CLASS_IDENTIFIER_LABELS, main.tipo)}{' '}
            <span className="tnum text-ink-secondary">{main.valor}</span>
          </span>
        ) : (
          <span className="text-overdue">Sem identificador</span>
        )}
        {fee ? (
          <span>
            Gestão <span className="tnum text-ink-secondary">{fee}</span>
          </span>
        ) : null}
        <span className="tnum">
          {row.vigente_ate
            ? `${formatDate(row.vigente_desde)} – ${formatDate(row.vigente_ate)}`
            : `desde ${formatDate(row.vigente_desde)}`}
        </span>
      </span>
    </>
  );
  const box = 'flex w-full flex-col gap-1.5 rounded-md border border-hairline p-3 text-left';
  return onOpen ? (
    <button
      type="button"
      onClick={() => onOpen(row)}
      className={`${box} transition-colors hover:bg-canvas-soft`}
    >
      {body}
    </button>
  ) : (
    <div className={box}>{body}</div>
  );
}

/**
 * As classes vigentes; as encerradas aparecem por filtro, em vez de ficar recolhidas embaixo
 * (pedido do usuário de 17/11/2026).
 */
function ClassList({ fund, onOpen }: { fund: FundDetail; onOpen?: (row: FundClass) => void }) {
  const [view, setView] = useState<'vigentes' | 'encerradas'>('vigentes');
  const open = fund.classes.filter((c) => !c.encerrada);
  const closed = fund.classes.filter((c) => c.encerrada);
  if (fund.classes.length === 0) {
    return <p className="text-body-md text-ink-mute">O fundo ainda não tem classe cadastrada.</p>;
  }
  const rows = view === 'encerradas' && closed.length > 0 ? closed : open;
  return (
    <div className="flex flex-col gap-4">
      {closed.length > 0 ? (
        <FilterChips<'vigentes' | 'encerradas'>
          label="Mostrar"
          value={view}
          onChange={setView}
          options={[
            { id: 'vigentes', label: 'Vigentes', count: open.length },
            { id: 'encerradas', label: 'Encerradas', count: closed.length },
          ]}
        />
      ) : null}
      {rows.length === 0 ? (
        <p className="text-body-md text-ink-mute">Nenhuma classe vigente.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {rows.map((row) => (
            <li key={row.id}>
              <ClassCard row={row} onOpen={onOpen} />
            </li>
          ))}
        </ul>
      )}
    </div>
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

/** O topo da ficha: o que identifica o fundo num relance, em qualquer aba. */
function DetailSummary({ fund }: { fund: FundDetail }) {
  const open = fund.classes.filter((c) => !c.encerrada).length;
  const closed = fund.classes.length - open;
  const nameOf = (value: FundDetail['gestora']) =>
    value?.nome ?? (value?.cnpj ? formatCnpj(value.cnpj) : null);
  const facts: [string, ReactNode][] = [
    [
      'CNPJ',
      <span key="cnpj" className="tnum">
        {formatCnpj(fund.cnpj)}
      </span>,
    ],
    [
      'Classes',
      <span key="cl" className="tnum">
        {open} {open === 1 ? 'ativa' : 'ativas'}
        {closed > 0 ? <span className="text-ink-mute"> · {closed} encerrada(s)</span> : null}
      </span>,
    ],
    ['Gestora', nameOf(fund.gestora) ?? <span className="text-overdue">Sem gestora</span>],
    [
      'Administrador',
      nameOf(fund.administrador) ?? <span className="text-ink-mute">Não informado</span>,
    ],
  ];
  return (
    <div className="flex flex-col gap-3">
      <dl className="grid grid-cols-2 gap-3">
        {facts.map(([term, value]) => (
          <div
            key={term}
            className="flex min-w-0 flex-col gap-0.5 rounded-md bg-canvas-soft px-3 py-2"
          >
            <dt className="text-caption text-ink-mute">{term}</dt>
            <dd className="truncate text-body-md text-ink">{value}</dd>
          </div>
        ))}
      </dl>
      <PendencyTags labels={fund.pendencias.map((issue) => label(FUND_ISSUE_LABELS, issue))} />
    </div>
  );
}

/**
 * A ficha em abas (pedido do usuário de 16/11/2026: a ficha corrida misturava tudo). O resumo diz
 * quem é o fundo e quem presta serviço; classes, taxas e prazos, fontes e histórico têm aba
 * própria.
 */
function DetailBody({
  fund,
  history,
  tab,
  onOpenClass,
  edit,
}: {
  fund: FundDetail;
  history: FundHistory | null;
  tab: FundRecordTab;
  onOpenClass?: (row: FundClass) => void;
  /** As ações de edição da ficha e das contas; ausente = só leitura. */
  edit?: SheetActions;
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

  if (tab === 'classes') {
    return (
      <PanelSection title="Classes">
        <ClassList fund={fund} onOpen={onOpenClass} />
        {onOpenClass ? (
          <p className="text-caption text-ink-mute">
            Clique numa classe para editar, encerrar ou pedir a mudança de tipo.
          </p>
        ) : null}
      </PanelSection>
    );
  }

  if (tab === 'taxas') {
    return (
      <div className="flex flex-col gap-8">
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
      </div>
    );
  }

  if (tab === 'ficha') return <SheetTab fund={fund} edit={edit} />;
  if (tab === 'contas') return <AccountsTab fund={fund} edit={edit} />;

  if (tab === 'fontes') {
    return (
      <div className="flex flex-col gap-8">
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
                  <span className="tnum text-ink-mute">
                    {' '}
                    · {formatDate(source.em.slice(0, 10))}
                  </span>
                ) : null}
              </span>,
            ])}
          />
        </PanelSection>
      </div>
    );
  }

  if (tab === 'historico') {
    return history ? (
      <HistorySection history={history} />
    ) : (
      <LoadingSkeleton variant="page" rows={3} />
    );
  }

  return (
    <div className="flex flex-col gap-8">
      <PanelSection title="Cadastro">
        <FactList
          items={[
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
    </div>
  );
}

export interface FundDetailPanelProps {
  id: string | null;
  contextQuery: string;
  fallbackTitle?: string;
  /** Editar o cadastro (`editar_cadastro`). */
  canEdit: boolean;
  /** A aba da ficha (`?ficha=`) e o endereço de cada aba. */
  tab: FundRecordTab;
  tabHref: (tab: FundRecordTab) => string;
  onClose: () => void;
  /** O cadastro mudou: a lista recarrega. */
  onChanged: () => void;
}

type Dialog =
  | { kind: 'fundo' }
  | { kind: 'classe'; fundClass?: FundClass }
  | { kind: 'ficha' }
  | { kind: 'ficha-classe'; fundClass: FundClass }
  | { kind: 'conta'; account?: AccountView }
  | null;

/**
 * O fundo aberto sobre a lista: um resumo fixo no topo e a ficha em abas (resumo, classes,
 * taxas e prazos, fontes e histórico). Editar vale na hora; o tipo de uma classe muda por
 * aprovação.
 */
export function FundDetailPanel({
  id,
  contextQuery,
  fallbackTitle,
  canEdit,
  tab,
  tabHref,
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
          <div className="flex flex-col gap-5">
            <DetailSummary fund={fund} />
            <Tabs
              label="Ficha do fundo"
              activeId={tab}
              items={FUND_RECORD_TABS.map((item) => ({
                id: item.id,
                label: item.label,
                href: tabHref(item.id),
              }))}
            />
            <DetailBody
              fund={fund}
              history={record}
              tab={tab}
              onOpenClass={
                canEdit ? (fundClass) => setDialog({ kind: 'classe', fundClass }) : undefined
              }
              edit={
                canEdit
                  ? {
                      fundSheet: () => setDialog({ kind: 'ficha' }),
                      classSheet: (fundClass) => setDialog({ kind: 'ficha-classe', fundClass }),
                      account: (account) => setDialog({ kind: 'conta', account }),
                      accountEnded: changed,
                    }
                  : undefined
              }
            />
          </div>
        ) : null}
      </SidePanel>
      {dialog?.kind === 'fundo' && fund ? (
        <FundFormModal fund={fund} onClose={() => setDialog(null)} onSaved={changed} />
      ) : null}
      {dialog?.kind === 'ficha' && fund ? (
        <FundSheetModal fund={fund} onClose={() => setDialog(null)} onSaved={changed} />
      ) : null}
      {dialog?.kind === 'ficha-classe' ? (
        <ClassSheetModal
          fundClass={dialog.fundClass}
          onClose={() => setDialog(null)}
          onSaved={changed}
        />
      ) : null}
      {dialog?.kind === 'conta' && fund ? (
        <AccountModal
          fund={fund}
          account={dialog.account}
          onClose={() => setDialog(null)}
          onSaved={changed}
        />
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

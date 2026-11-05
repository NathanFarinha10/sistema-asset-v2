'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';

import { DataTable } from '@/shared/components/ui/DataTable';
import { FactList, PanelSection } from '@/shared/components/ui/FactList';
import { FilterChips } from '@/shared/components/ui/FilterChips';
import { Pill } from '@/shared/components/ui/Pill';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { StatusSeal } from '@/shared/components/ui/StatusSeal';
import { useRemote } from '@/shared/lib/useRemote';
import { formatCnpj, formatCurrency, formatDate, formatNumber } from '@/shared/utils/format';

import type { FundDetail, PositionSummary } from '../schemas/funds.schemas';
import { getFundRegistry, getPositionLines } from '../services/funds.service';
import { CLASS_KIND_LABELS, isLate, positionStatus, SOURCE_LABELS } from '../utils/fundView';

const SEAL_STATUS = {
  oficial: 'official',
  quebra: 'break',
  estimado: 'estimated',
  gerencial: 'managerial',
} as const;

const ledgerHref = (classId: string) => `/operacao/backoffice/lancamentos?classe=${classId}`;

function PositionCell({ position }: { position: PositionSummary | null }) {
  if (!position) return <span className="text-ink-mute">—</span>;
  return (
    <span className="inline-flex items-center gap-2">
      <span className="tnum">{formatDate(position.data)}</span>
      <StatusSeal status={positionStatus(position)} compact />
    </span>
  );
}

/** Panorama: cada classe no dia, com a última carteira, a oficial e a cota do livro. */
export function FundPanorama({ fund }: { fund: FundDetail }) {
  // As classes vivas primeiro; a encerrada fica no fim, sem atraso (não recebe mais carteira).
  const classes = [...fund.classes].sort((a, b) => Number(a.encerrada) - Number(b.encerrada));
  return (
    <div className="flex flex-col gap-4">
      <DataTable
        caption="Classes do fundo"
        rows={classes}
        getRowKey={(row) => row.id}
        columns={[
          {
            key: 'classe',
            header: 'Classe',
            render: (row) => (
              <span className="inline-flex items-center gap-2">
                {row.nome}
                {row.encerrada ? <Pill>encerrada</Pill> : null}
              </span>
            ),
          },
          {
            key: 'carteira',
            header: 'Última carteira',
            numeric: true,
            render: (row) => <PositionCell position={row.ultima_carteira} />,
          },
          {
            key: 'pl',
            header: 'PL',
            numeric: true,
            render: (row) => formatCurrency(row.ultima_carteira?.pl ?? null),
          },
          {
            key: 'cota',
            header: 'Cota',
            numeric: true,
            render: (row) =>
              row.ultima_carteira ? formatNumber(row.ultima_carteira.cota, 8) : '—',
          },
          {
            key: 'dias',
            header: 'Atraso',
            numeric: true,
            render: (row) =>
              row.dias_desde === null || row.encerrada ? (
                '—'
              ) : (
                <span className={isLate(row.dias_desde) ? 'text-overdue' : undefined}>
                  {formatNumber(row.dias_desde)} dias
                </span>
              ),
          },
          {
            key: 'oficial',
            header: 'Última do administrador',
            numeric: true,
            render: (row) => <PositionCell position={row.ultima_oficial} />,
          },
          {
            key: 'livro',
            header: 'Cota gerencial',
            render: (row) => {
              if (!row.livro) return <span className="text-ink-mute">Sem livro</span>;
              const quota = row.livro.cota_gerencial;
              const seal = quota ? SEAL_STATUS[quota.selo as keyof typeof SEAL_STATUS] : undefined;
              return (
                <Link
                  href={ledgerHref(row.id)}
                  className="inline-flex items-center gap-2 text-primary underline-offset-2 hover:underline"
                >
                  {quota?.cota != null ? (
                    <>
                      <span className="tnum">{formatNumber(quota.cota, 8)}</span>
                      {seal ? <StatusSeal status={seal} compact /> : null}
                    </>
                  ) : (
                    'Livro aberto'
                  )}
                </Link>
              );
            },
          },
        ]}
      />
      <p className="text-caption text-ink-mute">
        A carteira vem do XML do administrador (oficial) ou da memória de cálculo do sistema
        anterior (manual). A cota gerencial é a do livro de transações, quando o livro da classe
        está aberto.
      </p>
    </div>
  );
}

/** Carteira: o histórico curto da classe e as linhas da carteira escolhida. */
export function FundPortfolio({ fund }: { fund: FundDetail }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  // As classes vivas primeiro (a primeira é a escolhida por padrão); a encerrada com carteira
  // continua consultável, no fim.
  const live = fund.classes
    .filter((c) => !c.encerrada || c.ultima_carteira)
    .sort((a, b) => Number(a.encerrada) - Number(b.encerrada));
  const chosen = live.find((c) => c.id === params.get('classe')) ?? live[0] ?? null;
  const [positionId, setPositionId] = useState<string | null>(null);
  const selected =
    chosen?.historico.find((p) => p.carteira_id === positionId) ?? chosen?.historico[0] ?? null;
  const lines = useRemote(selected?.carteira_id ?? null, getPositionLines);

  if (!chosen) {
    return <EmptyState title="Sem classes">O fundo não tem classe no cadastro.</EmptyState>;
  }

  const pickClass = (classId: string) => {
    const next = new URLSearchParams(params.toString());
    next.set('classe', classId);
    setPositionId(null);
    router.replace(`${pathname}?${next.toString()}`, { scroll: false });
  };

  return (
    <div className="flex flex-col gap-6">
      {live.length > 1 ? (
        <FilterChips<string>
          label="Classe"
          value={chosen.id}
          onChange={pickClass}
          options={live.map((c) => ({ id: c.id, label: c.nome, count: null }))}
        />
      ) : null}
      {chosen.livro ? (
        <p className="text-body-md text-ink-secondary">
          O livro desta classe está aberto desde {formatDate(chosen.livro.corte)}:{' '}
          <Link
            href={ledgerHref(chosen.id)}
            className="text-primary underline-offset-2 hover:underline"
          >
            ver a carteira do livro e o extrato
          </Link>
          .
        </p>
      ) : null}

      <PanelSection title="Carteiras recebidas">
        {chosen.historico.length === 0 ? (
          <EmptyState title="Sem carteira até a data">
            A carteira entra pela Ingestão (XML do administrador).
          </EmptyState>
        ) : (
          <DataTable
            caption={`Carteiras de ${chosen.nome}`}
            rows={chosen.historico}
            getRowKey={(row) => row.carteira_id}
            selectedKey={selected?.carteira_id}
            onRowClick={(row) => setPositionId(row.carteira_id)}
            density="dense"
            maxHeight={300}
            columns={[
              {
                key: 'data',
                header: 'Data',
                numeric: true,
                render: (row) => <PositionCell position={row} />,
              },
              {
                key: 'fonte',
                header: 'Fonte',
                render: (row) => SOURCE_LABELS[row.fonte] ?? row.fonte,
              },
              { key: 'pl', header: 'PL', numeric: true, render: (row) => formatCurrency(row.pl) },
              {
                key: 'cota',
                header: 'Cota',
                numeric: true,
                render: (row) => formatNumber(row.cota, 8),
              },
              {
                key: 'concilia',
                header: 'Concilia',
                render: (row) => (row.concilia ? 'Sim' : <span className="text-overdue">Não</span>),
              },
            ]}
          />
        )}
      </PanelSection>

      {selected ? (
        <PanelSection
          title={`Carteira de ${formatDate(selected.data)} · ${SOURCE_LABELS[selected.fonte] ?? selected.fonte}`}
        >
          {lines?.status === 'loading' ? <LoadingSkeleton variant="table" rows={6} /> : null}
          {lines?.status === 'error' ? (
            <ErrorState code={lines.code}>{lines.message}</ErrorState>
          ) : null}
          {lines?.status === 'ready' ? (
            <DataTable
              caption="Ativos da carteira"
              rows={lines.data.linhas}
              getRowKey={(row) => String(row.ordem)}
              density="dense"
              maxHeight={480}
              columns={[
                {
                  key: 'ativo',
                  header: 'Ativo',
                  render: (row) => (
                    <span className="flex flex-col">
                      <span>{row.descricao}</span>
                      <span className="text-caption text-ink-mute">
                        {[row.codigo, row.isin].filter(Boolean).join(' · ') || row.bloco}
                        {row.instrumento_id ? '' : ' · sem instrumento no cadastro'}
                      </span>
                    </span>
                  ),
                },
                {
                  key: 'quantidade',
                  header: 'Quantidade',
                  numeric: true,
                  render: (row) => formatNumber(row.quantidade, 6),
                },
                {
                  key: 'pu',
                  header: 'PU',
                  numeric: true,
                  render: (row) => formatNumber(row.pu, 8),
                },
                {
                  key: 'valor',
                  header: 'Valor',
                  numeric: true,
                  render: (row) => formatCurrency(row.valor),
                },
              ]}
            />
          ) : null}
          {live.filter((c) => !c.encerrada).length > 1 && selected.fonte !== 'xml_anbima' ? (
            <p className="mt-3 text-caption text-ink-mute">
              Na memória de cálculo de um fundo com várias classes, as linhas são os ativos do fundo
              inteiro; o PL e a cota são os da classe.
            </p>
          ) : null}
        </PanelSection>
      ) : null}
    </div>
  );
}

const loadRegistry = (key: string) => {
  const [id, query = ''] = key.split('?');
  return getFundRegistry(id, new URLSearchParams(query));
};

/** Cadastro: resumo de leitura; a edição fica em Cadastro › Fundos e classes. */
export function FundRegistryTab({ fundId, query }: { fundId: string; query: string }) {
  const remote = useRemote(`${fundId}?${query}`, loadRegistry);
  if (remote?.status === 'loading') return <LoadingSkeleton variant="page" rows={4} />;
  if (remote?.status === 'error') {
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  }
  if (remote?.status !== 'ready') return null;
  const fund = remote.data;
  const party = (p: { cnpj: string | null; nome: string | null } | null) =>
    p ? [p.nome, formatCnpj(p.cnpj)].filter(Boolean).join(' · ') : null;
  const fee = (value: number | null) => (value === null ? null : `${formatNumber(value, 4)}% a.a.`);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex justify-end">
        <Link
          href={`/cadastro/fundos?fundo=${fund.id}`}
          className="inline-flex min-h-9 items-center rounded-full border border-hairline-input px-4 text-body-md text-ink hover:bg-canvas-soft"
        >
          Editar no Cadastro
        </Link>
      </div>
      <PanelSection title="Ficha">
        <FactList
          items={[
            [
              'CNPJ',
              <span key="c" className="tnum">
                {formatCnpj(fund.cnpj)}
              </span>,
            ],
            ['Tipo ANBIMA', fund.tipo_anbima],
            ['Condomínio', fund.condominio],
            [
              'Listado',
              fund.listado === null ? null : fund.listado ? `Sim (${fund.ticker ?? '—'})` : 'Não',
            ],
            ['Gestora', party(fund.gestora)],
            ['Administrador', party(fund.administrador)],
            ['Custodiante', party(fund.custodiante)],
            ['Taxa de gestão', fee(fund.taxas.gestao)],
            ['Taxa de administração', fee(fund.taxas.administracao)],
            ['Taxa de custódia', fee(fund.taxas.custodia)],
          ]}
        />
      </PanelSection>
      <PanelSection title="Classes">
        <DataTable
          caption="Classes do cadastro"
          rows={fund.classes}
          getRowKey={(row) => row.id}
          density="dense"
          columns={[
            {
              key: 'nome',
              header: 'Classe',
              render: (row) => (
                <span className="inline-flex items-center gap-2">
                  {row.nome}
                  {row.encerrada ? <Pill>encerrada</Pill> : null}
                </span>
              ),
            },
            {
              key: 'tipo',
              header: 'Tipo',
              render: (row) => CLASS_KIND_LABELS[row.tipo] ?? row.tipo,
            },
            {
              key: 'isin',
              header: 'ISIN',
              render: (row) => row.identificadores.find((i) => i.tipo === 'isin')?.valor ?? '—',
            },
            {
              key: 'vigencia',
              header: 'Vigência',
              numeric: true,
              render: (row) =>
                `${formatDate(row.vigente_desde)}${row.vigente_ate ? ` a ${formatDate(row.vigente_ate)}` : ''}`,
            },
          ]}
        />
      </PanelSection>
    </div>
  );
}

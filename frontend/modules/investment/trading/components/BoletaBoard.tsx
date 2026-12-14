'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';

import {
  BoletaRevisionsButton,
  CancelBoletaButton,
  EditBoletaButton,
} from '@/modules/investment/movements';
import { DataTable } from '@/shared/components/ui/DataTable';
import { DateInput, Field, Select } from '@/shared/components/ui/Field';
import { FiguresBand } from '@/shared/components/ui/FiguresBand';
import { FilterChips } from '@/shared/components/ui/FilterChips';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { boletaSignal } from '@/shared/lib/boletaSignal';
import { useRemote } from '@/shared/lib/useRemote';
import { formatCurrency, formatDate, formatNumber } from '@/shared/utils/format';

import type { BoardBoleta } from '../schemas/trading.schemas';
import { listBoletas, listClasses } from '../services/trading.service';
import {
  boardQuery,
  LINK_FILTERS,
  parseBoardState,
  withBoardState,
  type BoardState,
} from '../utils/boletaBoardView';

import { RequestOpinionButton } from './OpinionPanels';

const loadBoard = (key: string) => listBoletas(key.split('#')[0]);
const NO_CLASSES = () => Promise.resolve([]);
const loadClasses = () => listClasses();

function EsteiraCell({ row }: { row: BoardBoleta }) {
  if (row.vinculo === 'ligada' && row.operacao) {
    return (
      <span className="flex flex-col">
        <Link
          href={`/operacao/trading/operacoes/${row.operacao.id}`}
          className="text-primary hover:underline"
        >
          {row.operacao.lado_nome} {row.operacao.ativo}
        </Link>
        <span className="text-caption text-ink-mute">{row.operacao.situacao_nome}</span>
      </span>
    );
  }
  if (row.vinculo === 'sem_operacao') {
    return (
      <span className="flex flex-col">
        <span className="text-overdue">{row.vinculo_nome}</span>
        <span className="text-caption text-ink-mute">A investigar</span>
      </span>
    );
  }
  return <span className="text-ink-mute">{row.vinculo_nome}</span>;
}

/**
 * Operação › Trading › Boletas: as boletas registradas, de todos os fundos, com a liquidação e a
 * operação da esteira de cada boleta. A boleta é registrada pelo backoffice, não move carteira nem
 * caixa e, enquanto está registrada, pode ser corrigida (o antes e o depois ficam guardados) ou
 * cancelada; o gestor pode ser chamado a dar parecer sobre ela. A operação a liga na conferência. Compra ou venda sem operação é o controle
 * "boleta sem operação".
 *
 * Com `fundId`, é o quadro de um fundo só (Fundo › Carteira › Movimentações): o fundo é fixo, e o
 * período e o vínculo ficam no estado local, sem tocar na URL da página do fundo.
 */
export function BoletaBoard({
  fundId,
  canCancel = false,
  canEdit = false,
  canRequestOpinion = false,
}: {
  fundId?: string;
  /** Cancelar boleta registrada (`lancar_boleta`). */
  canCancel?: boolean;
  /** Editar boleta registrada (`lancar_boleta`). */
  canEdit?: boolean;
  /** Pedir o parecer do gestor sobre a boleta (`solicitar_parecer_gestor`). */
  canRequestOpinion?: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [local, setLocal] = useState<BoardState>({ from: '', to: '', fundId: '', link: 'todas' });
  const fixed = fundId !== undefined;
  const state: BoardState = fixed ? { ...local, fundId } : parseBoardState(params);
  const signal = boletaSignal.useVersion();
  const remote = useRemote(`${boardQuery(state)}#${signal}`, loadBoard);
  // O seletor de fundo só existe no quadro da casa; no do fundo, não há o que listar.
  const classes = useRemote(fixed ? 'sem-fundos' : 'classes', fixed ? NO_CLASSES : loadClasses);

  const go = (change: Partial<BoardState>) => {
    if (fixed) {
      setLocal((current) => ({ ...current, ...change }));
      return;
    }
    const query = withBoardState(params, change).toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };

  const funds =
    classes?.status === 'ready' && !fixed
      ? [...new Map(classes.data.map((c) => [c.fundo_id, c.fundo_nome])).entries()].sort((a, b) =>
          a[1].localeCompare(b[1], 'pt-BR')
        )
      : [];
  const board = remote?.status === 'ready' ? remote.data : null;
  const showActions =
    canCancel ||
    canEdit ||
    canRequestOpinion ||
    (board?.boletas.some((boleta) => boleta.revisoes > 0) ?? false);

  return (
    <section className="flex flex-col gap-4" aria-label="Boletas registradas">
      <div className="flex flex-wrap items-end gap-3">
        <Field label="De">
          <DateInput
            value={state.from || board?.periodo.de || ''}
            onChange={(event) => go({ from: event.target.value })}
          />
        </Field>
        <Field label="Até">
          <DateInput
            value={state.to || board?.periodo.ate || ''}
            onChange={(event) => go({ to: event.target.value })}
          />
        </Field>
        {fixed ? null : (
          <Field label="Fundo">
            <Select value={state.fundId} onChange={(event) => go({ fundId: event.target.value })}>
              <option value="">Todos os fundos</option>
              {funds.map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </Select>
          </Field>
        )}
      </div>
      <FilterChips
        label="Vínculo com a esteira"
        options={LINK_FILTERS.map((f) => ({ id: f.id, label: f.label }))}
        value={state.link}
        onChange={(link) => go({ link })}
      />

      {remote?.status === 'loading' ? <LoadingSkeleton variant="table" rows={6} /> : null}
      {remote?.status === 'error' ? (
        <ErrorState code={remote.code}>{remote.message}</ErrorState>
      ) : null}

      {board ? (
        <>
          <FiguresBand
            dense
            figures={[
              {
                label: 'Boletas no período',
                value: formatNumber(board.resumo.boletas),
              },
              { label: 'Sem operação', value: formatNumber(board.resumo.sem_operacao) },
              { label: 'A liquidar', value: formatNumber(board.resumo.a_liquidar) },
              { label: 'Canceladas', value: formatNumber(board.resumo.canceladas) },
            ]}
          />
          {board.limitado ? (
            <p role="status" className="text-body-md text-ink-secondary">
              O período tem mais boletas do que a tela mostra. Reduza o período ou escolha um fundo.
            </p>
          ) : null}
          {board.boletas.length === 0 ? (
            <EmptyState title="Nenhuma boleta neste filtro">
              Mude o período ou o vínculo para ver outras. A boleta é registrada em Operação ›
              Trading › Boletas.
            </EmptyState>
          ) : (
            <DataTable
              caption="Boletas"
              rows={board.boletas}
              getRowKey={(row) => row.id}
              onRowClick={(row) => {
                if (row.operacao) router.push(`/operacao/trading/operacoes/${row.operacao.id}`);
              }}
              columns={[
                {
                  key: 'data',
                  header: 'Operação',
                  numeric: true,
                  render: (row) => formatDate(row.data_operacao),
                },
                fixed
                  ? {
                      key: 'classe',
                      header: 'Classe',
                      render: (row) => row.classe_nome ?? '—',
                    }
                  : {
                      key: 'fundo',
                      header: 'Fundo',
                      render: (row) => (
                        <span className="flex flex-col">
                          <span>{row.fundo_nome}</span>
                          {row.classe_nome ? (
                            <span className="text-caption text-ink-mute">{row.classe_nome}</span>
                          ) : null}
                        </span>
                      ),
                    },
                { key: 'tipo', header: 'Tipo', render: (row) => row.tipo_nome },
                { key: 'ativo', header: 'Ativo', render: (row) => row.instrumento_nome ?? '—' },
                {
                  key: 'documento',
                  header: 'Documento',
                  render: (row) =>
                    row.documento
                      ? `${row.documento.tipo_nome}${row.documento.numero ? ` nº ${row.documento.numero}` : ''}`
                      : '—',
                },
                { key: 'origem', header: 'Origem', render: (row) => row.origem_nome },
                {
                  key: 'contraparte',
                  header: 'Contraparte',
                  render: (row) => row.contraparte ?? '—',
                },
                {
                  key: 'quantidade',
                  header: 'Quantidade',
                  numeric: true,
                  render: (row) => formatNumber(row.quantidade),
                },
                {
                  key: 'preco',
                  header: 'Preço unitário',
                  numeric: true,
                  render: (row) => formatCurrency(row.preco_unitario),
                },
                {
                  key: 'valor',
                  header: 'Valor líquido',
                  numeric: true,
                  render: (row) => (
                    <span className="flex flex-col items-end">
                      <span>{formatCurrency(row.valor)}</span>
                      {row.custos > 0 ? (
                        <span className="text-caption text-ink-mute">
                          Custos {formatCurrency(row.custos)}
                        </span>
                      ) : null}
                    </span>
                  ),
                },
                {
                  key: 'liquidacao',
                  header: 'Liquidação',
                  numeric: true,
                  render: (row) => (
                    <span className="flex flex-col items-end">
                      <span>{formatDate(row.data_liquidacao)}</span>
                      <span className="text-caption text-ink-mute">{row.liquidacao_nome}</span>
                    </span>
                  ),
                },
                {
                  key: 'esteira',
                  header: 'Esteira',
                  render: (row) => <EsteiraCell row={row} />,
                },
                ...(showActions
                  ? [
                      {
                        key: 'acoes',
                        header: '',
                        render: (row: BoardBoleta) => {
                          const subject = `${row.tipo_nome} ${row.instrumento_nome ?? ''}`.trim();
                          return (
                            <span className="flex flex-wrap justify-end gap-1">
                              {row.revisoes > 0 ? (
                                <BoletaRevisionsButton
                                  boletaId={row.id}
                                  subject={subject}
                                  count={row.revisoes}
                                />
                              ) : null}
                              {canEdit && row.editavel ? (
                                <EditBoletaButton
                                  boleta={{
                                    id: row.id,
                                    tipo: row.tipo,
                                    classeId: row.classe_id,
                                    instrumentoId: row.instrumento_id,
                                    dataOperacao: row.data_operacao,
                                    dataLiquidacao: row.data_liquidacao,
                                    quantidade: row.quantidade,
                                    preco: row.preco_unitario,
                                    custos: row.custos,
                                    contraparte: row.contraparte,
                                  }}
                                  instrumentLabel={row.instrumento_nome}
                                  subject={subject}
                                  linked={row.vinculo === 'ligada'}
                                />
                              ) : null}
                              {canRequestOpinion && row.vinculo !== 'cancelada' ? (
                                <RequestOpinionButton
                                  origin={{ kind: 'boleta', id: row.id }}
                                  subject={subject}
                                  variant="ghost"
                                  size="sm"
                                  label="Parecer do gestor"
                                />
                              ) : null}
                              {canCancel && row.vinculo !== 'cancelada' ? (
                                <CancelBoletaButton boletaId={row.id} subject={subject} />
                              ) : null}
                            </span>
                          );
                        },
                      },
                    ]
                  : []),
              ]}
            />
          )}
        </>
      ) : null}
    </section>
  );
}

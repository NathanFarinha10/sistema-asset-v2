'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DataTable } from '@/shared/components/ui/DataTable';
import { FactList, PanelSection } from '@/shared/components/ui/FactList';
import { FiguresBand } from '@/shared/components/ui/FiguresBand';
import { Select } from '@/shared/components/ui/Field';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { formatCurrency, formatDate, formatNumber, formatPercent } from '@/shared/utils/format';

import { DEBT_SITUATIONS, LAWSUIT_STATUSES } from '../schemas/realEstate.schemas';
import {
  changeDebtSituation,
  changeLawsuitStatus,
  getFinance,
  reverseEvent,
} from '../services/realEstate.service';
import {
  DEBT_SITUATION_LABELS,
  LAWSUIT_KIND_LABELS,
  LAWSUIT_ROLE_LABELS,
  LAWSUIT_STATUS_LABELS,
  PERIODICITY_LABELS,
} from '../utils/realEstateView';

import { ReasonDialog } from './PropertyDialogs';
import {
  DebtDialog,
  InstallmentDialog,
  LawsuitDialog,
  PremisesDialog,
  RecurringDialog,
} from './PropertyFinanceDialogs';

const load = (key: string) => getFinance(key.split('|')[0]);

type Dialog =
  | 'premises'
  | 'recurring'
  | 'debt'
  | 'installment'
  | 'lawsuit'
  | { reverse: { id: string; label: string } };

/**
 * A aba Financeiro do imóvel (pedido do usuário de 12/12/2026, a partir do sistema anterior): as
 * premissas, as despesas recorrentes e o carrego, os débitos e o fluxo a receber, com as métricas
 * que o motor calcula. A tela lê o resultado; sem preço ou sem custo a métrica fica em branco, e
 * nunca vira −100% nem lucro zero. Tudo é fato que só se acrescenta: errou, estorna.
 */
export function PropertyFinance({
  propertyId,
  propertyName,
  canManage,
  onChanged,
}: {
  propertyId: string;
  propertyName: string;
  canManage: boolean;
  onChanged: () => void;
}) {
  const [version, setVersion] = useState(0);
  const remote = useRemote(`${propertyId}|${version}`, load);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [error, setError] = useState<string | null>(null);

  const changed = () => {
    setDialog(null);
    setError(null);
    setVersion((value) => value + 1);
    onChanged();
  };

  if (!remote || remote.status === 'loading') return <LoadingSkeleton variant="page" rows={4} />;
  if (remote.status === 'error')
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  const finance = remote.data;
  const { premissas: p, metricas: m } = finance;
  const base = { propertyId, propertyName, onDone: changed, onClose: () => setDialog(null) };

  const reverseLink = (id: string, label: string) =>
    canManage ? (
      <button
        type="button"
        className="text-caption text-primary underline-offset-2 hover:underline"
        onClick={() => setDialog({ reverse: { id, label } })}
      >
        Estornar
      </button>
    ) : null;

  return (
    <div className="flex flex-col gap-6">
      <FiguresBand
        dense
        figures={[
          { label: 'Líquido do fundo', value: formatCurrency(m.valor_liquido_fundo) },
          {
            label: 'ROI',
            value: m.roi === null ? formatPercent(null) : formatPercent(m.roi, 1, true),
          },
          { label: 'Lucro projetado', value: formatCurrency(m.lucro_projetado) },
          {
            label: 'Dias em estoque',
            value:
              m.dias_em_estoque === null ? formatNumber(null) : formatNumber(m.dias_em_estoque),
          },
        ]}
      />
      <FiguresBand
        dense
        figures={[
          { label: 'Custo total', value: formatCurrency(m.custo_total) },
          { label: 'Excedente', value: formatCurrency(m.excedente) },
          { label: 'Carrego mensal', value: formatCurrency(m.carrego_mensal) },
          { label: 'Débitos em aberto', value: formatCurrency(m.debitos_em_aberto) },
        ]}
      />

      {error ? (
        <p role="alert" className="text-body-md text-destructive">
          {error}
        </p>
      ) : null}

      <PanelSection title="Premissas">
        <FactList
          items={[
            ['Data de aquisição', formatDate(p.data_aquisicao)],
            [
              'Valor de aquisição',
              p.valor_aquisicao === null ? null : formatCurrency(p.valor_aquisicao),
            ],
            ['Valor contábil', p.valor_contabil === null ? null : formatCurrency(p.valor_contabil)],
            ['Valor de mercado', p.valor_mercado === null ? null : formatCurrency(p.valor_mercado)],
            ['Preço pedido', p.preco_pedido === null ? null : formatCurrency(p.preco_pedido)],
            ['Comissão', p.comissao_pct === null ? null : `${formatNumber(p.comissao_pct, 2)}%`],
            ['Entrada em estoque', formatDate(p.data_estoque)],
            ['Desligamento', formatDate(p.data_desligamento)],
            ['Retomado', p.retomado ? 'Sim' : null],
          ]}
        />
        {canManage ? (
          <div>
            <Button size="sm" onClick={() => setDialog('premises')}>
              Informar premissas
            </Button>
          </div>
        ) : null}
      </PanelSection>

      <PanelSection title="Despesas recorrentes">
        {finance.despesas_recorrentes.length === 0 ? (
          <p className="text-body-md text-ink-mute">Nenhuma despesa recorrente.</p>
        ) : (
          <DataTable
            caption="Despesas recorrentes do imóvel"
            rows={finance.despesas_recorrentes}
            getRowKey={(row) => row.id}
            density="dense"
            columns={[
              { key: 'descricao', header: 'Descrição', render: (row) => row.descricao },
              {
                key: 'periodicidade',
                header: 'Periodicidade',
                render: (row) => PERIODICITY_LABELS[row.periodicidade],
              },
              {
                key: 'valor',
                header: 'Valor',
                numeric: true,
                render: (row) => formatCurrency(row.valor),
              },
              {
                key: 'mensal',
                header: 'Por mês',
                numeric: true,
                render: (row) => formatCurrency(row.valor_mensal),
              },
              {
                key: 'quem',
                header: 'Paga',
                render: (row) => (row.pago_pelo_fundo ? 'Fundo' : 'Inquilino ou comprador'),
              },
              {
                key: 'acao',
                header: '',
                render: (row) => reverseLink(row.id, row.descricao),
              },
            ]}
          />
        )}
        {canManage ? (
          <div>
            <Button size="sm" onClick={() => setDialog('recurring')}>
              Nova despesa recorrente
            </Button>
          </div>
        ) : null}
      </PanelSection>

      <PanelSection title="Débitos">
        {finance.debitos.length === 0 ? (
          <p className="text-body-md text-ink-mute">Nenhum débito.</p>
        ) : (
          <DataTable
            caption="Débitos do imóvel"
            rows={finance.debitos}
            getRowKey={(row) => row.id}
            density="dense"
            columns={[
              { key: 'descricao', header: 'Descrição', render: (row) => row.descricao },
              {
                key: 'valor',
                header: 'Valor',
                numeric: true,
                render: (row) => formatCurrency(row.valor),
              },
              {
                key: 'vencimento',
                header: 'Vencimento',
                numeric: true,
                render: (row) => formatDate(row.vencimento),
              },
              {
                key: 'situacao',
                header: 'Situação',
                render: (row) =>
                  canManage ? (
                    <Select
                      aria-label={`Situação de ${row.descricao}`}
                      value={row.situacao}
                      onChange={(event) => {
                        const next = DEBT_SITUATIONS.find((item) => item === event.target.value);
                        if (!next) return;
                        void changeDebtSituation(propertyId, row.id, next)
                          .then(changed)
                          .catch((cause: unknown) =>
                            setError(
                              cause instanceof Error
                                ? cause.message
                                : 'Não foi possível mudar a situação.'
                            )
                          );
                      }}
                    >
                      {DEBT_SITUATIONS.map((item) => (
                        <option key={item} value={item}>
                          {DEBT_SITUATION_LABELS[item]}
                        </option>
                      ))}
                    </Select>
                  ) : (
                    DEBT_SITUATION_LABELS[row.situacao]
                  ),
              },
              { key: 'acao', header: '', render: (row) => reverseLink(row.id, row.descricao) },
            ]}
          />
        )}
        {canManage ? (
          <div>
            <Button size="sm" onClick={() => setDialog('debt')}>
              Registrar débito
            </Button>
          </div>
        ) : null}
      </PanelSection>

      <PanelSection title="Demandas judiciais">
        {finance.demandas.length === 0 ? (
          <p className="text-body-md text-ink-mute">Nenhuma demanda judicial.</p>
        ) : (
          <DataTable
            caption="Demandas judiciais do imóvel"
            rows={finance.demandas}
            getRowKey={(row) => row.id}
            density="dense"
            columns={[
              {
                key: 'demanda',
                header: 'Demanda',
                render: (row) => `${LAWSUIT_KIND_LABELS[row.tipo]} · ${row.descricao}`,
              },
              {
                key: 'processo',
                header: 'Processo',
                numeric: true,
                render: (row) => row.numero ?? '—',
              },
              { key: 'papel', header: 'Fundo', render: (row) => LAWSUIT_ROLE_LABELS[row.papel] },
              {
                key: 'causa',
                header: 'Valor da causa',
                numeric: true,
                render: (row) =>
                  row.valor_da_causa === null ? '—' : formatCurrency(row.valor_da_causa),
              },
              {
                key: 'situacao',
                header: 'Situação',
                render: (row) =>
                  canManage ? (
                    <Select
                      aria-label={`Situação de ${row.descricao}`}
                      value={row.situacao}
                      onChange={(event) => {
                        const next = LAWSUIT_STATUSES.find((item) => item === event.target.value);
                        if (!next) return;
                        void changeLawsuitStatus(propertyId, row.id, next)
                          .then(changed)
                          .catch((cause: unknown) =>
                            setError(
                              cause instanceof Error
                                ? cause.message
                                : 'Não foi possível mudar a situação.'
                            )
                          );
                      }}
                    >
                      {LAWSUIT_STATUSES.map((item) => (
                        <option key={item} value={item}>
                          {LAWSUIT_STATUS_LABELS[item]}
                        </option>
                      ))}
                    </Select>
                  ) : (
                    LAWSUIT_STATUS_LABELS[row.situacao]
                  ),
              },
              { key: 'acao', header: '', render: (row) => reverseLink(row.id, row.descricao) },
            ]}
          />
        )}
        {canManage ? (
          <div>
            <Button size="sm" onClick={() => setDialog('lawsuit')}>
              Registrar demanda
            </Button>
          </div>
        ) : null}
      </PanelSection>

      <PanelSection title="Fluxo a receber">
        {finance.parcelas.length === 0 ? (
          <p className="text-body-md text-ink-mute">Nenhuma parcela a receber.</p>
        ) : (
          <>
            <DataTable
              caption="Parcelas a receber"
              rows={finance.parcelas}
              getRowKey={(row) => row.id}
              density="dense"
              columns={[
                { key: 'descricao', header: 'Descrição', render: (row) => row.descricao },
                {
                  key: 'parcelas',
                  header: 'Parcelas',
                  numeric: true,
                  render: (row) =>
                    row.quantidade > 1
                      ? `${row.quantidade} · ${PERIODICITY_LABELS[row.periodicidade].toLowerCase()}`
                      : '1',
                },
                {
                  key: 'periodo',
                  header: 'Vencimentos',
                  numeric: true,
                  render: (row) =>
                    row.quantidade > 1
                      ? `${formatDate(row.primeiro_vencimento)} a ${formatDate(row.ultimo_vencimento)}`
                      : formatDate(row.primeiro_vencimento),
                },
                {
                  key: 'valor',
                  header: 'Valor da parcela',
                  numeric: true,
                  render: (row) => formatCurrency(row.valor),
                },
                {
                  key: 'total',
                  header: 'Total',
                  numeric: true,
                  render: (row) => formatCurrency(row.total),
                },
                { key: 'acao', header: '', render: (row) => reverseLink(row.id, row.descricao) },
              ]}
            />
            <p className="tnum text-body-md text-ink">
              Total a receber: {formatCurrency(m.total_do_fluxo)}
            </p>
          </>
        )}
        {canManage ? (
          <div>
            <Button size="sm" onClick={() => setDialog('installment')}>
              Novas parcelas
            </Button>
          </div>
        ) : null}
      </PanelSection>
      {dialog === 'premises' ? <PremisesDialog {...base} current={p} /> : null}
      {dialog === 'recurring' ? <RecurringDialog {...base} /> : null}
      {dialog === 'debt' ? <DebtDialog {...base} /> : null}
      {dialog === 'installment' ? <InstallmentDialog {...base} /> : null}
      {dialog === 'lawsuit' ? <LawsuitDialog {...base} /> : null}
      {dialog && typeof dialog === 'object' ? (
        <ReasonDialog
          title={`Estornar: ${dialog.reverse.label}`}
          label="Motivo do estorno"
          submitLabel="Estornar"
          onSubmit={async (text) => {
            await reverseEvent(dialog.reverse.id, text);
            changed();
          }}
          onClose={() => setDialog(null)}
        />
      ) : null}
    </div>
  );
}

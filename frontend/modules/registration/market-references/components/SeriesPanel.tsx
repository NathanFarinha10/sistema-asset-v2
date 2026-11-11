'use client';

import Link from 'next/link';
import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DataTable } from '@/shared/components/ui/DataTable';
import { DateInput, Field, TextArea, TextInput } from '@/shared/components/ui/Field';
import { FactList, PanelSection } from '@/shared/components/ui/FactList';
import { SidePanel } from '@/shared/components/ui/SidePanel';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { formatDate, formatNumber } from '@/shared/utils/format';

import { correctionFormSchema, type ReferenceSeries } from '../schemas/references.schemas';
import { endSeries, getSeriesPoints, requestCorrection } from '../services/references.service';
import {
  instant,
  labelOf,
  pointDate,
  SERIES_CATEGORY_LABELS,
  SERIES_TYPE_LABELS,
  sourceLabel,
} from '../utils/references';

/** A chave leva o id e a versão: `<id>#<n>`. */
const loadPoints = (key: string) => getSeriesPoints(key.split('#')[0]);

function CorrectionForm({
  series,
  onRequested,
}: {
  series: ReferenceSeries;
  onRequested: () => void;
}) {
  const [form, setForm] = useState({ data: '', valor: '', motivo: '' });
  const [state, setState] = useState<{ busy: boolean; error: string | null; done: boolean }>({
    busy: false,
    error: null,
    done: false,
  });
  const set = (key: keyof typeof form, value: string) => {
    setForm((f) => ({ ...f, [key]: value }));
    setState((s) => ({ ...s, done: false }));
  };

  const submit = async () => {
    const parsed = correctionFormSchema.safeParse({
      data: form.data,
      valor: form.valor.trim() === '' ? undefined : Number(form.valor.replace(',', '.')),
      motivo: form.motivo,
    });
    if (!parsed.success) {
      setState({
        busy: false,
        done: false,
        error: parsed.error.issues[0]?.message ?? 'Confira os campos.',
      });
      return;
    }
    setState({ busy: true, error: null, done: false });
    try {
      await requestCorrection(series.id, parsed.data);
      setForm({ data: '', valor: '', motivo: '' });
      setState({ busy: false, error: null, done: true });
      onRequested();
    } catch (error) {
      setState({
        busy: false,
        done: false,
        error: error instanceof Error ? error.message : 'O pedido de correção não foi enviado.',
      });
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <p className="text-body-md text-ink-mute">
        A correção é um pedido: outra pessoa aprova em Atividades › Aprovações, e quem pede não
        aprova. O ponto da fonte não é apagado; a correção vale por cima dele.
        {series.tipo === 'inflacao_mensal' ? ' Índice mensal usa o dia 1º do mês.' : ''}
      </p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="Data do ponto">
          <DateInput value={form.data} onChange={(event) => set('data', event.target.value)} />
        </Field>
        <Field label={`Valor que passa a valer (${series.unidade})`}>
          <TextInput
            className="tnum"
            inputMode="decimal"
            value={form.valor}
            onChange={(event) => set('valor', event.target.value)}
          />
        </Field>
      </div>
      <Field label="Motivo" hint="Pelo menos 10 caracteres.">
        <TextArea value={form.motivo} onChange={(event) => set('motivo', event.target.value)} />
      </Field>
      {state.error ? (
        <p role="alert" className="text-body-md text-destructive">
          {state.error}
        </p>
      ) : null}
      {state.done ? (
        <p role="status" className="text-body-md text-success">
          Pedido enviado. Ele aguarda a aprovação de outra pessoa.
        </p>
      ) : null}
      <div>
        <Button variant="secondary" disabled={state.busy} onClick={() => void submit()}>
          {state.busy ? 'Enviando…' : 'Pedir correção'}
        </Button>
      </div>
    </div>
  );
}

export interface SeriesPanelProps {
  series: ReferenceSeries;
  canEdit: boolean;
  onClose: () => void;
  /** A série mudou (encerrada ou com pedido novo): a lista recarrega. */
  onChanged: () => void;
}

/** A série aberta sobre a lista: fatos, últimos 60 pontos, pedidos aguardando e correção. */
export function SeriesPanel({ series, canEdit, onClose, onChanged }: SeriesPanelProps) {
  const [version, setVersion] = useState(0);
  const [ending, setEnding] = useState<{ confirm: boolean; error: string | null }>({
    confirm: false,
    error: null,
  });
  const remote = useRemote(`${series.id}#${version}`, loadPoints);
  const points = remote?.status === 'ready' ? remote.data : null;

  const end = async () => {
    if (!ending.confirm) {
      setEnding({ confirm: true, error: null });
      return;
    }
    try {
      await endSeries(series.id);
      setEnding({ confirm: false, error: null });
      onChanged();
      onClose();
    } catch (error) {
      setEnding({
        confirm: false,
        error: error instanceof Error ? error.message : 'A série não foi encerrada.',
      });
    }
  };

  const canEnd = canEdit && series.origem === 'manual' && series.ativa;

  return (
    <SidePanel
      title={series.nome}
      open
      onClose={onClose}
      footer={
        canEnd ? (
          <div className="flex flex-col items-end gap-2">
            {ending.error ? (
              <p role="alert" className="text-body-md text-destructive">
                {ending.error}
              </p>
            ) : null}
            <Button variant={ending.confirm ? 'destructive' : 'ghost'} onClick={() => void end()}>
              {ending.confirm ? 'Confirmar: encerrar a série' : 'Encerrar série'}
            </Button>
          </div>
        ) : null
      }
    >
      <div className="flex flex-col gap-8">
        <PanelSection title="A série">
          <FactList
            items={[
              [
                'Código',
                <span key="c" className="tnum">
                  {series.codigo}
                </span>,
              ],
              ['Tipo', labelOf(SERIES_TYPE_LABELS, series.tipo)],
              ['Categoria', labelOf(SERIES_CATEGORY_LABELS, series.categoria)],
              ['Unidade', series.unidade],
              ['Fonte', sourceLabel(series.fonte, series.numero_sgs)],
              ['Origem', series.origem === 'manual' ? 'Criada à mão' : 'Catálogo'],
              [
                'Cobertura',
                <span key="cob" className="tnum">
                  {series.primeiro
                    ? `${pointDate(series.tipo, series.primeiro)} – ${series.ultimo ? pointDate(series.tipo, series.ultimo.data) : '—'} · ${formatNumber(series.pontos)} pontos`
                    : null}
                </span>,
              ],
              [
                'Encerrada em',
                series.encerrada_em ? (
                  <span key="enc" className="tnum">
                    {formatDate(series.encerrada_em)}
                  </span>
                ) : null,
              ],
            ]}
          />
        </PanelSection>

        {remote?.status === 'loading' ? <LoadingSkeleton variant="table" rows={5} /> : null}
        {remote?.status === 'error' ? (
          <ErrorState code={remote.code}>{remote.message}</ErrorState>
        ) : null}

        {points && points.aguardando_aprovacao.length > 0 ? (
          <PanelSection title="Aguardando aprovação">
            <ul className="flex flex-col gap-1 text-body-md">
              {points.aguardando_aprovacao.map((item) => (
                <li key={item.pedido_id} className="tnum">
                  {pointDate(series.tipo, item.data)}
                </li>
              ))}
            </ul>
            <Link
              href="/atividades/aprovacoes"
              className="text-body-md text-primary underline-offset-2 hover:underline"
            >
              Abrir Aprovações
            </Link>
          </PanelSection>
        ) : null}

        {points ? (
          <PanelSection title="Últimos 60 pontos">
            <DataTable
              caption="Últimos pontos da série"
              rows={points.pontos}
              getRowKey={(row) => row.data}
              maxHeight={360}
              emptyMessage="A série ainda não tem pontos."
              columns={[
                {
                  key: 'data',
                  header: 'Data',
                  numeric: true,
                  render: (row) => pointDate(series.tipo, row.data),
                },
                {
                  key: 'valor',
                  header: 'Vale',
                  numeric: true,
                  render: (row) => formatNumber(row.valor, 6),
                },
                {
                  key: 'fonte',
                  header: 'Da fonte',
                  numeric: true,
                  render: (row) =>
                    row.da_fonte !== null && row.da_fonte !== row.valor
                      ? formatNumber(row.da_fonte, 6)
                      : null,
                },
                {
                  key: 'correcao',
                  header: 'Correção',
                  render: (row) =>
                    row.correcao ? (
                      <span className="flex flex-col text-caption">
                        <span className="text-ink">{row.correcao.motivo}</span>
                        <span className="text-ink-mute">
                          Pedida por {row.correcao.pedida_por ?? '—'}, aprovada por{' '}
                          {row.correcao.aprovada_por ?? '—'} em{' '}
                          <span className="tnum">{instant(row.correcao.em)}</span>
                        </span>
                      </span>
                    ) : null,
                },
              ]}
            />
          </PanelSection>
        ) : null}

        {canEdit && series.ativa ? (
          <PanelSection title="Pedir correção de ponto">
            <CorrectionForm
              series={series}
              onRequested={() => {
                setVersion((v) => v + 1);
                onChanged();
              }}
            />
          </PanelSection>
        ) : null}
      </div>
    </SidePanel>
  );
}

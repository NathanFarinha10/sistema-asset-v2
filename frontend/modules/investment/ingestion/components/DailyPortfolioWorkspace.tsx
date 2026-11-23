'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState, type FormEvent } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DataTable } from '@/shared/components/ui/DataTable';
import { DateInput, Field, Select, TextArea, TextInput } from '@/shared/components/ui/Field';
import { FiguresBand } from '@/shared/components/ui/FiguresBand';
import { PanelSection } from '@/shared/components/ui/FactList';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { formatCurrency, formatDate, formatNumber } from '@/shared/utils/format';

import {
  loadDailyQueue,
  loadDailyReview,
  submitDailyPortfolio,
  uploadDailyXml,
  validateDailyPortfolio,
  type DailyAdjustment,
  type DailyReview,
  type DailySnapshot,
} from '../services/dailyPortfolio.service';

import { DailyCorrections } from './DailyCorrections';
import { DailySteps } from './DailySteps';

const loadReview = (key: string) => loadDailyReview(key.split('#')[0]);
const message = (error: unknown) =>
  error instanceof Error ? error.message : 'Não foi possível concluir a ação.';

function XmlInput({
  classe,
  date,
  refresh,
  replacement = false,
}: {
  classe: string;
  date: string;
  refresh: () => void;
  replacement?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const file = new FormData(event.currentTarget).get('arquivo');
    if (!(file instanceof File) || !file.size) return;
    setBusy(true);
    setError('');
    try {
      await uploadDailyXml(classe, date, file);
      refresh();
    } catch (failure) {
      setError(message(failure));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={send} className="flex flex-col items-start gap-3">
      <Field
        label={replacement ? 'XML de substituição' : 'Arquivo XML do administrador'}
        hint="ANBIMA 4.01 · até 25 MB"
      >
        <input
          type="file"
          name="arquivo"
          accept=".xml,application/xml,text/xml"
          required
          disabled={busy}
        />
      </Field>
      {error ? (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      ) : null}
      <Button type="submit" variant={replacement ? 'secondary' : 'primary'} disabled={busy}>
        {busy ? 'Lendo XML…' : replacement ? 'Substituir XML' : 'Ler XML'}
      </Button>
    </form>
  );
}

function Snapshot({ portfolio, title }: { portfolio: DailySnapshot; title: string }) {
  return (
    <PanelSection title={title}>
      <FiguresBand
        figures={[
          { label: 'Patrimônio líquido', value: formatCurrency(portfolio.pl) },
          { label: 'Cota', value: formatNumber(portfolio.cota, 8) },
          { label: 'Cotas emitidas', value: formatNumber(portfolio.cotas, 6) },
          { label: 'A receber', value: formatCurrency(portfolio.a_receber) },
          { label: 'A pagar', value: formatCurrency(portfolio.a_pagar) },
        ]}
      />
      <DataTable
        caption={title}
        rows={portfolio.linhas}
        getRowKey={(row) => String(row.ordem)}
        density="dense"
        maxHeight={340}
        columns={[
          { key: 'ativo', header: 'Ativo', render: (row) => row.nome },
          {
            key: 'qtd',
            header: 'Quantidade',
            numeric: true,
            render: (row) => formatNumber(row.quantidade, 6),
          },
          {
            key: 'preco',
            header: 'Preço unitário',
            numeric: true,
            render: (row) => formatNumber(row.preco, 8),
          },
          {
            key: 'valor',
            header: 'Valor',
            numeric: true,
            render: (row) => formatCurrency(row.valor),
          },
        ]}
      />
      {portfolio.verificacoes.length ? (
        <ul className="flex flex-wrap gap-x-5 gap-y-2">
          {portfolio.verificacoes.map((check) => (
            <li key={check.id} className={check.ok ? 'text-success' : 'text-overdue'}>
              {check.ok ? 'Conferido' : check.severity === 'aviso' ? 'Aviso' : 'Revisar'} ·{' '}
              {check.label}
              {!check.ok ? <span className="tnum"> ({formatCurrency(check.diff)})</span> : null}
            </li>
          ))}
        </ul>
      ) : null}
    </PanelSection>
  );
}

const asAmount = (value: number | null, unit: string) =>
  unit === 'valor' ? formatCurrency(value) : formatNumber(value, 8);

function Comparison({ review }: { review: DailyReview }) {
  const { paralela, xml } = review;
  return (
    <PanelSection title="XML e carteira paralela">
      <p className="text-body-md text-ink-secondary tnum">
        {review.arquivo} ·{' '}
        {review.base
          ? `Carteira paralela calculada a partir de ${formatDate(review.base)}`
          : 'Primeira carteira da classe, sem posição anterior.'}
      </p>
      <div className="grid gap-3 md:grid-cols-2">
        <FiguresBand
          figures={[
            { label: 'PL informado no XML', value: formatCurrency(xml.pl) },
            { label: 'Cota no XML', value: formatNumber(xml.cota, 8) },
          ]}
        />
        {paralela ? (
          <FiguresBand
            figures={[
              {
                label: 'PL da carteira paralela',
                value:
                  paralela.missingPrices.length || review.sem_identificacao.length
                    ? 'Incompleto'
                    : formatCurrency(paralela.netAssets),
                status: 'managerial',
              },
              {
                label: 'Cota da carteira paralela',
                value: review.sem_identificacao.length
                  ? 'Incompleta'
                  : formatNumber(paralela.quotaValue, 8),
              },
            ]}
          />
        ) : null}
      </div>
      {review.sem_identificacao.length ? (
        <p className="text-overdue">
          Ativos da posição anterior sem identificação no cadastro (ISIN de preenchimento, como
          BR0000000000, não identifica): {review.sem_identificacao.join(', ')}. Identifique-os em{' '}
          <Link className="underline" href="/cadastro/instrumentos">
            Cadastro → Instrumentos
          </Link>{' '}
          e atualize a comparação.
        </p>
      ) : null}
      {paralela?.missingPrices.length ? (
        <p className="text-overdue">Há ativos sem preço na carteira paralela.</p>
      ) : null}
      {paralela ? (
        <DataTable
          caption="Diferenças entre XML e carteira paralela"
          rows={review.divergencias}
          getRowKey={(row) => row.key}
          density="dense"
          emptyMessage="Nenhuma diferença acima da tolerância."
          columns={[
            { key: 'item', header: 'Item', render: (row) => row.label },
            {
              key: 'xml',
              header: 'XML',
              numeric: true,
              render: (row) => asAmount(row.administrator, row.unit),
            },
            {
              key: 'paralela',
              header: 'Paralela',
              numeric: true,
              render: (row) => asAmount(row.book, row.unit),
            },
            {
              key: 'diferenca',
              header: 'Diferença',
              numeric: true,
              render: (row) => asAmount(row.difference, row.unit),
            },
          ]}
        />
      ) : null}
    </PanelSection>
  );
}

const balanceFields = {
  valorreceber: 'A receber',
  valorpagar: 'A pagar',
  quantidade: 'Cotas emitidas',
} as const;

function AdjustmentForm({
  review,
  add,
}: {
  review: DailyReview;
  add: (adjustment: DailyAdjustment) => void;
}) {
  const [kind, setKind] = useState<DailyAdjustment['tipo']>('linha');
  const [order, setOrder] = useState(review.xml.linhas[0]?.ordem);
  const line = review.xml.linhas.find((item) => item.ordem === order);

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const motivo = String(data.get('motivo')).trim();
    if (!motivo) return;
    const number = (field: string) => (data.get(field) ? Number(data.get(field)) : null);
    if (kind === 'linha' && line)
      add({
        tipo: kind,
        ordem: line.ordem,
        valor: Number(data.get('valor')),
        quantidade: number('quantidade'),
        preco: number('preco'),
        motivo,
      });
    if (kind === 'retirar' && line) add({ tipo: kind, ordem: line.ordem, motivo });
    if (kind === 'incluir')
      add({ tipo: kind, instrumento: String(data.get('instrumento')), motivo });
    if (kind === 'saldo')
      add({
        tipo: kind,
        campo: data.get('campo') as keyof typeof balanceFields,
        valor: Number(data.get('valor')),
        motivo,
      });
  }

  return (
    <details className="rounded-lg border border-hairline p-4">
      <summary className="cursor-pointer text-primary">Adicionar ajuste ao consolidado</summary>
      <form onSubmit={save} className="mt-4 grid gap-3 sm:grid-cols-2">
        <Field label="Tipo de ajuste">
          <Select
            value={kind}
            onChange={(event) => setKind(event.target.value as DailyAdjustment['tipo'])}
          >
            <option value="linha">Alterar posição do XML</option>
            <option value="retirar">Retirar posição do XML</option>
            <option value="incluir" disabled={!review.inclusoes.length}>
              Incluir ativo da carteira paralela
            </option>
            <option value="saldo">Ajustar saldo ou quantidade de cotas</option>
          </Select>
        </Field>
        {kind === 'linha' || kind === 'retirar' ? (
          <Field label="Posição do XML">
            <Select
              value={order}
              onChange={(event) => setOrder(Number(event.target.value))}
              required
            >
              {review.xml.linhas.map((item) => (
                <option key={item.ordem} value={item.ordem}>
                  {item.nome} · linha {item.ordem}
                </option>
              ))}
            </Select>
          </Field>
        ) : null}
        {kind === 'linha' && line ? (
          <div className="contents" key={line.ordem}>
            <Field label="Valor (R$)">
              <TextInput name="valor" type="number" step="any" required defaultValue={line.valor} />
            </Field>
            <Field label="Quantidade">
              <TextInput
                name="quantidade"
                type="number"
                step="any"
                defaultValue={line.quantidade ?? ''}
              />
            </Field>
            <Field label="Preço unitário">
              <TextInput name="preco" type="number" step="any" defaultValue={line.preco ?? ''} />
            </Field>
          </div>
        ) : null}
        {kind === 'incluir' ? (
          <Field label="Ativo da paralela">
            <Select name="instrumento" required>
              {review.inclusoes.map((item) => (
                <option key={item.instrumento} value={item.instrumento ?? ''}>
                  {item.nome}
                </option>
              ))}
            </Select>
          </Field>
        ) : null}
        {kind === 'saldo' ? (
          <>
            <Field label="Saldo">
              <Select name="campo">
                {Object.entries(balanceFields).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Novo valor">
              <TextInput name="valor" type="number" min="0" step="any" required />
            </Field>
          </>
        ) : null}
        <Field label="Motivo do ajuste" className="sm:col-span-2">
          <TextArea name="motivo" required maxLength={2000} rows={2} />
        </Field>
        <div>
          <Button type="submit">Registrar ajuste</Button>
        </div>
      </form>
    </details>
  );
}

function DailyReviewPanel({
  review,
  date,
  classe,
  canUpload,
  canReview,
  refresh,
}: {
  review: DailyReview;
  date: string;
  classe: string;
  canUpload: boolean;
  canReview: boolean;
  refresh: () => void;
}) {
  const [adjustments, setAdjustments] = useState<DailyAdjustment[]>(review.ajustes);
  const [reason, setReason] = useState('');
  const [validated, setValidated] = useState<DailySnapshot | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const locked =
    review.pedido?.status === 'pendente' ||
    review.pedido?.status === 'aprovado' ||
    Boolean(review.publicado_em);
  const valid =
    validated &&
    validated.cotas > 0 &&
    validated.verificacoes.every((check) => check.ok || check.severity === 'aviso');
  const step = review.publicado_em ? 5 : locked ? 3 : validated ? 2 : 1;
  const input = { ajustes: adjustments, motivo: reason.trim(), versao: review.versao };

  async function advance() {
    setBusy(true);
    setError('');
    try {
      if (valid) {
        await submitDailyPortfolio(review.id, input);
        refresh();
      } else {
        setValidated(
          await validateDailyPortfolio(review.id, {
            ...input,
            motivo: input.motivo || 'Validação da carteira consolidada',
          })
        );
      }
    } catch (failure) {
      setError(message(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <DailySteps current={step} />
      {review.publicado_em ? (
        <p role="status" className="text-success">
          Carteira publicada no histórico oficial do fundo.
        </p>
      ) : null}
      {review.pedido?.status === 'pendente' ? (
        <p role="status">
          Aguarda aprovação de outra pessoa em{' '}
          <Link
            className="text-primary underline"
            href={`/atividades/aprovacoes?pedido=${review.pedido.id}`}
          >
            Atividades → Aprovações
          </Link>
          .
        </p>
      ) : null}
      {locked ? (
        <div>
          <Button variant="ghost" onClick={refresh}>
            Atualizar situação
          </Button>
        </div>
      ) : null}
      {review.pedido?.status === 'devolvido' ? (
        <p className="text-overdue">Pedido devolvido. {review.pedido.nota}</p>
      ) : null}
      <Comparison review={review} />
      <Snapshot
        portfolio={validated ?? review.consolidado ?? review.xml}
        title={
          validated || review.consolidado
            ? 'Carteira consolidada'
            : 'Carteira consolidada proposta · base XML'
        }
      />
      {locked && review.ajustes.length ? (
        <PanelSection title="Justificativas do pedido">
          <ul className="list-disc pl-5">
            {review.ajustes.map((item, index) => (
              <li key={index}>{item.motivo}</li>
            ))}
          </ul>
        </PanelSection>
      ) : null}
      {!locked && canReview ? (
        <PanelSection title="Revisar e encaminhar">
          <AdjustmentForm
            review={review}
            add={(adjustment) => {
              setAdjustments((current) => [...current, adjustment]);
              setValidated(null);
              setError('');
            }}
          />
          {adjustments.map((adjustment, index) => (
            <div key={index} className="flex flex-wrap items-center gap-2">
              <span>{adjustment.motivo}</span>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setAdjustments((current) => current.filter((_, i) => i !== index));
                  setValidated(null);
                }}
              >
                Descartar ajuste
              </Button>
            </div>
          ))}
          {valid ? (
            <Field label="Justificativa do encaminhamento">
              <TextArea
                required
                maxLength={2000}
                rows={2}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
              />
            </Field>
          ) : null}
          {error ? (
            <p role="alert" className="text-destructive">
              {error}
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button
              variant="primary"
              onClick={() => void advance()}
              disabled={busy || Boolean(valid && !reason.trim())}
            >
              {busy
                ? 'Processando…'
                : valid
                  ? 'Enviar para aprovação'
                  : 'Validar carteiras e ajustes'}
            </Button>
            {validated ? (
              <Button variant="ghost" disabled={busy} onClick={() => setValidated(null)}>
                Voltar aos ajustes
              </Button>
            ) : null}
            <Button variant="ghost" onClick={refresh}>
              Atualizar comparação
            </Button>
          </div>
        </PanelSection>
      ) : null}
      {canReview ? (
        <DailyCorrections
          reviewId={review.id}
          pending={review.pedido?.status === 'pendente'}
          published={Boolean(review.publicado_em)}
          refresh={refresh}
        />
      ) : null}
      {!locked && canUpload ? (
        <details className="rounded-lg border border-hairline p-4">
          <summary className="mb-2 cursor-pointer text-primary">Trocar arquivo de origem</summary>
          <XmlInput classe={classe} date={date} refresh={refresh} replacement />
        </details>
      ) : null}
    </div>
  );
}

export function DailyPortfolioWorkspace({
  canUpload,
  canReview,
}: {
  canUpload: boolean;
  canReview: boolean;
}) {
  const [revision, setRevision] = useState(0);
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const queue = useRemote(String(revision), loadDailyQueue);
  const data = queue?.status === 'ready' ? queue.data : null;
  const classId = params.get('classe');
  const chosen = data?.classes.find((item) => item.id === classId);
  const date = params.get('dia') ?? chosen?.pendentes[0] ?? data?.hoje ?? '';
  const review = useRemote(chosen && date ? `${chosen.id}|${date}#${revision}` : null, loadReview);
  const funds = [
    ...new Map(data?.classes.map((item) => [item.fundo_id, item.fundo])).entries(),
  ].sort((a, b) => a[1].localeCompare(b[1], 'pt-BR'));
  const refresh = () => setRevision((previous) => previous + 1);

  function select(classe: string, day: string | null = null) {
    const query = new URLSearchParams(params.toString());
    if (classe) query.set('classe', classe);
    else query.delete('classe');
    if (day) query.set('dia', day);
    else query.delete('dia');
    router.replace(`${pathname}?${query}`, { scroll: false });
  }

  if (queue?.status === 'error') return <ErrorState>{queue.message}</ErrorState>;
  if (!data) return <LoadingSkeleton variant="table" rows={4} />;
  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Fundo">
          <Select
            value={chosen?.fundo_id ?? ''}
            onChange={(event) =>
              select(data.classes.find((item) => item.fundo_id === event.target.value)?.id ?? '')
            }
          >
            <option value="">Selecione um fundo</option>
            {funds.map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </Select>
        </Field>
        {chosen ? (
          <>
            <Field label="Classe">
              <Select value={chosen.id} onChange={(event) => select(event.target.value)}>
                {data.classes
                  .filter((item) => item.fundo_id === chosen.fundo_id)
                  .map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.classe}
                    </option>
                  ))}
              </Select>
            </Field>
            <Field label="Dias pendentes">
              <Select
                value={chosen.pendentes.includes(date) ? date : ''}
                onChange={(event) => select(chosen.id, event.target.value)}
              >
                <option value="">
                  {chosen.pendentes.length ? 'Escolha uma data pendente' : 'Nenhuma data pendente'}
                </option>
                {chosen.pendentes.map((item) => (
                  <option key={item} value={item}>
                    {formatDate(item)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Data da carteira">
              <DateInput
                max={data.hoje}
                value={date}
                onChange={(event) => select(chosen.id, event.target.value)}
              />
            </Field>
          </>
        ) : null}
      </div>
      {!chosen ? (
        <EmptyState title="Selecione um fundo">
          Os dias pendentes aparecem ao escolher a classe.
        </EmptyState>
      ) : null}
      {review?.status === 'loading' ? <LoadingSkeleton variant="table" rows={5} /> : null}
      {review?.status === 'error' ? <ErrorState>{review.message}</ErrorState> : null}
      {chosen && review?.status === 'ready' ? (
        review.data ? (
          <DailyReviewPanel
            key={`${review.data.id}|${revision}`}
            review={review.data}
            date={date}
            classe={chosen.id}
            canUpload={canUpload}
            canReview={canReview}
            refresh={refresh}
          />
        ) : (
          <PanelSection title={`Carteira de ${formatDate(date)}`}>
            <DailySteps current={0} />
            {canUpload ? (
              <XmlInput
                key={`${chosen.id}|${date}`}
                classe={chosen.id}
                date={date}
                refresh={refresh}
              />
            ) : (
              <p className="text-ink-secondary">Aguardando o XML do administrador.</p>
            )}
          </PanelSection>
        )
      ) : null}
    </div>
  );
}

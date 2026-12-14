'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DataTable } from '@/shared/components/ui/DataTable';
import { Field, Select, TextArea, TextInput } from '@/shared/components/ui/Field';
import { FiguresBand } from '@/shared/components/ui/FiguresBand';
import { PanelSection } from '@/shared/components/ui/FactList';
import { SearchPicker, type PickerOption } from '@/shared/components/ui/SearchPicker';
import { formatCurrency, formatDate, formatNumber } from '@/shared/utils/format';

import {
  publishDailyPortfolio,
  searchDailyInstruments,
  validateDailyPortfolio,
  type DailyAdjustment,
  type DailyReview,
  type DailySnapshot,
  type DailyStatement,
} from '../services/dailyPortfolio.service';

import { ConsolidationStatement } from './ConsolidationStatement';
import { DailyCorrections } from './DailyCorrections';
import { DailySteps } from './DailySteps';
import { DailyXmlStart } from './DailyXmlStart';

const message = (error: unknown) =>
  error instanceof Error ? error.message : 'Não foi possível concluir a ação.';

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
  const historical = review.origem.tipo === 'historico';
  return (
    <PanelSection title={historical ? 'XML do administrador' : 'XML e carteira paralela'}>
      <p className="text-body-md text-ink-secondary tnum">
        {review.arquivo} ·{' '}
        {historical
          ? 'Publicada pelo lote histórico, sem comparação com a carteira paralela.'
          : review.base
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
  const [kind, setKind] = useState<DailyAdjustment['tipo']>(
    review.origem.tipo === 'manual' ? 'novo' : 'linha'
  );
  const [order, setOrder] = useState(review.xml.linhas[0]?.ordem);
  const [instrument, setInstrument] = useState<PickerOption | null>(null);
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
    if (kind === 'novo' && instrument) {
      add({
        tipo: kind,
        instrumento: instrument.id,
        quantidade: Number(data.get('quantidade')),
        preco: Number(data.get('preco')),
        valor: Number(data.get('valor')),
        motivo,
      });
      setInstrument(null);
    }
    if (kind === 'saldo')
      add({
        tipo: kind,
        campo: data.get('campo') as keyof typeof balanceFields,
        valor: Number(data.get('valor')),
        motivo,
      });
    event.currentTarget.reset();
  }

  return (
    <details
      className="rounded-lg border border-hairline p-4"
      open={review.origem.tipo === 'manual'}
    >
      <summary className="cursor-pointer text-primary">Adicionar ajuste ao consolidado</summary>
      <form onSubmit={save} className="mt-4 grid gap-3 sm:grid-cols-2">
        <Field label="Tipo de ajuste">
          <Select
            value={kind}
            onChange={(event) => setKind(event.target.value as DailyAdjustment['tipo'])}
          >
            <option value="linha">Alterar posição do XML</option>
            <option value="retirar">Retirar posição do XML</option>
            <option value="novo">Incluir ativo do cadastro</option>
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
        {kind === 'novo' ? (
          <>
            <Field
              label="Ativo do cadastro"
              hint="Busque por nome, ticker, ISIN ou código CETIP."
              className="sm:col-span-2"
            >
              <SearchPicker
                label="Buscar ativo"
                placeholder="Ticker, ISIN, código CETIP ou nome"
                value={instrument}
                onChange={setInstrument}
                search={searchDailyInstruments}
                emptyMessage="Nenhum ativo do cadastro com esse termo."
              />
            </Field>
            <Field label="Quantidade" hint="Negativa para posição vendida.">
              <TextInput name="quantidade" type="number" step="any" required />
            </Field>
            <Field label="Preço unitário">
              <TextInput name="preco" type="number" step="any" required />
            </Field>
            <Field label="Valor de mercado (R$)">
              <TextInput name="valor" type="number" step="any" required />
            </Field>
          </>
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
          <Button type="submit" disabled={kind === 'novo' && !instrument}>
            Registrar ajuste
          </Button>
        </div>
      </form>
    </details>
  );
}

function describe(adjustment: DailyAdjustment, review: DailyReview) {
  const name = (order: number) =>
    review.xml.linhas.find((item) => item.ordem === order)?.nome ?? `linha ${order}`;
  switch (adjustment.tipo) {
    case 'linha':
      return `Alterar ${name(adjustment.ordem)}`;
    case 'retirar':
      return `Retirar ${name(adjustment.ordem)}`;
    case 'incluir':
      return 'Incluir ativo da carteira paralela';
    case 'novo':
      return 'Incluir ativo do cadastro';
    case 'saldo':
      return `Ajustar ${balanceFields[adjustment.campo].toLowerCase()}`;
  }
}

const ORIGIN_NOTE = {
  manual: (review: DailyReview) =>
    `Carteira manual: as posições vêm de ${review.arquivo}${
      review.origem.data_xml ? `, que é do dia ${formatDate(review.origem.data_xml)}` : ''
    }, e foram aplicadas a ${formatDate(review.data)}. Ajuste o que for preciso e publique.`,
  historico: () => 'Publicada pelo lote histórico: vale o XML do administrador.',
  xml: () => null,
} as const;

export function DailyReviewPanel({
  review,
  classe,
  today,
  canUpload,
  canReview,
  refresh,
}: {
  review: DailyReview;
  classe: string;
  today: string;
  canUpload: boolean;
  canReview: boolean;
  refresh: () => void;
}) {
  const [adjustments, setAdjustments] = useState<DailyAdjustment[]>(review.ajustes);
  const [reason, setReason] = useState('');
  const [validated, setValidated] = useState<{
    consolidado: DailySnapshot;
    demonstrativo: DailyStatement;
  } | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const published = Boolean(review.publicado_em);
  const legacyPending = review.pedido?.status === 'pendente';
  const locked = legacyPending || published;
  const valid =
    validated &&
    validated.consolidado.cotas > 0 &&
    validated.consolidado.verificacoes.every((check) => check.ok || check.severity === 'aviso');
  const step = published ? 5 : validated ? 3 : 2;
  const input = {
    ajustes: adjustments,
    versao: review.versao,
    ...(reason.trim() ? { motivo: reason.trim() } : {}),
  };
  const note = ORIGIN_NOTE[review.origem.tipo](review);

  async function advance() {
    setBusy(true);
    setError('');
    try {
      if (valid) {
        await publishDailyPortfolio(review.id, input);
        refresh();
      } else {
        setValidated(await validateDailyPortfolio(review.id, input));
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
      {published ? (
        <p role="status" className="text-success">
          Carteira de {formatDate(review.data)} publicada no histórico oficial do fundo.
        </p>
      ) : null}
      {note ? <p role="status">{note}</p> : null}
      {legacyPending ? (
        <p role="status">
          Esta carteira foi enviada para aprovação antes de a publicação passar a ser direta (
          <Link
            className="text-primary underline"
            href={`/atividades/aprovacoes?pedido=${review.pedido?.id}`}
          >
            Atividades → Aprovações
          </Link>
          ). Volte a carteira para a revisão para publicá-la aqui.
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
      <ConsolidationStatement
        key={validated ? 'consolidado' : 'xml'}
        statement={validated?.demonstrativo ?? review.demonstrativo}
        title={
          validated || review.consolidado
            ? 'Demonstrativo da carteira consolidada'
            : 'Demonstrativo da carteira · base XML'
        }
      />
      <Comparison review={review} />
      <Snapshot
        portfolio={validated?.consolidado ?? review.consolidado ?? review.xml}
        title={
          validated || review.consolidado
            ? 'Carteira consolidada'
            : 'Carteira consolidada proposta · base XML'
        }
      />
      {published && review.ajustes.length ? (
        <PanelSection title="Ajustes da publicação">
          <ul className="list-disc pl-5">
            {review.ajustes.map((item, index) => (
              <li key={index}>
                {describe(item, review)}: {item.motivo}
              </li>
            ))}
          </ul>
        </PanelSection>
      ) : null}
      {!locked && canReview ? (
        <PanelSection title="Revisar e publicar">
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
              <span>
                {describe(adjustment, review)}: {adjustment.motivo}
              </span>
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
            <Field label="Justificativa da publicação" hint="Opcional.">
              <TextArea
                maxLength={2000}
                rows={2}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
              />
            </Field>
          ) : null}
          {validated && !valid ? (
            <p role="alert" className="text-overdue">
              A carteira consolidada ainda tem verificação obrigatória sem fechar. Ajuste e valide
              de novo.
            </p>
          ) : null}
          {valid ? (
            <p className="text-body-md text-ink-secondary">
              Ao publicar, a carteira de {formatDate(review.data)} passa a valer no histórico
              oficial da classe. A versão anterior do dia, se houver, fica guardada.
            </p>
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
              disabled={busy || Boolean(validated && !valid)}
            >
              {busy ? 'Processando…' : valid ? 'Publicar carteira' : 'Validar carteira e ajustes'}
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
          pending={legacyPending}
          published={published}
          refresh={refresh}
        />
      ) : null}
      {!locked && canUpload ? (
        <details className="rounded-lg border border-hairline p-4">
          <summary className="mb-2 cursor-pointer text-primary">Trocar arquivo de origem</summary>
          <DailyXmlStart
            classe={classe}
            today={today}
            replacement
            manual={review.origem.tipo === 'manual'}
            fixedDate={review.data}
            onStaged={refresh}
          />
        </details>
      ) : null}
    </div>
  );
}

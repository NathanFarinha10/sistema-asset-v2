'use client';

import { ArrowDownRight, ArrowRight, ArrowUpRight } from 'lucide-react';
import type { ReactNode } from 'react';

import { Field, Select, TextInput } from '@/shared/components/ui/Field';
import { PanelSection } from '@/shared/components/ui/FactList';
import { formatCurrency, formatDate, formatNumber } from '@/shared/utils/format';

import type {
  DailyEventKind,
  DailyMovementBoleta,
  DailyMovementDecision,
  DailyMovements as Movements,
  DailyMovementSuggestion,
} from '../services/dailyPortfolio.service';
import { EVENT_OPTIONS, eventsFor, suggestedFactor } from '../utils/positionEvents';

export type DecisionMap = Record<string, DailyMovementDecision>;

/** As decisões já guardadas numa carteira publicada, no formato que a tela edita. */
export function decisionsOf(movements: Movements): DecisionMap {
  const map: DecisionMap = {};
  for (const item of movements.sugestoes) {
    if (!item.decisao) continue;
    map[item.chave] = {
      chave: item.chave,
      decisao: item.decisao.tipo,
      ...(item.decisao.boleta_id ? { boleta_id: item.decisao.boleta_id } : {}),
      ...(item.decisao.registrar_boleta ? { registrar_boleta: true } : {}),
      ...(item.decisao.evento ? { evento: item.decisao.evento } : {}),
      ...(item.decisao.fator !== null ? { fator: item.decisao.fator } : {}),
      ...(item.decisao.valor !== null ? { valor: item.decisao.valor } : {}),
      ...(item.decisao.nota ? { nota: item.decisao.nota } : {}),
    };
  }
  return map;
}

const SIDES = { compra: 'Compra', venda: 'Venda' } as const;
const BOLETA_SITUATIONS: Record<DailyMovementBoleta['situacao'], string> = {
  confere: 'Confere com uma movimentação do XML',
  quantidade_diferente: 'O XML mostra movimentação do ativo em outra quantidade',
  sem_movimentacao: 'O XML não mostra movimentação desta boleta',
};

function BoletasNotice({ boletas }: { boletas: DailyMovementBoleta[] }) {
  if (boletas.length === 0) return null;
  return (
    <PanelSection title="Boletas do período">
      <p role="status" className="text-body-md text-ink-secondary">
        Há {boletas.length} boleta(s) registrada(s) para esta subclasse desde a carteira anterior.
        Confira abaixo se a carteira de hoje mostra as operações.
      </p>
      <ul className="flex flex-col gap-2">
        {boletas.map((boleta) => (
          <li
            key={boleta.id}
            className={boleta.situacao === 'confere' ? 'text-success' : 'text-overdue'}
          >
            <span className="tnum">
              {SIDES[boleta.tipo]} · {formatDate(boleta.data)} · {boleta.ativo ?? 'ativo'} ·{' '}
              {formatNumber(boleta.quantidade, 6)} a {formatCurrency(boleta.preco)}
            </span>{' '}
            — {BOLETA_SITUATIONS[boleta.situacao]}.
          </li>
        ))}
      </ul>
    </PanelSection>
  );
}

function Stat({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-caption text-ink-mute">{label}</dt>
      <dd className="tnum text-body-md text-ink">{children}</dd>
    </div>
  );
}

function Suggestion({
  item,
  boletas,
  decision,
  onDecide,
  editable,
}: {
  item: DailyMovementSuggestion;
  boletas: DailyMovementBoleta[];
  decision: DailyMovementDecision | undefined;
  onDecide: (key: string, decision: DailyMovementDecision | null) => void;
  editable: boolean;
}) {
  const candidates = item.boletas.flatMap((id) => boletas.filter((boleta) => boleta.id === id));
  const kind = decision?.decisao ?? '';
  const choice = decision?.boleta_id ?? (decision?.registrar_boleta ? 'registrar' : 'nenhuma');
  const event = decision?.evento;
  const option = event ? EVENT_OPTIONS[event] : null;
  const patch = (changes: Partial<DailyMovementDecision>) =>
    onDecide(item.chave, { ...(decision as DailyMovementDecision), ...changes });
  const bought = item.sentido === 'compra';
  const delta = item.quantidade - item.quantidade_anterior;

  function decide(value: string) {
    if (value === '') return onDecide(item.chave, null);
    if (value === 'evento') return onDecide(item.chave, { chave: item.chave, decisao: 'evento' });
    const exact = candidates.length === 1 && candidates[0].situacao === 'confere';
    onDecide(item.chave, {
      chave: item.chave,
      decisao: 'movimentacao',
      ...(exact ? { boleta_id: candidates[0].id } : {}),
    });
  }

  function pickEvent(value: string) {
    const next = value as DailyEventKind | '';
    const factor = next
      ? suggestedFactor(next, item.quantidade_anterior, item.quantidade)
      : undefined;
    onDecide(item.chave, {
      chave: item.chave,
      decisao: 'evento',
      ...(next ? { evento: next } : {}),
      ...(factor ? { fator: factor } : {}),
      ...(decision?.nota ? { nota: decision.nota } : {}),
    });
  }

  function pick(value: string) {
    const next: DailyMovementDecision = {
      chave: item.chave,
      decisao: 'movimentacao',
      ...(decision?.preco !== undefined ? { preco: decision.preco } : {}),
      ...(decision?.nota ? { nota: decision.nota } : {}),
    };
    if (value === 'registrar') next.registrar_boleta = true;
    else if (value !== 'nenhuma') next.boleta_id = value;
    onDecide(item.chave, next);
  }

  return (
    <li className="flex flex-col gap-4 rounded-lg border border-hairline bg-canvas p-4 shadow-level-1">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary-subdued text-primary"
          >
            {bought ? <ArrowUpRight className="size-5" /> : <ArrowDownRight className="size-5" />}
          </span>
          <div className="flex flex-col">
            <strong className="text-ink-heading">{item.nome}</strong>
            <span className="text-caption text-ink-mute">
              {SIDES[item.sentido]} sugerida
              {item.situacao === 'nova' ? ' · posição nova' : null}
              {item.situacao === 'encerrada' ? ' · posição encerrada' : null}
            </span>
          </div>
        </div>
        <dl className="flex flex-wrap gap-x-8 gap-y-3">
          <Stat label="Quantidade">
            <span className="inline-flex items-center gap-1.5">
              {formatNumber(item.quantidade_anterior, 6)}
              <ArrowRight aria-hidden="true" className="size-3.5 text-ink-mute" />
              {formatNumber(item.quantidade, 6)}
              <span className="text-caption text-ink-mute">
                ({delta > 0 ? '+' : ''}
                {formatNumber(delta, 6)})
              </span>
            </span>
          </Stat>
          {item.preco !== null ? (
            <Stat label="Preço de referência">{formatNumber(item.preco, 8)}</Stat>
          ) : null}
          {item.valor_estimado !== null ? (
            <Stat label="Valor estimado">{formatCurrency(item.valor_estimado)}</Stat>
          ) : null}
        </dl>
      </div>
      {!item.instrumento ? (
        <p className="text-body-md text-overdue">
          Este ativo ainda não está identificado no cadastro: a movimentação entra no histórico, mas
          a boleta só pode ser registrada depois de identificá-lo.
        </p>
      ) : null}
      <div className="grid gap-3 border-t border-hairline pt-4 md:grid-cols-2">
        <Field label="Determinar Evento">
          <Select
            value={kind}
            disabled={!editable}
            onChange={(changed) => decide(changed.target.value)}
          >
            <option value="">Escolha…</option>
            <option value="movimentacao">Compra/Venda</option>
            <option value="evento">Evento</option>
          </Select>
        </Field>
        {kind === 'movimentacao' ? (
          <Field label="Boleta">
            <Select
              value={choice}
              disabled={!editable}
              onChange={(changed) => pick(changed.target.value)}
            >
              <option value="nenhuma">Não registrar boleta</option>
              {candidates.map((boleta) => (
                <option key={boleta.id} value={boleta.id}>
                  {formatDate(boleta.data)} · {formatNumber(boleta.quantidade, 6)} a{' '}
                  {formatNumber(boleta.preco, 8)}
                  {boleta.situacao === 'confere' ? '' : ' (quantidade diferente)'}
                </option>
              ))}
              <option value="registrar" disabled={!item.instrumento}>
                Registrar Boleta
              </option>
            </Select>
          </Field>
        ) : null}
        {kind === 'movimentacao' ? (
          <Field label="Preço da operação" hint="Opcional: sem ele vale o preço de referência.">
            <TextInput
              type="number"
              step="any"
              min="0"
              disabled={!editable}
              value={decision?.preco ?? ''}
              onChange={(changed) =>
                patch({
                  preco: changed.target.value === '' ? undefined : Number(changed.target.value),
                })
              }
            />
          </Field>
        ) : null}
        {kind === 'evento' ? (
          <Field label="Tipo de evento" hint={option?.hint}>
            <Select
              value={event ?? ''}
              disabled={!editable}
              onChange={(changed) => pickEvent(changed.target.value)}
            >
              <option value="">Escolha…</option>
              {eventsFor(item.sentido, item.quantidade_anterior, item.quantidade).map(
                (candidate) => (
                  <option key={candidate} value={candidate}>
                    {EVENT_OPTIONS[candidate].label}
                  </option>
                )
              )}
            </Select>
          </Field>
        ) : null}
        {kind === 'evento' && event && option?.factor ? (
          <Field
            label="Fator"
            hint={
              event === 'grupamento'
                ? 'Quantos ativos viram um (ex.: 10 para 10 por 1).'
                : 'Quantos ativos nascem de cada um (ex.: 3 para 1 por 3).'
            }
          >
            <TextInput
              type="number"
              step="any"
              min="1"
              disabled={!editable}
              value={decision?.fator ?? ''}
              onChange={(changed) =>
                patch({
                  fator: changed.target.value === '' ? undefined : Number(changed.target.value),
                })
              }
            />
          </Field>
        ) : null}
        {kind === 'evento' && event && option?.amount ? (
          <Field label="Valor recebido (R$)" hint="Opcional.">
            <TextInput
              type="number"
              step="any"
              min="0"
              disabled={!editable}
              value={decision?.valor ?? ''}
              onChange={(changed) =>
                patch({
                  valor: changed.target.value === '' ? undefined : Number(changed.target.value),
                })
              }
            />
          </Field>
        ) : null}
        {kind !== '' && (kind === 'movimentacao' || event) ? (
          <Field
            label="Nota"
            hint={event === 'outro' ? 'Obrigatória: explique o evento.' : 'Opcional.'}
            className={kind === 'evento' ? 'md:col-span-2' : undefined}
          >
            <TextInput
              maxLength={2000}
              disabled={!editable}
              required={event === 'outro'}
              value={decision?.nota ?? ''}
              onChange={(changed) => patch({ nota: changed.target.value || undefined })}
            />
          </Field>
        ) : null}
      </div>
    </li>
  );
}

/**
 * A leitura de movimentações da carteira: a quantidade de um ativo subiu ou caiu, então
 * provavelmente houve compra ou venda. O sistema sugere; o analista decide se foi compra ou venda
 * (vai para Fundos › Movimentações e cumpre uma boleta) ou um evento do ativo (vencimento,
 * amortização, bonificação, grupamento, desdobramento ou outro), cada um com os seus detalhes. As
 * boletas do período aparecem como aviso, para conferir se a operação aconteceu.
 */
export function DailyMovements({
  movements,
  decisions,
  onDecide,
  editable,
}: {
  movements: Movements;
  decisions: DecisionMap;
  onDecide: (key: string, decision: DailyMovementDecision | null) => void;
  editable: boolean;
}) {
  return (
    <>
      <BoletasNotice boletas={movements.boletas} />
      {movements.sugestoes.length > 0 ? (
        <PanelSection title="Sugestão de Leitura de Movimentação Realizada">
          <ul className="flex flex-col gap-3">
            {movements.sugestoes.map((item) => (
              <Suggestion
                key={item.chave}
                item={item}
                boletas={movements.boletas}
                decision={decisions[item.chave]}
                onDecide={onDecide}
                editable={editable}
              />
            ))}
          </ul>
        </PanelSection>
      ) : null}
    </>
  );
}

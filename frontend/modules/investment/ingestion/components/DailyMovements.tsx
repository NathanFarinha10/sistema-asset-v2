'use client';

import { Field, Select, TextInput } from '@/shared/components/ui/Field';
import { PanelSection } from '@/shared/components/ui/FactList';
import { StatusSeal } from '@/shared/components/ui/StatusSeal';
import { formatCurrency, formatDate, formatNumber } from '@/shared/utils/format';

import type {
  DailyMovementBoleta,
  DailyMovementDecision,
  DailyMovements as Movements,
  DailyMovementSuggestion,
} from '../services/dailyPortfolio.service';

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
        Há {boletas.length} boleta(s) registrada(s) para esta classe desde a carteira anterior.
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
  const patch = (changes: Partial<DailyMovementDecision>) =>
    onDecide(item.chave, { ...(decision as DailyMovementDecision), ...changes });

  function decide(value: string) {
    if (value === '') return onDecide(item.chave, null);
    if (value === 'ajuste') return onDecide(item.chave, { chave: item.chave, decisao: 'ajuste' });
    const exact = candidates.length === 1 && candidates[0].situacao === 'confere';
    onDecide(item.chave, {
      chave: item.chave,
      decisao: 'movimentacao',
      ...(exact ? { boleta_id: candidates[0].id } : {}),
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
    <li className="flex flex-col gap-3 rounded-lg border border-hairline p-4">
      <div className="flex flex-wrap items-center gap-2">
        <StatusSeal status="estimated" />
        <strong>{item.nome}</strong>
        <span>
          {SIDES[item.sentido]}
          {item.situacao === 'nova' ? ' · posição nova' : null}
          {item.situacao === 'encerrada' ? ' · posição encerrada' : null}
        </span>
      </div>
      <p className="text-body-md text-ink-secondary tnum">
        Quantidade de {formatNumber(item.quantidade_anterior, 6)} para{' '}
        {formatNumber(item.quantidade, 6)}: {formatNumber(item.quantidade_movimentada, 6)}{' '}
        {item.sentido === 'compra' ? 'a mais' : 'a menos'}
        {item.preco !== null ? ` · preço de referência ${formatNumber(item.preco, 8)}` : ''}
        {item.valor_estimado !== null
          ? ` · valor estimado ${formatCurrency(item.valor_estimado)}`
          : ''}
      </p>
      {!item.instrumento ? (
        <p className="text-body-md text-overdue">
          Este ativo ainda não está identificado no cadastro: a movimentação entra no histórico, mas
          a boleta só pode ser registrada depois de identificá-lo.
        </p>
      ) : null}
      <div className="grid gap-3 md:grid-cols-2">
        <Field label="O que foi isso?">
          <Select
            value={kind}
            disabled={!editable}
            onChange={(event) => decide(event.target.value)}
          >
            <option value="">Escolha…</option>
            <option value="movimentacao">Foi uma movimentação (compra ou venda)</option>
            <option value="ajuste">Foi outra coisa (vencimento, amortização, ajuste)</option>
          </Select>
        </Field>
        {kind === 'movimentacao' ? (
          <Field label="Boleta">
            <Select
              value={choice}
              disabled={!editable}
              onChange={(event) => pick(event.target.value)}
            >
              <option value="nenhuma">Sem boleta: só no histórico do fundo</option>
              {candidates.map((boleta) => (
                <option key={boleta.id} value={boleta.id}>
                  {formatDate(boleta.data)} · {formatNumber(boleta.quantidade, 6)} a{' '}
                  {formatNumber(boleta.preco, 8)}
                  {boleta.situacao === 'confere' ? '' : ' (quantidade diferente)'}
                </option>
              ))}
              <option value="registrar" disabled={!item.instrumento}>
                Registrar a boleta agora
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
              onChange={(event) =>
                patch({ preco: event.target.value === '' ? undefined : Number(event.target.value) })
              }
            />
          </Field>
        ) : null}
        {kind !== '' ? (
          <Field label={kind === 'ajuste' ? 'Por que é ajuste?' : 'Nota'} hint="Opcional.">
            <TextInput
              maxLength={2000}
              disabled={!editable}
              value={decision?.nota ?? ''}
              onChange={(event) => patch({ nota: event.target.value || undefined })}
            />
          </Field>
        ) : null}
      </div>
    </li>
  );
}

/**
 * A leitura de movimentações da carteira: a quantidade de um ativo subiu ou caiu, então
 * provavelmente houve compra ou venda. O sistema sugere; o analista decide se foi movimentação
 * (vai para Fundos › Movimentações e cumpre uma boleta) ou outro ajuste. As boletas do período
 * aparecem como aviso, para conferir se a operação aconteceu.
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
  const pending = movements.sugestoes.filter((item) => !decisions[item.chave]).length;
  return (
    <>
      <BoletasNotice boletas={movements.boletas} />
      {movements.sugestoes.length > 0 ? (
        <PanelSection title="Sugestão de Leitura de Movimentação Realizada">
          <p className="text-body-md text-ink-secondary">
            A quantidade destes ativos mudou desde a carteira anterior. Diga se foi uma movimentação
            de verdade ou outro ajuste.
            {editable && pending > 0
              ? ` Faltam ${pending} decisão(ões) para poder publicar.`
              : null}
          </p>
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

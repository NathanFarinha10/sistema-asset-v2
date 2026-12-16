import { formatCurrency, formatNumber } from '@/shared/utils/format';

import type { ClassEvolution, FundRegistry } from '../schemas/funds.schemas';

/**
 * O que o Panorama do fundo escreve em volta dos gráficos e da ficha (puro). Os números vêm
 * prontos da API: aqui só se escolhe a subclasse, se monta a nota e se formata.
 */

/** A classe do gráfico: a pedida, se tiver série; senão a primeira viva com série. */
export function pickEvolutionClass(
  classes: ClassEvolution[],
  wanted: string | null
): ClassEvolution | null {
  const withPoints = classes.filter((c) => c.pontos.length > 0);
  return (
    withPoints.find((c) => c.id === wanted) ??
    withPoints.find((c) => !c.encerrada) ??
    withPoints[0] ??
    null
  );
}

/** Tique do eixo do PL, em milhões: "6,5 mi", "26 mi"; abaixo de um milhão, em mil. */
export function millionsTick(value: number): string {
  if (value === 0) return '0';
  if (Math.abs(value) < 1_000_000) return `${formatNumber(value / 1_000, 0)} mil`;
  const millions = value / 1_000_000;
  return `${formatNumber(millions, Number.isInteger(millions) ? 0 : 1)} mi`;
}

/**
 * A nota da cota (pacote performance, regras 1, 2 e 4): o gráfico é da cota como divulgada; os
 * pagamentos ao cotista explicam as quedas que não são perda; o retorno usa a cota ajustada.
 */
export function quotaNote(payouts: ClassEvolution['pagamentos']): string {
  const base = 'Cota patrimonial como divulgada.';
  const closing = 'A rentabilidade usa a cota ajustada por eventos.';
  if (payouts.quantidade === 0) return `${base} ${closing}`;
  const count =
    payouts.quantidade === 1
      ? '1 pagamento ao cotista'
      : `${formatNumber(payouts.quantidade)} pagamentos ao cotista`;
  const total = payouts.total > 0 ? ` (${formatCurrency(payouts.total)})` : '';
  const unpriced =
    payouts.sem_valor > 0
      ? `; ${formatNumber(payouts.sem_valor)} sem valor informado, fora do total`
      : '';
  return `${base} ${count} no período${total}${unpriced}: a queda da cota nesses dias não é perda, porque o valor voltou ao cotista. ${closing}`;
}

/**
 * O nome do retorno da série inteira (cota ajustada): "retorno total" quando houve pagamento ao
 * cotista no período, porque o pagamento volta como retorno; senão "retorno acumulado".
 */
export function returnLabel(payouts: ClassEvolution['pagamentos']): string {
  return payouts.quantidade > 0 ? 'Retorno total no período' : 'Retorno acumulado no período';
}

/** De quais fontes vem a série: quantos dias do administrador e quantos da memória. */
export function sourceCounts(points: ClassEvolution['pontos']): {
  official: number;
  manual: number;
} {
  const official = points.filter((p) => p.fonte === 'xml_anbima').length;
  return { official, manual: points.length - official };
}

/** Prazo em dias, com a contagem ("D+30 úteis"); nada quando o cadastro não tem. */
export function termLabel(days: number | null, count: string | null): string | null {
  if (days === null) return null;
  const unit = count === 'uteis' ? ' úteis' : count === 'corridos' ? ' corridos' : '';
  return `D+${formatNumber(days)}${unit}`;
}

/** "D+1 / D+30": aplicação e resgate lado a lado; nada quando os dois faltam. */
export function termPair(
  application: number | null,
  redemption: number | null,
  count: string | null
): string | null {
  if (application === null && redemption === null) return null;
  const show = (days: number | null) => termLabel(days, count) ?? '—';
  return `${show(application)} / ${show(redemption)}`;
}

/** Taxa ao ano, como o cadastro guarda (em %). */
export function feeLabel(value: number | null): string | null {
  return value === null ? null : `${formatNumber(value, 2)}% a.a.`;
}

/** Percentual simples ("1,50%"), sem "ao ano": a taxa de saída é sobre o resgate. */
export function percentLabel(value: number | null): string | null {
  return value === null ? null : `${formatNumber(value, 2)}%`;
}

/**
 * O ISIN da ficha: o da subclasse da página; sem subclasse escolhida, o da única subclasse viva.
 */
export function classIsin(
  fund: {
    classes: Pick<FundRegistry['classes'][number], 'id' | 'encerrada' | 'identificadores'>[];
  },
  classId: string | null
): string | null {
  const live = fund.classes.filter((c) => !c.encerrada);
  const klass = fund.classes.find((c) => c.id === classId) ?? (live.length === 1 ? live[0] : null);
  return klass?.identificadores.find((i) => i.tipo === 'isin')?.valor ?? null;
}

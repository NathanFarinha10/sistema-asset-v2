'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { FactList, PanelSection } from '@/shared/components/ui/FactList';
import { Pill } from '@/shared/components/ui/Pill';
import {
  accountLabel,
  ACCOUNT_KIND_LABELS,
  ANBIMA_CLASS_LABELS,
  performanceLabel,
  TARGET_AUDIENCE_LABELS,
  TAXATION_LABELS,
  type AccountView,
  type ClassSheetView,
} from '@/shared/config/fundSheet';
import { todayIso } from '@/shared/lib/urlContext';
import { formatCnpj, formatCurrency, formatDate, formatNumber } from '@/shared/utils/format';

import type { FundClass, FundDetail } from '../schemas/fund.schemas';
import { endAccount } from '../services/fund.service';
import { formatFee } from '../utils/fundQuery';

/**
 * As abas "Ficha completa" e "Contas" da ficha do fundo em Cadastro (pacote pagina-fundo,
 * decisão 4). Leitura sempre; com `edit`, os botões de editar.
 */

export interface SheetActions {
  fundSheet: () => void;
  classSheet: (fundClass: FundClass) => void;
  /** Sem conta: nova. */
  account: (account?: AccountView) => void;
  accountEnded: () => void;
}

const label = (labels: Record<string, string>, value: string | null) =>
  value === null ? null : (labels[value] ?? value);

/** O que a subclasse tem de diferente do fundo, numa linha; vazio = nada. */
function classDifferences(sheet: ClassSheetView): string[] {
  const parts: string[] = [];
  const perf = performanceLabel(sheet.taxa_performance);
  if (perf) parts.push(`performance ${perf}`);
  if (sheet.taxa_maxima_administracao !== null) {
    parts.push(`taxa máxima ${formatFee(sheet.taxa_maxima_administracao)}`);
  }
  if (sheet.taxa_saida !== null) parts.push(`saída ${formatNumber(sheet.taxa_saida, 2)}%`);
  if (sheet.publico_alvo) parts.push(label(TARGET_AUDIENCE_LABELS, sheet.publico_alvo) ?? '');
  if (sheet.tributacao) parts.push(label(TAXATION_LABELS, sheet.tributacao) ?? '');
  if (Object.values(sheet.prazos).some((v) => v !== null)) parts.push('prazos próprios');
  if (sheet.observacoes) parts.push('observações');
  return parts;
}

export function SheetTab({ fund, edit }: { fund: FundDetail; edit?: SheetActions }) {
  const s = fund.ficha;
  const money = (value: number | null) => (value === null ? null : formatCurrency(value));
  const live = fund.classes.filter((c) => !c.encerrada);
  return (
    <div className="flex flex-col gap-8">
      <PanelSection title="Ficha do fundo">
        <FactList
          items={[
            ['Taxa de performance', performanceLabel(s.taxa_performance)],
            ['Taxa máxima de administração', formatFee(s.taxa_maxima_administracao)],
            ['Taxa de saída', s.taxa_saida === null ? null : `${formatNumber(s.taxa_saida, 2)}%`],
            ['Classe ANBIMA', label(ANBIMA_CLASS_LABELS, s.classe_anbima)],
            ['Público-alvo', label(TARGET_AUDIENCE_LABELS, s.publico_alvo)],
            ['Tributação', label(TAXATION_LABELS, s.tributacao)],
            [
              'Agência de rating',
              s.agencia_rating
                ? `${s.agencia_rating.nome ?? ''} · ${formatCnpj(s.agencia_rating.cnpj) ?? ''}`
                : null,
            ],
            ['Aplicação inicial mínima', money(s.minimos.aplicacao_inicial)],
            ['Movimentação mínima', money(s.minimos.movimentacao)],
            ['Saldo mínimo', money(s.minimos.saldo)],
            ['Início', s.inicio ? formatDate(s.inicio) : null],
            ['Observações', s.observacoes],
          ]}
        />
        {edit ? (
          <div>
            <Button onClick={edit.fundSheet}>Editar ficha</Button>
          </div>
        ) : null}
      </PanelSection>
      <PanelSection title="Ficha de cada subclasse">
        <p className="text-caption text-ink-mute">
          A subclasse vale o que o fundo diz, menos o que ela tiver de diferente.
        </p>
        <ul className="flex flex-col gap-2">
          {live.map((c) => {
            const diff = classDifferences(c.ficha);
            return (
              <li
                key={c.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-hairline p-3"
              >
                <span className="flex flex-col gap-0.5">
                  <span className="text-body-md text-ink">{c.nome}</span>
                  <span className="text-caption text-ink-mute">
                    {diff.length > 0 ? diff.join(' · ') : 'Igual à do fundo'}
                  </span>
                </span>
                {edit ? (
                  <Button variant="ghost" onClick={() => edit.classSheet(c)}>
                    Editar ficha da subclasse
                  </Button>
                ) : null}
              </li>
            );
          })}
        </ul>
      </PanelSection>
    </div>
  );
}

export function AccountsTab({ fund, edit }: { fund: FundDetail; edit?: SheetActions }) {
  const [ending, setEnding] = useState<{ id: string | null; error: string | null }>({
    id: null,
    error: null,
  });
  const classOf = (id: string | null) => fund.classes.find((c) => c.id === id)?.nome ?? null;

  const end = async (account: AccountView) => {
    if (ending.id !== account.id) return setEnding({ id: account.id, error: null });
    try {
      await endAccount(fund.id, account.id, todayIso());
      setEnding({ id: null, error: null });
      edit?.accountEnded();
    } catch (error) {
      setEnding({
        id: null,
        error: error instanceof Error ? error.message : 'A conta não foi encerrada.',
      });
    }
  };

  return (
    <PanelSection title="Contas do fundo">
      {fund.contas.length === 0 ? (
        <p className="text-body-md text-ink-mute">Nenhuma conta cadastrada.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {fund.contas.map((a) => (
            <li key={a.id} className="flex flex-col gap-2 rounded-md border border-hairline p-3">
              <span className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-body-md text-ink">
                  {a.rotulo}
                  {a.principal ? <Pill tone="gold">principal</Pill> : null}
                </span>
                <span className="text-caption text-ink-mute">
                  {label(ACCOUNT_KIND_LABELS, a.tipo)} · {a.moeda}
                </span>
              </span>
              <span className="tnum text-caption text-ink-secondary">{accountLabel(a)}</span>
              <span className="text-caption text-ink-mute">
                {classOf(a.classe_id)
                  ? `Titular: subclasse ${classOf(a.classe_id)}`
                  : 'Titular: o fundo'}
                {' · '}desde <span className="tnum">{formatDate(a.vigente_desde)}</span>
              </span>
              {edit ? (
                <span className="flex justify-end gap-2">
                  <Button variant="ghost" onClick={() => edit.account(a)}>
                    Editar
                  </Button>
                  <Button
                    variant={ending.id === a.id ? 'destructive' : 'ghost'}
                    onClick={() => void end(a)}
                  >
                    {ending.id === a.id ? 'Confirmar: encerrar hoje' : 'Encerrar'}
                  </Button>
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {ending.error ? (
        <p role="alert" className="text-body-md text-destructive">
          {ending.error}
        </p>
      ) : null}
      {edit ? (
        <div>
          <Button onClick={() => edit.account()}>Nova conta</Button>
        </div>
      ) : null}
    </PanelSection>
  );
}

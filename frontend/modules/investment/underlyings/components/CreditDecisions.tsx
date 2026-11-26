'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DataTable } from '@/shared/components/ui/DataTable';
import { PanelSection } from '@/shared/components/ui/FactList';
import { Field, Select, TextArea, TextInput } from '@/shared/components/ui/Field';
import { Pill } from '@/shared/components/ui/Pill';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { StatusSeal } from '@/shared/components/ui/StatusSeal';
import { useRemote } from '@/shared/lib/useRemote';
import { formatDate } from '@/shared/utils/format';

import type { CreditDetail, Methodology } from '../schemas/credit.schemas';
import { getMethodology, recordAnalysis } from '../services/credit.service';
import {
  ANALYSIS_KIND_LABELS,
  APPROVAL_REQUIRED_KINDS,
  formatDecision,
  parseDecimal,
  sourceLabel,
} from '../utils/creditView';

import { ActionModal, requireReason } from '@/shared/components/ui/ActionModal';

const loadMethodology = () => getMethodology();

/** Uma linha da lista de decisões: o tipo, o critério (se for nota qualitativa) e o nome na tela. */
interface DecisionSlot {
  key: string;
  kind: string;
  criterion: string | null;
  label: string;
  group: string;
}

/** O que o analista pode decidir nesta CCI, na ordem da tela. */
function slotsOf(methodology: Methodology): DecisionSlot[] {
  const qualitative = methodology.pilares.flatMap((pillar) =>
    pillar.criterios
      .filter((criterion) => criterion.tipo === 'qualitative')
      .map((criterion) => ({
        key: `qualitative:${criterion.id}`,
        kind: 'qualitative',
        criterion: criterion.id,
        label: criterion.nome,
        group: pillar.nome,
      }))
  );
  const single = (kind: string, group: string): DecisionSlot => ({
    key: kind,
    kind,
    criterion: null,
    label: ANALYSIS_KIND_LABELS[kind],
    group,
  });
  return [
    single('dscr', 'Insumos do rating'),
    ...qualitative,
    single('committee_rating', 'Decisões que mudam o que se publica'),
    single('manual_eligibility', 'Decisões que mudam o que se publica'),
    single('declared_default', 'Decisões que mudam o que se publica'),
    single('in_recovery', 'Decisões que mudam o que se publica'),
  ];
}

type DecisionValue = CreditDetail['decisoes']['vigentes'][number]['valor'];

function AnalysisModal({
  creditId,
  slot,
  methodology,
  current,
  onClose,
  onDone,
}: {
  creditId: string;
  slot: DecisionSlot;
  methodology: Methodology;
  current: DecisionValue | undefined;
  onClose: () => void;
  onDone: () => void;
}) {
  const needsApproval = APPROVAL_REQUIRED_KINDS.includes(slot.kind);
  const criterion = methodology.pilares
    .flatMap((pillar) => pillar.criterios)
    .find((item) => item.id === slot.criterion);
  const [value, setValue] = useState('');
  const [justification, setJustification] = useState('');
  const [reason, setReason] = useState('');
  const [clear, setClear] = useState(false);

  const build = (): number | string | boolean | { nota: number; justificativa?: string } | null => {
    if (clear) return null;
    if (slot.kind === 'dscr') {
      const parsed = parseDecimal(value);
      if (parsed === null || parsed < 0 || parsed > 50) {
        throw new Error('O DSCR é um número entre 0 e 50 (por exemplo, 1,35).');
      }
      return parsed;
    }
    if (slot.kind === 'qualitative') {
      const score = parseDecimal(value);
      if (score === null) throw new Error('Escolha a nota do critério.');
      return {
        nota: score,
        ...(justification.trim() ? { justificativa: justification.trim() } : {}),
      };
    }
    if (slot.kind === 'committee_rating') {
      if (!value) throw new Error('Escolha o rating do comitê.');
      return value;
    }
    if (value !== 'sim' && value !== 'nao') throw new Error('Escolha sim ou não.');
    return value === 'sim';
  };

  const submit = async () => {
    const body = build();
    const motivo = requireReason(reason);
    const result = await recordAnalysis(creditId, {
      tipo: slot.kind,
      ...(slot.criterion ? { criterio: slot.criterion } : {}),
      valor: body,
      motivo,
    });
    return result.aplicada
      ? undefined
      : {
          message:
            'Pedido aberto. A decisão só passa a valer depois que outra pessoa aprovar: quem pede não aprova.',
          approval: true,
        };
  };

  return (
    <ActionModal
      title={slot.label}
      subtitle={
        needsApproval
          ? 'Muda o que se publica: passa pelo segundo olho antes de valer.'
          : 'Entra na hora e o motor reexecuta; fica com autor, data e motivo.'
      }
      submitLabel={needsApproval ? 'Pedir aprovação' : 'Registrar'}
      onSubmit={submit}
      onDone={onDone}
      onClose={onClose}
    >
      <p className="text-body-md text-ink-mute">
        Vigente: <span className="font-medium text-ink">{formatDecision(current)}</span>
      </p>
      {clear ? null : slot.kind === 'dscr' ? (
        <Field label="DSCR" hint="Aceita vírgula decimal. Entre 0 e 50.">
          <TextInput
            className="tnum"
            inputMode="decimal"
            value={value}
            onChange={(event) => setValue(event.target.value)}
          />
        </Field>
      ) : slot.kind === 'qualitative' ? (
        <>
          <Field label="Nota" hint={criterion?.descricao ?? undefined}>
            <Select value={value} onChange={(event) => setValue(event.target.value)}>
              <option value="">Escolha a âncora…</option>
              {(criterion?.niveis ?? []).map((level) => (
                <option key={level.nota} value={String(level.nota)}>
                  {level.nota} · {level.descricao}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Justificativa (opcional)" hint="O que sustenta a nota.">
            <TextArea
              value={justification}
              onChange={(event) => setJustification(event.target.value)}
            />
          </Field>
        </>
      ) : slot.kind === 'committee_rating' ? (
        <Field label="Rating do comitê" hint="Prevalece na exibição e não apaga o calculado.">
          <Select value={value} onChange={(event) => setValue(event.target.value)}>
            <option value="">Escolha o rating…</option>
            {methodology.bandas.map((band) => (
              <option key={band.rating} value={band.rating}>
                {band.rating} · {band.rotulo}
              </option>
            ))}
          </Select>
        </Field>
      ) : (
        <Field label={slot.label}>
          <Select value={value} onChange={(event) => setValue(event.target.value)}>
            <option value="">Escolha…</option>
            <option value="sim">Sim</option>
            <option value="nao">Não</option>
          </Select>
        </Field>
      )}
      {current !== undefined ? (
        <label className="flex items-center gap-2 text-body-md text-ink-secondary">
          <input
            type="checkbox"
            checked={clear}
            onChange={(event) => setClear(event.target.checked)}
            className="size-4 accent-[var(--color-primary)]"
          />
          Remover a decisão vigente (o motor volta a tratar o insumo como ausente)
        </label>
      ) : null}
      <Field label="Motivo" hint="Por que esta decisão. Pelo menos 5 caracteres.">
        <TextArea value={reason} onChange={(event) => setReason(event.target.value)} />
      </Field>
    </ActionModal>
  );
}

/**
 * As decisões de análise da CCI (DSCR, notas qualitativas, rating do comitê, elegibilidade,
 * default e recuperação): o que vale hoje, o pedido que aguarda o segundo olho e o histórico, com
 * quem registrou e quem aprovou. Quem não gerencia crédito só lê.
 */
export function DecisionsPanel({
  detail,
  canManage,
  onChanged,
}: {
  detail: CreditDetail;
  canManage: boolean;
  onChanged: () => void;
}) {
  const methodology = useRemote('metodologia', loadMethodology);
  const [editing, setEditing] = useState<DecisionSlot | null>(null);

  if (methodology?.status === 'loading' || methodology === null) {
    return <LoadingSkeleton variant="table" rows={4} />;
  }
  if (methodology.status === 'error') {
    return <ErrorState code={methodology.code}>{methodology.message}</ErrorState>;
  }
  const config = methodology.data;
  const slots = slotsOf(config);
  const decisions = detail.decisoes;
  const valueOf = (slot: DecisionSlot) =>
    decisions.vigentes.find(
      (item) => item.tipo === slot.kind && (item.criterio ?? null) === slot.criterion
    )?.valor;
  const pendingOf = (slot: DecisionSlot) =>
    decisions.pedidos_abertos.find(
      (item) => item.tipo === slot.kind && (item.criterio ?? null) === slot.criterion
    );
  const labelOf = (tipo: string, criterio: string | null) => {
    const slot = slots.find((item) => item.kind === tipo && item.criterion === criterio);
    return slot?.label ?? ANALYSIS_KIND_LABELS[tipo] ?? tipo;
  };

  return (
    <div className="flex flex-col gap-6">
      <PanelSection title="Decisões do analista">
        <DataTable
          caption="Decisões de análise desta CCI"
          rows={slots}
          getRowKey={(row) => row.key}
          density="comfortable"
          columns={[
            {
              key: 'decisao',
              header: 'Decisão',
              render: (row) => (
                <span className="flex flex-col">
                  <span>{row.label}</span>
                  <span className="text-caption text-ink-mute">{row.group}</span>
                </span>
              ),
            },
            {
              key: 'valor',
              header: 'Vigente',
              numeric: true,
              render: (row) => {
                const value = valueOf(row);
                return value === undefined ? (
                  <span className="text-ink-mute">Sem decisão</span>
                ) : (
                  formatDecision(value)
                );
              },
            },
            {
              key: 'situacao',
              header: 'Situação',
              render: (row) =>
                pendingOf(row) ? (
                  <Pill tone="gold">Aguardando aprovação</Pill>
                ) : APPROVAL_REQUIRED_KINDS.includes(row.kind) ? (
                  <span className="text-ink-mute">Pede o segundo olho</span>
                ) : (
                  <span className="text-ink-mute">Entra na hora</span>
                ),
            },
            ...(canManage
              ? [
                  {
                    key: 'acao',
                    header: 'Ação',
                    render: (row: DecisionSlot) => (
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={pendingOf(row) !== undefined}
                        aria-label={`${valueOf(row) === undefined ? 'Registrar' : 'Alterar'} ${row.label}`}
                        onClick={() => setEditing(row)}
                      >
                        {valueOf(row) === undefined ? 'Registrar' : 'Alterar'}
                      </Button>
                    ),
                  },
                ]
              : []),
          ]}
        />
        <p className="text-caption text-ink-mute">
          A servicer não manda DSCR nem as notas qualitativas: elas vêm daqui. O critério sem nota
          sai da conta (o rating aparece como preliminar); não vale zero.
        </p>
      </PanelSection>

      <PanelSection title="Histórico das decisões">
        <DataTable
          caption="Histórico de decisões de análise"
          rows={decisions.historico}
          getRowKey={(row) => row.id}
          density="dense"
          emptyMessage="Nenhuma decisão registrada."
          columns={[
            {
              key: 'decisao',
              header: 'Decisão',
              render: (row) => labelOf(row.tipo, row.criterio),
            },
            {
              key: 'valor',
              header: 'Valor',
              numeric: true,
              render: (row) => (row.limpa ? 'Removida' : formatDecision(row.valor)),
            },
            {
              key: 'origem',
              header: 'Origem',
              render: (row) => (
                <span className="inline-flex items-center gap-2">
                  <StatusSeal status="manual" compact />
                  {sourceLabel(row.fonte)}
                  {row.aprovada_por ? <Pill>Aprovada</Pill> : null}
                </span>
              ),
            },
            { key: 'motivo', header: 'Motivo', render: (row) => row.motivo },
            {
              key: 'quando',
              header: 'Registrada',
              numeric: true,
              render: (row) =>
                `${formatDate(row.registrada_em)}${row.substituida_em ? ` · substituída em ${formatDate(row.substituida_em)}` : ' · vigente'}`,
            },
          ]}
        />
      </PanelSection>

      {editing ? (
        <AnalysisModal
          creditId={detail.lastro.id}
          slot={editing}
          methodology={config}
          current={valueOf(editing)}
          onClose={() => setEditing(null)}
          onDone={onChanged}
        />
      ) : null}
    </div>
  );
}

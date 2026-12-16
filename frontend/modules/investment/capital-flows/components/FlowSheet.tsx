'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { FactList, PanelSection } from '@/shared/components/ui/FactList';
import { Field, TextArea } from '@/shared/components/ui/Field';
import { Pill } from '@/shared/components/ui/Pill';
import { SidePanel } from '@/shared/components/ui/SidePanel';
import { formatCurrency, formatDate, formatNumber } from '@/shared/utils/format';

import type { CapitalFlow, FundFlows } from '../schemas/capitalFlows.schemas';
import { annulFlow, correctFlow } from '../services/capitalFlows.service';
import {
  annulMotive,
  buildCorrectionBody,
  flowStatus,
  FLOW_STATUS_LABELS,
  flowToForm,
  todayIso,
  type FlowForm,
} from '../utils/capitalFlows';

import { FlowFormFields } from './FlowFormFields';

type Mode = 'view' | 'edit' | 'delete';

const when = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });

/**
 * A ficha do lançamento (aporte ou resgate): lê tudo o que se sabe dele e, para quem gerencia o
 * passivo, corrige ou exclui. Nada se apaga: corrigir grava o lançamento certo, ligado ao antigo,
 * e excluir marca o lançamento como excluído, com o motivo.
 */
export function FlowSheet({
  flow,
  fund,
  canManage,
  related,
  onOpen,
  onClose,
  onChanged,
}: {
  flow: CapitalFlow;
  fund: FundFlows;
  canManage: boolean;
  /** O lançamento ligado a este por uma correção (o que ele corrige ou o que o corrigiu). */
  related: { flow: CapitalFlow; relation: 'corrige' | 'corrigido_por' } | null;
  onOpen: (flow: CapitalFlow) => void;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [mode, setMode] = useState<Mode>('view');
  const [form, setForm] = useState<FlowForm>(() => flowToForm(flow));
  const [reason, setReason] = useState('');
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });
  const kind = flow.tipo === 'resgate' ? 'resgate' : 'aporte';
  const status = flowStatus(flow);
  const editable = canManage && !flow.anulado_em;
  const classes = fund.classes.filter((c) => !c.encerrada_em || c.id === flow.classe_id);
  const set = <K extends keyof FlowForm>(key: K, value: FlowForm[K]) =>
    setForm((current) => ({ ...current, [key]: value }));

  const back = () => {
    setMode('view');
    setReason('');
    setForm(flowToForm(flow));
    setState({ busy: false, error: null });
  };

  const run = async (action: () => Promise<void>) => {
    setState({ busy: true, error: null });
    try {
      await action();
      onChanged();
      onClose();
    } catch (error) {
      setState({
        busy: false,
        error: error instanceof Error ? error.message : 'A operação não foi concluída.',
      });
    }
  };

  const save = () =>
    run(async () => {
      const built = buildCorrectionBody(kind, form, fund.aceita, todayIso(), reason);
      if (!built.ok) throw new Error(built.message);
      await correctFlow(flow.id, built.body);
    });

  const remove = () =>
    run(async () => {
      const motivo = reason.trim();
      if (motivo.length < 5)
        throw new Error('Diga o motivo da exclusão (pelo menos 5 caracteres).');
      await annulFlow(flow.id, motivo);
    });

  const footer =
    mode === 'view' ? (
      editable ? (
        <>
          <Button variant="ghost" onClick={() => setMode('delete')}>
            Excluir
          </Button>
          <Button variant="secondary" onClick={() => setMode('edit')}>
            Editar
          </Button>
        </>
      ) : null
    ) : (
      <>
        <Button variant="ghost" disabled={state.busy} onClick={back}>
          Cancelar
        </Button>
        <Button
          variant="primary"
          disabled={state.busy}
          onClick={() => void (mode === 'edit' ? save() : remove())}
        >
          {state.busy ? 'Enviando…' : mode === 'edit' ? 'Salvar correção' : 'Excluir lançamento'}
        </Button>
      </>
    );

  return (
    <SidePanel
      title={`${flow.tipo_rotulo} de ${formatDate(flow.data_liquidacao)}`}
      subtitle={
        <>
          <Pill tone={status === 'ativo' || status === 'a_liquidar' ? 'neutral' : 'gold'}>
            {FLOW_STATUS_LABELS[status]}
          </Pill>
          <span className="tnum text-body-md text-ink-secondary">
            {flow.tipo === 'resgate' ? '−' : ''}
            {formatCurrency(flow.valor)}
          </span>
        </>
      }
      open
      onClose={onClose}
      footer={footer}
    >
      <div className="flex flex-col gap-8">
        {mode === 'view' ? (
          <>
            <PanelSection title="O lançamento">
              <FactList
                items={[
                  ['Tipo', flow.tipo_rotulo],
                  ['Subclasse', flow.classe_nome],
                  ['Identificação', flow.identificacao],
                  ['Oferta', flow.oferta],
                  [
                    'Data de solicitação',
                    flow.data_solicitacao ? (
                      <span key="s" className="tnum">
                        {formatDate(flow.data_solicitacao)}
                      </span>
                    ) : null,
                  ],
                  [
                    'Data de liquidação',
                    <span key="l" className="tnum">
                      {formatDate(flow.data_liquidacao)}
                    </span>,
                  ],
                  [
                    'Valor',
                    <span key="v" className="tnum">
                      {flow.tipo === 'resgate' ? '−' : ''}
                      {formatCurrency(flow.valor)}
                    </span>,
                  ],
                  [
                    'Cotas',
                    flow.cotas === null ? null : (
                      <span key="c" className="tnum">
                        {formatNumber(flow.cotas, 6)}
                      </span>
                    ),
                  ],
                  ['Nota', flow.nota],
                  [
                    'Lançado em',
                    <span key="e" className="tnum">
                      {when(flow.lancado_em)}
                    </span>,
                  ],
                ]}
              />
            </PanelSection>
            {flow.anulado_em ? (
              <PanelSection title={status === 'corrigido' ? 'Correção' : 'Exclusão'}>
                <FactList
                  items={[
                    [
                      status === 'corrigido' ? 'Corrigido em' : 'Excluído em',
                      <span key="a" className="tnum">
                        {when(flow.anulado_em)}
                      </span>,
                    ],
                    ['Motivo', annulMotive(flow)],
                  ]}
                />
              </PanelSection>
            ) : null}
            {related ? (
              <PanelSection title="Histórico">
                <div className="flex flex-wrap items-center gap-3 text-body-md text-ink-secondary">
                  <span>
                    {related.relation === 'corrige'
                      ? 'Este lançamento corrige um anterior.'
                      : 'Este lançamento foi corrigido por outro.'}
                  </span>
                  <Button size="sm" variant="ghost" onClick={() => onOpen(related.flow)}>
                    {related.relation === 'corrige' ? 'Ver o anterior' : 'Ver a correção'}
                  </Button>
                </div>
              </PanelSection>
            ) : null}
          </>
        ) : (
          <div className="flex flex-col gap-4">
            {mode === 'edit' ? (
              <>
                <FlowFormFields
                  form={form}
                  set={set}
                  kind={kind}
                  classes={classes}
                  offeringRequired={fund.aceita.oferta_obrigatoria}
                />
                <Field
                  label="Motivo da correção"
                  hint="Corrigir grava o lançamento certo e deixa o antigo no histórico, marcado como corrigido. Pelo menos 5 caracteres."
                >
                  <TextArea
                    rows={2}
                    value={reason}
                    onChange={(event) => setReason(event.target.value)}
                  />
                </Field>
              </>
            ) : (
              <Field
                label="Motivo da exclusão"
                hint="O lançamento sai da captação e fica no histórico, marcado como excluído. Pelo menos 5 caracteres."
              >
                <TextArea
                  rows={3}
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                />
              </Field>
            )}
            {state.error ? (
              <p role="alert" className="text-body-md text-destructive">
                {state.error}
              </p>
            ) : null}
          </div>
        )}
      </div>
    </SidePanel>
  );
}

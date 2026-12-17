'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DateInput, Field, Select, TextArea, TextInput } from '@/shared/components/ui/Field';
import { Modal } from '@/shared/components/ui/Modal';
import {
  ONCE,
  RecurrenceFields,
  type RecurrenceValue,
} from '@/shared/components/ui/RecurrenceFields';
import { useRemote } from '@/shared/lib/useRemote';

import {
  newObligationSchema,
  type AgendaOptions,
  type AgendaSubject,
  type NewObligationForm,
  type ObligationTemplates,
} from '../schemas/agenda.schemas';
import { createSeries, getTemplates } from '../services/agenda.service';

const loadTemplates = (fundId: string) => getTemplates(fundId);

export interface NewObligationModalProps {
  options: AgendaOptions;
  defaultFundId: string | null;
  /**
   * De quem é a agenda (a página do fundo, da gestora ou do ativo): o evento nasce nele e o
   * formulário não pergunta. Sem isto (Atividades › Agenda), escolhe-se o fundo.
   */
  subject?: AgendaSubject | null;
  onClose: () => void;
  onCreated: () => void;
}

/**
 * Novo evento: de quem é, o que é, de quanto em quanto vence e qual área recebe a atividade
 * quando o vencimento chega perto. Os modelos (só do fundo) são sugestão, a confirmar pelo
 * compliance; na gestora e no ativo o evento é livre.
 */
export function NewObligationModal({
  options,
  defaultFundId,
  subject: lockedSubject,
  onClose,
  onCreated,
}: NewObligationModalProps) {
  const [fundId, setFundId] = useState(defaultFundId ?? '');
  const subject: AgendaSubject | null =
    lockedSubject ?? (fundId ? { kind: 'fundo', id: fundId } : null);
  const [form, setForm] = useState<NewObligationForm>({
    titulo: '',
    categoria: '',
    area: '',
    inicio: '',
    fim: '',
    antecedencia: options.antecedencia_padrao,
    observacoes: '',
    modelo: '',
  });
  const [rule, setRule] = useState<RecurrenceValue>(ONCE);
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });
  const templates = useRemote(subject?.kind === 'fundo' ? subject.id : null, loadTemplates);
  const set = (change: Partial<NewObligationForm>) =>
    setForm((current) => ({ ...current, ...change }));

  const applyTemplate = (template: ObligationTemplates['modelos'][number]) => {
    set({
      titulo: template.titulo,
      categoria: template.categoria,
      area: template.area_padrao,
      modelo: template.codigo,
      observacoes: template.dica,
    });
    setRule({
      unidade: template.regra.unidade,
      intervalo: template.regra.intervalo,
      ancora: template.regra.ancora,
      deslocamento: template.regra.deslocamento,
      ajuste: template.regra.ajuste,
    });
  };

  const submit = async () => {
    if (!subject) {
      setState({ busy: false, error: 'Escolha o fundo' });
      return;
    }
    const parsed = newObligationSchema.safeParse(form);
    if (!parsed.success) {
      setState({ busy: false, error: parsed.error.issues[0]?.message ?? 'Confira os campos.' });
      return;
    }
    setState({ busy: true, error: null });
    try {
      await createSeries(subject, parsed.data, rule);
      onCreated();
    } catch (error) {
      setState({
        busy: false,
        error: error instanceof Error ? error.message : 'O evento não foi criado.',
      });
    }
  };
  const suggestions = templates?.status === 'ready' ? templates.data : null;

  return (
    <Modal
      title="Novo evento"
      subtitle="A regra cria os vencimentos; perto de cada um, a atividade abre na fila da área."
      open
      onClose={onClose}
      className="max-w-2xl"
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={state.busy}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={() => void submit()} disabled={state.busy}>
            {state.busy ? 'Criando…' : 'Criar evento'}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        {lockedSubject ? null : (
          <Field label="Fundo">
            <Select
              value={fundId}
              onChange={(event) => {
                setFundId(event.target.value);
                set({ modelo: '' });
              }}
            >
              <option value="">Escolha o fundo</option>
              {options.fundos.map((fund) => (
                <option key={fund.id} value={fund.id}>
                  {fund.nome}
                </option>
              ))}
            </Select>
          </Field>
        )}
        {suggestions && suggestions.modelos.length > 0 ? (
          <div className="flex flex-col gap-2">
            <p className="text-caption text-ink-mute">
              Modelos para este fundo ({suggestions.aviso})
            </p>
            <div className="flex flex-wrap gap-2">
              {suggestions.modelos.map((template) => (
                <button
                  key={template.codigo}
                  type="button"
                  aria-pressed={form.modelo === template.codigo}
                  title={template.dica}
                  onClick={() => applyTemplate(template)}
                  className={
                    form.modelo === template.codigo
                      ? 'rounded-full bg-primary-subdued px-3 py-1 text-caption text-primary'
                      : 'rounded-full border border-hairline px-3 py-1 text-caption text-ink-secondary hover:bg-canvas-soft'
                  }
                >
                  {template.titulo}
                </button>
              ))}
            </div>
          </div>
        ) : null}
        <Field label="Título">
          <TextInput
            value={form.titulo}
            onChange={(event) => set({ titulo: event.target.value })}
          />
        </Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Categoria">
            <Select
              value={form.categoria}
              onChange={(event) => {
                const category = options.categorias.find((c) => c.codigo === event.target.value);
                set({ categoria: event.target.value, area: category?.area_padrao ?? form.area });
              }}
            >
              <option value="">Escolha a categoria</option>
              {options.categorias.map((category) => (
                <option key={category.codigo} value={category.codigo}>
                  {category.nome}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Área dona" hint="Recebe a atividade na fila.">
            <Select value={form.area} onChange={(event) => set({ area: event.target.value })}>
              <option value="">Escolha a área</option>
              {options.areas.map((area) => (
                <option key={area.area} value={area.area}>
                  {area.nome}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Primeiro vencimento">
            <DateInput
              value={form.inicio}
              onChange={(event) => set({ inicio: event.target.value })}
            />
          </Field>
          <Field label="Abre na fila quantos dias úteis antes">
            <TextInput
              type="number"
              min={0}
              max={60}
              className="tnum"
              value={form.antecedencia}
              onChange={(event) =>
                set({ antecedencia: Math.max(0, Number(event.target.value) || 0) })
              }
            />
          </Field>
        </div>
        <RecurrenceFields value={rule} onChange={setRule} />
        {rule.unidade ? (
          <Field label="Repetir até" hint="Em branco, repete até a série ser encerrada.">
            <DateInput value={form.fim} onChange={(event) => set({ fim: event.target.value })} />
          </Field>
        ) : null}
        <Field label="Observações">
          <TextArea
            rows={2}
            value={form.observacoes}
            onChange={(event) => set({ observacoes: event.target.value })}
          />
        </Field>
        {state.error ? (
          <p role="alert" className="text-body-md text-destructive">
            {state.error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}

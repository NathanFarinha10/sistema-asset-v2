'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { FactList, PanelSection } from '@/shared/components/ui/FactList';
import { DateInput, Field, Select, TextArea, TextInput } from '@/shared/components/ui/Field';
import { FiguresBand } from '@/shared/components/ui/FiguresBand';
import { Modal } from '@/shared/components/ui/Modal';
import { SearchPicker, type PickerOption } from '@/shared/components/ui/SearchPicker';
import { SidePanel } from '@/shared/components/ui/SidePanel';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { cn } from '@/shared/utils/cn';
import { formatCurrency, formatDate, formatMillions } from '@/shared/utils/format';

import type { Area, OpportunityItem, PipelineOptions, Stage } from '../schemas/pipeline.schemas';
import {
  createOpportunity,
  getOpportunity,
  listOpportunities,
  moveOpportunity,
  searchPeople,
} from '../services/pipeline.service';
import { parseAmount } from '../utils/pipelineView';

const loadFunnel = (key: string) => listOpportunities(key.split('#')[0] as Area);
const loadDetail = (key: string) => getOpportunity(key.split('#')[0]);

const errorText = (error: unknown, fallback: string) =>
  error instanceof Error ? error.message : fallback;

function OpportunityCard({ item, onOpen }: { item: OpportunityItem; onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex w-full flex-col gap-1 rounded-md border border-hairline bg-canvas p-3 text-left transition-colors hover:bg-canvas-soft"
    >
      <span className="text-body-md text-ink">{item.titulo}</span>
      <span className="text-caption text-ink-mute">
        {item.pessoa?.nome ?? 'Sem cliente'}
        {item.fundo?.nome ? ` · ${item.fundo.nome}` : ''}
      </span>
      <span className="tnum flex flex-wrap gap-x-3 text-caption">
        <span className="text-ink-secondary">
          {item.valor_esperado === null ? 'Sem valor' : formatMillions(item.valor_esperado)}
        </span>
        {item.probabilidade_pct !== null ? (
          <span className="text-ink-mute">{item.probabilidade_pct}%</span>
        ) : null}
        {item.previsao_fechamento ? (
          <span className="text-ink-mute">{formatDate(item.previsao_fechamento)}</span>
        ) : null}
      </span>
      {item.motivo_perda ? (
        <span className="text-caption text-ink-mute">Motivo: {item.motivo_perda}</span>
      ) : null}
    </button>
  );
}

function NewOpportunityModal({
  area,
  options,
  onClose,
  onCreated,
}: {
  area: Area;
  options: PipelineOptions;
  onClose: () => void;
  onCreated: (id: string) => void;
}) {
  const [title, setTitle] = useState('');
  const [person, setPerson] = useState<PickerOption | null>(null);
  const [fundId, setFundId] = useState('');
  const [product, setProduct] = useState('');
  const [amount, setAmount] = useState('');
  const [probability, setProbability] = useState('');
  const [closeDate, setCloseDate] = useState('');
  const [ownerId, setOwnerId] = useState('');
  const [notes, setNotes] = useState('');
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });
  const submit = async () => {
    const value = parseAmount(amount);
    const prob = probability.trim() ? Number(probability) : null;
    if (title.trim().length < 2) {
      setState({ busy: false, error: 'Dê um título à oportunidade.' });
      return;
    }
    if (amount.trim() && value === null) {
      setState({ busy: false, error: 'Valor esperado: digite um número.' });
      return;
    }
    if (prob !== null && (!Number.isInteger(prob) || prob < 0 || prob > 100)) {
      setState({ busy: false, error: 'Probabilidade: um inteiro de 0 a 100.' });
      return;
    }
    setState({ busy: true, error: null });
    try {
      const id = await createOpportunity(area, {
        titulo: title.trim(),
        pessoa_id: person?.id ?? null,
        fundo_id: fundId || null,
        produto: product.trim() || null,
        valor_esperado: value,
        probabilidade_pct: prob,
        previsao_fechamento: closeDate || null,
        responsavel_id: ownerId || null,
        observacoes: notes.trim() || null,
      });
      onCreated(id);
    } catch (error) {
      setState({ busy: false, error: errorText(error, 'A oportunidade não foi criada.') });
    }
  };
  return (
    <Modal
      title="Nova oportunidade"
      subtitle="Começa em Qualificação; o cliente vem do Cadastro › Pessoas."
      open
      onClose={onClose}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={state.busy}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={() => void submit()} disabled={state.busy}>
            {state.busy ? 'Criando…' : 'Criar oportunidade'}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <Field label="Título">
          <TextInput value={title} onChange={(event) => setTitle(event.target.value)} />
        </Field>
        <Field label="Cliente" hint="Quem não está no Cadastro entra em Cadastro › Pessoas.">
          <SearchPicker
            label="Buscar pessoa do Cadastro"
            value={person}
            onChange={setPerson}
            search={searchPeople}
            placeholder="Nome ou documento"
          />
        </Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label={area === 'discricionarios' ? 'Fundo oferecido' : 'Fundo (se houver)'}>
            <Select value={fundId} onChange={(event) => setFundId(event.target.value)}>
              <option value="">Nenhum</option>
              {options.fundos.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.nome}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Produto ou mandato">
            <TextInput value={product} onChange={(event) => setProduct(event.target.value)} />
          </Field>
          <Field label="Valor esperado (R$)">
            <TextInput
              className="tnum"
              inputMode="decimal"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
            />
          </Field>
          <Field label="Probabilidade (%)">
            <TextInput
              className="tnum"
              inputMode="numeric"
              value={probability}
              onChange={(event) => setProbability(event.target.value)}
            />
          </Field>
          <Field label="Previsão de fechamento">
            <DateInput value={closeDate} onChange={(event) => setCloseDate(event.target.value)} />
          </Field>
          <Field label="Responsável" hint="Em branco, você.">
            <Select value={ownerId} onChange={(event) => setOwnerId(event.target.value)}>
              <option value="">Eu</option>
              {options.usuarios.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.nome}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label="Observações">
          <TextArea rows={2} value={notes} onChange={(event) => setNotes(event.target.value)} />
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

function OpportunityPanel({
  id,
  options,
  canEdit,
  onClose,
  onChanged,
}: {
  id: string;
  options: PipelineOptions;
  canEdit: boolean;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [version, setVersion] = useState(0);
  const remote = useRemote(`${id}#${version}`, loadDetail);
  const [stage, setStage] = useState<Stage | ''>('');
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });
  const o = remote?.status === 'ready' ? remote.data : null;
  const move = async () => {
    if (!stage) return;
    setState({ busy: true, error: null });
    try {
      await moveOpportunity(id, stage, reason, note);
      setStage('');
      setReason('');
      setNote('');
      setState({ busy: false, error: null });
      setVersion((v) => v + 1);
      onChanged();
    } catch (error) {
      setState({ busy: false, error: errorText(error, 'A etapa não mudou.') });
    }
  };
  return (
    <SidePanel title={o?.titulo ?? 'Oportunidade'} open onClose={onClose}>
      {remote?.status === 'loading' ? <LoadingSkeleton variant="page" rows={4} /> : null}
      {remote?.status === 'error' ? (
        <ErrorState code={remote.code}>{remote.message}</ErrorState>
      ) : null}
      {o ? (
        <div className="flex flex-col gap-8">
          <PanelSection title="Negócio">
            <FactList
              items={[
                ['Etapa', o.etapa_nome],
                ['Cliente', o.pessoa?.nome ?? null],
                ['Fundo', o.fundo?.nome ?? null],
                ['Produto ou mandato', o.produto],
                [
                  'Valor esperado',
                  o.valor_esperado === null ? null : (
                    <span key="v" className="tnum">
                      {formatCurrency(o.valor_esperado)}
                    </span>
                  ),
                ],
                ['Probabilidade', o.probabilidade_pct === null ? null : `${o.probabilidade_pct}%`],
                ['Previsão', o.previsao_fechamento ? formatDate(o.previsao_fechamento) : null],
                ['Responsável', o.responsavel?.nome ?? null],
                ['Motivo da perda', o.motivo_perda],
                ['Observações', o.observacoes],
              ]}
            />
          </PanelSection>
          {canEdit ? (
            <PanelSection title="Mudar de etapa">
              <div className="flex flex-col gap-3">
                <Field label="Nova etapa">
                  <Select
                    value={stage}
                    onChange={(event) => {
                      const next = options.etapas.find((e) => e.id === event.target.value);
                      setStage(next ? next.id : '');
                    }}
                  >
                    <option value="">Escolha</option>
                    {options.etapas
                      .filter((e) => e.id !== o.etapa)
                      .map((e) => (
                        <option key={e.id} value={e.id}>
                          {e.nome}
                        </option>
                      ))}
                  </Select>
                </Field>
                {stage === 'perdida' ? (
                  <Field label="Motivo da perda">
                    <TextInput value={reason} onChange={(event) => setReason(event.target.value)} />
                  </Field>
                ) : null}
                <Field label="Nota" hint="Opcional; fica no histórico.">
                  <TextInput value={note} onChange={(event) => setNote(event.target.value)} />
                </Field>
                <div>
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={!stage || state.busy}
                    onClick={() => void move()}
                  >
                    Mover
                  </Button>
                </div>
                {state.error ? (
                  <p role="alert" className="text-body-md text-destructive">
                    {state.error}
                  </p>
                ) : null}
              </div>
            </PanelSection>
          ) : null}
          <PanelSection title="Histórico">
            <ol className="flex flex-col gap-3">
              {o.historico.map((e, index) => (
                <li
                  key={`${e.em}|${index}`}
                  className="flex flex-col gap-0.5 border-l-2 border-hairline pl-3"
                >
                  <span className="text-body-md text-ink">
                    {e.de_nome ? `${e.de_nome} → ${e.para_nome}` : `Criada em ${e.para_nome}`}
                  </span>
                  <span className="text-caption text-ink-mute">
                    {e.por ?? 'sistema'} ·{' '}
                    <span className="tnum">{new Date(e.em).toLocaleString('pt-BR')}</span>
                    {e.nota ? ` · ${e.nota}` : ''}
                  </span>
                </li>
              ))}
            </ol>
          </PanelSection>
        </div>
      ) : null}
    </SidePanel>
  );
}

/**
 * O funil da área: números-chave, uma coluna por etapa e as encerradas embaixo. A oportunidade
 * abre num painel com o negócio, a mudança de etapa e o histórico.
 */
export function FunnelTab({
  area,
  options,
  canEdit,
  openId,
  onOpen,
}: {
  area: Area;
  options: PipelineOptions;
  canEdit: boolean;
  openId: string | null;
  onOpen: (id: string | null) => void;
}) {
  const [version, setVersion] = useState(0);
  const [creating, setCreating] = useState(false);
  const remote = useRemote(`${area}#${version}`, loadFunnel);
  if (!remote || remote.status === 'loading') return <LoadingSkeleton variant="page" rows={4} />;
  if (remote.status === 'error')
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  const { funil, oportunidades } = remote.data;
  const open = funil.etapas.filter((e) => e.id !== 'ganha' && e.id !== 'perdida');
  const closed = funil.etapas.filter((e) => e.id === 'ganha' || e.id === 'perdida');
  const column = (stage: Stage) => oportunidades.filter((o) => o.etapa === stage);
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <FiguresBand
          className="min-w-0 flex-1"
          figures={[
            { label: 'Abertas', value: String(funil.abertas) },
            {
              label: 'Valor em aberto',
              value: formatMillions(funil.valor_aberto),
              context:
                funil.abertas_sem_valor > 0
                  ? `${funil.abertas_sem_valor} sem valor informado`
                  : undefined,
            },
            {
              label: 'Ponderado',
              value: formatMillions(funil.valor_ponderado),
              context: 'valor × probabilidade',
            },
            {
              label: 'Ganhas',
              value: String(closed.find((c) => c.id === 'ganha')?.quantidade ?? 0),
              context: formatMillions(closed.find((c) => c.id === 'ganha')?.valor ?? 0),
            },
          ]}
        />
        {canEdit ? (
          <Button variant="primary" onClick={() => setCreating(true)}>
            Nova oportunidade
          </Button>
        ) : null}
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
        {open.map((stage) => (
          <section
            key={stage.id}
            aria-label={stage.nome}
            className="flex min-w-0 flex-col gap-2 rounded-lg bg-canvas-soft p-3"
          >
            <h3 className="flex items-baseline justify-between text-heading-sm text-ink-heading">
              {stage.nome}
              <span className="tnum text-caption text-ink-mute">
                {stage.quantidade} · {formatMillions(stage.valor)}
              </span>
            </h3>
            {column(stage.id).length === 0 ? (
              <p className="text-caption text-ink-mute">Nada aqui.</p>
            ) : (
              column(stage.id).map((item) => (
                <OpportunityCard key={item.id} item={item} onOpen={() => onOpen(item.id)} />
              ))
            )}
          </section>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {closed.map((stage) => (
          <details key={stage.id} className="rounded-lg bg-canvas-soft p-3">
            <summary
              className={cn(
                'cursor-pointer text-heading-sm',
                stage.id === 'ganha' ? 'text-ink-heading' : 'text-ink-secondary'
              )}
            >
              {stage.nome}{' '}
              <span className="tnum text-caption text-ink-mute">({stage.quantidade})</span>
            </summary>
            <div className="mt-2 flex flex-col gap-2">
              {column(stage.id).map((item) => (
                <OpportunityCard key={item.id} item={item} onOpen={() => onOpen(item.id)} />
              ))}
            </div>
          </details>
        ))}
      </div>

      {openId ? (
        <OpportunityPanel
          key={openId}
          id={openId}
          options={options}
          canEdit={canEdit}
          onClose={() => onOpen(null)}
          onChanged={() => setVersion((v) => v + 1)}
        />
      ) : null}
      {creating ? (
        <NewOpportunityModal
          area={area}
          options={options}
          onClose={() => setCreating(false)}
          onCreated={(id) => {
            setCreating(false);
            setVersion((v) => v + 1);
            onOpen(id);
          }}
        />
      ) : null}
    </div>
  );
}

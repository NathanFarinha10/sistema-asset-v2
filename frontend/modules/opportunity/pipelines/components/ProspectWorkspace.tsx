'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { FactList, PanelSection } from '@/shared/components/ui/FactList';
import { DateInput, Field, Select, TextArea, TextInput } from '@/shared/components/ui/Field';
import { FiguresBand } from '@/shared/components/ui/FiguresBand';
import { FilterChips } from '@/shared/components/ui/FilterChips';
import { Modal } from '@/shared/components/ui/Modal';
import { Pill } from '@/shared/components/ui/Pill';
import { SearchPicker, type PickerOption } from '@/shared/components/ui/SearchPicker';
import { SidePanel } from '@/shared/components/ui/SidePanel';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { formatCurrency, formatDate, formatMillions } from '@/shared/utils/format';

import type { PipelineOptions } from '../schemas/pipeline.schemas';
import type { ProspectDetail, ProspectItem, Track, TrackOption } from '../schemas/prospect.schemas';
import { getOptions } from '../services/pipeline.service';
import {
  createProspect,
  getProspect,
  getTracks,
  listProspects,
  moveProspect,
  searchInstruments,
  updateCheck,
  updateProspect,
  type ProspectInput,
} from '../services/prospect.service';
import { parseAmount } from '../utils/pipelineView';
import {
  CHECK_LABELS,
  parseProspectState,
  prospectPendingCriteria,
  withProspectState,
} from '../utils/prospectView';

import { DocumentsSection } from './PipelineRecords';

const loadTracks = () => getTracks();
const loadOptions = () => getOptions();
const loadList = () => listProspects();
const loadDetail = (key: string) => getProspect(key.split('#')[0]);

const errorText = (error: unknown, fallback: string) =>
  error instanceof Error ? error.message : fallback;

type Busy = { busy: boolean; error: string | null };
const idle: Busy = { busy: false, error: null };

/**
 * O card do quadro, no mesmo desenho do funil de fundos: o nome, o tipo e a contraparte, e o valor
 * com as condições. Como o quadro junta os tipos, a etapa própria do tipo (Regulamento, Análise de
 * crédito…) aparece quando é diferente do nome da coluna.
 */
function ProspectCard({
  item,
  columnName,
  onOpen,
}: {
  item: ProspectItem;
  columnName: string | null;
  onOpen: () => void;
}) {
  const conditions = [
    item.indexador,
    item.taxa === null ? null : `${item.taxa.toLocaleString('pt-BR')}%`,
  ]
    .filter(Boolean)
    .join(' + ');
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex w-full flex-col gap-1 rounded-md border border-hairline bg-canvas p-3 text-left transition-colors hover:bg-canvas-soft"
    >
      <span className="flex items-start justify-between gap-2">
        <span className="text-body-md text-ink">{item.titulo}</span>
        {item.na_esteira ? <Pill>Na esteira</Pill> : null}
      </span>
      <span className="text-caption text-ink-mute">
        {[item.categoria_nome, item.contraparte].filter(Boolean).join(' · ')}
      </span>
      <span className="tnum flex flex-wrap gap-x-3 text-caption">
        <span className="text-ink-secondary">
          {item.valor === null ? 'Sem valor' : formatMillions(item.valor)}
        </span>
        {conditions ? <span className="text-ink-mute">{conditions}</span> : null}
        {item.vencimento ? (
          <span className="text-ink-mute">{formatDate(item.vencimento)}</span>
        ) : null}
      </span>
      {columnName && item.etapa_nome !== columnName ? (
        <span className="text-caption text-ink-mute">{item.etapa_nome}</span>
      ) : null}
      {item.motivo_descarte ? (
        <span className="text-caption text-ink-mute">Motivo: {item.motivo_descarte}</span>
      ) : null}
    </button>
  );
}

/* ------------------------------------------- formulário ------------------------------------------- */

interface FormState {
  title: string;
  track: Track;
  category: string;
  counterparty: string;
  counterpartyCnpj: string;
  code: string;
  indexer: string;
  rate: string;
  maturity: string;
  amount: string;
  ownerId: string;
  notes: string;
}

const numberText = (value: number | null) =>
  value === null ? '' : String(value).replace('.', ',');

function toForm(tracks: TrackOption[], p?: ProspectDetail): FormState {
  const track = tracks.find((t) => t.id === p?.esteira) ?? tracks[0];
  return {
    title: p?.titulo ?? '',
    track: track.id,
    category: p?.categoria ?? track.categorias[0]?.id ?? '',
    counterparty: p?.contraparte ?? '',
    counterpartyCnpj: p?.contraparte_cnpj ?? '',
    code: p?.codigo ?? '',
    indexer: p?.indexador ?? '',
    rate: numberText(p?.taxa ?? null),
    maturity: p?.vencimento ?? '',
    amount: numberText(p?.valor ?? null),
    ownerId: p?.responsavel?.id ?? '',
    notes: p?.observacoes ?? '',
  };
}

function toInput(form: FormState): ProspectInput {
  const number = (value: string, label: string) => {
    if (!value.trim()) return null;
    const parsed = parseAmount(value);
    if (parsed === null) throw new Error(`${label}: digite um número.`);
    return parsed;
  };
  if (form.title.trim().length < 2) throw new Error('Dê um nome ao ativo.');
  const cnpj = form.counterpartyCnpj.replace(/\D/g, '');
  if (cnpj && cnpj.length !== 14) throw new Error('O CNPJ tem 14 dígitos.');
  return {
    titulo: form.title.trim(),
    categoria: form.category,
    contraparte: form.counterparty.trim() || null,
    contraparte_cnpj: cnpj || null,
    codigo: form.code.trim() || null,
    indexador: form.indexer.trim() || null,
    taxa: number(form.rate, 'Taxa'),
    vencimento: form.maturity || null,
    valor: number(form.amount, 'Valor proposto'),
    responsavel_id: form.ownerId || null,
    observacoes: form.notes.trim() || null,
  };
}

/**
 * Novo ativo ou edição dos dados: o que a esteira de Trading vai precisar depois. Quem cria
 * escolhe o tipo de ativo (8/12/2026); ele define a esteira, as categorias e os campos. Depois de
 * criado o tipo não muda.
 */
function ProspectFormModal({
  tracks,
  users,
  prospect,
  onClose,
  onSaved,
}: {
  tracks: TrackOption[];
  users: PipelineOptions['usuarios'];
  prospect?: ProspectDetail;
  onClose: () => void;
  onSaved: (id: string) => void;
}) {
  const [form, setForm] = useState<FormState>(() => toForm(tracks, prospect));
  const [state, setState] = useState<Busy>(idle);
  const set = (change: Partial<FormState>) => setForm((f) => ({ ...f, ...change }));
  const track = tracks.find((t) => t.id === form.track) ?? tracks[0];
  const credit = track.id === 'credito';
  const chooseTrack = (id: Track) => {
    const next = tracks.find((t) => t.id === id) ?? tracks[0];
    set({ track: next.id, category: next.categorias[0]?.id ?? '' });
  };
  const submit = async () => {
    try {
      const input = toInput(form);
      setState({ busy: true, error: null });
      if (prospect) {
        await updateProspect(prospect.id, input);
        onSaved(prospect.id);
      } else {
        onSaved(await createProspect(track.id, input));
      }
    } catch (error) {
      setState({ busy: false, error: errorText(error, 'O ativo não foi salvo.') });
    }
  };
  return (
    <Modal
      title={prospect ? 'Editar os dados do ativo' : 'Novo ativo em análise'}
      open
      onClose={onClose}
      className="max-w-2xl"
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={state.busy}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={() => void submit()} disabled={state.busy}>
            {state.busy ? 'Salvando…' : prospect ? 'Salvar' : 'Criar'}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Nome do ativo" className="sm:col-span-2">
            <TextInput
              value={form.title}
              onChange={(event) => set({ title: event.target.value })}
            />
          </Field>
          <Field label="Tipo de ativo">
            <Select
              value={form.track}
              disabled={Boolean(prospect)}
              onChange={(event) => chooseTrack(event.target.value as Track)}
            >
              {tracks.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.nome}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Categoria">
            <Select
              value={form.category}
              onChange={(event) => set({ category: event.target.value })}
            >
              {track.categorias.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={track.codigo}>
            <TextInput
              className="tnum"
              value={form.code}
              onChange={(event) => set({ code: event.target.value })}
            />
          </Field>
          <Field label={track.contraparte}>
            <TextInput
              value={form.counterparty}
              onChange={(event) => set({ counterparty: event.target.value })}
            />
          </Field>
          <Field label={`CNPJ do ${credit ? 'emissor' : 'gestor'}`}>
            <TextInput
              className="tnum"
              value={form.counterpartyCnpj}
              onChange={(event) => set({ counterpartyCnpj: event.target.value })}
            />
          </Field>
          <Field label="Valor proposto (R$)">
            <TextInput
              className="tnum"
              inputMode="decimal"
              value={form.amount}
              onChange={(event) => set({ amount: event.target.value })}
            />
          </Field>
          {credit ? (
            <>
              <Field label="Indexador" hint="CDI, IPCA, IGP-M, prefixado…">
                <TextInput
                  value={form.indexer}
                  onChange={(event) => set({ indexer: event.target.value })}
                />
              </Field>
              <Field label="Taxa (% a.a.)" hint="A taxa ou o spread sobre o indexador.">
                <TextInput
                  className="tnum"
                  inputMode="decimal"
                  value={form.rate}
                  onChange={(event) => set({ rate: event.target.value })}
                />
              </Field>
              <Field label="Vencimento">
                <DateInput
                  value={form.maturity}
                  onChange={(event) => set({ maturity: event.target.value })}
                />
              </Field>
            </>
          ) : null}
          <Field label="Responsável">
            <Select value={form.ownerId} onChange={(event) => set({ ownerId: event.target.value })}>
              <option value="">Eu</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.nome}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label="Observações">
          <TextArea
            rows={2}
            value={form.notes}
            onChange={(event) => set({ notes: event.target.value })}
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

/* ------------------------------------------- checklist ------------------------------------------- */

type CheckItem = ProspectDetail['checklist'][number];

function CheckRow({
  item,
  editable,
  onChanged,
}: {
  item: CheckItem;
  editable: boolean;
  onChanged: () => void;
}) {
  const [note, setNote] = useState<string | null>(null);
  const [state, setState] = useState<Busy>(idle);
  const save = async (situacao: CheckItem['situacao'], text?: string) => {
    setState({ busy: true, error: null });
    try {
      await updateCheck(item.id, situacao, text);
      setNote(null);
      setState(idle);
      onChanged();
    } catch (error) {
      setState({ busy: false, error: errorText(error, 'O item não foi salvo.') });
    }
  };
  const resolved = item.situacao !== 'pendente';
  return (
    <li className="flex flex-col gap-1 border-l-2 border-hairline pl-3">
      <div className="flex items-start justify-between gap-2">
        <span className="flex flex-col">
          <span className={`text-body-md ${resolved ? 'text-ink-mute' : 'text-ink'}`}>
            {item.situacao === 'feito' ? (
              <span aria-hidden="true">✓ </span>
            ) : item.situacao === 'nao_se_aplica' ? (
              <span aria-hidden="true">– </span>
            ) : null}
            {item.titulo}
          </span>
          {resolved ? (
            <span className="text-caption text-ink-mute">
              {CHECK_LABELS[item.situacao]} · {item.por ?? 'sistema'}
              {item.em ? (
                <>
                  {', '}
                  <span className="tnum">{formatDate(item.em.slice(0, 10))}</span>
                </>
              ) : null}
              {item.nota ? ` · ${item.nota}` : ''}
            </span>
          ) : null}
        </span>
        {editable ? (
          <span className="flex shrink-0 gap-1">
            {resolved ? (
              <Button
                size="sm"
                variant="ghost"
                disabled={state.busy}
                aria-label={`Reabrir: ${item.titulo}`}
                onClick={() => void save('pendente')}
              >
                Reabrir
              </Button>
            ) : (
              <>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={state.busy}
                  aria-label={`Marcar como feito: ${item.titulo}`}
                  onClick={() => void save('feito')}
                >
                  Feito
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={state.busy}
                  aria-label={`Não se aplica: ${item.titulo}`}
                  onClick={() => setNote('')}
                >
                  Não se aplica
                </Button>
              </>
            )}
          </span>
        ) : null}
      </div>
      {note !== null ? (
        <div className="flex flex-col gap-2 pt-1">
          <Field label="Por que não se aplica">
            <TextInput value={note} onChange={(event) => setNote(event.target.value)} />
          </Field>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="primary"
              disabled={state.busy || note.trim().length < 3}
              onClick={() => void save('nao_se_aplica', note)}
            >
              Confirmar
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setNote(null)}>
              Cancelar
            </Button>
          </div>
        </div>
      ) : null}
      {state.error ? (
        <p role="alert" className="text-caption text-destructive">
          {state.error}
        </p>
      ) : null}
    </li>
  );
}

/** O checklist por etapa: uma linha com as etapas (resolvidos/total) e só a escolhida embaixo. */
function Checklist({
  prospect,
  track,
  editable,
  onChanged,
}: {
  prospect: ProspectDetail;
  track: TrackOption;
  editable: boolean;
  onChanged: () => void;
}) {
  const stages = track.etapas.filter((s) => s.itens > 0);
  const current = stages.find((s) => s.id === prospect.etapa)?.id ?? stages[0]?.id;
  const [selected, setSelected] = useState(current);
  const items = prospect.checklist.filter((c) => c.etapa === selected);
  return (
    <div className="flex flex-col gap-3">
      <ol className="grid grid-cols-2 gap-2 sm:grid-cols-3" aria-label="Etapas do checklist">
        {stages.map((s) => {
          const all = prospect.checklist.filter((c) => c.etapa === s.id);
          const done = all.filter((c) => c.situacao !== 'pendente').length;
          const active = s.id === selected;
          return (
            <li key={s.id}>
              <button
                type="button"
                aria-pressed={active}
                onClick={() => setSelected(s.id)}
                className={`flex h-full w-full flex-col gap-1 rounded-md border p-2 text-left transition-colors ${
                  active ? 'border-primary bg-canvas-soft' : 'border-hairline hover:bg-canvas-soft'
                }`}
              >
                <span className="text-caption text-ink">{s.nome}</span>
                <span className="tnum text-caption text-ink-mute">
                  {done === all.length ? 'Resolvido' : `${done} de ${all.length}`}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      <ul className="flex flex-col gap-3">
        {items.map((item) => (
          <CheckRow key={item.id} item={item} editable={editable} onChanged={onChanged} />
        ))}
      </ul>
    </div>
  );
}

/* --------------------------------------- Cadastro e esteira --------------------------------------- */

/**
 * Recomendado, o ativo vai ao Cadastro (o Novo instrumento abre preenchido, ou se liga a um que
 * já existe) e depois à esteira de Trading (a Nova operação abre preenchida). Os dois voltam
 * ligados a este ativo.
 */
function HandOff({
  prospect,
  canEdit,
  onChanged,
}: {
  prospect: ProspectDetail;
  canEdit: boolean;
  onChanged: () => void;
}) {
  const [picked, setPicked] = useState<PickerOption | null>(null);
  const [state, setState] = useState<Busy>(idle);
  const link = async () => {
    if (!picked) return;
    setState({ busy: true, error: null });
    try {
      await updateProspect(prospect.id, { instrumento_id: picked.id });
      setPicked(null);
      setState(idle);
      onChanged();
    } catch (error) {
      setState({ busy: false, error: errorText(error, 'O instrumento não foi ligado.') });
    }
  };
  const linkClass = 'text-primary underline-offset-2 hover:underline';
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <span className="text-caption text-ink-mute">1. Cadastro</span>
        {prospect.instrumento ? (
          <Link
            href={`/cadastro/instrumentos?instrumento=${prospect.instrumento.id}`}
            className={linkClass}
          >
            {prospect.instrumento.nome ?? 'Instrumento do Cadastro'}
          </Link>
        ) : canEdit ? (
          <>
            <p className="text-body-md text-ink-secondary">
              Ainda sem instrumento.{' '}
              <Link
                href={`/cadastro/instrumentos?novo_do_ativo=${prospect.id}`}
                className={linkClass}
              >
                Cadastre o instrumento
              </Link>
              : o Novo Ativo abre preenchido e volta ligado. Se ele já existe, ligue-o:
            </p>
            <SearchPicker
              label="Buscar instrumento do Cadastro"
              value={picked}
              onChange={setPicked}
              search={searchInstruments}
              placeholder="Nome, CETIP ou ISIN"
            />
            <div>
              <Button size="sm" disabled={!picked || state.busy} onClick={() => void link()}>
                Ligar instrumento
              </Button>
            </div>
          </>
        ) : (
          <p className="text-body-md text-ink-mute">Ainda sem instrumento no Cadastro.</p>
        )}
      </div>
      <div className="flex flex-col gap-2">
        <span className="text-caption text-ink-mute">2. Esteira de Trading</span>
        {prospect.operacao ? (
          <Link href={`/operacao/trading/operacoes/${prospect.operacao.id}`} className={linkClass}>
            Operação na esteira ({prospect.operacao.situacao.replace('_', ' ')})
          </Link>
        ) : prospect.instrumento && canEdit ? (
          <p className="text-body-md text-ink-secondary">
            <Link
              href={`/operacao/trading/esteira?nova_operacao_do_ativo=${prospect.id}`}
              className={linkClass}
            >
              Levar à esteira
            </Link>
            : a Nova operação abre preenchida com o ativo, o valor e a recomendação como tese; falta
            escolher o fundo e a classe.
          </p>
        ) : (
          <p className="text-body-md text-ink-mute">
            Vai à esteira depois de ter o instrumento no Cadastro.
          </p>
        )}
      </div>
      {state.error ? (
        <p role="alert" className="text-caption text-destructive">
          {state.error}
        </p>
      ) : null}
    </div>
  );
}

/* --------------------------------------------- painel --------------------------------------------- */

function ProspectPanel({
  id,
  tracks,
  options,
  canEdit,
  onClose,
  onChanged,
}: {
  id: string;
  tracks: TrackOption[];
  options: PipelineOptions;
  canEdit: boolean;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [version, setVersion] = useState(0);
  const remote = useRemote(`${id}#${version}`, loadDetail);
  const [editing, setEditing] = useState(false);
  const [stage, setStage] = useState('');
  const [reason, setReason] = useState('');
  const [recommendation, setRecommendation] = useState('');
  const [note, setNote] = useState('');
  const [state, setState] = useState<Busy>(idle);
  const p = remote?.status === 'ready' ? remote.data : null;
  // O tipo do ativo define a esteira: as etapas, o checklist e os campos.
  const track = tracks.find((t) => t.id === p?.esteira) ?? tracks[0];
  const changed = () => {
    setVersion((v) => v + 1);
    onChanged();
  };
  const criteria = p
    ? prospectPendingCriteria(p.criterios, stage, track.sucesso, recommendation)
    : [];
  const blocked = criteria.some((c) => !c.cumprido);
  const closed = p ? p.etapa === track.sucesso || p.etapa === track.perda : false;
  const move = async () => {
    if (!stage) return;
    setState({ busy: true, error: null });
    try {
      await moveProspect(id, {
        etapa: stage,
        motivo: reason,
        recomendacao: recommendation,
        nota: note,
      });
      setStage('');
      setReason('');
      setRecommendation('');
      setNote('');
      setState(idle);
      changed();
    } catch (error) {
      setState({ busy: false, error: errorText(error, 'A etapa não mudou.') });
    }
  };
  const money = (value: number | null) =>
    value === null ? null : (
      <span key="v" className="tnum">
        {formatCurrency(value)}
      </span>
    );
  return (
    <SidePanel title={p?.titulo ?? 'Ativo em análise'} open onClose={onClose}>
      {remote?.status === 'loading' ? <LoadingSkeleton variant="page" rows={4} /> : null}
      {remote?.status === 'error' ? (
        <ErrorState code={remote.code}>{remote.message}</ErrorState>
      ) : null}
      {p ? (
        <div className="flex flex-col gap-8">
          <PanelSection title="Ativo">
            <FactList
              items={[
                ['Etapa', p.etapa_nome],
                ['Tipo de ativo', track.nome],
                ['Categoria', p.categoria_nome],
                [track.contraparte, p.contraparte],
                ['CNPJ', p.contraparte_cnpj],
                [track.codigo, p.codigo],
                ['Valor proposto', money(p.valor)],
                ...(track.id === 'credito'
                  ? ([
                      ['Indexador', p.indexador],
                      ['Taxa', p.taxa === null ? null : `${p.taxa.toLocaleString('pt-BR')}% a.a.`],
                      ['Vencimento', p.vencimento ? formatDate(p.vencimento) : null],
                    ] as [string, string | null][])
                  : []),
                ['Responsável', p.responsavel?.nome ?? null],
                ['Recomendação', p.recomendacao],
                ['Motivo do descarte', p.motivo_descarte],
                ['Observações', p.observacoes],
              ]}
            />
            {canEdit ? (
              <div className="pt-2">
                <Button size="sm" variant="secondary" onClick={() => setEditing(true)}>
                  Editar dados
                </Button>
              </div>
            ) : null}
          </PanelSection>

          {p.etapa === track.sucesso ? (
            <PanelSection title="Cadastro e esteira">
              <HandOff prospect={p} canEdit={canEdit} onChanged={changed} />
            </PanelSection>
          ) : null}

          <PanelSection title="Checklist">
            <Checklist
              prospect={p}
              track={track}
              editable={canEdit && !closed}
              onChanged={changed}
            />
          </PanelSection>

          <PanelSection title="Documentos">
            <DocumentsSection
              owner={{ kind: 'ativo', id: p.id }}
              documents={p.documentos}
              types={options.tipos_documento}
              canEdit={canEdit}
              onChanged={changed}
              defaultType="parecer_analise"
            />
          </PanelSection>

          {canEdit ? (
            <PanelSection title="Mudar de etapa">
              <div className="flex flex-col gap-3">
                <Field label="Nova etapa">
                  <Select value={stage} onChange={(event) => setStage(event.target.value)}>
                    <option value="">Escolha</option>
                    {track.etapas
                      .filter((e) => e.id !== p.etapa)
                      .map((e) => (
                        <option key={e.id} value={e.id}>
                          {e.nome}
                        </option>
                      ))}
                  </Select>
                </Field>
                {stage === track.perda ? (
                  <Field label="Motivo do descarte">
                    <TextInput value={reason} onChange={(event) => setReason(event.target.value)} />
                  </Field>
                ) : null}
                {stage === track.sucesso ? (
                  <Field
                    label="Recomendação"
                    hint="O que a mesa recomenda e por quê; vira a tese da operação na esteira."
                  >
                    <TextArea
                      rows={3}
                      value={recommendation}
                      onChange={(event) => setRecommendation(event.target.value)}
                    />
                  </Field>
                ) : null}
                {criteria.length > 0 ? (
                  <ul className="flex flex-col gap-1" aria-label="Critérios da etapa">
                    {criteria.map((c) => (
                      <li
                        key={c.id}
                        className={`text-body-md ${c.cumprido ? 'text-ink' : 'text-overdue'}`}
                      >
                        <span aria-hidden="true">{c.cumprido ? '✓' : '○'}</span> {c.nome}
                        <span className="sr-only">{c.cumprido ? ' (cumprido)' : ' (falta)'}</span>
                      </li>
                    ))}
                  </ul>
                ) : null}
                <Field label="Nota">
                  <TextInput value={note} onChange={(event) => setNote(event.target.value)} />
                </Field>
                <div>
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={!stage || blocked || state.busy}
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
              {p.historico.map((e, index) => (
                <li
                  key={`${e.em}|${index}`}
                  className="flex flex-col gap-0.5 border-l-2 border-hairline pl-3"
                >
                  <span className="text-body-md text-ink">
                    {e.de_nome ? `${e.de_nome} → ${e.para_nome}` : `Criado em ${e.para_nome}`}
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

          {editing ? (
            <ProspectFormModal
              tracks={tracks}
              users={options.usuarios}
              prospect={p}
              onClose={() => setEditing(false)}
              onSaved={() => {
                setEditing(false);
                changed();
              }}
            />
          ) : null}
        </div>
      ) : null}
    </SidePanel>
  );
}

/* --------------------------------------------- quadro --------------------------------------------- */

type View = 'analise' | 'recomendado' | 'descartado';

/**
 * O quadro único de Novos Ativos (8/12/2026): os tipos de ativo juntos, em colunas comuns, no
 * mesmo desenho do funil de fundos: números-chave, filtro e botão na mesma linha, e uma coluna por
 * etapa em análise. As recomendadas e as descartadas aparecem por filtro.
 */
function ProspectBoard({
  tracks,
  options,
  canEdit,
  openId,
  onOpen,
}: {
  tracks: TrackOption[];
  options: PipelineOptions;
  canEdit: boolean;
  openId: string | null;
  onOpen: (id: string | null) => void;
}) {
  const [version, setVersion] = useState(0);
  const [creating, setCreating] = useState(false);
  const [view, setView] = useState<View>('analise');
  const remote = useRemote(`quadro#${version}`, loadList);
  if (!remote || remote.status === 'loading') return <LoadingSkeleton variant="page" rows={4} />;
  if (remote.status === 'error')
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  const { resumo, ativos } = remote.data;
  const columns = resumo.colunas;
  const won = tracks[0].sucesso;
  const lost = tracks[0].perda;
  const inColumn = (column: string) => ativos.filter((a) => a.coluna === column);
  const closedList = ativos.filter((a) => a.etapa === (view === 'recomendado' ? won : lost));
  return (
    <div className="flex flex-col gap-6">
      <FiguresBand
        compact
        figures={[
          { label: 'Em análise', value: String(resumo.em_analise) },
          { label: 'Valor em análise', value: formatMillions(resumo.valor_em_analise) },
          {
            label: 'Recomendados',
            value: String(resumo.recomendados.quantidade),
            context: formatMillions(resumo.recomendados.valor),
          },
        ]}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <FilterChips<View>
          label="Mostrar"
          value={view}
          onChange={setView}
          options={[
            { id: 'analise', label: 'Em análise', count: resumo.em_analise },
            { id: 'recomendado', label: 'Recomendados', count: resumo.recomendados.quantidade },
            { id: 'descartado', label: 'Descartados', count: resumo.descartados.quantidade },
          ]}
        />
        {canEdit ? (
          <Button variant="primary" onClick={() => setCreating(true)}>
            Novo ativo em análise
          </Button>
        ) : null}
      </div>

      {view === 'analise' ? (
        <div
          className={`grid grid-cols-1 gap-3 md:grid-cols-2 ${columns.length >= 5 ? 'xl:grid-cols-5' : 'xl:grid-cols-4'}`}
        >
          {columns.map((column) => (
            <section
              key={column.id}
              aria-label={column.nome}
              className="flex min-w-0 flex-col gap-2 rounded-lg bg-canvas-soft p-3"
            >
              <h3 className="flex items-baseline justify-between gap-2 text-heading-sm text-ink-heading">
                {column.nome}
                <span className="tnum text-caption text-ink-mute">
                  {column.quantidade} · {formatMillions(column.valor)}
                </span>
              </h3>
              {inColumn(column.id).map((item) => (
                <ProspectCard
                  key={item.id}
                  item={item}
                  columnName={column.nome}
                  onOpen={() => onOpen(item.id)}
                />
              ))}
            </section>
          ))}
        </div>
      ) : closedList.length === 0 ? (
        <EmptyState title="Nada aqui">
          {view === 'recomendado' ? 'Nenhum ativo recomendado.' : 'Nenhum ativo descartado.'}
        </EmptyState>
      ) : (
        <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {closedList.map((item) => (
            <li key={item.id}>
              <ProspectCard item={item} columnName={null} onOpen={() => onOpen(item.id)} />
            </li>
          ))}
        </ul>
      )}

      {openId ? (
        <ProspectPanel
          key={openId}
          id={openId}
          tracks={tracks}
          options={options}
          canEdit={canEdit}
          onClose={() => onOpen(null)}
          onChanged={() => setVersion((v) => v + 1)}
        />
      ) : null}
      {creating ? (
        <ProspectFormModal
          tracks={tracks}
          users={options.usuarios}
          onClose={() => setCreating(false)}
          onSaved={(id) => {
            setCreating(false);
            setVersion((v) => v + 1);
            onOpen(id);
          }}
        />
      ) : null}
    </div>
  );
}

/**
 * Oportunidades › Novos Ativos (pedido do usuário de 17/11/2026; um quadro só em 8/12/2026): os
 * tipos de ativo (crédito estruturado, cotas de fundos) num único quadro, cada um com a própria
 * esteira de checklist e critérios que bloqueiam, até a recomendação da mesa; recomendado, o ativo
 * vai ao Cadastro e à esteira de Trading. O tipo se escolhe ao criar o ativo; o ativo aberto fica
 * na URL.
 */
export function ProspectWorkspace({ canEdit }: { canEdit: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const state = parseProspectState(params);
  const tracks = useRemote('esteiras', loadTracks);
  const options = useRemote('opcoes', loadOptions);
  const href = (change: Parameters<typeof withProspectState>[1]) => {
    const query = withProspectState(new URLSearchParams(params.toString()), change).toString();
    return query ? `${pathname}?${query}` : pathname;
  };
  if (!tracks || tracks.status === 'loading' || !options || options.status === 'loading') {
    return <LoadingSkeleton variant="page" rows={4} />;
  }
  if (tracks.status === 'error')
    return <ErrorState code={tracks.code}>{tracks.message}</ErrorState>;
  if (options.status === 'error') {
    return <ErrorState code={options.code}>{options.message}</ErrorState>;
  }
  return (
    <section className="flex flex-col gap-6">
      <ProspectBoard
        tracks={tracks.data}
        options={options.data}
        canEdit={canEdit}
        openId={state.prospectId}
        onOpen={(prospectId) => router.replace(href({ prospectId }), { scroll: false })}
      />
    </section>
  );
}

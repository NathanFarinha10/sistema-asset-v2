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
import type {
  AssetClass,
  ClassOption,
  FichaField,
  ProspectClasses,
  ProspectDetail,
  ProspectItem,
} from '../schemas/prospect.schemas';
import { getOptions } from '../services/pipeline.service';
import {
  addOpinion,
  assignProspect,
  createProspect,
  getClasses,
  getProspect,
  listProspects,
  moveProspect,
  searchInstruments,
  updateProspect,
  type ProspectInput,
} from '../services/prospect.service';
import { ownerText, parseAmount } from '../utils/pipelineView';
import {
  fichaDisplay,
  fichaFromForm,
  fichaToForm,
  parseProspectState,
  prospectPendingCriteria,
  VERDICT_TONES,
  withProspectState,
} from '../utils/prospectView';

import { AssignModal } from './AssignModal';
import { DocumentsSection } from './PipelineRecords';

const loadClasses = () => getClasses();
const loadOptions = () => getOptions();
const loadList = () => listProspects();
const loadDetail = (key: string) => getProspect(key.split('#')[0]);

const errorText = (error: unknown, fallback: string) =>
  error instanceof Error ? error.message : fallback;

type Busy = { busy: boolean; error: string | null };
const idle: Busy = { busy: false, error: null };

/** As etapas em que ainda não cabe parecer: a de originação e as finais. */
const WITHOUT_OPINION = ['originacao', 'aprovado', 'reprovado'];

/**
 * O card do quadro, no mesmo desenho do funil de fundos: o nome, a categoria e a contraparte, e o
 * valor com as condições. Mostra quantos dos pareceres obrigatórios já foram registrados e quem
 * responde.
 */
function ProspectCard({ item, onOpen }: { item: ProspectItem; onOpen: () => void }) {
  const conditions = [
    item.indexador,
    item.taxa === null ? null : `${item.taxa.toLocaleString('pt-BR')}%`,
  ]
    .filter(Boolean)
    .join(' + ');
  const owner = ownerText(item.responsavel, item.fila);
  const inAnalysis = !WITHOUT_OPINION.includes(item.etapa);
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
      {inAnalysis ? (
        <span className="tnum text-caption text-ink-mute">
          Pareceres {item.pareceres.registrados} de {item.pareceres.total}
        </span>
      ) : null}
      {owner ? <span className="text-caption text-ink-mute">{owner}</span> : null}
      {item.motivo_reprovacao ? (
        <span className="text-caption text-ink-mute">Motivo: {item.motivo_reprovacao}</span>
      ) : null}
    </button>
  );
}

/* ------------------------------------------- formulário ------------------------------------------- */

interface FormState {
  title: string;
  assetClass: AssetClass;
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
  /** O texto de cada campo da ficha da classe. */
  ficha: Record<string, string>;
}

const numberText = (value: number | null) =>
  value === null ? '' : String(value).replace('.', ',');

function toForm(classes: ClassOption[], p?: ProspectDetail): FormState {
  const cls = classes.find((c) => c.id === p?.classe) ?? classes[0];
  return {
    title: p?.titulo ?? '',
    assetClass: cls.id,
    category: p?.categoria ?? cls.categorias[0]?.id ?? '',
    counterparty: p?.contraparte ?? '',
    counterpartyCnpj: p?.contraparte_cnpj ?? '',
    code: p?.codigo ?? '',
    indexer: p?.indexador ?? '',
    rate: numberText(p?.taxa ?? null),
    maturity: p?.vencimento ?? '',
    amount: numberText(p?.valor ?? null),
    ownerId: p?.responsavel?.id ?? '',
    notes: p?.observacoes ?? '',
    ficha: fichaToForm(cls.campos, p?.ficha ?? {}),
  };
}

function toInput(form: FormState, cls: ClassOption, mode: 'create' | 'edit'): ProspectInput {
  const number = (value: string, label: string) => {
    if (!value.trim()) return null;
    const parsed = parseAmount(value);
    if (parsed === null) throw new Error(`${label}: digite um número.`);
    return parsed;
  };
  if (form.title.trim().length < 2) throw new Error('Dê um nome ao ativo.');
  const cnpj = form.counterpartyCnpj.replace(/\D/g, '');
  if (cnpj && cnpj.length !== 14) throw new Error('O CNPJ tem 14 dígitos.');
  const uses = (field: 'indexador' | 'taxa' | 'vencimento') => cls.campos_gerais.includes(field);
  return {
    titulo: form.title.trim(),
    categoria: form.category,
    contraparte: form.counterparty.trim() || null,
    contraparte_cnpj: cnpj || null,
    codigo: form.code.trim() || null,
    indexador: uses('indexador') ? form.indexer.trim() || null : null,
    taxa: uses('taxa') ? number(form.rate, 'Taxa') : null,
    vencimento: uses('vencimento') ? form.maturity || null : null,
    valor: number(form.amount, 'Valor proposto'),
    responsavel_id: form.ownerId || null,
    observacoes: form.notes.trim() || null,
    ficha: fichaFromForm(cls.campos, form.ficha, mode),
  };
}

/** Um campo da ficha da classe, no controle que o tipo pede. */
function FichaInput({
  field,
  value,
  onChange,
}: {
  field: FichaField;
  value: string;
  onChange: (value: string) => void;
}) {
  const wide = field.tipo === 'longtext';
  return (
    <Field label={field.nome} className={wide ? 'sm:col-span-2' : undefined}>
      {field.tipo === 'enum' ? (
        <Select value={value} onChange={(event) => onChange(event.target.value)}>
          <option value="">—</option>
          {field.opcoes?.map((o) => (
            <option key={o.id} value={o.id}>
              {o.nome}
            </option>
          ))}
        </Select>
      ) : field.tipo === 'boolean' ? (
        <Select value={value} onChange={(event) => onChange(event.target.value)}>
          <option value="">—</option>
          <option value="sim">Sim</option>
          <option value="nao">Não</option>
        </Select>
      ) : field.tipo === 'date' ? (
        <DateInput value={value} onChange={(event) => onChange(event.target.value)} />
      ) : field.tipo === 'longtext' ? (
        <TextArea rows={2} value={value} onChange={(event) => onChange(event.target.value)} />
      ) : (
        <TextInput
          className={field.tipo === 'text' ? undefined : 'tnum'}
          inputMode={field.tipo === 'text' ? undefined : 'decimal'}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
    </Field>
  );
}

/**
 * Novo ativo ou edição dos dados: o que a esteira de Trading vai precisar depois. Quem cria
 * escolhe o tipo de ativo, a classe (8/12/2026); ela define as categorias, os rótulos e a ficha.
 * Depois de criado o tipo não muda.
 */
function ProspectFormModal({
  classes,
  users,
  prospect,
  onClose,
  onSaved,
}: {
  classes: ClassOption[];
  users: PipelineOptions['usuarios'];
  prospect?: ProspectDetail;
  onClose: () => void;
  onSaved: (id: string) => void;
}) {
  const [form, setForm] = useState<FormState>(() => toForm(classes, prospect));
  const [state, setState] = useState<Busy>(idle);
  const set = (change: Partial<FormState>) => setForm((f) => ({ ...f, ...change }));
  const cls = classes.find((c) => c.id === form.assetClass) ?? classes[0];
  const chooseClass = (id: AssetClass) => {
    const next = classes.find((c) => c.id === id) ?? classes[0];
    set({
      assetClass: next.id,
      category: next.categorias[0]?.id ?? '',
      ficha: fichaToForm(next.campos, {}),
    });
  };
  const submit = async () => {
    try {
      const input = toInput(form, cls, prospect ? 'edit' : 'create');
      setState({ busy: true, error: null });
      if (prospect) {
        await updateProspect(prospect.id, input);
        onSaved(prospect.id);
      } else {
        onSaved(await createProspect(cls.id, input));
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
              value={form.assetClass}
              disabled={Boolean(prospect)}
              onChange={(event) => chooseClass(event.target.value as AssetClass)}
            >
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Categoria">
            <Select
              value={form.category}
              onChange={(event) => set({ category: event.target.value })}
            >
              {cls.categorias.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={cls.codigo}>
            <TextInput
              className="tnum"
              value={form.code}
              onChange={(event) => set({ code: event.target.value })}
            />
          </Field>
          <Field label={cls.contraparte}>
            <TextInput
              value={form.counterparty}
              onChange={(event) => set({ counterparty: event.target.value })}
            />
          </Field>
          <Field label="CNPJ da contraparte">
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
          {cls.campos_gerais.includes('indexador') ? (
            <Field label="Indexador" hint="CDI, IPCA, IGP-M, prefixado…">
              <TextInput
                value={form.indexer}
                onChange={(event) => set({ indexer: event.target.value })}
              />
            </Field>
          ) : null}
          {cls.campos_gerais.includes('taxa') ? (
            <Field label="Taxa (% a.a.)" hint="A taxa ou o spread sobre o indexador.">
              <TextInput
                className="tnum"
                inputMode="decimal"
                value={form.rate}
                onChange={(event) => set({ rate: event.target.value })}
              />
            </Field>
          ) : null}
          {cls.campos_gerais.includes('vencimento') ? (
            <Field label="Vencimento">
              <DateInput
                value={form.maturity}
                onChange={(event) => set({ maturity: event.target.value })}
              />
            </Field>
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
        <section aria-label={`Ficha: ${cls.nome}`} className="flex flex-col gap-3">
          <h3 className="text-heading-sm text-ink-heading">Ficha: {cls.nome}</h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {cls.campos.map((field) => (
              <FichaInput
                key={`${cls.id}:${field.chave}`}
                field={field}
                value={form.ficha[field.chave] ?? ''}
                onChange={(value) => set({ ficha: { ...form.ficha, [field.chave]: value } })}
              />
            ))}
          </div>
        </section>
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

/* -------------------------------------------- pareceres -------------------------------------------- */

/** O parecer de uma etapa: o resultado e o texto de quem analisou. */
function OpinionForm({
  prospectId,
  stage,
  results,
  initial,
  onClose,
  onSaved,
}: {
  prospectId: string;
  stage: string;
  results: ProspectClasses['resultados'];
  initial?: { resultado: string; texto: string };
  onClose: () => void;
  onSaved: () => void;
}) {
  const [verdict, setVerdict] = useState(initial?.resultado ?? results[0]?.id ?? '');
  const [text, setText] = useState(initial?.texto ?? '');
  const [state, setState] = useState<Busy>(idle);
  const save = async () => {
    setState({ busy: true, error: null });
    try {
      await addOpinion(prospectId, { etapa: stage, resultado: verdict, texto: text });
      onSaved();
    } catch (error) {
      setState({ busy: false, error: errorText(error, 'O parecer não foi registrado.') });
    }
  };
  return (
    <div className="flex flex-col gap-3 pt-1">
      <Field label="Resultado">
        <Select value={verdict} onChange={(event) => setVerdict(event.target.value)}>
          {results.map((r) => (
            <option key={r.id} value={r.id}>
              {r.nome}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Parecer">
        <TextArea rows={4} value={text} onChange={(event) => setText(event.target.value)} />
      </Field>
      <div className="flex gap-2">
        <Button
          size="sm"
          variant="primary"
          disabled={state.busy || text.trim().length < 10}
          onClick={() => void save()}
        >
          {state.busy ? 'Registrando…' : 'Registrar parecer'}
        </Button>
        <Button size="sm" variant="ghost" onClick={onClose} disabled={state.busy}>
          Cancelar
        </Button>
      </div>
      {state.error ? (
        <p role="alert" className="text-caption text-destructive">
          {state.error}
        </p>
      ) : null}
    </div>
  );
}

/**
 * Os pareceres obrigatórios (8/12/2026): Análise do Ativo e Viabilidade, Due Diligence e Análise
 * Final. Sem o parecer da etapa o ativo não segue. Corrigir é registrar de novo: o parecer novo
 * vale no lugar do anterior.
 */
function OpinionsSection({
  prospect,
  classes,
  canEdit,
  onChanged,
}: {
  prospect: ProspectDetail;
  classes: ProspectClasses;
  canEdit: boolean;
  onChanged: () => void;
}) {
  const [writing, setWriting] = useState<string | null>(null);
  const order = classes.etapas.map((e) => e.id);
  const reachedIndex = order.indexOf(prospect.etapa);
  const closed = prospect.etapa === classes.sucesso || prospect.etapa === classes.perda;
  return (
    <ul className="flex flex-col gap-4">
      {classes.etapas
        .filter((e) => e.parecer)
        .map((stage) => {
          const opinion = prospect.pareceres.find((o) => o.etapa === stage.id && o.vigente);
          const reached = closed || order.indexOf(stage.id) <= reachedIndex;
          return (
            <li key={stage.id} className="flex flex-col gap-1 border-l-2 border-hairline pl-3">
              <div className="flex items-start justify-between gap-2">
                <span className="text-body-md text-ink">{stage.nome}</span>
                {opinion ? (
                  <Pill tone={VERDICT_TONES[opinion.resultado] ?? 'neutral'}>
                    {opinion.resultado_nome}
                  </Pill>
                ) : (
                  <span className="text-caption text-ink-mute">
                    {reached ? 'Pendente' : 'Ainda não chegou'}
                  </span>
                )}
              </div>
              {opinion ? (
                <>
                  <p className="text-body-md whitespace-pre-line text-ink-secondary">
                    {opinion.texto}
                  </p>
                  <span className="text-caption text-ink-mute">
                    {opinion.por ?? 'sistema'} ·{' '}
                    <span className="tnum">{new Date(opinion.em).toLocaleString('pt-BR')}</span>
                  </span>
                </>
              ) : null}
              {writing === stage.id ? (
                <OpinionForm
                  prospectId={prospect.id}
                  stage={stage.id}
                  results={classes.resultados}
                  initial={
                    opinion ? { resultado: opinion.resultado, texto: opinion.texto } : undefined
                  }
                  onClose={() => setWriting(null)}
                  onSaved={() => {
                    setWriting(null);
                    onChanged();
                  }}
                />
              ) : canEdit && !closed && reached ? (
                <div>
                  <Button
                    size="sm"
                    variant={opinion ? 'ghost' : 'secondary'}
                    aria-label={`${opinion ? 'Corrigir' : 'Registrar'} o parecer de ${stage.nome}`}
                    onClick={() => setWriting(stage.id)}
                  >
                    {opinion ? 'Corrigir parecer' : 'Registrar parecer'}
                  </Button>
                </div>
              ) : null}
            </li>
          );
        })}
    </ul>
  );
}

/* --------------------------------------- Cadastro e esteira --------------------------------------- */

/**
 * Aprovado, o ativo vai ao Cadastro (o Novo instrumento abre preenchido, ou se liga a um que já
 * existe) e depois à esteira de Trading (a Nova operação abre preenchida). Os dois voltam ligados
 * a este ativo.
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
  classes,
  options,
  canEdit,
  onClose,
  onChanged,
}: {
  id: string;
  classes: ProspectClasses;
  options: PipelineOptions;
  canEdit: boolean;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [version, setVersion] = useState(0);
  const remote = useRemote(`${id}#${version}`, loadDetail);
  const [editing, setEditing] = useState(false);
  const [assigning, setAssigning] = useState(false);
  const [stage, setStage] = useState('');
  const [reason, setReason] = useState('');
  const [recommendation, setRecommendation] = useState('');
  const [note, setNote] = useState('');
  const [state, setState] = useState<Busy>(idle);
  const p = remote?.status === 'ready' ? remote.data : null;
  // A classe do ativo define a ficha: os rótulos, os campos gerais e os campos próprios.
  const cls = classes.classes.find((c) => c.id === p?.classe) ?? classes.classes[0];
  const changed = () => {
    setVersion((v) => v + 1);
    onChanged();
  };
  const criteria = p
    ? prospectPendingCriteria(p.criterios, stage, classes.sucesso, recommendation)
    : [];
  const blocked = criteria.some((c) => !c.cumprido);
  const closed = p ? p.etapa === classes.sucesso || p.etapa === classes.perda : false;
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
  const sheet = p
    ? cls.campos
        .map((field): [string, string | null] => [
          field.nome,
          fichaDisplay(field, p.ficha[field.chave]),
        ])
        .filter(([, value]) => value !== null)
    : [];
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
                ['Tipo de ativo', cls.nome],
                ['Categoria', p.categoria_nome],
                [cls.contraparte, p.contraparte],
                ['CNPJ', p.contraparte_cnpj],
                [cls.codigo, p.codigo],
                ['Valor proposto', money(p.valor)],
                ...(cls.campos_gerais.includes('indexador')
                  ? ([['Indexador', p.indexador]] as [string, string | null][])
                  : []),
                ...(cls.campos_gerais.includes('taxa')
                  ? ([
                      ['Taxa', p.taxa === null ? null : `${p.taxa.toLocaleString('pt-BR')}% a.a.`],
                    ] as [string, string | null][])
                  : []),
                ...(cls.campos_gerais.includes('vencimento')
                  ? ([['Vencimento', p.vencimento ? formatDate(p.vencimento) : null]] as [
                      string,
                      string | null,
                    ][])
                  : []),
                [
                  'Responsável',
                  <span key="owner" className="flex items-center justify-between gap-3">
                    <span className="min-w-0">
                      {ownerText(p.responsavel?.nome ?? null, p.fila?.nome ?? null) ?? '—'}
                    </span>
                    {canEdit && !closed ? (
                      <Button size="sm" variant="ghost" onClick={() => setAssigning(true)}>
                        Atribuir
                      </Button>
                    ) : null}
                  </span>,
                ],
                ['Recomendação', p.recomendacao],
                ['Motivo da reprovação', p.motivo_reprovacao],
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

          {sheet.length > 0 ? (
            <PanelSection title={`Ficha: ${cls.nome}`}>
              <FactList items={sheet} />
            </PanelSection>
          ) : null}

          {p.etapa === classes.sucesso ? (
            <PanelSection title="Cadastro e esteira">
              <HandOff prospect={p} canEdit={canEdit} onChanged={changed} />
            </PanelSection>
          ) : null}

          <PanelSection title="Pareceres">
            <OpinionsSection prospect={p} classes={classes} canEdit={canEdit} onChanged={changed} />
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
                    {classes.etapas
                      .filter((e) => e.id !== p.etapa)
                      .map((e) => (
                        <option key={e.id} value={e.id}>
                          {e.nome}
                        </option>
                      ))}
                  </Select>
                </Field>
                {stage === classes.perda ? (
                  <Field label="Motivo da reprovação">
                    <TextInput value={reason} onChange={(event) => setReason(event.target.value)} />
                  </Field>
                ) : null}
                {stage === classes.sucesso ? (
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
              classes={classes.classes}
              users={options.usuarios}
              prospect={p}
              onClose={() => setEditing(false)}
              onSaved={() => {
                setEditing(false);
                changed();
              }}
            />
          ) : null}
          {assigning ? (
            <AssignModal
              stageName={p.etapa_nome}
              users={options.usuarios}
              queues={options.filas_atribuicao}
              assign={(destination) => assignProspect(p.id, destination)}
              onClose={() => setAssigning(false)}
              onSaved={() => {
                setAssigning(false);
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

type View = 'analise' | 'aprovado' | 'reprovado';

/**
 * O quadro único de Novos Ativos: as classes de ativo juntas, no fluxo único, no mesmo desenho do
 * funil de fundos: números-chave, filtro e botão na mesma linha, e uma coluna por etapa em análise.
 * Os aprovados e os reprovados aparecem por filtro.
 */
function ProspectBoard({
  classes,
  options,
  canEdit,
  openId,
  onOpen,
}: {
  classes: ProspectClasses;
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
  const inColumn = (column: string) => ativos.filter((a) => a.etapa === column);
  const closedList = ativos.filter(
    (a) => a.etapa === (view === 'aprovado' ? classes.sucesso : classes.perda)
  );
  return (
    <div className="flex flex-col gap-6">
      <FiguresBand
        compact
        figures={[
          { label: 'Em análise', value: String(resumo.em_analise) },
          { label: 'Valor em análise', value: formatMillions(resumo.valor_em_analise) },
          {
            label: 'Aprovados',
            value: String(resumo.aprovados.quantidade),
            context: formatMillions(resumo.aprovados.valor),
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
            { id: 'aprovado', label: 'Aprovados', count: resumo.aprovados.quantidade },
            { id: 'reprovado', label: 'Reprovados', count: resumo.reprovados.quantidade },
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
                <ProspectCard key={item.id} item={item} onOpen={() => onOpen(item.id)} />
              ))}
            </section>
          ))}
        </div>
      ) : closedList.length === 0 ? (
        <EmptyState title="Nada aqui">
          {view === 'aprovado' ? 'Nenhum ativo aprovado.' : 'Nenhum ativo reprovado.'}
        </EmptyState>
      ) : (
        <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {closedList.map((item) => (
            <li key={item.id}>
              <ProspectCard item={item} onOpen={() => onOpen(item.id)} />
            </li>
          ))}
        </ul>
      )}

      {openId ? (
        <ProspectPanel
          key={openId}
          id={openId}
          classes={classes}
          options={options}
          canEdit={canEdit}
          onClose={() => onOpen(null)}
          onChanged={() => setVersion((v) => v + 1)}
        />
      ) : null}
      {creating ? (
        <ProspectFormModal
          classes={classes.classes}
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
 * Oportunidades › Novos Ativos (pedido do usuário de 17/11/2026; um quadro só em 8/12/2026): todas
 * as classes de ativo (renda fixa, crédito privado, ações, ativos reais, private equity,
 * multiestratégia, caixa e derivativos) num único quadro, com o mesmo fluxo (Originação, Análise do
 * Ativo e Viabilidade, Due Diligence, Análise Final e Conclusão), o parecer obrigatório das etapas
 * de análise e critérios que bloqueiam, até a aprovação; aprovado, o ativo vai ao Cadastro e à
 * esteira de Trading. A classe se escolhe ao criar o ativo e define a ficha; o ativo aberto fica na
 * URL.
 */
export function ProspectWorkspace({ canEdit }: { canEdit: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const state = parseProspectState(params);
  const classes = useRemote('classes', loadClasses);
  const options = useRemote('opcoes', loadOptions);
  const href = (change: Parameters<typeof withProspectState>[1]) => {
    const query = withProspectState(new URLSearchParams(params.toString()), change).toString();
    return query ? `${pathname}?${query}` : pathname;
  };
  if (!classes || classes.status === 'loading' || !options || options.status === 'loading') {
    return <LoadingSkeleton variant="page" rows={4} />;
  }
  if (classes.status === 'error')
    return <ErrorState code={classes.code}>{classes.message}</ErrorState>;
  if (options.status === 'error') {
    return <ErrorState code={options.code}>{options.message}</ErrorState>;
  }
  return (
    <section className="flex flex-col gap-6">
      <ProspectBoard
        classes={classes.data}
        options={options.data}
        canEdit={canEdit}
        openId={state.prospectId}
        onOpen={(prospectId) => router.replace(href({ prospectId }), { scroll: false })}
      />
    </section>
  );
}

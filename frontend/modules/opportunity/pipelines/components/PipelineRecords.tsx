'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { FactList } from '@/shared/components/ui/FactList';
import { Field, Select, TextArea, TextInput } from '@/shared/components/ui/Field';
import { Modal } from '@/shared/components/ui/Modal';
import { SearchPicker, type PickerOption } from '@/shared/components/ui/SearchPicker';
import { StatusSeal } from '@/shared/components/ui/StatusSeal';
import { formatCurrency, formatDate } from '@/shared/utils/format';

import type {
  Participant,
  PipelineDocument,
  PipelineOptions,
  Viability,
} from '../schemas/pipeline.schemas';
import {
  addDocument,
  addParticipant,
  addViability,
  downloadDocument,
  removeParticipant,
  searchPeople,
  withdrawDocument,
  type Owner,
} from '../services/pipeline.service';
import { formatFileSize, parseAmount } from '../utils/pipelineView';

const errorText = (error: unknown, fallback: string) =>
  error instanceof Error ? error.message : fallback;

const instant = (iso: string) => new Date(iso).toLocaleString('pt-BR');

const FILE_ACCEPT = '.pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.xls,.xlsx,.ppt,.pptx';

/** Baixa o arquivo pela API (com o cookie) e entrega ao navegador. */
async function saveFile(id: string, name: string) {
  const blob = await downloadDocument(id);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

type Busy = { busy: boolean; error: string | null };
const idle: Busy = { busy: false, error: null };

function ErrorLine({ error }: { error: string | null }) {
  return error ? (
    <p role="alert" className="text-caption text-destructive">
      {error}
    </p>
  ) : null;
}

/* ------------------------------------------ documentos ------------------------------------------ */

function DocumentItem({
  doc,
  canEdit,
  inherited,
  onChanged,
}: {
  doc: PipelineDocument;
  canEdit: boolean;
  inherited: boolean;
  onChanged: () => void;
}) {
  const [reason, setReason] = useState<string | null>(null);
  const [state, setState] = useState<Busy>(idle);
  const withdrawn = Boolean(doc.retirado_em);
  const run = async (action: () => Promise<void>, fallback: string) => {
    setState({ busy: true, error: null });
    try {
      await action();
      setState(idle);
    } catch (error) {
      setState({ busy: false, error: errorText(error, fallback) });
    }
  };
  return (
    <li className="flex flex-col gap-1 border-l-2 border-hairline pl-3">
      <div className="flex items-start justify-between gap-3">
        <div className={withdrawn ? 'text-ink-mute line-through' : 'text-ink'}>
          <span className="text-body-md">{doc.titulo}</span>
          <span className="ml-2 text-caption">{doc.tipo_nome}</span>
        </div>
        <div className="flex gap-1">
          {withdrawn ? null : (
            <Button
              size="sm"
              variant="ghost"
              disabled={state.busy}
              onClick={() => void run(() => saveFile(doc.id, doc.arquivo), 'O arquivo não baixou.')}
            >
              Baixar
            </Button>
          )}
          {canEdit && !withdrawn && !inherited && reason === null ? (
            <Button size="sm" variant="ghost" onClick={() => setReason('')}>
              Retirar
            </Button>
          ) : null}
        </div>
      </div>
      <span className="tnum text-caption text-ink-mute">
        {doc.arquivo} ({formatFileSize(doc.tamanho)}) · {doc.enviado_por ?? 'sistema'},{' '}
        {instant(doc.enviado_em)}
        {inherited ? ' · da oportunidade' : ''}
      </span>
      {withdrawn ? (
        <span className="text-caption text-overdue">
          Retirado por {doc.retirado_por ?? 'sistema'} em{' '}
          <span className="tnum">{instant(doc.retirado_em ?? '')}</span>
          {doc.motivo_retirada ? `: ${doc.motivo_retirada}` : ''}
        </span>
      ) : null}
      {reason !== null ? (
        <div className="flex flex-col gap-2 pt-1">
          <Field
            label="Motivo da retirada"
            hint="O arquivo continua guardado; ele só deixa de valer."
          >
            <TextInput value={reason} onChange={(event) => setReason(event.target.value)} />
          </Field>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="destructive"
              disabled={state.busy || reason.trim().length < 3}
              onClick={() =>
                void run(async () => {
                  await withdrawDocument(doc.id, reason.trim());
                  setReason(null);
                  onChanged();
                }, 'O documento não foi retirado.')
              }
            >
              Confirmar retirada
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setReason(null)}>
              Cancelar
            </Button>
          </div>
        </div>
      ) : null}
      <ErrorLine error={state.error} />
    </li>
  );
}

function DocumentModal({
  owner,
  types,
  defaultType,
  onClose,
  onSaved,
}: {
  owner: Owner;
  types: PipelineOptions['tipos_documento'];
  defaultType: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [type, setType] = useState(defaultType);
  const [title, setTitle] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [state, setState] = useState<Busy>(idle);
  const submit = async () => {
    if (title.trim().length < 2) return setState({ busy: false, error: 'Dê um título.' });
    if (!file) return setState({ busy: false, error: 'Anexe o arquivo.' });
    setState({ busy: true, error: null });
    try {
      await addDocument(owner, { tipo: type, titulo: title.trim(), arquivo: file });
      onSaved();
    } catch (error) {
      setState({ busy: false, error: errorText(error, 'O documento não foi guardado.') });
    }
  };
  return (
    <Modal
      title="Anexar documento"
      open
      onClose={onClose}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={state.busy}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={() => void submit()} disabled={state.busy}>
            {state.busy ? 'Guardando…' : 'Guardar'}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <Field label="Tipo">
          <Select value={type} onChange={(event) => setType(event.target.value)}>
            {types.map((t) => (
              <option key={t.id} value={t.id}>
                {t.nome}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Título">
          <TextInput value={title} onChange={(event) => setTitle(event.target.value)} />
        </Field>
        <Field label="Arquivo" hint="PDF, imagem, Word, Excel ou PowerPoint, até 20 MB.">
          <input
            type="file"
            accept={FILE_ACCEPT}
            className="text-body-md text-ink file:mr-3 file:cursor-pointer file:rounded-full file:border file:border-primary file:bg-canvas file:px-3 file:py-1 file:text-primary"
            onChange={(event) => setFile(event.target.files?.[0] ?? null)}
          />
        </Field>
        <ErrorLine error={state.error} />
      </div>
    </Modal>
  );
}

/**
 * Os documentos da oportunidade ou do fundo em estruturação (estudo, term sheet, proposta…). Na
 * estruturação aparecem também os da oportunidade de onde ela veio. Retirar não apaga.
 */
export function DocumentsSection({
  owner,
  documents,
  types,
  canEdit,
  onChanged,
  defaultType = 'estudo_viabilidade',
}: {
  owner: Owner;
  documents: PipelineDocument[];
  types: PipelineOptions['tipos_documento'];
  canEdit: boolean;
  onChanged: () => void;
  defaultType?: string;
}) {
  const [adding, setAdding] = useState(false);
  const sorted = [...documents].sort(
    (a, b) => Number(Boolean(a.retirado_em)) - Number(Boolean(b.retirado_em))
  );
  return (
    <div className="flex flex-col gap-3">
      {sorted.length === 0 ? (
        <p className="text-body-md text-ink-mute">Nenhum documento anexado.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {sorted.map((doc) => (
            <DocumentItem
              key={doc.id}
              doc={doc}
              canEdit={canEdit}
              inherited={doc.origem !== owner.kind}
              onChanged={onChanged}
            />
          ))}
        </ul>
      )}
      {canEdit ? (
        <div>
          <Button size="sm" variant="secondary" onClick={() => setAdding(true)}>
            Anexar documento
          </Button>
        </div>
      ) : null}
      {adding ? (
        <DocumentModal
          owner={owner}
          types={types}
          defaultType={defaultType}
          onClose={() => setAdding(false)}
          onSaved={() => {
            setAdding(false);
            onChanged();
          }}
        />
      ) : null}
    </div>
  );
}

/* ---------------------------------------- participantes ---------------------------------------- */

/**
 * Quem participa do fundo em desenho (administrador, custodiante, assessor jurídico…), do
 * cadastro de pessoas. Os prestadores vão pré-preenchidos para o Novo fundo do Cadastro.
 */
export function ParticipantsSection({
  owner,
  participants,
  roles,
  canEdit,
  onChanged,
}: {
  owner: Owner;
  participants: Participant[];
  roles: PipelineOptions['papeis'];
  canEdit: boolean;
  onChanged: () => void;
}) {
  const [role, setRole] = useState(roles[0]?.id ?? '');
  const [person, setPerson] = useState<PickerOption | null>(null);
  const [adding, setAdding] = useState(false);
  const [state, setState] = useState<Busy>(idle);
  const run = async (action: () => Promise<void>, fallback: string) => {
    setState({ busy: true, error: null });
    try {
      await action();
      setState(idle);
      onChanged();
    } catch (error) {
      setState({ busy: false, error: errorText(error, fallback) });
    }
  };
  return (
    <div className="flex flex-col gap-3">
      {participants.length === 0 ? (
        <p className="text-body-md text-ink-mute">Nenhum participante escolhido.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {participants.map((p) => (
            <li key={p.id} className="flex items-start justify-between gap-3">
              <span className="flex flex-col">
                <span className="text-body-md text-ink">{p.pessoa.nome ?? 'Pessoa sem nome'}</span>
                <span className="text-caption text-ink-mute">
                  {p.papel_nome}
                  {p.origem !== owner.kind ? ' · da oportunidade' : ''}
                </span>
              </span>
              {canEdit && p.origem === owner.kind ? (
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={state.busy}
                  aria-label={`Retirar ${p.pessoa.nome ?? 'participante'}`}
                  onClick={() =>
                    void run(() => removeParticipant(p.id), 'O participante não foi retirado.')
                  }
                >
                  Retirar
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {canEdit && !adding ? (
        <div>
          <Button size="sm" variant="secondary" onClick={() => setAdding(true)}>
            Incluir participante
          </Button>
        </div>
      ) : null}
      {canEdit && adding ? (
        <div className="flex flex-col gap-3 rounded-md border border-hairline p-3">
          <Field label="Papel">
            <Select value={role} onChange={(event) => setRole(event.target.value)}>
              {roles.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.nome}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Pessoa" hint="Vem do cadastro de pessoas.">
            <SearchPicker
              label="Buscar pessoa do Cadastro"
              value={person}
              onChange={setPerson}
              search={searchPeople}
              placeholder="Nome ou CNPJ"
            />
          </Field>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="primary"
              disabled={!person || state.busy}
              onClick={() =>
                void run(async () => {
                  if (!person) return;
                  await addParticipant(owner, { papel: role, pessoa_id: person.id });
                  setPerson(null);
                  setAdding(false);
                }, 'O participante não foi incluído.')
              }
            >
              Incluir
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setAdding(false)}>
              Cancelar
            </Button>
          </div>
        </div>
      ) : null}
      <ErrorLine error={state.error} />
    </div>
  );
}

/* ----------------------------------------- viabilidade ----------------------------------------- */

const percentText = (value: number | null) =>
  value === null ? null : `${value.toLocaleString('pt-BR', { maximumFractionDigits: 4 })}% a.a.`;

function ViabilityModal({
  opportunityId,
  current,
  documents,
  verdicts,
  onClose,
  onSaved,
}: {
  opportunityId: string;
  current: Viability | null;
  documents: PipelineDocument[];
  verdicts: PipelineOptions['pareceres'];
  onClose: () => void;
  onSaved: () => void;
}) {
  const text = (value: number | null) => (value === null ? '' : String(value).replace('.', ','));
  const studies = documents.filter((d) => !d.retirado_em);
  const [form, setForm] = useState({
    target: text(current?.valor_alvo ?? null),
    ret: text(current?.retorno_esperado ?? null),
    basis: current?.base_retorno ?? '',
    fee: text(current?.taxa_gestao ?? null),
    term: current?.prazo_meses === null || !current ? '' : String(current.prazo_meses),
    verdict: current?.parecer ?? verdicts[0]?.id ?? 'viavel',
    rationale: '',
    study: current?.estudo_id ?? studies.find((d) => d.tipo === 'estudo_viabilidade')?.id ?? '',
  });
  const [state, setState] = useState<Busy>(idle);
  const set = (change: Partial<typeof form>) => setForm((f) => ({ ...f, ...change }));
  const submit = async () => {
    const number = (value: string, label: string) => {
      if (!value.trim()) return null;
      const parsed = parseAmount(value);
      if (parsed === null) throw new Error(`${label}: digite um número.`);
      return parsed;
    };
    try {
      const term = number(form.term, 'Prazo');
      if (term !== null && !Number.isInteger(term)) throw new Error('Prazo: meses inteiros.');
      const input = {
        valor_alvo: number(form.target, 'PL-alvo'),
        retorno_esperado: number(form.ret, 'Retorno esperado'),
        base_retorno: form.basis.trim() || null,
        taxa_gestao: number(form.fee, 'Taxa de gestão'),
        prazo_meses: term,
        parecer: form.verdict,
        justificativa: form.rationale.trim(),
        estudo_id: form.study || null,
      };
      if (input.justificativa.length < 3) throw new Error('Justificativa: explique o parecer.');
      setState({ busy: true, error: null });
      await addViability(opportunityId, input);
      onSaved();
    } catch (error) {
      setState({ busy: false, error: errorText(error, 'A viabilidade não foi registrada.') });
    }
  };
  return (
    <Modal
      title="Registrar viabilidade"
      subtitle="Os números-chave do estudo, digitados; o estudo completo fica anexado. O registro anterior fica no histórico."
      open
      onClose={onClose}
      className="max-w-2xl"
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={state.busy}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={() => void submit()} disabled={state.busy}>
            {state.busy ? 'Registrando…' : 'Registrar'}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="PL-alvo (R$)">
            <TextInput
              className="tnum"
              inputMode="decimal"
              value={form.target}
              onChange={(event) => set({ target: event.target.value })}
            />
          </Field>
          <Field label="Prazo (meses)">
            <TextInput
              className="tnum"
              inputMode="numeric"
              value={form.term}
              onChange={(event) => set({ term: event.target.value })}
            />
          </Field>
          <Field label="Retorno esperado (% a.a.)">
            <TextInput
              className="tnum"
              inputMode="decimal"
              value={form.ret}
              onChange={(event) => set({ ret: event.target.value })}
            />
          </Field>
          <Field label="Base do retorno" hint="CDI +, IPCA +, prefixado, TIR…">
            <TextInput
              value={form.basis}
              onChange={(event) => set({ basis: event.target.value })}
            />
          </Field>
          <Field label="Taxa de gestão (% a.a.)">
            <TextInput
              className="tnum"
              inputMode="decimal"
              value={form.fee}
              onChange={(event) => set({ fee: event.target.value })}
            />
          </Field>
          <Field label="Parecer">
            <Select value={form.verdict} onChange={(event) => set({ verdict: event.target.value })}>
              {verdicts.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.nome}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label="Estudo" hint="Um documento anexado à oportunidade.">
          <Select value={form.study} onChange={(event) => set({ study: event.target.value })}>
            <option value="">Nenhum</option>
            {studies.map((d) => (
              <option key={d.id} value={d.id}>
                {d.titulo} ({d.tipo_nome})
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Justificativa">
          <TextArea
            rows={3}
            value={form.rationale}
            onChange={(event) => set({ rationale: event.target.value })}
          />
        </Field>
        <ErrorLine error={state.error} />
      </div>
    </Modal>
  );
}

/**
 * A viabilidade da oportunidade de fundo (etapa Viabilidade, 17/11/2026): os números-chave
 * digitados, com o selo "manual", o parecer e o estudo anexado. Cada fundo tem o próprio modelo;
 * aqui só se guarda o que dá para comparar entre fundos.
 */
export function ViabilitySection({
  opportunityId,
  viabilities,
  documents,
  verdicts,
  canEdit,
  onChanged,
}: {
  opportunityId: string;
  viabilities: Viability[];
  documents: PipelineDocument[];
  verdicts: PipelineOptions['pareceres'];
  canEdit: boolean;
  onChanged: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const current = viabilities[0] ?? null;
  const study = current?.estudo_id ? documents.find((d) => d.id === current.estudo_id) : null;
  const money = (value: number | null) =>
    value === null ? null : (
      <span key="v" className="tnum">
        {formatCurrency(value)}
      </span>
    );
  const pct = (value: number | null, basis?: string | null) =>
    value === null ? null : (
      <span key="p" className="tnum">
        {basis ? `${basis} ` : ''}
        {percentText(value)}
      </span>
    );
  return (
    <div className="flex flex-col gap-3">
      {current ? (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-body-md text-ink-heading">{current.parecer_nome}</span>
            <StatusSeal status="manual" />
          </div>
          <FactList
            items={[
              ['PL-alvo', money(current.valor_alvo)],
              ['Retorno esperado', pct(current.retorno_esperado, current.base_retorno)],
              ['Taxa de gestão', pct(current.taxa_gestao)],
              ['Prazo', current.prazo_meses === null ? null : `${current.prazo_meses} meses`],
              ['Estudo', study ? study.titulo : null],
              ['Justificativa', current.justificativa],
              [
                'Registrada',
                `${current.registrada_por ?? 'sistema'}, ${formatDate(current.registrada_em.slice(0, 10))}`,
              ],
            ]}
          />
          {viabilities.length > 1 ? (
            <p className="text-caption text-ink-mute">
              {viabilities.length - 1} registro(s) anterior(es) no histórico:{' '}
              {viabilities
                .slice(1)
                .map((v) => `${v.parecer_nome} (${formatDate(v.registrada_em.slice(0, 10))})`)
                .join('; ')}
              .
            </p>
          ) : null}
        </>
      ) : (
        <p className="text-body-md text-ink-mute">
          Ainda sem viabilidade. Anexe o estudo e registre os números-chave e o parecer.
        </p>
      )}
      {canEdit ? (
        <div>
          <Button size="sm" variant="secondary" onClick={() => setEditing(true)}>
            {current ? 'Registrar nova viabilidade' : 'Registrar viabilidade'}
          </Button>
        </div>
      ) : null}
      {editing ? (
        <ViabilityModal
          opportunityId={opportunityId}
          current={current}
          documents={documents}
          verdicts={verdicts}
          onClose={() => setEditing(false)}
          onSaved={() => {
            setEditing(false);
            onChanged();
          }}
        />
      ) : null}
    </div>
  );
}

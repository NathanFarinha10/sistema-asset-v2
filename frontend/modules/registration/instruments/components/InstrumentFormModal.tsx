'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DateInput, Field, Select, TextArea, TextInput } from '@/shared/components/ui/Field';
import { Modal } from '@/shared/components/ui/Modal';
import { DESKS } from '@/shared/config/navigation';
import { formatDate, formatCurrency } from '@/shared/utils/format';

import {
  instrumentFormSchema,
  type InstrumentDetail,
  type InstrumentForm,
} from '../schemas/instrument.schemas';
import type { LineDraft, ProspectDraft } from '../schemas/lineDraft.schemas';
import {
  createInstrument,
  updateInstrument,
  type InstrumentPayload,
} from '../services/instrument.service';
import {
  CATEGORY_LABELS,
  IDENTIFIER_KIND_LABELS,
  INSTRUMENT_CATEGORIES,
  MANUAL_IDENTIFIER_KINDS,
} from '../types/instrument.types';

export interface InstrumentFormModalProps {
  /** O instrumento em edição; ausente = novo instrumento. */
  instrument?: InstrumentDetail;
  /**
   * Novo instrumento a partir da linha sem par de uma carteira (pendência "Papel do arquivo
   * sem cadastro"): o formulário vem preenchido com o que o arquivo trouxe.
   */
  draft?: LineDraft;
  /** Novo instrumento a partir de um ativo em análise de Novos Ativos: volta ligado a ele. */
  prospectDraft?: ProspectDraft;
  onClose: () => void;
  onSaved: (id: string) => void;
}

const kindLabel = (kind: string) =>
  IDENTIFIER_KIND_LABELS[kind as keyof typeof IDENTIFIER_KIND_LABELS] ?? kind;

/** De onde veio o papel: a carteira, a linha e o que o arquivo disse dele. */
function DraftOrigin({ draft }: { draft: LineDraft }) {
  const o = draft.origem;
  const facts: [string, string][] = [
    ['Descrição no arquivo', o.descricao],
    ['Bloco', o.bloco],
    ...(o.codigo ? ([['Código', o.codigo]] as [string, string][]) : []),
    ...(o.isin ? ([['ISIN', o.isin]] as [string, string][]) : []),
    ...(o.vencimento ? ([['Vencimento', formatDate(o.vencimento)]] as [string, string][]) : []),
    ...(o.indexador ? ([['Indexador', o.indexador]] as [string, string][]) : []),
    ['Valor na carteira', formatCurrency(o.valor)],
  ];
  return (
    <div className="flex flex-col gap-2 rounded-md bg-canvas-soft p-3">
      <p className="text-body-md text-ink">
        Papel que chegou na carteira de <strong>{o.fundo ?? 'fundo sem cadastro'}</strong> de{' '}
        <span className="tnum">{formatDate(o.data_carteira)}</span> e não casou com o cadastro.
        Confira o que veio do arquivo e complete.
      </p>
      <dl className="grid grid-cols-1 gap-x-4 gap-y-1 text-caption sm:grid-cols-2">
        {facts.map(([term, value]) => (
          <div key={term} className="flex gap-2">
            <dt className="text-ink-mute">{term}</dt>
            <dd className="tnum text-ink">{value}</dd>
          </div>
        ))}
      </dl>
      {draft.rascunho.identificadores.length === 0 ? (
        <p className="text-caption text-ink-secondary">
          O arquivo não trouxe nenhum código que identifique este papel (ISIN de preenchimento ou
          sem código). Cadastrar registra o papel, mas as carteiras não casam sozinhas: informe o
          código real abaixo, se o conhecer, e cobre do administrador o código no arquivo.
        </p>
      ) : null}
      {o.ja_casada ? (
        <p className="text-caption text-ink-secondary">
          Esta linha já casou com um instrumento numa releitura: talvez não precise cadastrar.
        </p>
      ) : null}
      {draft.rascunho.isin_descartado ? (
        <p className="text-caption text-ink-secondary">
          O ISIN {draft.rascunho.isin_descartado} foi descartado: parece de classe de fundo, não do
          papel.
        </p>
      ) : null}
    </div>
  );
}

/**
 * Novo instrumento ou edição dos campos. Na edição só vai para a API o que mudou, e a mudança
 * vale a partir da data informada (em branco, agora): a versão anterior fica no histórico.
 */
export function InstrumentFormModal({
  instrument,
  draft,
  prospectDraft,
  onClose,
  onSaved,
}: InstrumentFormModalProps) {
  const editing = Boolean(instrument);
  const [form, setForm] = useState<InstrumentForm>({
    nome: instrument?.nome ?? draft?.rascunho.nome ?? prospectDraft?.nome ?? '',
    categoria: instrument?.categoria ?? draft?.rascunho.categoria ?? prospectDraft?.categoria ?? '',
    mesa: instrument?.mesa ?? prospectDraft?.mesa ?? '',
    emissor_cnpj:
      instrument?.emissor_cnpj ?? draft?.rascunho.emissor_cnpj ?? prospectDraft?.emissor_cnpj ?? '',
    observacoes: instrument?.observacoes ?? '',
    vigente_desde: '',
  });
  // Os identificadores que a linha carrega, pelas regras da ingestão: com eles, a releitura casa.
  // Do ativo em análise vem o código CETIP ou ISIN digitado na análise.
  const [fromFile, setFromFile] = useState<
    { tipo: string; valor: string; fonte?: string | null }[]
  >(draft?.rascunho.identificadores ?? prospectDraft?.identificadores ?? []);
  const [identifier, setIdentifier] = useState({ tipo: '', valor: '' });
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });
  const set = (change: Partial<InstrumentForm>) =>
    setForm((current) => ({ ...current, ...change }));
  const hint = MANUAL_IDENTIFIER_KINDS.find((kind) => kind.id === identifier.tipo)?.hint;

  const submit = async () => {
    const parsed = instrumentFormSchema.safeParse(form);
    if (!parsed.success) {
      setState({ busy: false, error: parsed.error.issues[0]?.message ?? 'Confira os campos.' });
      return;
    }
    const data = parsed.data;
    setState({ busy: true, error: null });
    try {
      if (instrument) {
        const payload: InstrumentPayload = {};
        if (data.nome !== instrument.nome) payload.nome = data.nome;
        if (data.categoria !== instrument.categoria) payload.categoria = data.categoria;
        if (data.mesa && data.mesa !== instrument.mesa) payload.mesa = data.mesa;
        if (data.emissor_cnpj !== (instrument.emissor_cnpj ?? '')) {
          payload.emissor_cnpj = data.emissor_cnpj || null;
        }
        if (data.observacoes !== (instrument.observacoes ?? '')) {
          payload.observacoes = data.observacoes || null;
        }
        if (Object.keys(payload).length === 0) {
          setState({ busy: false, error: 'Nada mudou.' });
          return;
        }
        await updateInstrument(instrument.id, {
          ...payload,
          vigente_desde: data.vigente_desde || null,
        });
        onSaved(instrument.id);
      } else {
        const id = await createInstrument({
          nome: data.nome,
          categoria: data.categoria,
          ...(data.mesa ? { mesa: data.mesa } : {}),
          emissor_cnpj: data.emissor_cnpj || null,
          observacoes: data.observacoes || null,
          vigente_desde: data.vigente_desde || null,
          identificadores: [
            ...fromFile.map((item) => ({
              tipo: item.tipo,
              valor: item.valor,
              ...(item.fonte ? { fonte: item.fonte } : {}),
            })),
            ...(identifier.tipo && identifier.valor.trim()
              ? [{ tipo: identifier.tipo, valor: identifier.valor.trim() }]
              : []),
          ],
          ...(prospectDraft ? { ativo_id: prospectDraft.ativo_id } : {}),
        });
        onSaved(id);
      }
    } catch (error) {
      setState({
        busy: false,
        error: error instanceof Error ? error.message : 'O instrumento não foi salvo.',
      });
    }
  };

  return (
    <Modal
      title={editing ? 'Editar instrumento' : 'Novo instrumento'}
      subtitle={
        editing
          ? 'A versão anterior fica no histórico, com quem mudou e quando.'
          : 'O papel, independente de quem o detém. O molde sai da categoria.'
      }
      open
      onClose={onClose}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={state.busy}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={() => void submit()} disabled={state.busy}>
            {state.busy ? 'Salvando…' : editing ? 'Salvar' : 'Criar instrumento'}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        {draft ? <DraftOrigin draft={draft} /> : null}
        {prospectDraft ? (
          <p className="rounded-md bg-canvas-soft p-3 text-body-md text-ink">
            Ativo recomendado em Oportunidades › Novos Ativos. Confira o que veio da análise e
            complete; criado, o instrumento volta ligado ao ativo, que segue para a esteira.
          </p>
        ) : null}
        <Field label="Nome">
          <TextInput value={form.nome} onChange={(event) => set({ nome: event.target.value })} />
        </Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Categoria">
            <Select
              value={form.categoria}
              onChange={(event) => set({ categoria: event.target.value })}
            >
              <option value="">Escolha a categoria</option>
              {INSTRUMENT_CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {CATEGORY_LABELS[category]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Mesa" hint={editing ? undefined : 'Em branco, a mesa da categoria.'}>
            <Select value={form.mesa} onChange={(event) => set({ mesa: event.target.value })}>
              {editing ? null : <option value="">Pela categoria</option>}
              {DESKS.map((desk) => (
                <option key={desk.id} value={desk.id}>
                  {desk.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Emissor (CNPJ)" hint="Só os números ou com pontuação.">
            <TextInput
              className="tnum"
              value={form.emissor_cnpj}
              onChange={(event) => set({ emissor_cnpj: event.target.value })}
            />
          </Field>
          <Field
            label={editing ? 'Vale a partir de' : 'Vigente desde'}
            hint="Em branco, a partir de agora."
          >
            <DateInput
              value={form.vigente_desde}
              onChange={(event) => set({ vigente_desde: event.target.value })}
            />
          </Field>
        </div>
        {fromFile.length > 0 ? (
          <div className="flex flex-col gap-2">
            <span className="text-body-md text-ink">Identificadores que vieram do arquivo</span>
            <ul className="flex flex-col gap-1">
              {fromFile.map((item) => (
                <li
                  key={`${item.tipo}:${item.valor}`}
                  className="flex items-center justify-between gap-2 rounded-md border border-hairline px-3 py-1.5"
                >
                  <span className="flex items-baseline gap-2">
                    <span className="text-caption text-ink-mute">{kindLabel(item.tipo)}</span>
                    <span className="tnum text-body-md text-ink">{item.valor}</span>
                  </span>
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`Não usar ${kindLabel(item.tipo)} ${item.valor}`}
                    onClick={() =>
                      setFromFile((list) =>
                        list.filter((x) => !(x.tipo === item.tipo && x.valor === item.valor))
                      )
                    }
                  >
                    Não usar
                  </Button>
                </li>
              ))}
            </ul>
            <p className="text-caption text-ink-mute">
              Com eles, as carteiras em que o papel apareceu são relidas e passam a usar este
              cadastro.
            </p>
          </div>
        ) : null}
        {editing ? null : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field
              label={fromFile.length > 0 ? 'Outro identificador' : 'Identificador'}
              hint="Opcional; outros entram depois, na ficha."
            >
              <Select
                value={identifier.tipo}
                onChange={(event) => setIdentifier({ ...identifier, tipo: event.target.value })}
              >
                <option value="">Sem identificador por enquanto</option>
                {MANUAL_IDENTIFIER_KINDS.filter((kind) => kind.id !== 'rotulo_fonte').map(
                  (kind) => (
                    <option key={kind.id} value={kind.id}>
                      {IDENTIFIER_KIND_LABELS[kind.id]}
                    </option>
                  )
                )}
              </Select>
            </Field>
            {identifier.tipo ? (
              <Field label="Valor" hint={hint ? `Ex.: ${hint}` : undefined}>
                <TextInput
                  className="tnum"
                  value={identifier.valor}
                  onChange={(event) => setIdentifier({ ...identifier, valor: event.target.value })}
                />
              </Field>
            ) : null}
          </div>
        )}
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

'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { Field, Select, TextArea, TextInput } from '@/shared/components/ui/Field';
import { Modal } from '@/shared/components/ui/Modal';
import { SearchPicker, type PickerOption } from '@/shared/components/ui/SearchPicker';

import type { PartyDetail, Registry, RelationOptions } from '../schemas/relation.schemas';
import {
  createParty,
  searchPeople,
  updateParty,
  type PartyInput,
} from '../services/relation.service';
import { toggleId } from '../utils/relationView';

const errorText = (error: unknown, fallback: string) =>
  error instanceof Error ? error.message : fallback;

/** Um catálogo de múltipla escolha, em caixas de seleção, com o rótulo do grupo. */
function CheckGroup({
  legend,
  options,
  selected,
  onChange,
}: {
  legend: string;
  options: { id: string; nome: string }[];
  selected: string[];
  onChange: (next: string[]) => void;
}) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 text-body-md font-medium text-ink-secondary">{legend}</legend>
      <div className="flex flex-wrap gap-x-4 gap-y-2">
        {options.map((o) => (
          <label key={o.id} className="flex items-center gap-2 text-body-md text-ink">
            <input
              type="checkbox"
              checked={selected.includes(o.id)}
              onChange={() => onChange(toggleId(selected, o.id))}
              className="size-4 accent-[var(--color-primary)]"
            />
            {o.nome}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

const COPY = {
  prospeccao: {
    title: 'Nova prospecção',
    subtitle: 'Investidor ou parceiro que ainda está sendo conquistado: entra no funil.',
    submit: 'Cadastrar',
  },
  parceiros: {
    title: 'Novo parceiro',
    subtitle: 'Distribuidor, prestador de serviço ou originador: entra direto no cadastro, ativo.',
    submit: 'Cadastrar parceiro',
  },
  investidores: {
    title: 'Novo investidor',
    subtitle: 'Entra direto no cadastro de investidores, ativo.',
    submit: 'Cadastrar investidor',
  },
};

/**
 * Nova prospecção, novo parceiro, novo investidor ou edição dos dados. O lead pode nascer só com o
 * nome e o tipo de player: o documento é opcional e a Pessoa do Cadastro mestre se liga depois.
 * Quem já está no cadastro só troca de tipo dentro do seu grupo (investidor, ou parceiro).
 */
export function PartyFormModal({
  options,
  party,
  entry = 'prospeccao',
  onClose,
  onSaved,
}: {
  options: RelationOptions;
  party?: PartyDetail;
  /** Onde a relação nova entra: no funil (`prospeccao`) ou direto em um dos cadastros. */
  entry?: 'prospeccao' | Registry;
  onClose: () => void;
  onSaved: (id: string) => void;
}) {
  // O cadastro que limita os tipos: o da relação aberta ou o da entrada direta.
  const registry: Registry | null = party?.cadastro ?? (entry === 'prospeccao' ? null : entry);
  const types =
    registry === 'investidores'
      ? options.tipos_player.filter((t) => t.id === 'investidor')
      : registry === 'parceiros'
        ? options.tipos_player.filter((t) => t.id !== 'investidor')
        : options.tipos_player;
  const [name, setName] = useState(party?.nome ?? '');
  const [document, setDocument] = useState(party?.documento ?? '');
  const [playerType, setPlayerType] = useState(party?.tipo_player ?? types[0]?.id ?? '');
  const [institutions, setInstitutions] = useState<string[]>(
    party?.instituicoes.map((i) => i.id) ?? []
  );
  const [areas, setAreas] = useState<string[]>(party?.areas.map((a) => a.id) ?? []);
  const [classification, setClassification] = useState(party?.classificacao ?? '');
  const [source, setSource] = useState(party?.origem ?? '');
  const [website, setWebsite] = useState(party?.site ?? '');
  const [city, setCity] = useState(party?.cidade ?? '');
  const [ownerId, setOwnerId] = useState(party?.responsavel?.id ?? '');
  const [notes, setNotes] = useState(party?.observacoes ?? '');
  const [person, setPerson] = useState<PickerOption | null>(
    party?.pessoa ? { id: party.pessoa.id, label: party.pessoa.nome ?? 'Pessoa do Cadastro' } : null
  );
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });

  const submit = async () => {
    if (name.trim().length < 2) {
      setState({ busy: false, error: 'Nome: dê um nome à relação.' });
      return;
    }
    const input: PartyInput = {
      ...(party ? {} : { entrada: entry === 'prospeccao' ? 'prospeccao' : 'cadastro' }),
      nome: name.trim(),
      documento: document.trim() || null,
      pessoa_id: person?.id ?? null,
      tipo_player: playerType,
      instituicoes: institutions,
      areas,
      classificacao: classification || null,
      origem: source.trim() || null,
      site: website.trim() || null,
      cidade: city.trim() || null,
      responsavel_id: ownerId || null,
      observacoes: notes.trim() || null,
    };
    setState({ busy: true, error: null });
    try {
      if (party) {
        await updateParty(party.id, input);
        onSaved(party.id);
      } else {
        onSaved(await createParty(input));
      }
    } catch (error) {
      setState({ busy: false, error: errorText(error, 'A relação não foi salva.') });
    }
  };

  return (
    <Modal
      title={party ? 'Editar dados' : COPY[entry].title}
      subtitle={party ? undefined : COPY[entry].subtitle}
      open
      onClose={onClose}
      className="max-w-3xl"
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={state.busy}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={() => void submit()} disabled={state.busy}>
            {state.busy ? 'Salvando…' : party ? 'Salvar' : COPY[entry].submit}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Nome" className="sm:col-span-2">
            <TextInput value={name} onChange={(event) => setName(event.target.value)} />
          </Field>
          {types.length > 1 ? (
            <Field label="Tipo de player">
              <Select value={playerType} onChange={(event) => setPlayerType(event.target.value)}>
                {types.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.nome}
                  </option>
                ))}
              </Select>
            </Field>
          ) : null}
          <Field label="Classificação">
            <Select
              value={classification}
              onChange={(event) => setClassification(event.target.value)}
            >
              <option value="">Sem classificação</option>
              {options.classificacoes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="CPF ou CNPJ" hint="Opcional: o lead pode não ter ainda.">
            <TextInput
              className="tnum"
              inputMode="numeric"
              value={document}
              onChange={(event) => setDocument(event.target.value)}
            />
          </Field>
        </div>
        <CheckGroup
          legend="Instituição"
          options={options.instituicoes}
          selected={institutions}
          onChange={setInstitutions}
        />
        <CheckGroup
          legend="Área de atuação"
          options={options.areas}
          selected={areas}
          onChange={setAreas}
        />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Responsável" hint="Em branco, você.">
            <Select value={ownerId} onChange={(event) => setOwnerId(event.target.value)}>
              <option value="">{party ? 'Sem mudança' : 'Eu'}</option>
              {options.usuarios.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.nome}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Como chegou" hint="Indicação, evento, mercado…">
            <TextInput value={source} onChange={(event) => setSource(event.target.value)} />
          </Field>
          <Field label="Site">
            <TextInput value={website} onChange={(event) => setWebsite(event.target.value)} />
          </Field>
          <Field label="Cidade">
            <TextInput value={city} onChange={(event) => setCity(event.target.value)} />
          </Field>
          <Field
            label="Pessoa do Cadastro"
            hint="Opcional: liga a relação ao cadastro mestre."
            className="sm:col-span-2"
          >
            <SearchPicker
              label="Buscar pessoa do Cadastro"
              value={person}
              onChange={setPerson}
              search={searchPeople}
              placeholder="Nome ou documento"
            />
          </Field>
        </div>
        <Field label="Observações">
          <TextArea rows={3} value={notes} onChange={(event) => setNotes(event.target.value)} />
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

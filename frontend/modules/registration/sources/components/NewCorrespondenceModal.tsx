'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { Field, Select, TextInput } from '@/shared/components/ui/Field';
import { Modal } from '@/shared/components/ui/Modal';
import { SearchPicker, type PickerOption } from '@/shared/components/ui/SearchPicker';
import { IDENTIFIER_KIND_LABELS } from '@/shared/config/instruments';
import { useRemote } from '@/shared/lib/useRemote';

import type { EntityType } from '../schemas/sources.schemas';
import {
  addCorrespondence,
  listClassOptions,
  listFundOptions,
  searchInstruments,
} from '../services/sources.service';

const loadFunds = () => listFundOptions();
const loadClasses = (fundId: string) => listClassOptions(fundId);

/** Os tipos que uma pessoa cria num instrumento. O fundo e a subclasse só recebem o nome na fonte. */
const INSTRUMENT_KINDS = [
  'isin',
  'cetip',
  'ticker',
  'matricula',
  'selic_vencimento',
  'rotulo_fonte',
];

/** As fontes de arquivo que chamam as coisas por nome. */
const LABEL_SOURCES = [
  { id: 'xml_anbima', label: 'XML ANBIMA' },
  { id: 'memoria_de_calculo', label: 'Memória de cálculo' },
  { id: 'sistema_anterior', label: 'Sistema anterior' },
];

export interface NewCorrespondenceModalProps {
  onClose: () => void;
  onCreated: () => void;
}

/**
 * Nova correspondência: dizer que um código, ou um nome numa fonte, é de um instrumento, de um
 * fundo ou de uma subclasse. O código que já tem dono é recusado, com o nome do dono.
 */
export function NewCorrespondenceModal({ onClose, onCreated }: NewCorrespondenceModalProps) {
  const [entityType, setEntityType] = useState<EntityType>('instrumento');
  const [instrument, setInstrument] = useState<PickerOption | null>(null);
  const [fundId, setFundId] = useState('');
  const [classId, setClassId] = useState('');
  const [kind, setKind] = useState('isin');
  const [value, setValue] = useState('');
  const [source, setSource] = useState('xml_anbima');
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });
  const funds = useRemote(entityType === 'instrumento' ? null : 'fundos', loadFunds);
  const classes = useRemote(entityType === 'classe' && fundId ? fundId : null, loadClasses);

  const isLabel = entityType !== 'instrumento' || kind === 'rotulo_fonte';
  const entityId =
    entityType === 'instrumento' ? instrument?.id : entityType === 'fundo' ? fundId : classId;

  const submit = async () => {
    if (!entityId || !value.trim()) {
      setState({ busy: false, error: 'Escolha a entidade e informe o código ou o nome.' });
      return;
    }
    setState({ busy: true, error: null });
    try {
      await addCorrespondence({
        entityType,
        entityId,
        kind: entityType === 'instrumento' ? kind : 'rotulo_fonte',
        value: value.trim(),
        source,
      });
      onCreated();
    } catch (error) {
      setState({
        busy: false,
        error: error instanceof Error ? error.message : 'A correspondência não foi criada.',
      });
    }
  };

  return (
    <Modal
      title="Nova correspondência"
      subtitle="Como uma fonte chama uma coisa do cadastro."
      open
      onClose={onClose}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={state.busy}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={() => void submit()} disabled={state.busy}>
            {state.busy ? 'Criando…' : 'Criar correspondência'}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <Field label="De quem é">
          <Select
            value={entityType}
            onChange={(event) => setEntityType(event.target.value as EntityType)}
          >
            <option value="instrumento">Instrumento</option>
            <option value="fundo">Fundo</option>
            <option value="classe">Subclasse de fundo</option>
          </Select>
        </Field>
        {entityType === 'instrumento' ? (
          <Field label="Instrumento">
            <SearchPicker
              label="Buscar o instrumento"
              placeholder="Nome, ISIN, código CETIP ou ticker"
              value={instrument}
              onChange={setInstrument}
              search={searchInstruments}
              emptyMessage="Nenhum instrumento com esse termo."
            />
          </Field>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Fundo">
              <Select
                value={fundId}
                onChange={(event) => {
                  setFundId(event.target.value);
                  setClassId('');
                }}
              >
                <option value="">Escolha o fundo</option>
                {(funds?.status === 'ready' ? funds.data : []).map((fund) => (
                  <option key={fund.id} value={fund.id}>
                    {fund.nome}
                  </option>
                ))}
              </Select>
            </Field>
            {entityType === 'classe' ? (
              <Field label="Subclasse">
                <Select value={classId} onChange={(event) => setClassId(event.target.value)}>
                  <option value="">Escolha a subclasse</option>
                  {(classes?.status === 'ready' ? classes.data : []).map((fundClass) => (
                    <option key={fundClass.id} value={fundClass.id}>
                      {fundClass.nome}
                    </option>
                  ))}
                </Select>
              </Field>
            ) : null}
          </div>
        )}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {entityType === 'instrumento' ? (
            <Field label="Tipo de identificador">
              <Select value={kind} onChange={(event) => setKind(event.target.value)}>
                {INSTRUMENT_KINDS.map((id) => (
                  <option key={id} value={id}>
                    {IDENTIFIER_KIND_LABELS[id as keyof typeof IDENTIFIER_KIND_LABELS] ?? id}
                  </option>
                ))}
              </Select>
            </Field>
          ) : null}
          {isLabel ? (
            <Field label="Fonte que usa esse nome">
              <Select value={source} onChange={(event) => setSource(event.target.value)}>
                {LABEL_SOURCES.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </Field>
          ) : null}
        </div>
        <Field
          label={isLabel ? 'Nome, como a fonte escreve' : 'Código'}
          hint={
            entityType === 'classe'
              ? 'O ISIN da subclasse entra pela edição da subclasse, em Fundos.'
              : undefined
          }
        >
          <TextInput
            className={isLabel ? undefined : 'tnum'}
            value={value}
            onChange={(event) => setValue(event.target.value)}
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

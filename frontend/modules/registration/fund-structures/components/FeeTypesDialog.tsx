'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { Field, TextInput } from '@/shared/components/ui/Field';
import { Modal } from '@/shared/components/ui/Modal';
import { Pill } from '@/shared/components/ui/Pill';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';

import { createFeeType, listFeeTypes, updateFeeType } from '../services/fund.service';

const loadTypes = () => listFeeTypes();

export interface FeeTypesDialogProps {
  canEdit: boolean;
  onClose: () => void;
  /** O catálogo mudou: a lista de tipos da tela recarrega. */
  onChanged: () => void;
}

/**
 * O catálogo de tipos de taxa: os padrões do sistema (administração, gestão, custódia, performance,
 * distribuição, escrituração...) e os que a pessoa cria. O tipo criado se renomeia e se inativa; o
 * inativo deixa de aparecer ao registrar taxa nova, mas as taxas que já o usam continuam.
 */
export function FeeTypesDialog({ canEdit, onClose, onChanged }: FeeTypesDialogProps) {
  const [version, setVersion] = useState(0);
  const [name, setName] = useState('');
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });
  const remote = useRemote(`tipos#${version}`, loadTypes);

  const run = async (action: () => Promise<void>, fallback: string) => {
    setState({ busy: true, error: null });
    try {
      await action();
      setState({ busy: false, error: null });
      setVersion((v) => v + 1);
      onChanged();
    } catch (error) {
      setState({ busy: false, error: error instanceof Error ? error.message : fallback });
    }
  };

  const add = () => {
    if (name.trim().length < 2) {
      setState({ busy: false, error: 'Dê um nome ao tipo de taxa.' });
      return;
    }
    void run(async () => {
      await createFeeType(name.trim());
      setName('');
    }, 'O tipo não foi criado.');
  };

  return (
    <Modal
      title="Tipos de taxa"
      subtitle="Os padrões do sistema e os que você criar"
      open
      onClose={onClose}
      footer={
        <div className="flex justify-end">
          <Button variant="primary" onClick={onClose}>
            Fechar
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-5">
        {remote?.status === 'loading' ? <LoadingSkeleton variant="page" rows={4} /> : null}
        {remote?.status === 'error' ? (
          <ErrorState code={remote.code}>{remote.message}</ErrorState>
        ) : null}
        {remote?.status === 'ready' ? (
          <ul className="flex flex-col gap-2">
            {remote.data.map((type) => (
              <li
                key={type.id}
                className="flex items-center justify-between gap-3 border-b border-hairline pb-2"
              >
                <span
                  className={type.ativo ? 'text-body-md text-ink' : 'text-body-md text-ink-mute'}
                >
                  {type.nome}
                  {type.padrao ? <Pill className="ml-2">padrão</Pill> : null}
                  {type.ativo ? null : (
                    <Pill tone="tag" className="ml-2">
                      inativo
                    </Pill>
                  )}
                </span>
                {canEdit && !type.padrao ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={state.busy}
                    onClick={() =>
                      void run(
                        () => updateFeeType(type.id, { ativo: !type.ativo }),
                        'O tipo não foi alterado.'
                      )
                    }
                  >
                    {type.ativo ? 'Inativar' : 'Reativar'}
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        ) : null}

        {canEdit ? (
          <div className="flex items-end gap-2">
            <Field label="Novo tipo de taxa" className="flex-1">
              <TextInput
                value={name}
                maxLength={60}
                onChange={(event) => setName(event.target.value)}
              />
            </Field>
            <Button variant="primary" disabled={state.busy} onClick={add}>
              Adicionar
            </Button>
          </div>
        ) : null}

        {state.error ? (
          <p role="alert" className="text-body-md text-destructive">
            {state.error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}

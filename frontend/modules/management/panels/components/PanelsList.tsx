'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { Card } from '@/shared/components/ui/Card';
import { Field, TextArea, TextInput } from '@/shared/components/ui/Field';
import { Modal } from '@/shared/components/ui/Modal';
import { Pill } from '@/shared/components/ui/Pill';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { formatDate, formatNumber } from '@/shared/utils/format';

import type { PanelSummary } from '../schemas/panels.schemas';
import { createPanel, listPanels } from '../services/panels.service';

const load = () => listPanels();

export function NewPanelButton() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });

  const submit = async () => {
    setState({ busy: true, error: null });
    try {
      const id = await createPanel(name.trim(), description.trim() || null);
      router.push(`/inicio/paineis/${id}?editar=1`);
    } catch (error) {
      setState({
        busy: false,
        error: error instanceof Error ? error.message : 'Não foi possível criar o painel.',
      });
    }
  };

  return (
    <>
      <Button variant="primary" onClick={() => setOpen(true)}>
        Novo painel
      </Button>
      <Modal
        title="Novo painel"
        subtitle="Depois de criar, escolha as métricas do catálogo."
        open={open}
        onClose={() => setOpen(false)}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button
              variant="primary"
              disabled={!name.trim() || state.busy}
              onClick={() => void submit()}
            >
              Criar
            </Button>
          </div>
        }
      >
        <div className="flex flex-col gap-4">
          <Field label="Nome">
            <TextInput value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label="Descrição">
            <TextArea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </Field>
          {state.error ? (
            <p role="alert" className="text-body-md text-destructive">
              {state.error}
            </p>
          ) : null}
        </div>
      </Modal>
    </>
  );
}

function PanelTile({ p }: { p: PanelSummary }) {
  return (
    <li>
      <Link
        href={`/inicio/paineis/${p.id}`}
        className="flex h-full flex-col gap-2 rounded-lg border border-hairline bg-canvas p-4 hover:border-primary"
      >
        <span className="flex items-start justify-between gap-2">
          <span className="text-heading-md text-ink">{p.nome}</span>
          {p.visibilidade === 'compartilhado' ? <Pill>Compartilhado</Pill> : null}
        </span>
        {p.descricao ? (
          <span className="text-body-md text-ink-secondary">{p.descricao}</span>
        ) : null}
        <span className="tnum text-caption text-ink-mute">
          {formatNumber(p.cartoes)} cartão(ões) · atualizado em{' '}
          {formatDate(p.atualizado_em.slice(0, 10))}
          {p.meu ? '' : ` · de ${p.dono.nome}`}
        </span>
      </Link>
    </li>
  );
}

/** Dashboard Geral › Painéis salvos: os meus e os compartilhados pelos outros. */
export function PanelsList() {
  const remote = useRemote('paineis', load);
  if (!remote || remote.status === 'loading') return <LoadingSkeleton variant="table" rows={4} />;
  if (remote.status === 'error')
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  const mine = remote.data.filter((p) => p.meu);
  const shared = remote.data.filter((p) => !p.meu);

  return (
    <div className="flex flex-col gap-6">
      <Card title="Meus painéis">
        {mine.length === 0 ? (
          <EmptyState title="Nenhum painel ainda">
            Crie um em Novo painel e escolha as métricas do catálogo.
          </EmptyState>
        ) : (
          <ul className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {mine.map((p) => (
              <PanelTile key={p.id} p={p} />
            ))}
          </ul>
        )}
      </Card>
      {shared.length > 0 ? (
        <Card
          title="Compartilhados por outras pessoas"
          description="Só leitura; duplique para ter o seu."
        >
          <ul className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {shared.map((p) => (
              <PanelTile key={p.id} p={p} />
            ))}
          </ul>
        </Card>
      ) : null}
    </div>
  );
}

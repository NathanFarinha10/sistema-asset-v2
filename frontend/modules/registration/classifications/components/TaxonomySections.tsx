'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { Field, TextInput } from '@/shared/components/ui/Field';
import { formatNumber } from '@/shared/utils/format';

import type { Classification, TaxonomyNode } from '../schemas/classification.schemas';
import { closeNode, createNode, renameNode } from '../services/classification.service';
import { assetClassTree } from '../utils/classificationView';

import { useAction } from './useAction';

interface SectionProps {
  data: Classification;
  canEdit: boolean;
  onChanged: () => void;
}

/** Um valor da classificação: nome, quantos ativos caem nele, renomear e encerrar. */
function NodeRow({
  node,
  canEdit,
  onChanged,
  extra,
}: {
  node: TaxonomyNode;
  canEdit: boolean;
  onChanged: () => void;
  extra?: React.ReactNode;
}) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(node.nome);
  const action = useAction(() => {
    setEditing(false);
    onChanged();
  });
  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {editing ? (
          <div className="flex flex-1 flex-wrap items-end gap-2">
            <Field label="Novo nome" className="min-w-56 flex-1">
              <TextInput value={name} onChange={(e) => setName(e.target.value)} />
            </Field>
            <Button
              variant="secondary"
              disabled={action.busy || !name.trim()}
              onClick={() => void action.run(() => renameNode(node.id, name.trim()))}
            >
              Salvar
            </Button>
            <Button variant="ghost" onClick={() => setEditing(false)}>
              Cancelar
            </Button>
          </div>
        ) : (
          <span className="flex items-baseline gap-2">
            <span className="text-body-md text-ink">{node.nome}</span>
            <span className="tnum text-caption text-ink-mute">
              {formatNumber(node.ativos)} ativo(s)
            </span>
          </span>
        )}
        <span className="flex flex-wrap items-center gap-2">
          {extra}
          {canEdit && !editing ? (
            <>
              <Button
                variant="ghost"
                aria-label={`Renomear ${node.nome}`}
                onClick={() => setEditing(true)}
              >
                Renomear
              </Button>
              <Button
                variant="ghost"
                disabled={action.busy}
                aria-label={`Encerrar ${node.nome}`}
                onClick={() => void action.run(() => closeNode(node.id))}
              >
                Encerrar
              </Button>
            </>
          ) : null}
        </span>
      </div>
      {action.error ? (
        <p role="alert" className="text-caption text-destructive">
          {action.error}
        </p>
      ) : null}
    </div>
  );
}

/** Um campo de nome e o botão de criar, para acrescentar um valor. */
function AddNode({ label, onAdd }: { label: string; onAdd: (name: string) => Promise<unknown> }) {
  const [name, setName] = useState('');
  const action = useAction(() => setName(''));
  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-end gap-2">
        <Field label={label} className="min-w-56 flex-1">
          <TextInput value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Button
          variant="secondary"
          disabled={action.busy || !name.trim()}
          onClick={() => void action.run(() => onAdd(name.trim()))}
        >
          Criar
        </Button>
      </div>
      {action.error ? (
        <p role="alert" className="text-caption text-destructive">
          {action.error}
        </p>
      ) : null}
    </div>
  );
}

/** Classes de ativo e subclasses: cada subclasse dentro da sua classe. */
export function AssetClassesSection({ data, canEdit, onChanged }: SectionProps) {
  const tree = assetClassTree(data.nos);
  return (
    <div className="flex flex-col gap-4">
      {tree.map(({ node, children }) => (
        <div
          key={node.id}
          className="flex flex-col gap-3 rounded-lg border border-hairline bg-canvas p-4 shadow-level-1"
        >
          <NodeRow node={node} canEdit={canEdit} onChanged={onChanged} />
          <div className="flex flex-col gap-2 border-l border-hairline pl-4">
            {children.map((child) => (
              <NodeRow key={child.id} node={child} canEdit={canEdit} onChanged={onChanged} />
            ))}
            {canEdit ? (
              <AddNode
                label={`Nova subclasse de ${node.nome}`}
                onAdd={async (name) => {
                  await createNode({ eixo: 'classe_de_ativo', nome: name, mae_id: node.id });
                  onChanged();
                }}
              />
            ) : null}
          </div>
        </div>
      ))}
      {canEdit ? (
        <AddNode
          label="Nova classe de ativo"
          onAdd={async (name) => {
            await createNode({ eixo: 'classe_de_ativo', nome: name, mae_id: null });
            onChanged();
          }}
        />
      ) : null}
    </div>
  );
}

/** Os eixos que são listas: estratégia, listagem, indexador, setor, região. */
export function OtherAxesSection({ data, canEdit, onChanged }: SectionProps) {
  const axes = data.eixos.filter((a) => !a.tree);
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {axes.map((axis) => {
        const values = data.nos
          .filter((n) => n.eixo === axis.id)
          .sort((a, b) => a.ordem - b.ordem || a.nome.localeCompare(b.nome, 'pt-BR'));
        return (
          <div
            key={axis.id}
            className="flex flex-col gap-3 rounded-lg border border-hairline bg-canvas p-4 shadow-level-1"
          >
            <h3 className="text-heading-sm text-ink-heading">{axis.label}</h3>
            {values.map((value) => (
              <NodeRow key={value.id} node={value} canEdit={canEdit} onChanged={onChanged} />
            ))}
            {canEdit ? (
              <AddNode
                label={`Novo valor de ${axis.label.toLowerCase()}`}
                onAdd={async (name) => {
                  await createNode({ eixo: axis.id, nome: name, mae_id: null });
                  onChanged();
                }}
              />
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

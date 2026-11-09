'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { Field, Select, TextInput } from '@/shared/components/ui/Field';
import { formatNumber } from '@/shared/utils/format';

import type { Classification, TaxonomyNode } from '../schemas/classification.schemas';
import { closeNode, createNode, renameNode, setDeskRule } from '../services/classification.service';
import { assetClassTree, deskOfNode } from '../utils/classificationView';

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

/** A mesa padrão de um nó; "herda" na subclasse, "sem mesa" na classe de ativo. */
function DeskRuleSelect({
  data,
  node,
  isSubclass,
  canEdit,
  onChanged,
}: {
  data: Classification;
  node: TaxonomyNode;
  isSubclass: boolean;
  canEdit: boolean;
  onChanged: () => void;
}) {
  const action = useAction(onChanged);
  return (
    <span className="flex flex-col items-end gap-1">
      <label className="flex items-center gap-2">
        <span className="text-caption text-ink-mute">Mesa padrão</span>
        <Select
          className="h-8 min-h-8 w-52 py-0"
          value={deskOfNode(data, node.id) ?? ''}
          disabled={!canEdit || action.busy}
          onChange={(e) => void action.run(() => setDeskRule(node.id, e.target.value || null))}
        >
          <option value="">{isSubclass ? 'Herda da classe de ativo' : 'Sem mesa'}</option>
          {data.mesas.map((m) => (
            <option key={m.id} value={m.id}>
              {m.nome}
            </option>
          ))}
        </Select>
      </label>
      {action.error ? (
        <span role="alert" className="text-caption text-destructive">
          {action.error}
        </span>
      ) : null}
    </span>
  );
}

/**
 * Classes de ativo e subclasses, cada uma com a mesa padrão. A regra da subclasse vence a da
 * classe de ativo; sem regra, a posição herda a mesa de antes da fase 2.
 */
export function AssetClassesSection({ data, canEdit, onChanged }: SectionProps) {
  const tree = assetClassTree(data.nos);
  return (
    <div className="flex flex-col gap-4">
      {tree.map(({ node, children }) => (
        <div
          key={node.id}
          className="flex flex-col gap-3 rounded-lg border border-hairline bg-canvas p-4 shadow-level-1"
        >
          <NodeRow
            node={node}
            canEdit={canEdit}
            onChanged={onChanged}
            extra={
              <DeskRuleSelect
                data={data}
                node={node}
                isSubclass={false}
                canEdit={canEdit}
                onChanged={onChanged}
              />
            }
          />
          <div className="flex flex-col gap-2 border-l border-hairline pl-4">
            {children.map((child) => (
              <NodeRow
                key={child.id}
                node={child}
                canEdit={canEdit}
                onChanged={onChanged}
                extra={
                  <DeskRuleSelect
                    data={data}
                    node={child}
                    isSubclass
                    canEdit={canEdit}
                    onChanged={onChanged}
                  />
                }
              />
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

'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { Field, Select, TextInput } from '@/shared/components/ui/Field';
import { SidePanel } from '@/shared/components/ui/SidePanel';

import type { Organization, UnitKind } from '../schemas/org.schemas';
import { createUnit } from '../services/org.service';
import { KIND_LABELS, PARENT_KINDS } from '../utils/orgTree';

const CREATABLE: UnitKind[] = ['gestora', 'area', 'mesa'];

/** "Nova unidade": gestora, área ou mesa, já no lugar certo do organograma. */
export function NewUnitFlow({
  open,
  org,
  onClose,
  onCreated,
}: {
  open: boolean;
  org: Organization;
  onClose: () => void;
  onCreated: () => void;
}) {
  const firstParent = (kind: UnitKind) =>
    org.unidades.find((u) => PARENT_KINDS[kind].includes(u.tipo))?.id ?? '';
  const [form, setForm] = useState({
    tipo: 'mesa' as UnitKind,
    nome: '',
    mae_id: firstParent('mesa'),
    cnpj: '',
    tipo_area: org.catalogos.tipos_de_area[0]?.id ?? '',
    especialidade: org.catalogos.especialidades[0]?.id ?? '',
  });
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });
  const parents = org.unidades.filter((u) => PARENT_KINDS[form.tipo].includes(u.tipo));

  const submit = async () => {
    setState({ busy: true, error: null });
    try {
      await createUnit({
        tipo: form.tipo,
        nome: form.nome,
        mae_id: form.mae_id || null,
        ...(form.tipo === 'gestora' ? { cnpj: form.cnpj || null } : {}),
        ...(form.tipo === 'area' ? { tipo_area: form.tipo_area } : {}),
        ...(form.tipo === 'mesa' ? { especialidade: form.especialidade } : {}),
      });
      setState({ busy: false, error: null });
      setForm({ ...form, nome: '', cnpj: '' });
      onCreated();
    } catch (error) {
      setState({
        busy: false,
        error: error instanceof Error ? error.message : 'Não foi possível criar a unidade.',
      });
    }
  };

  return (
    <SidePanel
      title="Nova unidade"
      open={open}
      onClose={onClose}
      footer={
        <div className="flex flex-col items-end gap-2">
          {state.error ? (
            <p role="alert" className="text-body-md text-destructive">
              {state.error}
            </p>
          ) : null}
          <Button
            variant="primary"
            disabled={state.busy || !form.nome.trim() || !form.mae_id}
            onClick={() => void submit()}
          >
            {state.busy ? 'Criando…' : 'Criar'}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <Field label="Tipo">
          <Select
            value={form.tipo}
            onChange={(e) => {
              const tipo = e.target.value as UnitKind;
              setForm({ ...form, tipo, mae_id: firstParent(tipo) });
            }}
          >
            {CREATABLE.map((kind) => (
              <option key={kind} value={kind}>
                {KIND_LABELS[kind]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Nome">
          <TextInput
            value={form.nome}
            onChange={(e) => setForm({ ...form, nome: e.target.value })}
          />
        </Field>
        <Field label="Fica em">
          <Select
            value={form.mae_id}
            onChange={(e) => setForm({ ...form, mae_id: e.target.value })}
          >
            {parents.map((p) => (
              <option key={p.id} value={p.id}>
                {KIND_LABELS[p.tipo]} · {p.nome}
              </option>
            ))}
          </Select>
        </Field>
        {form.tipo === 'gestora' ? (
          <Field label="CNPJ" hint="Opcional">
            <TextInput
              className="tnum"
              value={form.cnpj}
              onChange={(e) => setForm({ ...form, cnpj: e.target.value })}
            />
          </Field>
        ) : null}
        {form.tipo === 'area' ? (
          <Field label="Tipo de área">
            <Select
              value={form.tipo_area}
              onChange={(e) => setForm({ ...form, tipo_area: e.target.value })}
            >
              {org.catalogos.tipos_de_area.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </Select>
          </Field>
        ) : null}
        {form.tipo === 'mesa' ? (
          <Field label="Especialidade" hint="Traz as ferramentas da mesa; o nome é livre.">
            <Select
              value={form.especialidade}
              onChange={(e) => setForm({ ...form, especialidade: e.target.value })}
            >
              {org.catalogos.especialidades.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </Select>
          </Field>
        ) : null}
      </div>
    </SidePanel>
  );
}

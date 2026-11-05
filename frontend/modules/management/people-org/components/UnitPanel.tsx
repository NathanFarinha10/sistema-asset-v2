'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { PanelSection } from '@/shared/components/ui/FactList';
import { Field, Select, TextArea, TextInput } from '@/shared/components/ui/Field';
import { SidePanel } from '@/shared/components/ui/SidePanel';
import { useRemote } from '@/shared/lib/useRemote';
import { formatNumber } from '@/shared/utils/format';

import type { JobTitle, Organization, OrgUnit } from '../schemas/org.schemas';
import {
  addDeskFund,
  addMember,
  closeUnit,
  endDeskFund,
  endMember,
  listFundOptions,
  listPeople,
  updateUnit,
} from '../services/org.service';
import { KIND_LABELS, PARENT_KINDS, type UnitNode } from '../utils/orgTree';

const loadPeople = () => listPeople();
const loadFunds = () => listFundOptions();

/** Roda uma ação e devolve o erro em português, se houver. */
function useAction(onDone: () => void) {
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });
  const run = async (work: () => Promise<unknown>) => {
    setState({ busy: true, error: null });
    try {
      await work();
      setState({ busy: false, error: null });
      onDone();
    } catch (error) {
      setState({
        busy: false,
        error: error instanceof Error ? error.message : 'A alteração falhou.',
      });
    }
  };
  return { ...state, run };
}

function UnitForm({
  unit,
  org,
  canEdit,
  onSaved,
}: {
  unit: OrgUnit;
  org: Organization;
  canEdit: boolean;
  onSaved: () => void;
}) {
  const [draft, setDraft] = useState({
    nome: unit.nome,
    mae_id: unit.mae_id ?? '',
    cnpj: unit.cnpj ?? '',
    tipo_area: unit.tipo_area ?? '',
    especialidade: unit.especialidade ?? '',
    gestora_id: unit.gestora_id ?? '',
    descricao: unit.descricao ?? '',
  });
  const action = useAction(onSaved);
  const parents = org.unidades.filter(
    (u) => PARENT_KINDS[unit.tipo].includes(u.tipo) && u.id !== unit.id
  );
  const managers = org.unidades.filter((u) => u.tipo === 'gestora');
  const nullable = (value: string) => (value === '' ? null : value);

  const save = () =>
    action.run(() =>
      updateUnit(unit.id, {
        nome: draft.nome,
        ...(unit.tipo !== 'grupo' ? { mae_id: nullable(draft.mae_id) } : {}),
        ...(unit.tipo === 'gestora' ? { cnpj: nullable(draft.cnpj) } : {}),
        ...(unit.tipo === 'area' ? { tipo_area: nullable(draft.tipo_area) } : {}),
        ...(unit.tipo === 'mesa'
          ? {
              especialidade: nullable(draft.especialidade),
              gestora_id: nullable(draft.gestora_id),
            }
          : {}),
        descricao: nullable(draft.descricao.trim()),
      })
    );

  return (
    <div className="flex flex-col gap-4">
      <Field label="Nome">
        <TextInput
          value={draft.nome}
          disabled={!canEdit}
          onChange={(e) => setDraft({ ...draft, nome: e.target.value })}
        />
      </Field>
      {unit.tipo !== 'grupo' ? (
        <Field label="Fica em" hint="Mudar de lugar vale a partir de hoje; o histórico fica.">
          <Select
            value={draft.mae_id}
            disabled={!canEdit}
            onChange={(e) => setDraft({ ...draft, mae_id: e.target.value })}
          >
            {parents.map((p) => (
              <option key={p.id} value={p.id}>
                {KIND_LABELS[p.tipo]} · {p.nome}
              </option>
            ))}
          </Select>
        </Field>
      ) : null}
      {unit.tipo === 'gestora' ? (
        <Field label="CNPJ" hint="Só dígitos ou com máscara">
          <TextInput
            className="tnum"
            value={draft.cnpj}
            disabled={!canEdit}
            onChange={(e) => setDraft({ ...draft, cnpj: e.target.value })}
          />
        </Field>
      ) : null}
      {unit.tipo === 'area' ? (
        <Field label="Tipo de área">
          <Select
            value={draft.tipo_area}
            disabled={!canEdit}
            onChange={(e) => setDraft({ ...draft, tipo_area: e.target.value })}
          >
            {org.catalogos.tipos_de_area.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </Select>
        </Field>
      ) : null}
      {unit.tipo === 'mesa' ? (
        <>
          <Field label="Especialidade" hint="É a especialidade que traz as ferramentas da mesa.">
            <Select
              value={draft.especialidade}
              disabled={!canEdit}
              onChange={(e) => setDraft({ ...draft, especialidade: e.target.value })}
            >
              {org.catalogos.especialidades.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Atende" hint="O grupo todo ou uma gestora só.">
            <Select
              value={draft.gestora_id}
              disabled={!canEdit}
              onChange={(e) => setDraft({ ...draft, gestora_id: e.target.value })}
            >
              <option value="">O grupo todo</option>
              {managers.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.nome}
                </option>
              ))}
            </Select>
          </Field>
        </>
      ) : null}
      <Field label="Descrição">
        <TextArea
          rows={2}
          value={draft.descricao}
          disabled={!canEdit}
          onChange={(e) => setDraft({ ...draft, descricao: e.target.value })}
        />
      </Field>
      {action.error ? (
        <p role="alert" className="text-body-md text-destructive">
          {action.error}
        </p>
      ) : null}
      {canEdit ? (
        <div className="flex justify-end">
          <Button variant="secondary" disabled={action.busy} onClick={() => void save()}>
            {action.busy ? 'Salvando…' : 'Salvar'}
          </Button>
        </div>
      ) : null}
    </div>
  );
}

function People({
  node,
  titles,
  canEdit,
  onChanged,
}: {
  node: UnitNode;
  titles: JobTitle[];
  canEdit: boolean;
  onChanged: () => void;
}) {
  const people = useRemote(canEdit ? 'pessoas' : null, loadPeople);
  const active = titles.filter((t) => t.ativo);
  const [pick, setPick] = useState({ usuario_id: '', cargo_id: active[0]?.id ?? '' });
  const action = useAction(() => {
    setPick({ ...pick, usuario_id: '' });
    onChanged();
  });

  return (
    <div className="flex flex-col gap-3">
      {node.people.length === 0 ? (
        <p className="text-body-md text-ink-mute">Ninguém nesta unidade.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-hairline">
          {node.people.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-3 py-2">
              <span className="flex flex-col">
                <span className="text-body-md text-ink">{p.nome}</span>
                <span className="text-caption text-ink-mute">{p.cargo}</span>
              </span>
              {canEdit ? (
                <Button
                  variant="secondary"
                  disabled={action.busy}
                  aria-label={`Tirar ${p.nome} da unidade`}
                  onClick={() => void action.run(() => endMember(p.id))}
                >
                  Tirar
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {canEdit ? (
        <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <Field label="Pessoa">
            <Select
              value={pick.usuario_id}
              onChange={(e) => setPick({ ...pick, usuario_id: e.target.value })}
            >
              <option value="">Escolha</option>
              {(people?.status === 'ready' ? people.data : []).map((u) => (
                <option key={u.id} value={u.id}>
                  {u.nome}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Cargo">
            <Select
              value={pick.cargo_id}
              onChange={(e) => setPick({ ...pick, cargo_id: e.target.value })}
            >
              {active.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.nome}
                </option>
              ))}
            </Select>
          </Field>
          <Button
            variant="secondary"
            disabled={action.busy || !pick.usuario_id || !pick.cargo_id}
            onClick={() => void action.run(() => addMember({ ...pick, unidade_id: node.unit.id }))}
          >
            Pôr na unidade
          </Button>
        </div>
      ) : null}
      {action.error ? (
        <p role="alert" className="text-body-md text-destructive">
          {action.error}
        </p>
      ) : null}
    </div>
  );
}

function Funds({
  node,
  canEdit,
  onChanged,
}: {
  node: UnitNode;
  canEdit: boolean;
  onChanged: () => void;
}) {
  const funds = useRemote(canEdit ? 'fundos-cadastro' : null, loadFunds);
  const [pick, setPick] = useState<{
    fundo_id: string;
    papel: 'responsavel' | 'participante';
    parcela: string;
  }>({ fundo_id: '', papel: 'responsavel', parcela: '' });
  const action = useAction(() => {
    setPick({ fundo_id: '', papel: 'responsavel', parcela: '' });
    onChanged();
  });
  const share = pick.parcela.trim() === '' ? null : Number(pick.parcela.replace(',', '.'));
  const shareInvalid = share !== null && (!Number.isFinite(share) || share <= 0 || share > 100);

  return (
    <div className="flex flex-col gap-3">
      {node.funds.length === 0 ? (
        <p className="text-body-md text-ink-mute">Nenhum fundo ligado a esta mesa.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-hairline">
          {node.funds.map((f) => (
            <li key={f.id} className="flex items-center justify-between gap-3 py-2">
              <span className="flex flex-col">
                <span className="text-body-md text-ink">
                  {f.fundo_nome}
                  {f.classe_nome ? ` (${f.classe_nome})` : ''}
                </span>
                <span className="tnum text-caption text-ink-mute">
                  {f.papel === 'responsavel' ? 'Responsável' : 'Participante'}
                  {f.parcela !== null ? ` · ${formatNumber(f.parcela, 2)}% do fundo` : ''}
                </span>
              </span>
              {canEdit ? (
                <Button
                  variant="secondary"
                  disabled={action.busy}
                  aria-label={`Desligar ${f.fundo_nome} da mesa`}
                  onClick={() => void action.run(() => endDeskFund(f.id))}
                >
                  Desligar
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {canEdit ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Fundo">
            <Select
              value={pick.fundo_id}
              onChange={(e) => setPick({ ...pick, fundo_id: e.target.value })}
            >
              <option value="">Escolha</option>
              {(funds?.status === 'ready' ? funds.data : []).map((f) => (
                <option key={f.id} value={f.id}>
                  {f.nome}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Papel da mesa">
            <Select
              value={pick.papel}
              onChange={(e) =>
                setPick({ ...pick, papel: e.target.value as 'responsavel' | 'participante' })
              }
            >
              <option value="responsavel">Responsável</option>
              <option value="participante">Participante</option>
            </Select>
          </Field>
          <Field
            label="Parcela do fundo (%)"
            hint="Opcional: a fatia que a mesa gere"
            error={shareInvalid ? 'Entre 0 e 100' : undefined}
          >
            <TextInput
              inputMode="decimal"
              className="tnum"
              value={pick.parcela}
              aria-invalid={shareInvalid}
              onChange={(e) => setPick({ ...pick, parcela: e.target.value })}
            />
          </Field>
          <div className="flex items-end">
            <Button
              variant="secondary"
              disabled={action.busy || !pick.fundo_id || shareInvalid}
              onClick={() =>
                void action.run(() =>
                  addDeskFund({
                    mesa_id: node.unit.id,
                    fundo_id: pick.fundo_id,
                    papel: pick.papel,
                    parcela: share,
                  })
                )
              }
            >
              Ligar fundo
            </Button>
          </div>
        </div>
      ) : null}
      {action.error ? (
        <p role="alert" className="text-body-md text-destructive">
          {action.error}
        </p>
      ) : null}
    </div>
  );
}

/** A unidade aberta sobre o organograma: dados, pessoas e (na mesa) fundos. */
export function UnitPanel({
  node,
  org,
  canEdit,
  onClose,
  onChanged,
}: {
  node: UnitNode;
  org: Organization;
  canEdit: boolean;
  onClose: () => void;
  onChanged: () => void;
}) {
  const close = useAction(() => {
    onChanged();
    onClose();
  });
  const unit = node.unit;
  return (
    <SidePanel
      title={`${KIND_LABELS[unit.tipo]} · ${unit.nome}`}
      open
      onClose={onClose}
      footer={
        canEdit && unit.tipo !== 'grupo' ? (
          <div className="flex flex-col items-end gap-2">
            {close.error ? (
              <p role="alert" className="text-body-md text-destructive">
                {close.error}
              </p>
            ) : null}
            <Button
              variant="secondary"
              disabled={close.busy}
              onClick={() => void close.run(() => closeUnit(unit.id))}
            >
              Encerrar unidade
            </Button>
          </div>
        ) : null
      }
    >
      <div className="flex flex-col gap-8">
        <PanelSection title="Dados">
          <UnitForm unit={unit} org={org} canEdit={canEdit} onSaved={onChanged} />
        </PanelSection>
        <PanelSection title="Pessoas">
          <People node={node} titles={org.cargos} canEdit={canEdit} onChanged={onChanged} />
        </PanelSection>
        {unit.tipo === 'mesa' ? (
          <PanelSection title="Fundos da mesa">
            <Funds node={node} canEdit={canEdit} onChanged={onChanged} />
          </PanelSection>
        ) : null}
      </div>
    </SidePanel>
  );
}

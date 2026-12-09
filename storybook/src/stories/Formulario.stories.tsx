import type { Meta, StoryObj } from "@storybook/react-vite";

import { useState } from "react";

import { Button } from "@/shared/components/ui/Button";
import {
  DateInput,
  Field,
  FieldAction,
  Select,
  TextArea,
  TextInput,
} from "@/shared/components/ui/Field";
import {
  ONCE,
  RecurrenceFields,
  type RecurrenceValue,
} from "@/shared/components/ui/RecurrenceFields";
import {
  SearchPicker,
  type PickerOption,
} from "@/shared/components/ui/SearchPicker";

const meta: Meta = { title: "Componentes/Formulário/Campos" };
export default meta;

export const Campos: StoryObj = {
  render: () => (
    <form className="grid max-w-xl gap-5">
      <Field label="Instrumento" hint="Nome, ISIN ou código CETIP">
        <TextInput placeholder="CRI Exemplo" />
      </Field>
      <Field label="Classe de ativo">
        <Select defaultValue="credito">
          <option value="credito">Crédito privado</option>
          <option value="renda-fixa">Renda fixa e caixa</option>
        </Select>
      </Field>
      <Field label="Data de cotização">
        <DateInput defaultValue="2026-09-30" />
      </Field>
      <Field label="Quantidade" error="Informe uma quantidade maior que zero">
        <TextInput aria-invalid="true" defaultValue="0" className="tnum" />
      </Field>
      <Field label="Motivo">
        <TextArea placeholder="Por que esta correção é necessária?" />
      </Field>
      <Field label="Campo desativado">
        <TextInput disabled value="Somente leitura" readOnly />
      </Field>
    </form>
  ),
};

const ASSETS: PickerOption[] = [
  { id: "1", label: "CRI Exemplo 1ª série", detail: "24A01795901 · cri" },
  { id: "2", label: "HIGH FII SRV", detail: "HGSR11 · cota_fii" },
];

function SearchPickerDemo() {
  const [value, setValue] = useState<PickerOption | null>(null);
  return (
    <div className="max-w-xl">
      <Field label="Ativo">
        <SearchPicker
          label="Buscar ativo"
          placeholder="Ticker, ISIN, código CETIP ou nome"
          value={value}
          onChange={setValue}
          search={async (term) =>
            ASSETS.filter((a) =>
              a.label.toLowerCase().includes(term.toLowerCase()),
            )
          }
          emptyMessage="Nenhum ativo do cadastro com esse termo."
        />
      </Field>
    </div>
  );
}

export const BuscaEEscolha: StoryObj = { render: () => <SearchPickerDemo /> };

/** O botão fica na altura dos controles, mesmo quando um campo tem dica embaixo. */
export const CamposComAcao: StoryObj = {
  name: "Campos com ação",
  render: () => (
    <div className="flex flex-wrap items-start gap-3">
      <Field label="Novo identificador" className="w-40">
        <Select defaultValue="isin">
          <option value="isin">ISIN</option>
          <option value="cetip">Código CETIP</option>
        </Select>
      </Field>
      <Field label="Valor" className="w-64" hint="Ex.: BRIMWLCRICW3">
        <TextInput />
      </Field>
      <FieldAction>
        <Button>Acrescentar</Button>
      </FieldAction>
    </div>
  ),
};

function RecurrenceDemo({ initial }: { initial: RecurrenceValue }) {
  const [value, setValue] = useState<RecurrenceValue>(initial);
  return (
    <div className="max-w-xl">
      <RecurrenceFields value={value} onChange={setValue} />
    </div>
  );
}

/** A regra de repetição da Agenda e das tarefas recorrentes. */
export const Recorrencia: StoryObj = {
  render: () => <RecurrenceDemo initial={ONCE} />,
};

export const RecorrenciaTrimestral: StoryObj = {
  render: () => (
    <RecurrenceDemo
      initial={{
        unidade: "mes",
        intervalo: 3,
        ancora: "dias_uteis_apos_periodo",
        deslocamento: 45,
        ajuste: "anterior",
      }}
    />
  ),
};

import type { Meta, StoryObj } from '@storybook/react-vite';

import { DateInput, Field, Select, TextArea, TextInput } from '@/shared/components/ui/Field';

const meta: Meta = { title: 'Componentes/Formulário/Campos' };
export default meta;

export const Campos: StoryObj = {
  render: () => (
    <form className="grid max-w-xl gap-5">
      <Field label="Instrumento" hint="Nome, ISIN ou código CETIP">
        <TextInput placeholder="CRI Exemplo" />
      </Field>
      <Field label="Mesa">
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

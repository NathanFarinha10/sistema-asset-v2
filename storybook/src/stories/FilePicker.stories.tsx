import type { Meta, StoryObj } from "@storybook/react-vite";

import { FilePicker } from "@/shared/components/ui/FilePicker";

const meta = {
  title: "Componentes/Formulário/Escolher arquivo",
  component: FilePicker,
} satisfies Meta<typeof FilePicker>;
export default meta;

type Story = StoryObj<typeof meta>;

/** O botão de escolher arquivo: visível como ação, com o nome do arquivo ao lado. */
export const UmArquivo: Story = {
  name: "Um arquivo",
  args: {
    label: "Arquivo XML do administrador",
    hint: "ANBIMA 4.01 · até 25 MB",
    accept: ".xml",
  },
};

export const VariosArquivos: Story = {
  name: "Vários arquivos",
  args: {
    label: "Arquivos XML",
    hint: "ANBIMA 4.01 · até 25 MB cada",
    accept: ".xml",
    multiple: true,
  },
};

export const Desativado: Story = {
  args: { label: "Arquivo XML do administrador", disabled: true },
};

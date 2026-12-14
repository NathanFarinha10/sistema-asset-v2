import type { Meta, StoryObj } from "@storybook/react-vite";

import { InfoHint } from "@/shared/components/ui/InfoHint";

const meta = {
  title: "Componentes/Dados/Aviso ao passar o mouse",
  component: InfoHint,
  decorators: [
    (Story) => (
      <div className="flex min-h-32 items-start gap-2 p-6 text-body-md text-ink">
        <span>DEBÊNTURE EXEMPLO</span>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof InfoHint>;
export default meta;

type Story = StoryObj<typeof meta>;

/** O "!" que guarda a explicação: ela aparece ao passar o mouse ou ao focar com o teclado. */
export const Atencao: Story = {
  name: "Atenção",
  args: { text: "Sem instrumento no cadastro." },
};

export const Informacao: Story = {
  name: "Informação",
  args: {
    tone: "mute",
    text: "Custo médio de 10,000000 por unidade desde 05/01/2026, partindo do PU da primeira carteira publicada com o ativo.",
  },
};

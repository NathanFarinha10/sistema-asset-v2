import type { Meta, StoryObj } from "@storybook/react-vite";

import { ValidationStatus } from "@/modules/investment/ingestion/components/ValidationStatus";

const meta = {
  title: "Operação/Carteiras",
  component: ValidationStatus,
  args: { state: "valid" },
} satisfies Meta<typeof ValidationStatus>;
export default meta;

type Story = StoryObj<typeof meta>;

export const EstadosDaValidacao: Story = {
  name: "Estados da validação",
  render: () => (
    <div className="flex flex-col items-start gap-3">
      <ValidationStatus state="valid" />
      <ValidationStatus state="warning" />
      <ValidationStatus state="attention" />
      <ValidationStatus state="refused" />
      <ValidationStatus state="failed" />
      <ValidationStatus state="waiting" />
    </div>
  ),
};

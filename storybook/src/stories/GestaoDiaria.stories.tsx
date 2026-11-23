import type { Meta, StoryObj } from "@storybook/react-vite";

import { DailySteps } from "@/modules/investment/ingestion/components/DailySteps";

const meta = {
  title: "Operação/Gestão Diária",
  component: DailySteps,
} satisfies Meta<typeof DailySteps>;
export default meta;

type Story = StoryObj<typeof meta>;
export const Comparacao: Story = { args: { current: 1 } };
export const AguardandoAprovacao: Story = { args: { current: 3 } };
export const Publicada: Story = { args: { current: 5 } };

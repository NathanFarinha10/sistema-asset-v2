import type { Meta, StoryObj } from "@storybook/react-vite";

import { BarChart } from "@/shared/components/ui/BarChart";
import { Card } from "@/shared/components/ui/Card";
import { formatMillions, formatNumber } from "@/shared/utils/format";

const meta: Meta = {
  title: "Componentes/BarChart",
  parameters: { layout: "padded" },
};
export default meta;
type Story = StoryObj;

const tick = (value: number, decimals: number) =>
  `${formatNumber(value / 1_000_000, decimals)} mi`;

const grupos = [
  ["01/26", 12, -4],
  ["02/26", 8, -9],
  ["03/26", 20, -2],
  ["04/26", 0, 0],
  ["05/26", 5, -15],
  ["06/26", 18, -6],
].map(([label, entradas, saidas]) => ({
  label: String(label),
  values: {
    entradas: Number(entradas) * 1_000_000,
    saidas: Number(saidas) * 1_000_000,
  },
}));

export const CaptacaoPorMes: Story = {
  render: () => (
    <Card title="Captação líquida por mês">
      <BarChart
        label="Entradas e saídas de captação, de janeiro a junho de 2026"
        series={[
          { key: "entradas", label: "Entradas" },
          { key: "saidas", label: "Saídas" },
        ]}
        groups={grupos}
        netLabel="Líquida"
        formatTick={tick}
        formatValue={formatMillions}
      />
    </Card>
  ),
};

export const SemCaptacao: Story = {
  render: () => (
    <Card title="Captação líquida por mês">
      <BarChart
        label="Sem captação"
        series={[]}
        groups={[]}
        formatTick={tick}
        formatValue={formatMillions}
      />
    </Card>
  ),
};

import type { Meta, StoryObj } from "@storybook/react-vite";

import { Card } from "@/shared/components/ui/Card";
import { DualAxisChart } from "@/shared/components/ui/DualAxisChart";
import { formatCurrency, formatNumber } from "@/shared/utils/format";

const meta: Meta = {
  title: "Componentes/DualAxisChart",
  parameters: { layout: "padded" },
};
export default meta;
type Story = StoryObj;

const dias = Array.from({ length: 40 }, (_, i) => {
  const mes = String(1 + Math.floor(i / 4)).padStart(2, "0");
  const dia = String(1 + (i % 4) * 7).padStart(2, "0");
  return `2026-${mes}-${dia}`;
});

export const PlECota: Story = {
  render: () => (
    <Card title="Patrimônio líquido e cota patrimonial">
      <DualAxisChart
        label="PL e cota patrimonial, de janeiro a outubro de 2026"
        points={dias.map((data, i) => ({
          data,
          left: 20_000_000 + i * 400_000 + (i % 5) * 300_000,
          right: 0.9 + i * 0.004 + (i % 7) * 0.002,
        }))}
        left={{
          label: "PL",
          formatTick: (value, decimals) =>
            `${formatNumber(value / 1_000_000, decimals)} mi`,
          formatValue: formatCurrency,
        }}
        right={{
          label: "Cota patrimonial",
          formatTick: (value, decimals) => formatNumber(value, decimals),
          formatValue: (value) => formatNumber(value, 8),
        }}
      />
    </Card>
  ),
};

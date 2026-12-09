import type { Meta, StoryObj } from "@storybook/react-vite";

import { Card } from "@/shared/components/ui/Card";
import { StackedAreaChart } from "@/shared/components/ui/StackedAreaChart";
import { formatMillions, formatNumber } from "@/shared/utils/format";

const meta: Meta = {
  title: "Componentes/StackedAreaChart",
  parameters: { layout: "padded" },
};
export default meta;
type Story = StoryObj;

const tick = (value: number, decimals: number) =>
  `${formatNumber(value / 1_000_000, decimals)} mi`;

const months = [
  "2026-01-31",
  "2026-02-28",
  "2026-03-31",
  "2026-04-30",
  "2026-05-31",
  "2026-06-30",
  "2026-07-31",
  "2026-08-31",
  "2026-09-30",
];

const composicao = months.map((data, i) => ({
  data,
  values: {
    reais: 280_000_000 + i * 8_000_000,
    credito: 40_000_000 + i * 3_000_000,
    multi: 30_000_000 + i * 1_000_000,
    acoes: 8_000_000,
  },
}));

export const ComposicaoPorClasseDeAtivo: Story = {
  render: () => (
    <Card title="Composição por classe de ativo">
      <StackedAreaChart
        label="Exposição por classe de ativo, de janeiro a setembro de 2026"
        monthly
        series={[
          { key: "reais", label: "Ativos reais" },
          { key: "credito", label: "Crédito privado" },
          { key: "multi", label: "Multiestratégia" },
          { key: "acoes", label: "Ações" },
        ]}
        points={composicao}
        formatTick={tick}
        formatValue={formatMillions}
      />
    </Card>
  ),
};

export const ComTotalNaDica: Story = {
  render: () => (
    <Card title="AUM por gestora">
      <StackedAreaChart
        label="AUM por gestora"
        monthly
        showTotal
        totalLabel="AUM"
        series={[
          { key: "a", label: "High Asset" },
          { key: "b", label: "High Gestão" },
        ]}
        points={months.map((data, i) => ({
          data,
          values: {
            a: 200_000_000 + i * 9_000_000,
            b: 150_000_000 + i * 6_000_000,
          },
        }))}
        formatTick={tick}
        formatValue={formatMillions}
      />
    </Card>
  ),
};

export const SemPontos: Story = {
  render: () => (
    <Card title="Sem pontos">
      <StackedAreaChart
        label="Sem pontos"
        series={[]}
        points={[]}
        formatTick={tick}
        formatValue={formatMillions}
      />
    </Card>
  ),
};

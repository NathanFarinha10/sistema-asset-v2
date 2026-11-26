import type { Meta, StoryObj } from "@storybook/react-vite";

import { Card } from "@/shared/components/ui/Card";
import {
  MultiLineChart,
  type LineSeries,
} from "@/shared/components/ui/MultiLineChart";
import { formatNumber } from "@/shared/utils/format";

const meta: Meta = {
  title: "Componentes/MultiLineChart",
  parameters: { layout: "padded" },
};
export default meta;

const percent = (value: number) => `${formatNumber(value, 2)}%`;
const tick = (value: number, decimals: number) =>
  `${formatNumber(value, decimals)}%`;

const month = (index: number) => {
  const year = 2025 + Math.floor(index / 12);
  return `${year}-${String((index % 12) + 1).padStart(2, "0")}-01`;
};

const IPCA = [5.3, 5.2, 5.1, 5.0, 4.9, 4.8, 4.8, 4.7, 4.7, 4.65, 4.63].map(
  (value, i) => ({ data: month(i + 1), value }),
);
const IGPM = [4.2, 4.0, 3.8, 3.4, 3.1, 2.9, 3.0, 3.2, 3.4, 3.6, 3.9].map(
  (value, i) => ({ data: month(i + 1), value }),
);

const inflacao: LineSeries[] = [
  { key: "ipca", label: "IPCA 12 meses", tone: "primary", points: IPCA },
  { key: "igpm", label: "IGP-M 12 meses", tone: "gold", points: IGPM },
  {
    key: "ipca-focus",
    label: "IPCA, projeção do Focus",
    tone: "primary",
    projection: true,
    points: [
      { data: "2025-12-01", value: 5.2 },
      { data: "2026-12-01", value: 5.11 },
    ],
  },
];

const degraus: LineSeries[] = [
  {
    key: "selic",
    label: "Selic meta",
    tone: "primary",
    step: true,
    points: [
      { data: "2025-01-02", value: 12.25 },
      { data: "2025-03-20", value: 14.25 },
      { data: "2025-06-19", value: 15 },
      { data: "2026-03-19", value: 14.5 },
      { data: "2026-11-26", value: 13.75 },
    ],
  },
  {
    key: "cdi",
    label: "CDI acumulado em 12 meses",
    tone: "gold",
    points: Array.from({ length: 24 }, (_, i) => ({
      data: `${2025 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}-15`,
      value: 12.2 + i * 0.1,
    })),
  },
  {
    key: "selic-focus",
    label: "Selic, projeção do Focus",
    tone: "primary",
    projection: true,
    points: [
      { data: "2026-12-31", value: 13.75 },
      { data: "2027-12-31", value: 12.75 },
    ],
  },
];

/** Três séries mensais: duas realizadas e uma projeção tracejada com um ponto por ano. */
export const Inflacao: StoryObj = {
  name: "Inflação em 12 meses, com a projeção",
  render: () => (
    <Card title="Inflação">
      <MultiLineChart
        series={inflacao}
        label="IPCA e IGP-M acumulados em 12 meses"
        formatTick={tick}
        formatValue={percent}
        monthly
      />
    </Card>
  ),
};

/** Uma série em degraus (a taxa muda na data da decisão) ao lado de uma contínua. */
export const JurosEmDegraus: StoryObj = {
  name: "Selic em degraus ao lado do CDI",
  render: () => (
    <Card title="Juros">
      <MultiLineChart
        series={degraus}
        label="Selic meta e CDI acumulado em 12 meses"
        formatTick={tick}
        formatValue={percent}
      />
    </Card>
  ),
};

export const SemPontos: StoryObj = {
  name: "Sem pontos no período",
  render: () => (
    <Card title="Vazio">
      <MultiLineChart
        series={[{ key: "x", label: "Série", tone: "primary", points: [] }]}
        label="Sem dados"
        formatTick={tick}
        formatValue={percent}
      />
    </Card>
  ),
};

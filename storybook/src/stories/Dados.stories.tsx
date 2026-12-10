import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";

import { BarList } from "@/shared/components/ui/BarList";
import { Card } from "@/shared/components/ui/Card";
import { DataTable } from "@/shared/components/ui/DataTable";
import { FiguresBand } from "@/shared/components/ui/FiguresBand";
import { ExampleBadge, Pill } from "@/shared/components/ui/Pill";
import { ProvenanceDrawer } from "@/shared/components/ui/ProvenanceDrawer";
import { StatusSeal } from "@/shared/components/ui/StatusSeal";
import { SubTabs, Tabs } from "@/shared/components/ui/Tabs";
import { TimeSeriesChart } from "@/shared/components/ui/TimeSeriesChart";
import {
  formatCurrency,
  formatNumber,
  formatPercent,
} from "@/shared/utils/format";

const meta: Meta = { title: "Componentes/Dados" };
export default meta;

export const CartoesEEtiquetas: StoryObj = {
  name: "Card, Pill e StatusSeal",
  render: () => (
    <div className="grid gap-4 md:grid-cols-3">
      <Card title="Cartão" description="Branco, borda fina, sombra de nível 1.">
        <div className="flex flex-wrap gap-2">
          <Pill>Crédito privado</Pill>
          <Pill tone="gold">Destaque</Pill>
          <Pill tone="overdue">Atrasado</Pill>
          <Pill tone="tag">Crédito</Pill>
          <ExampleBadge />
        </div>
      </Card>
      <Card
        tone="cream"
        title="Faixa creme"
        description="Contexto que muda a leitura."
      />
      <Card
        tone="featured"
        title="Destaque escuro"
        description="Um por tela, no máximo."
      >
        <p className="tnum text-figure-xl">R$ 467,8 mi</p>
      </Card>
      <Card title="Estado do dado" className="md:col-span-3">
        <div className="flex flex-wrap gap-2">
          <StatusSeal status="official" />
          <StatusSeal status="managerial" />
          <StatusSeal status="estimated" />
          <StatusSeal status="manual" />
          <StatusSeal status="break" />
          <StatusSeal status="official" compact />
          <StatusSeal status="break" compact />
        </div>
      </Card>
    </div>
  ),
};

export const FaixaDeNumerosCompacta: StoryObj = {
  name: "FiguresBand compacta",
  render: () => (
    <FiguresBand
      compact
      figures={[
        { label: "Em andamento", value: "3" },
        { label: "PL-alvo em aberto", value: "R$ 55,0 mi" },
        { label: "Concluídas", value: "0", context: "R$ 0,0 mi" },
        { label: "Em Estruturação", value: "1", context: "R$ 10,0 mi" },
      ]}
    />
  ),
};

export const FaixaDeNumeros: StoryObj = {
  name: "FiguresBand",
  render: () => (
    <FiguresBand
      figures={[
        {
          label: "PL",
          value: "R$ 128,4 mi",
          context: "em 30/09/2026",
          status: "official",
        },
        {
          label: "Cota",
          value: "1,284 312",
          context: "gerencial 1,284 290",
          status: "managerial",
        },
        { label: "Retorno no mês", value: "+1,12%", context: "CDI 0,87%" },
        {
          label: "Retorno em 12 meses",
          value: "-2,40%",
          context: "sinal, não cor",
        },
        { label: "Liquidez D+5", value: "34,0%", status: "estimated" },
      ]}
    />
  ),
};

interface ExampleRow {
  id: string;
  name: string;
  assetClass: string;
  value: number;
  monthReturn: number;
}

const ROWS: ExampleRow[] = Array.from({ length: 1000 }, (_, index) => ({
  id: `ativo-${index + 1}`,
  name: `Ativo Exemplo ${String(index + 1).padStart(4, "0")}`,
  assetClass: index % 2 === 0 ? "Crédito privado" : "Renda fixa e caixa",
  value: 1_000_000 + index * 7_315.5,
  monthReturn: ((index % 7) - 3) / 100,
}));

export const TabelaDeDados: StoryObj = {
  name: "DataTable (1.000 linhas, virtualizada)",
  render: () => {
    const [selected, setSelected] = useState<string | undefined>("ativo-3");
    return (
      <DataTable
        caption="Ativos de exemplo"
        rows={ROWS}
        getRowKey={(row) => row.id}
        selectedKey={selected}
        onRowClick={(row) => setSelected(row.id)}
        maxHeight={420}
        columns={[
          { key: "name", header: "Ativo", render: (row) => row.name },
          {
            key: "assetClass",
            header: "Classe de ativo",
            render: (row) => row.assetClass,
          },
          {
            key: "value",
            header: "Valor",
            numeric: true,
            render: (row) => formatCurrency(row.value),
            total: "R$ 4.653.882.500,00",
          },
          {
            key: "monthReturn",
            header: "Mês",
            numeric: true,
            render: (row) => formatPercent(row.monthReturn, 2, true),
          },
          { key: "empty", header: "Rating", render: () => null },
        ]}
      />
    );
  },
};

export const TabelaVazia: StoryObj = {
  name: "DataTable vazia",
  render: () => (
    <DataTable<ExampleRow>
      rows={[]}
      getRowKey={(row) => row.id}
      emptyMessage="Nenhum ativo nesta busca; mude a busca."
      columns={[{ key: "name", header: "Ativo", render: (row) => row.name }]}
    />
  ),
};

export const Abas: StoryObj = {
  name: "Tabs e SubTabs",
  render: () => (
    <div className="flex flex-col gap-4">
      <Tabs
        label="Abas da entidade"
        activeId="carteira"
        items={[
          "Panorama",
          "Carteira",
          "Análise",
          "Resultados",
          "Risco",
          "Governança",
          "Cadastro",
        ].map((label) => ({
          id: label === "Análise" ? "analise" : label.toLowerCase(),
          label,
          href: "#",
        }))}
      />
      <SubTabs
        label="Sub-abas de Carteira"
        activeId="posicao"
        items={[
          { id: "posicao", label: "Posição do dia", href: "#" },
          { id: "extrato", label: "Extrato", href: "#" },
          { id: "passivo", label: "Passivo", href: "#" },
        ]}
      />
    </div>
  ),
};

export const Proveniencia: StoryObj = {
  name: "ProvenanceDrawer",
  render: () => {
    const [open, setOpen] = useState(true);
    return (
      <>
        <StatusSeal status="break" onClick={() => setOpen(true)} />
        <ProvenanceDrawer
          open={open}
          onClose={() => setOpen(false)}
          figureLabel="PL do Fundo Exemplo FIM"
          value="R$ 128,4 mi"
          status="break"
          entries={[
            { label: "Fonte", value: "XML ANBIMA do administrador (exemplo)" },
            { label: "Arquivo", value: "carteira_exemplo_20260930.xml" },
            { label: "Recebido em", value: "01/10/2026 08:42" },
            {
              label: "Regra",
              value: "PL = ativos − passivos (métrica pl-fundo v1)",
            },
            { label: "Corrigido por", value: "—" },
          ]}
          pendingLink="Quebra aberta: diferença de R$ 12.400,00 contra o livro."
        />
      </>
    );
  },
};

export const ListaDeParticipacoes: StoryObj = {
  render: () => (
    <div className="max-w-md">
      <Card title="Exposição por classe de ativo">
        <BarList
          label="Exposição por classe de ativo"
          items={[
            {
              key: "real-estate",
              label: "Ativos reais",
              value: formatCurrency(377_863_532.69),
              pct: 77,
            },
            {
              key: "credito",
              label: "Crédito privado",
              value: formatCurrency(66_117_738.79),
              pct: 13.5,
            },
            {
              key: "rv",
              label: "Renda variável e fundos",
              value: formatCurrency(43_159_251.95),
              pct: 8.8,
            },
            {
              key: "rf",
              label: "Renda fixa e caixa",
              value: formatCurrency(3_858_844.82),
              pct: 0.8,
            },
          ]}
        />
      </Card>
    </div>
  ),
};

// Uma série diária de um ano, com um degrau no meio (captação) e uma queda (pagamento ao cotista).
const SERIE = Array.from({ length: 260 }, (_, i) => {
  const day = new Date(Date.UTC(2025, 8, 1) + i * 86_400_000)
    .toISOString()
    .slice(0, 10);
  const pl =
    (i < 120 ? 5_500_000 : 19_500_000) + i * 9_000 - (i > 200 ? 2_000_000 : 0);
  const cota = 1 + i * 0.0006 - (i > 200 ? 0.15 : 0);
  return { data: day, pl, cota };
});

export const SerieNoTempo: StoryObj = {
  name: "TimeSeriesChart: PL em área, com a cota na dica",
  render: () => (
    <div className="bg-canvas-soft p-8">
      <Card title="Patrimônio líquido">
        <TimeSeriesChart
          points={SERIE.map((p) => ({
            data: p.data,
            value: p.pl,
            extra: p.cota,
          }))}
          label="PL de exemplo"
          area
          formatTick={(value) =>
            value === 0 ? "0" : `${formatNumber(value / 1_000_000, 1)} mi`
          }
          formatValue={formatCurrency}
          valueLabel="PL"
          extraLabel="Cota patrimonial"
          formatExtra={(value) => formatNumber(value, 8)}
        />
      </Card>
    </div>
  ),
};

import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";

import { FactList, PanelSection } from "@/shared/components/ui/FactList";
import { FilterChips } from "@/shared/components/ui/FilterChips";
import { PendencyTags } from "@/shared/components/ui/PendencyTags";
import { SearchBox } from "@/shared/components/ui/SearchBox";

const meta: Meta = { title: "Componentes/Dados/Filtros de lista" };
export default meta;

type Issue = "com_pendencia" | "sem_identificador" | "uniao_pendente" | "todos";

function ChipsDemo() {
  const [value, setValue] = useState<Issue>("com_pendencia");
  return (
    <FilterChips<Issue>
      label="Filtrar por pendência"
      value={value}
      onChange={setValue}
      options={[
        { id: "com_pendencia", label: "Com pendência", count: 81 },
        { id: "sem_identificador", label: "Sem identificador", count: 50 },
        { id: "uniao_pendente", label: "União a decidir", count: 15 },
        { id: "todos", label: "Todos" },
      ]}
    />
  );
}

export const Pilulas: StoryObj = {
  name: "Pílulas de filtro",
  render: () => <ChipsDemo />,
};

export const Busca: StoryObj = {
  render: () => (
    <SearchBox
      initial=""
      onSubmit={() => undefined}
      hint="Nome, ISIN, código CETIP ou ticker"
      placeholder="Ex.: HABT11, BRIMWLCRICW3"
    />
  ),
};

export const Pendencias: StoryObj = {
  name: "Pendências",
  render: () => (
    <PendencyTags
      labels={["Sem identificador", "União a decidir", "Cota sem CNPJ"]}
    />
  ),
};

export const Ficha: StoryObj = {
  name: "Ficha do painel",
  render: () => (
    <div className="max-w-xl">
      <PanelSection title="Quem é">
        <FactList
          items={[
            ["Categoria", "Cota de FII"],
            ["Classe de ativo", "Ativos reais"],
            [
              "Emissor (CNPJ)",
              <span key="cnpj" className="tnum">
                41.778.415/0001-78
              </span>,
            ],
            ["Ticker", null],
          ]}
        />
      </PanelSection>
    </div>
  ),
};

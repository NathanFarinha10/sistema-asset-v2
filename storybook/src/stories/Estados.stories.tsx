import type { Meta, StoryObj } from "@storybook/react-vite";

import { Button } from "@/shared/components/ui/Button";
import { DraftCard } from "@/shared/components/ui/DraftCard";
import {
  EmptyState,
  ErrorState,
  LoadingSkeleton,
  NoPermission,
  PartialDataBanner,
} from "@/shared/components/ui/States";

const meta: Meta = { title: "Componentes/Estados" };
export default meta;

export const Carregando: StoryObj = { render: () => <LoadingSkeleton /> };

export const Rascunho: StoryObj = {
  name: "DraftCard (página em rascunho)",
  render: () => (
    <DraftCard content="Fundo, classes e subclasses da 175; prestadores; taxas; prazos; gestora" />
  ),
};

export const Vazio: StoryObj = {
  render: () => (
    <EmptyState
      title="Nenhum fundo nesta mesa"
      action={<Button>Ver todas as mesas</Button>}
    >
      Troque a mesa no topo para ver os fundos de outra mesa.
    </EmptyState>
  ),
};

export const DadoParcial: StoryObj = {
  render: () => (
    <PartialDataBanner>3 fundos sem carteira em 30/09/2026.</PartialDataBanner>
  ),
};

export const SemPermissao: StoryObj = {
  render: () => (
    <NoPermission
      missing="escopo sobre o Fundo Exemplo FIM"
      grantedBy="Gestão"
    />
  ),
};

export const Erro: StoryObj = {
  render: () => (
    <ErrorState
      code="INGESTION_LAYOUT_UNKNOWN"
      action={<Button>Tentar de novo</Button>}
    >
      O arquivo tem um leiaute que o leitor não conhece. Ele virou pendência em
      Atividades.
    </ErrorState>
  ),
};

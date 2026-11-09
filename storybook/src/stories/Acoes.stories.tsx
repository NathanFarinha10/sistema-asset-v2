import type { Meta, StoryObj } from "@storybook/react-vite";
import { Plus } from "lucide-react";
import { useState } from "react";

import { Button } from "@/shared/components/ui/Button";
import { Modal } from "@/shared/components/ui/Modal";
import { SidePanel } from "@/shared/components/ui/SidePanel";

const meta: Meta<typeof Button> = {
  title: "Componentes/Ações/Button",
  component: Button,
  args: { children: "Nova boleta", variant: "primary", size: "md" },
  argTypes: {
    variant: {
      control: "inline-radio",
      options: ["primary", "secondary", "ghost", "destructive"],
    },
    size: { control: "inline-radio", options: ["sm", "md"] },
  },
};
export default meta;
type Story = StoryObj<typeof Button>;

export const Playground: Story = {};

export const Variantes: Story = {
  render: () => (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="primary" icon={<Plus size={16} />}>
          Nova boleta
        </Button>
        <Button variant="secondary">Exportar</Button>
        <Button variant="ghost">Cancelar</Button>
        <Button variant="destructive">Excluir</Button>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="primary" size="sm">
          Pequeno
        </Button>
        <Button variant="secondary" size="sm">
          Pequeno
        </Button>
        <Button variant="primary" disabled title="Em construção">
          Desativado
        </Button>
      </div>
      <p className="text-caption text-ink-mute">
        Uma ação primária por tela. O destrutivo só aparece dentro de uma
        confirmação.
      </p>
    </div>
  ),
};

export const ModalDeConfirmacao: StoryObj = {
  name: "Modal",
  render: () => {
    const [open, setOpen] = useState(true);
    return (
      <>
        <Button onClick={() => setOpen(true)}>Abrir modal</Button>
        <Modal
          open={open}
          onClose={() => setOpen(false)}
          title="Estornar lançamento"
          subtitle="O estorno é registrado; nada é apagado."
          footer={
            <>
              <Button variant="ghost" onClick={() => setOpen(false)}>
                Cancelar
              </Button>
              <Button variant="destructive" onClick={() => setOpen(false)}>
                Estornar
              </Button>
            </>
          }
        >
          <p className="text-body-md text-ink">
            Confirme o motivo do estorno antes de seguir.
          </p>
        </Modal>
      </>
    );
  },
};

export const PainelDeFluxo: StoryObj = {
  name: "SidePanel (fluxo guiado)",
  render: () => {
    const [open, setOpen] = useState(true);
    return (
      <>
        <Button onClick={() => setOpen(true)}>Abrir fluxo</Button>
        <SidePanel
          open={open}
          onClose={() => setOpen(false)}
          title="Boleta e rateio"
          steps={[
            "Ordem-mãe",
            "Execuções",
            "Regra de rateio",
            "Conferência por fundo",
          ]}
          currentStep={1}
          footer={
            <>
              <Button variant="ghost" onClick={() => setOpen(false)}>
                Fechar
              </Button>
              <Button variant="primary" disabled>
                Continuar
              </Button>
            </>
          }
        >
          <p className="text-body-md text-ink-mute">Conteúdo do passo.</p>
        </SidePanel>
      </>
    );
  },
};

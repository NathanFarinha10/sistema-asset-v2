import type { Meta, StoryObj } from "@storybook/react-vite";
import { Plus } from "lucide-react";
import { useState } from "react";

import { Button } from "@/shared/components/ui/Button";
import { Modal } from "@/shared/components/ui/Modal";
import { Pill } from "@/shared/components/ui/Pill";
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

export const LinkComCaraDeBotao: Story = {
  name: "ButtonLink",
  render: () => (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <ButtonLink href="#cadastro" variant="secondary" size="sm">
          Editar cadastro
        </ButtonLink>
        <ButtonLink href="#cadastro" variant="primary">
          Abrir ficha
        </ButtonLink>
        <ButtonLink href="#cadastro" variant="ghost" size="sm">
          Ver no cadastro
        </ButtonLink>
      </div>
      <p className="text-caption text-ink-mute">
        O que leva a outra tela é link com a cara do botão, não botão que
        navega.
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

/** Um item aberto sobre a lista: etiquetas sob o título e uma só ação principal no rodapé. */
export const PainelDeItem: StoryObj = {
  name: "SidePanel (item com etiquetas)",
  render: () => {
    const [open, setOpen] = useState(true);
    return (
      <>
        <Button onClick={() => setOpen(true)}>Abrir item</Button>
        <SidePanel
          open={open}
          onClose={() => setOpen(false)}
          title="Cobrar o arquivo do administrador"
          subtitle={
            <>
              <Pill>Em andamento</Pill>
              <Pill>Prioridade alta</Pill>
              <Pill tone="overdue">Atrasado · prazo 24/11/2026</Pill>
            </>
          }
          footer={
            <div className="flex w-full items-center justify-between gap-2">
              <Button variant="ghost" size="sm">
                Devolver à fila
              </Button>
              <Button variant="primary">Resolver</Button>
            </div>
          }
        >
          <p className="text-body-md text-ink-secondary">
            O arquivo de 24/11 não chegou até as 18h.
          </p>
        </SidePanel>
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

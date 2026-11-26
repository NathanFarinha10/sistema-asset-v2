import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";

import { ActionModal } from "@/shared/components/ui/ActionModal";
import { Button } from "@/shared/components/ui/Button";
import { Field, TextArea, TextInput } from "@/shared/components/ui/Field";

const meta: Meta = {
  title: "Componentes/ActionModal",
  parameters: { layout: "fullscreen" },
};
export default meta;

/** O envoltório dos modais de escrita: um botão primário, o erro em `role="alert"` e o resultado. */
function Demo({ result }: { result: "fecha" | "mensagem" | "erro" }) {
  const [open, setOpen] = useState(true);
  const [reason, setReason] = useState("");
  return (
    <div className="p-8">
      <Button onClick={() => setOpen(true)}>Abrir</Button>
      {open ? (
        <ActionModal
          title="Registrar lançamento"
          subtitle="Exemplo de escrita com motivo."
          submitLabel="Registrar"
          onClose={() => setOpen(false)}
          onDone={() => undefined}
          onSubmit={async () => {
            if (result === "erro")
              throw new Error("O valor tem de ser maior que zero.");
            if (result === "mensagem") {
              return {
                message:
                  "Pedido aberto. Ele aguarda a aprovação de outra pessoa.",
              };
            }
          }}
        >
          <Field label="Valor (R$)">
            <TextInput className="tnum" inputMode="decimal" />
          </Field>
          <Field label="Motivo" hint="Pelo menos 5 caracteres.">
            <TextArea
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          </Field>
        </ActionModal>
      ) : null}
    </div>
  );
}

export const FechaAoConcluir: StoryObj = {
  name: "Fecha ao concluir",
  render: () => <Demo result="fecha" />,
};
export const ComMensagem: StoryObj = {
  name: "Fica aberto com a mensagem (segundo olho)",
  render: () => <Demo result="mensagem" />,
};
export const ComErro: StoryObj = {
  name: "Erro no próprio modal",
  render: () => <Demo result="erro" />,
};

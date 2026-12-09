import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";

import { DeleteRecord } from "@/shared/components/ui/DeleteRecord";

const meta: Meta = {
  title: "Componentes/DeleteRecord",
  parameters: { layout: "fullscreen" },
};
export default meta;

/** Exclusão lógica de cadastro duplicado: botão, confirmação com motivo e erro no próprio modal. */
function Demo({ fails }: { fails?: boolean }) {
  const [deleted, setDeleted] = useState(false);
  return (
    <div className="flex flex-col items-start gap-3 p-8">
      {deleted ? (
        <p role="status" className="text-body-md text-success">
          Cadastro excluído.
        </p>
      ) : (
        <DeleteRecord
          noun="a oportunidade"
          name="Fundo Exemplo FIDC"
          consequence="A atividade da fila e o fundo em estruturação em andamento são cancelados."
          onDelete={async () => {
            if (fails) throw new Error("Não foi possível excluir o cadastro.");
          }}
          onDeleted={() => setDeleted(true)}
        />
      )}
    </div>
  );
}

export const Padrao: StoryObj = {
  name: "Botão e confirmação com motivo",
  render: () => <Demo />,
};
export const ComErro: StoryObj = {
  name: "Erro no próprio modal",
  render: () => <Demo fails />,
};

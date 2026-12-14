import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";

import { RichTextEditor } from "@/shared/components/ui/RichTextEditor";
import { RichTextView } from "@/shared/components/ui/RichTextView";

const meta = {
  title: "Componentes/Formulário/Texto livre",
  component: RichTextEditor,
} satisfies Meta<typeof RichTextEditor>;
export default meta;

type Story = StoryObj<typeof meta>;

/** Um documento de exemplo: título, parágrafo, lista, tabela e fórmula. */
const SAMPLE = JSON.stringify({
  type: "doc",
  content: [
    {
      type: "heading",
      attrs: { level: 1 },
      content: [{ type: "text", text: "Pauta da reunião de 15/12/2026" }],
    },
    {
      type: "paragraph",
      content: [
        { type: "text", text: "O comitê vai deliberar sobre as operações abaixo. " },
        { type: "text", marks: [{ type: "bold" }], text: "Leitura prévia obrigatória" },
        { type: "text", text: " dos materiais enviados." },
      ],
    },
    {
      type: "bulletList",
      content: [
        {
          type: "listItem",
          content: [
            { type: "paragraph", content: [{ type: "text", text: "Compra de CRI senior" }] },
          ],
        },
        {
          type: "listItem",
          content: [
            { type: "paragraph", content: [{ type: "text", text: "Venda parcial da cota do FII" }] },
          ],
        },
      ],
    },
    {
      type: "table",
      content: [
        {
          type: "tableRow",
          content: [
            { type: "tableHeader", content: [{ type: "paragraph", content: [{ type: "text", text: "Ativo" }] }] },
            { type: "tableHeader", content: [{ type: "paragraph", content: [{ type: "text", text: "Valor máximo" }] }] },
          ],
        },
        {
          type: "tableRow",
          content: [
            { type: "tableCell", content: [{ type: "paragraph", content: [{ type: "text", text: "CRI Alfa" }] }] },
            { type: "tableCell", content: [{ type: "paragraph", content: [{ type: "text", text: "R$ 2.500.000,00" }] }] },
          ],
        },
      ],
    },
    {
      type: "paragraph",
      content: [
        { type: "text", text: "O limite de concentração é " },
        { type: "inlineMath", attrs: { latex: "\\frac{\\text{posição}}{\\text{PL}} \\leq 5\\%" } },
        { type: "text", text: "." },
      ],
    },
    { type: "blockMath", attrs: { latex: "\\sum_{i=1}^{n} w_i r_i" } },
  ],
});

function Controlled({ initial }: { initial: string | null }) {
  const [value, setValue] = useState<string | null>(initial);
  return (
    <div className="flex flex-col gap-4">
      <RichTextEditor
        label="Pauta"
        value={value}
        onChange={setValue}
        placeholder="Escreva a pauta da reunião…"
      />
      <details className="text-caption text-ink-mute">
        <summary>Documento guardado (JSON)</summary>
        <pre className="overflow-x-auto">{value ?? "null"}</pre>
      </details>
    </div>
  );
}

/** Editor vazio: a barra, a folha e o texto cinza de apoio. */
export const Vazio: Story = {
  args: { label: "Pauta", value: null, onChange: () => {} },
  render: () => <Controlled initial={null} />,
};

/** Com conteúdo: título, lista, tabela e fórmulas. Clique numa fórmula para editá-la. */
export const ComConteudo: Story = {
  name: "Com conteúdo",
  args: { label: "Pauta", value: SAMPLE, onChange: () => {} },
  render: () => <Controlled initial={SAMPLE} />,
};

/** Texto simples antigo (sem formatação) abre como parágrafos. */
export const TextoSimplesAntigo: Story = {
  name: "Texto simples antigo",
  args: { label: "Pauta", value: null, onChange: () => {} },
  render: () => (
    <Controlled initial={"Aprovação da compra do CRI Alfa.\nAcompanhamento do caixa do fundo."} />
  ),
};

export const Desativado: Story = {
  args: { label: "Pauta", value: SAMPLE, onChange: () => {}, disabled: true },
};

/** Só leitura: o mesmo documento, para a ata fechada e para a página de impressão. */
export const SomenteLeitura: Story = {
  name: "Somente leitura",
  args: { label: "Pauta", value: SAMPLE, onChange: () => {} },
  render: () => (
    <div className="mx-auto max-w-4xl border border-hairline bg-canvas px-10 py-8 shadow-level-1">
      <RichTextView value={SAMPLE} />
    </div>
  ),
};

import type { Meta, StoryObj } from "@storybook/react-vite";

const meta: Meta = {
  title: "Fundamentos/Tokens",
  parameters: { layout: "fullscreen" },
};
export default meta;

const COLOR_GROUPS: { title: string; tokens: string[] }[] = [
  {
    title: "Marca e acento",
    tokens: [
      "primary",
      "primary-press",
      "primary-hover",
      "primary-soft",
      "primary-subdued",
      "brand-dark",
      "gold",
      "gold-ink",
      "gold-subdued",
      "sunset",
      "asset",
      "investment",
      "wealth",
    ],
  },
  {
    title: "Superfícies e texto",
    tokens: [
      "canvas",
      "canvas-soft",
      "canvas-cream",
      "hairline",
      "hairline-input",
      "ink",
      "ink-heading",
      "ink-secondary",
      "ink-mute",
      "on-primary",
    ],
  },
  {
    title: "Semântica",
    tokens: [
      "success",
      "success-subdued",
      "overdue",
      "overdue-subdued",
      "destructive",
      "destructive-subdued",
    ],
  },
];

export const Cores: StoryObj = {
  render: () => (
    <div className="flex flex-col gap-8 bg-canvas-soft p-8">
      {COLOR_GROUPS.map((group) => (
        <section key={group.title}>
          <h2 className="mb-3 text-heading-md text-ink-heading">
            {group.title}
          </h2>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
            {group.tokens.map((token) => (
              <div
                key={token}
                className="overflow-hidden rounded-md border border-hairline"
              >
                <div
                  className="h-14"
                  style={{ background: `var(--color-${token})` }}
                />
                <div className="bg-canvas px-2 py-1.5 text-caption text-ink">
                  {token}
                </div>
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  ),
};

// Classes escritas por extenso: o Tailwind só gera o que encontra literalmente no código.
const TYPE_TOKENS = [
  ["display-xl", "text-display-xl", "Plataforma de investimentos"],
  ["display-lg", "text-display-lg", "Fundo Exemplo FIM"],
  ["display-md", "text-display-md", "Título de tela"],
  ["figure-xl", "text-figure-xl tnum", "R$ 467,8 mi"],
  ["heading-lg", "text-heading-lg", "Título de cartão grande"],
  ["heading-md", "text-heading-md", "Título de cartão e de faixa"],
  ["body-lg", "text-body-lg", "Texto explicativo da página."],
  ["body-md", "text-body-md", "Corpo padrão da interface."],
  ["body-tabular", "text-body-tabular tnum", "1.234.567,89"],
  ["caption", "text-caption", "Legenda, ajuda, etiqueta"],
] as const;

export const Tipografia: StoryObj = {
  render: () => (
    <div className="flex flex-col gap-5 bg-canvas p-8">
      {TYPE_TOKENS.map(([token, className, sample]) => (
        <div
          key={token}
          className="flex items-baseline gap-6 border-b border-hairline pb-3"
        >
          <span className="w-32 shrink-0 text-caption text-ink-mute">
            {token}
          </span>
          <span className={`${className} text-ink-heading`}>{sample}</span>
        </div>
      ))}
      <div className="flex items-baseline gap-6 border-b border-hairline pb-3">
        <span className="w-32 shrink-0 text-caption text-ink-mute">
          micro-cap
        </span>
        <span className="micro-cap text-ink-mute">Rótulo de número</span>
      </div>
      <div className="flex items-baseline gap-6">
        <span className="w-32 shrink-0 text-caption text-ink-mute">
          document-title
        </span>
        <span className="font-document text-document-title text-ink-heading">
          Ata do comitê
        </span>
      </div>
    </div>
  ),
};

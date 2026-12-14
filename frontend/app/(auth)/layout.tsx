import { AtmosphericBand } from '@/shared/components/ui/AtmosphericBand';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-canvas-soft p-4 md:p-8">
      {/* Faixa atmosférica: o login é um dos dois lugares onde ela aparece (DESIGN.md). */}
      <AtmosphericBand className="shrink-0">
        <div className="flex flex-col gap-2 py-6">
          <span className="text-body-md font-semibold tracking-[0.2em]">HIGHPAR</span>
          <h1 className="text-display-xl">Plataforma de investimentos</h1>
          <p className="max-w-xl text-body-lg opacity-80">
            O registro de investimentos da gestora: carteiras, operação, risco e backoffice num
            lugar só.
          </p>
        </div>
      </AtmosphericBand>

      <main className="flex flex-1 items-start justify-center py-10">
        <div className="w-full max-w-md rounded-xl border border-hairline bg-canvas px-8 py-10 shadow-level-2">
          {children}
        </div>
      </main>

      <footer className="text-center text-caption text-ink-mute">
        © 2026 Highpar. Uso interno.
      </footer>
    </div>
  );
}

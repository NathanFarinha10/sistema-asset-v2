import type { PillTone } from '@/shared/components/ui/Pill';

export const instant = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

export const errorText = (error: unknown, fallback: string) =>
  error instanceof Error ? error.message : fallback;

export const VALIDITY_TONES: Record<string, PillTone> = {
  vencido: 'overdue',
  a_vencer: 'gold',
  vigente: 'neutral',
  sem_validade: 'tag',
};

export function ErrorLine({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="text-body-md text-destructive">
      {message}
    </p>
  );
}

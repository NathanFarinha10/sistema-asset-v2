import { Button } from '@/shared/components/ui/Button';
import { Card } from '@/shared/components/ui/Card';
import type { RemoteState } from '@/shared/lib/useRemote';
import { cn } from '@/shared/utils/cn';
import { formatDate, formatNumber } from '@/shared/utils/format';

import type { Scenario } from '../schemas/simulator.schemas';

export interface SimulatorScenariosProps {
  state: RemoteState<Scenario[]> | null;
  selectedId: string | null;
  onOpen: (scenario: Scenario) => void;
}

/** Os cenários salvos da subclasse: abrir leva as operações e os fluxos para o editor. */
export function SimulatorScenarios({ state, selectedId, onOpen }: SimulatorScenariosProps) {
  return (
    <Card title="Cenários salvos" description="Da subclasse escolhida.">
      {state === null ? (
        <p className="text-body-md text-ink-mute">Escolha uma subclasse para ver os cenários.</p>
      ) : null}
      {state?.status === 'loading' ? (
        <p role="status" className="text-body-md text-ink-mute">
          Carregando cenários…
        </p>
      ) : null}
      {state?.status === 'error' ? (
        <p role="alert" className="text-body-md text-destructive">
          {state.message}
        </p>
      ) : null}
      {state?.status === 'ready' && state.data.length === 0 ? (
        <p className="text-body-md text-ink-mute">
          Nenhum cenário salvo para esta subclasse. Monte as operações e use Salvar cenário.
        </p>
      ) : null}
      {state?.status === 'ready' && state.data.length > 0 ? (
        <ul className="flex flex-col gap-2">
          {state.data.map((scenario) => {
            const active = scenario.id === selectedId;
            return (
              <li
                key={scenario.id}
                aria-current={active ? 'true' : undefined}
                className={cn(
                  'flex flex-col gap-1 rounded-md border px-3 py-2',
                  active ? 'border-primary bg-primary-subdued' : 'border-hairline bg-canvas'
                )}
              >
                <span className="text-body-md font-medium text-ink">{scenario.nome}</span>
                {scenario.nota ? (
                  <span className="text-caption text-ink-mute">{scenario.nota}</span>
                ) : null}
                <span className="tnum text-caption text-ink-mute">
                  {formatNumber(scenario.operacoes.length)} operação(ões),{' '}
                  {formatNumber(scenario.fluxos.length)} fluxo(s)
                </span>
                <span className="tnum text-caption text-ink-mute">
                  {scenario.atualizado_em
                    ? `Atualizado em ${formatDate(scenario.atualizado_em)} por ${scenario.atualizado_por ?? 'alguém'}`
                    : `Criado em ${formatDate(scenario.criado_em)} por ${scenario.criado_por ?? 'alguém'}`}
                </span>
                <div>
                  <Button
                    size="sm"
                    aria-label={`Abrir o cenário ${scenario.nome}`}
                    disabled={active}
                    onClick={() => onOpen(scenario)}
                  >
                    {active ? 'Aberto' : 'Abrir'}
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}
    </Card>
  );
}

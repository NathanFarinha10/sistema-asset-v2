'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DataTable } from '@/shared/components/ui/DataTable';
import { FactList, PanelSection } from '@/shared/components/ui/FactList';
import { FiguresBand } from '@/shared/components/ui/FiguresBand';
import { Pill } from '@/shared/components/ui/Pill';
import { Select } from '@/shared/components/ui/Field';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { formatCurrency, formatDate, formatNumber } from '@/shared/utils/format';

import type { CreditDetail, SimulationGroup } from '../schemas/credit.schemas';
import { getMethodology, simulateProvision } from '../services/credit.service';
import { formatPoints, STEP_STATE_LABELS } from '../utils/creditView';

import { StageButton } from './CreditActions';

const loadMethodology = () => getMethodology();
const loadSimulation = (key: string) =>
  simulateProvision(JSON.parse(key) as Record<string, string>);

/** O que a régua de provisão faz com esta CCI: a faixa, o arrasto e o líquido. */
export function PddPanel({ detail }: { detail: CreditDetail }) {
  const methodology = useRemote('metodologia', loadMethodology);
  const credit = detail.lastro;
  const assessment = detail.avaliacao;

  if (!assessment) {
    return (
      <EmptyState title="Sem execução do motor para esta CCI">
        A provisão é resultado do motor de crédito. Rode o motor para ela aparecer.
      </EmptyState>
    );
  }
  const provision = assessment.provisao;
  const scale = methodology?.status === 'ready' ? methodology.data : null;
  const own = scale?.regua_de_provisao.find((band) => band.id === provision.faixa);
  const vehicleScale = credit.veiculo ? scale?.reguas_por_veiculo[credit.veiculo.nome] : undefined;

  return (
    <div className="flex flex-col gap-6">
      <FiguresBand
        figures={[
          {
            label: 'Provisão',
            value: formatCurrency(provision.valor),
            context: `${formatPoints(provision.percentual)} do saldo · faixa ${own?.rotulo ?? provision.faixa}`,
            status: 'managerial',
          },
          {
            label: 'Saldo líquido',
            value: formatCurrency(credit.saldo_devedor - provision.valor),
            context: `Saldo ${formatCurrency(credit.saldo_devedor)}`,
          },
          {
            label: 'Dias usados',
            value: `${formatNumber(provision.dias_usados)} d`,
            context: provision.arrastada
              ? `Próprios: ${formatNumber(provision.dias_proprios)} d (arrastada)`
              : 'Os da própria CCI',
          },
          {
            label: 'Efeito do arrasto',
            value: formatCurrency(provision.efeito_do_arrasto),
            context: provision.arrastada
              ? 'O pior atraso do devedor contamina esta CCI'
              : 'Sem arrasto',
          },
        ]}
      />
      {vehicleScale?.sem_provisao ? (
        <p className="rounded-md bg-canvas-cream px-4 py-3 text-body-md text-ink">
          O veículo {credit.veiculo?.nome} está sem provisão neste modelo: ela é apurada fora dele.
          Isso não é isenção de risco.
        </p>
      ) : null}
      <PanelSection title="Inadimplência">
        <FactList
          items={[
            ['Dias de atraso (próprios)', `${formatNumber(provision.dias_proprios)} d`],
            ['Valor vencido e não pago', formatCurrency(credit.valor_inadimplente)],
            [
              'Parcelas pagas',
              credit.parcelas_pagas !== null && credit.parcelas_total !== null
                ? `${formatNumber(credit.parcelas_pagas)} de ${formatNumber(credit.parcelas_total)}`
                : null,
            ],
            [
              'Behavior (parcelas pagas com 30, 60 e 90+ dias)',
              credit.behavior ? credit.behavior.map((n) => formatNumber(n)).join(' · ') : null,
            ],
            [
              'Elegível para o fundo',
              assessment.elegivel ? (
                'Sim'
              ) : (
                <Pill key="e" tone="gold">
                  Não
                </Pill>
              ),
            ],
          ]}
        />
        {scale ? (
          <p className="text-caption text-ink-mute">
            Elegível: até {formatNumber(scale.elegibilidade.atraso_maximo_dias)} dias de atraso e
            LTV de até {formatPoints(scale.elegibilidade.ltv_maximo, 0)} (metodologia {scale.versao}
            ). A decisão do analista prevalece, explícita.
          </p>
        ) : null}
      </PanelSection>
      <PanelSection title="A régua de provisão">
        {methodology?.status === 'loading' ? <LoadingSkeleton variant="table" rows={4} /> : null}
        {methodology?.status === 'error' ? (
          <ErrorState code={methodology.code}>{methodology.message}</ErrorState>
        ) : null}
        {scale ? (
          <>
            <DataTable
              caption="Régua de provisão por faixa de atraso"
              rows={scale.regua_de_provisao}
              getRowKey={(row) => row.id}
              selectedKey={provision.faixa}
              density="dense"
              maxHeight={420}
              columns={[
                { key: 'faixa', header: 'Faixa', render: (row) => row.rotulo },
                {
                  key: 'pct',
                  header: 'Percentual',
                  numeric: true,
                  render: (row) => formatPoints(vehicleScale?.sem_provisao ? 0 : row.percentual),
                },
                {
                  key: 'valor',
                  header: 'Nesta CCI',
                  numeric: true,
                  render: (row) =>
                    row.id === provision.faixa ? formatCurrency(provision.valor) : null,
                },
              ]}
            />
            <p className="text-caption text-ink-mute">
              A régua é a versão {scale.versao} da metodologia, calibrada (não interpolada): salta
              de 62,25% para 94,96% entre 240 e 270 dias. A provisão não olha a garantia.
            </p>
          </>
        ) : null}
      </PanelSection>
    </div>
  );
}

/** O fluxo da execução 9.514: as etapas, onde a CCI está e há quanto tempo. */
export function ExecutionPanel({
  detail,
  canManage = false,
  onChanged = () => undefined,
}: {
  detail: CreditDetail;
  canManage?: boolean;
  onChanged?: () => void;
}) {
  const credit = detail.lastro;
  const steps = credit.fluxo_execucao;
  const status = credit.execucao;
  const action = canManage ? (
    <div className="flex justify-end">
      <StageButton creditId={credit.id} current={status.etapa} onChanged={onChanged} />
    </div>
  ) : null;

  if (steps.length === 0) {
    return (
      <div className="flex flex-col gap-4">
        {action}
        <EmptyState title={status.fora_do_fluxo ? 'Situação fora do fluxo' : 'Fora de execução'}>
          {status.fora_do_fluxo
            ? `A situação "${status.fora_do_fluxo}" não é uma etapa da execução.`
            : 'Esta CCI não está em nenhuma etapa da execução da garantia (Lei 9.514/97).'}
        </EmptyState>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      {action}
      <p className="rounded-md bg-canvas-cream px-4 py-3 text-body-md text-ink">
        {status.etapa_rotulo}
        {status.dias_na_etapa !== null
          ? `: ${formatNumber(status.dias_na_etapa)} dias na etapa${
              status.meta_dias !== null ? ` (meta da mesa: ${formatNumber(status.meta_dias)})` : ''
            }.`
          : '. Não há marco datado desta etapa: os dias na etapa são desconhecidos, e não 0.'}
      </p>
      <DataTable
        caption="Etapas da execução da garantia"
        rows={steps}
        getRowKey={(row) => row.etapa}
        selectedKey={steps.find((step) => step.estado === 'current')?.etapa}
        columns={[
          { key: 'etapa', header: 'Etapa', render: (row) => row.rotulo },
          {
            key: 'estado',
            header: 'Situação',
            render: (row) =>
              row.estado === 'current' ? (
                <Pill tone="gold">{STEP_STATE_LABELS[row.estado]}</Pill>
              ) : (
                STEP_STATE_LABELS[row.estado]
              ),
          },
          {
            key: 'desde',
            header: 'Desde',
            numeric: true,
            render: (row) => formatDate(row.desde),
          },
          {
            key: 'dias',
            header: 'Dias',
            numeric: true,
            render: (row) => (row.dias === null ? null : formatNumber(row.dias)),
          },
          {
            key: 'meta',
            header: 'Meta da mesa',
            numeric: true,
            render: (row) => (row.meta_dias === null ? null : `${formatNumber(row.meta_dias)} d`),
          },
          {
            key: 'estouro',
            header: 'Acima da meta',
            render: (row) => (row.acima_da_meta ? <span className="text-overdue">Sim</span> : null),
          },
        ]}
      />
      <p className="text-caption text-ink-mute">
        As metas são da mesa, em dias corridos, e não prazos legais: os da Lei 9.514/97 (depois da
        Lei 14.711/2023) só entram quando o jurídico os confirmar.
      </p>
    </div>
  );
}

/**
 * O simulador de PDD: move cada devedor para uma faixa da régua e mostra a provisão atual, a
 * simulada e a diferença. Opera por faixa, não por dia solto, sobre o saldo consolidado do grupo
 * (devedor e veículo). Não grava nada.
 */
export function ProvisionSimulator({ detail }: { detail: CreditDetail }) {
  const [scenarios, setScenarios] = useState<Record<string, string>>({});
  const remote = useRemote(JSON.stringify(scenarios), loadSimulation);
  const credit = detail.lastro;

  const move = (group: SimulationGroup, bandId: string) =>
    setScenarios((current) => {
      const next = { ...current };
      if (bandId) next[group.chave] = bandId;
      else delete next[group.chave];
      return next;
    });

  if (remote?.status === 'error') {
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  }
  if (remote?.status !== 'ready') return <LoadingSkeleton variant="table" rows={6} />;
  const simulation = remote.data;
  const mine = simulation.grupos.find(
    (group) => group.devedor === credit.devedor && group.veiculo === (credit.veiculo?.nome ?? null)
  );

  return (
    <div className="flex flex-col gap-4">
      <FiguresBand
        figures={[
          {
            label: 'Provisão atual',
            value: formatCurrency(simulation.provisao_atual),
            context: `Saldo ${formatCurrency(simulation.saldo_devedor)}`,
          },
          {
            label: 'Provisão simulada',
            value: formatCurrency(simulation.provisao_simulada),
            context: `${formatNumber(simulation.grupos_simulados)} devedor(es) com cenário`,
            status: simulation.grupos_simulados > 0 ? 'estimated' : undefined,
          },
          {
            label: 'Diferença',
            value: formatCurrency(simulation.diferenca),
            context: 'Simulada menos atual',
          },
        ]}
      />
      <div className="flex items-center justify-between gap-4">
        <p className="text-body-md text-ink-mute">
          Escolha a faixa para onde mover o devedor. O cálculo é sobre o saldo do devedor inteiro,
          porque a faixa vale para todas as CCIs dele. Nada é gravado.
        </p>
        <Button
          variant="secondary"
          onClick={() => setScenarios({})}
          disabled={Object.keys(scenarios).length === 0}
        >
          Limpar cenários
        </Button>
      </div>
      <DataTable
        caption="Simulador de provisão por devedor"
        rows={simulation.grupos}
        getRowKey={(row) => row.chave}
        selectedKey={mine?.chave}
        maxHeight={520}
        columns={[
          {
            key: 'devedor',
            header: 'Devedor',
            render: (row) => (
              <span className="flex flex-col">
                <span>{row.devedor}</span>
                <span className="text-caption text-ink-mute">
                  {row.veiculo ?? '—'} · {formatNumber(row.ccis)} CCI(s)
                </span>
              </span>
            ),
          },
          {
            key: 'saldo',
            header: 'Saldo',
            numeric: true,
            render: (row) => formatCurrency(row.saldo_devedor),
          },
          {
            key: 'dias',
            header: 'Pior atraso',
            numeric: true,
            render: (row) => `${formatNumber(row.dias_de_atraso)} d`,
          },
          {
            key: 'atual',
            header: 'Faixa atual',
            numeric: true,
            render: (row) =>
              row.atual ? `${row.atual.rotulo} · ${formatPoints(row.atual.percentual)}` : null,
          },
          {
            key: 'cenario',
            header: 'Mover para',
            render: (row) => (
              <Select
                aria-label={`Faixa simulada de ${row.devedor}`}
                value={scenarios[row.chave] ?? ''}
                onChange={(event) => move(row, event.target.value)}
                className="min-h-8 py-1"
              >
                <option value="">Manter</option>
                {row.faixas.map((band) => (
                  <option key={band.id} value={band.id}>
                    {band.rotulo} · {formatPoints(band.percentual)}
                  </option>
                ))}
              </Select>
            ),
          },
          {
            key: 'diferenca',
            header: 'Diferença',
            numeric: true,
            render: (row) => (row.simulado ? formatCurrency(row.diferenca) : null),
          },
        ]}
      />
    </div>
  );
}

import type { ReactNode } from 'react';

import { Card } from '@/shared/components/ui/Card';
import { Pill } from '@/shared/components/ui/Pill';
import { StatusSeal } from '@/shared/components/ui/StatusSeal';
import { cn } from '@/shared/utils/cn';
import { formatCurrency, formatDate, formatNumber } from '@/shared/utils/format';
import { negativeClass } from '@/shared/utils/negativeNumber';

import type { Simulation } from '../schemas/simulator.schemas';
import {
  coverageLabel,
  coverageTone,
  horizonLabel,
  verdictLabel,
  type CoverageTone,
} from '../utils/simulatorForm';

type Row = Simulation['enquadramento'][number];

const VERDICT_CLASSES: Record<Simulation['veredito']['situacao'], string> = {
  enquadrada: 'bg-success-subdued text-success',
  com_alertas: 'bg-gold-subdued text-gold-ink',
  desenquadrada: 'bg-overdue-subdued text-overdue',
};

const LEVEL_LABELS: Record<Simulation['alertas'][number]['nivel'], string> = {
  bloqueante: 'Bloqueante',
  alerta: 'Alerta',
  info: 'Informação',
};

const TONE_CLASSES: Record<CoverageTone, string> = {
  ok: 'text-success',
  bad: 'text-overdue',
  neutral: 'text-ink-secondary',
};

const percent = (value: number | null) => (value === null ? '—' : `${formatNumber(value, 2)}%`);
const ratio = (value: number | null) => (value === null ? '—' : `${formatNumber(value, 2)}×`);
const index3 = (value: number | null) => (value === null ? '—' : formatNumber(value, 3));

function measure(value: number | null, unit: string): string {
  if (value === null) return '—';
  return unit === 'anos' ? `${formatNumber(value, 2)} anos` : `${formatNumber(value, 2)}%`;
}

const TH = 'py-1 font-normal';

function Table({
  caption,
  head,
  children,
}: {
  caption: string;
  head: { label: string; numeric?: boolean }[];
  children: ReactNode;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-body-md">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-hairline text-left text-caption text-ink-mute">
            {head.map((column) => (
              <th key={column.label} className={cn(TH, column.numeric && 'text-right')}>
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

const ROW = 'border-b border-hairline/60';

function ruleStatus(rule: Row): { text: string; className: string } {
  if (rule.novo_rompimento) {
    return { text: 'Novo rompimento', className: 'font-medium text-overdue' };
  }
  if (rule.curada) {
    return { text: 'Volta ao enquadramento', className: 'font-medium text-success' };
  }
  if (rule.ok_depois === false) return { text: 'Fora do limite', className: 'text-overdue' };
  if (rule.ok_depois === true) {
    return { text: 'Dentro do limite', className: 'text-ink-secondary' };
  }
  return { text: '—', className: 'text-ink-mute' };
}

function Figure({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-caption text-ink-mute">{label}</span>
      <span className="tnum text-heading-md text-ink-heading">{children}</span>
    </div>
  );
}

/**
 * O resultado da simulação (motor do pré-trade): antes e depois, já calculados pela API. Nada
 * é somado nem refeito aqui.
 */
export function SimulationResult({ simulation }: { simulation: Simulation }) {
  const { veredito: verdict } = simulation;
  const blocking = simulation.alertas.filter((alert) => alert.nivel === 'bloqueante');
  const others = simulation.alertas.filter((alert) => alert.nivel !== 'bloqueante');
  const coverage = simulation.liquidez.cobertura;
  const risk = simulation.risco;

  return (
    <section aria-label="Resultado da simulação" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-heading-lg text-ink-heading">Resultado da simulação</h2>
        <span
          className={cn(
            'inline-flex items-center rounded-full px-2 py-0.5 text-caption whitespace-nowrap',
            VERDICT_CLASSES[verdict.situacao]
          )}
        >
          {verdictLabel(verdict.situacao)}
        </span>
        <StatusSeal status="estimated" />
        <span className="text-caption text-ink-mute">
          Motor {simulation.versao}. Nada foi para a carteira.
        </span>
      </div>

      <Card padded>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          <Figure label="Carteira-base">{formatDate(simulation.base.data)}</Figure>
          <Figure label="PL antes">{formatCurrency(simulation.pl_antes)}</Figure>
          <Figure label="PL depois">{formatCurrency(simulation.pl_depois)}</Figure>
          <Figure label="Impacto no caixa">{formatCurrency(simulation.impacto_no_caixa)}</Figure>
        </div>
        <p className="tnum mt-3 text-caption text-ink-mute">
          Bloqueantes: {formatNumber(verdict.bloqueantes)} · Alertas:{' '}
          {formatNumber(verdict.alertas)}
        </p>
      </Card>

      {blocking.length > 0 ? (
        <div
          role="alert"
          className="rounded-md bg-overdue-subdued px-4 py-3 text-body-md text-overdue"
        >
          <p className="font-medium">Bloqueantes</p>
          <ul className="mt-1 flex list-disc flex-col gap-1 pl-5">
            {blocking.map((alert) => (
              <li key={alert.id}>{alert.mensagem}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {others.length > 0 ? (
        <ul className="flex flex-col gap-1 text-body-md">
          {others.map((alert) => (
            <li key={alert.id} className={alert.nivel === 'info' ? 'text-ink-mute' : 'text-ink'}>
              <span className="font-medium">{LEVEL_LABELS[alert.nivel]}:</span> {alert.mensagem}
            </li>
          ))}
        </ul>
      ) : null}

      <Card title="Enquadramento">
        {simulation.enquadramento.length === 0 ? (
          <p className="text-body-md text-ink-mute">A subclasse não tem regra cadastrada.</p>
        ) : (
          <Table
            caption="Enquadramento antes e depois"
            head={[
              { label: 'Regra' },
              { label: 'Limite', numeric: true },
              { label: 'Antes', numeric: true },
              { label: 'Depois', numeric: true },
              { label: 'Situação' },
            ]}
          >
            {simulation.enquadramento.map((rule) => {
              const status = ruleStatus(rule);
              return (
                <tr key={rule.regra_id} className={ROW}>
                  <td className="py-1">
                    <span className="flex flex-wrap items-center gap-2">
                      {rule.nome}
                      {rule.modelo ? <Pill tone="gold">Regra-modelo</Pill> : null}
                    </span>
                    <span className="text-caption text-ink-mute">
                      {rule.fonte_nome} · {rule.severidade}
                    </span>
                  </td>
                  <td className="tnum py-1 text-right">
                    {rule.direcao === 'max' ? 'máx. ' : 'mín. '}
                    {percent(rule.limite)}
                  </td>
                  <td className="tnum py-1 text-right">{percent(rule.antes)}</td>
                  <td
                    className={cn(
                      'tnum py-1 text-right',
                      rule.ok_depois === false && 'text-overdue'
                    )}
                  >
                    {percent(rule.depois)}
                  </td>
                  <td className={cn('py-1', status.className)}>{status.text}</td>
                </tr>
              );
            })}
          </Table>
        )}
      </Card>

      {simulation.metricas.length > 0 ? (
        <Card title="Métricas do pré-trade">
          <Table
            caption="Métricas antes e depois"
            head={[
              { label: 'Medida' },
              { label: 'Antes', numeric: true },
              { label: 'Depois', numeric: true },
            ]}
          >
            {simulation.metricas.map((metric) => (
              <tr key={metric.rotulo} className={ROW}>
                <td className="py-1">{metric.rotulo}</td>
                <td
                  className={cn(
                    'tnum py-1 text-right',
                    negativeClass(measure(metric.antes, metric.unidade))
                  )}
                >
                  {measure(metric.antes, metric.unidade)}
                </td>
                <td
                  className={cn(
                    'tnum py-1 text-right',
                    negativeClass(measure(metric.depois, metric.unidade))
                  )}
                >
                  {measure(metric.depois, metric.unidade)}
                </td>
              </tr>
            ))}
          </Table>
        </Card>
      ) : null}

      <Card title="Liquidez">
        <div className="flex flex-col gap-4">
          {simulation.liquidez.curva.length > 0 ? (
            <Table
              caption="Curva de liquidez por prazo: quanto dos ativos vira caixa até o dia"
              head={[
                { label: 'Prazo' },
                { label: 'Antes (% dos ativos)', numeric: true },
                { label: 'Depois (% dos ativos)', numeric: true },
              ]}
            >
              {simulation.liquidez.curva.map((point) => (
                <tr key={point.prazo_dias} className={ROW}>
                  <td className="tnum py-1">{horizonLabel(point.prazo_dias)}</td>
                  <td className="tnum py-1 text-right">{percent(point.pct_antes)}</td>
                  <td className="tnum py-1 text-right">{percent(point.pct_depois)}</td>
                </tr>
              ))}
            </Table>
          ) : null}
          {coverage ? (
            <Table
              caption="Cobertura de resgate antes e depois"
              head={[
                { label: 'Cobertura de resgate' },
                { label: 'Situação' },
                { label: 'Exigido', numeric: true },
                { label: 'Liquidável', numeric: true },
                { label: 'Razão', numeric: true },
              ]}
            >
              {(['antes', 'depois'] as const).map((side) => {
                const item = coverage[side];
                return (
                  <tr key={side} className={ROW}>
                    <td className="py-1">{side === 'antes' ? 'Antes' : 'Depois'}</td>
                    <td className={cn('py-1', TONE_CLASSES[coverageTone(item.situacao)])}>
                      {coverageLabel(item.situacao)}
                    </td>
                    <td className="tnum py-1 text-right">{formatCurrency(item.exigido)}</td>
                    <td className="tnum py-1 text-right">{formatCurrency(item.liquidavel)}</td>
                    <td className="tnum py-1 text-right">{ratio(item.razao)}</td>
                  </tr>
                );
              })}
            </Table>
          ) : (
            <p className="text-body-md text-ink-mute">
              {simulation.liquidez.nota ?? 'A cobertura de resgate não foi avaliada.'}
            </p>
          )}
          {coverage && simulation.liquidez.nota ? (
            <p className="text-caption text-ink-mute">{simulation.liquidez.nota}</p>
          ) : null}
        </div>
      </Card>

      <Card title="Risco">
        <div className="flex flex-col gap-4">
          {risk.hhi_emissor ? (
            <Table
              caption="Concentração por emissor antes e depois"
              head={[
                { label: 'Medida' },
                { label: 'Antes', numeric: true },
                { label: 'Depois', numeric: true },
              ]}
            >
              <tr className={ROW}>
                <td className="py-1">HHI por emissor</td>
                <td className="tnum py-1 text-right">{index3(risk.hhi_emissor.antes)}</td>
                <td className="tnum py-1 text-right">{index3(risk.hhi_emissor.depois)}</td>
              </tr>
            </Table>
          ) : (
            <p className="text-body-md text-ink-mute">O HHI por emissor não foi calculado.</p>
          )}
          {risk.stress.length > 0 ? (
            <Table
              caption="Stress por cenário antes e depois"
              head={[
                { label: 'Cenário de stress' },
                { label: 'Antes (R$)', numeric: true },
                { label: 'Depois (R$)', numeric: true },
                { label: 'Antes (% do PL)', numeric: true },
                { label: 'Depois (% do PL)', numeric: true },
              ]}
            >
              {risk.stress.map((scenario) => (
                <tr key={scenario.cenario_id} className={ROW}>
                  <td className="py-1">{scenario.cenario}</td>
                  <td
                    className={cn(
                      'tnum py-1 text-right',
                      negativeClass(formatCurrency(scenario.antes))
                    )}
                  >
                    {formatCurrency(scenario.antes)}
                  </td>
                  <td
                    className={cn(
                      'tnum py-1 text-right',
                      negativeClass(formatCurrency(scenario.depois))
                    )}
                  >
                    {formatCurrency(scenario.depois)}
                  </td>
                  <td
                    className={cn(
                      'tnum py-1 text-right',
                      negativeClass(percent(scenario.antes_pct_pl))
                    )}
                  >
                    {percent(scenario.antes_pct_pl)}
                  </td>
                  <td
                    className={cn(
                      'tnum py-1 text-right',
                      negativeClass(percent(scenario.depois_pct_pl))
                    )}
                  >
                    {percent(scenario.depois_pct_pl)}
                  </td>
                </tr>
              ))}
            </Table>
          ) : (
            <p className="text-body-md text-ink-mute">
              {risk.nota ?? 'Não há cenário de stress cadastrado.'}
            </p>
          )}
          {risk.stress.length > 0 && risk.nota ? (
            <p className="text-caption text-ink-mute">{risk.nota}</p>
          ) : null}
        </div>
      </Card>

      {simulation.avisos.length > 0 ? (
        <Card title="Qualidade do dado" tone="cream">
          <ul className="flex list-disc flex-col gap-1 pl-5 text-body-md text-ink">
            {simulation.avisos.map((notice, index) => (
              <li key={`${notice.tipo}-${index}`}>{notice.texto}</li>
            ))}
          </ul>
        </Card>
      ) : null}
    </section>
  );
}

'use client';

import { BarList } from '@/shared/components/ui/BarList';
import { Card } from '@/shared/components/ui/Card';
import { FiguresBand } from '@/shared/components/ui/FiguresBand';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { formatDate, formatMillions, formatNumber, formatPercent } from '@/shared/utils/format';

import type { RelationDashboard } from '../schemas/relation.schemas';
import { getDashboard } from '../services/relation.service';

const load = () => getDashboard();

type Distribution = RelationDashboard['por_tipo_player'];

function DistributionCard({ title, items }: { title: string; items: Distribution }) {
  return (
    <Card title={title}>
      {items.length === 0 ? (
        <p className="text-body-md text-ink-mute">Nada em prospecção.</p>
      ) : (
        <BarList
          label={title}
          items={items.map((i) => ({
            key: i.id,
            label: i.nome ?? i.id,
            value: formatNumber(i.quantidade),
            pct: i.pct,
          }))}
        />
      )}
    </Card>
  );
}

/**
 * O painel da prospecção: quanto há em andamento, como o funil anda, o que está parado e como as
 * relações se distribuem. Lê o resultado do motor; a tela não conta nem calcula (ADR 0008).
 */
export function DashboardTab({
  version,
  onOpenParty,
}: {
  version: number;
  onOpenParty: (id: string) => void;
}) {
  const remote = useRemote(`painel#${version}`, load);
  if (!remote || remote.status === 'loading') return <LoadingSkeleton variant="page" rows={4} />;
  if (remote.status === 'error')
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  const d = remote.data;
  return (
    <div className="flex flex-col gap-6">
      <FiguresBand
        figures={[
          {
            label: 'Em prospecção',
            value: formatNumber(d.em_prospeccao.quantidade),
            context:
              d.em_prospeccao.sem_ticket > 0
                ? `${formatNumber(d.em_prospeccao.sem_ticket)} sem ticket informado`
                : undefined,
            status: 'manual',
          },
          {
            label: 'Ticket em aberto',
            value: formatMillions(d.em_prospeccao.ticket),
            context: 'estimado por quem prospecta',
            status: 'manual',
          },
          {
            label: 'Conversão (12 meses)',
            value: d.conversao_pct === null ? 'sem dados' : formatPercent(d.conversao_pct, 0),
            context: `${d.encerradas_12m.fechadas} fechadas · ${d.encerradas_12m.perdidas} perdidas`,
            status: 'manual',
          },
          {
            label: 'Ciclo médio',
            value:
              d.ciclo_medio_dias === null
                ? 'sem dados'
                : `${formatNumber(d.ciclo_medio_dias)} dias`,
            context: 'do cadastro ao fechamento',
            status: 'manual',
          },
        ]}
      />
      <FiguresBand
        compact
        figures={[
          {
            label: 'Paradas há +30 dias',
            value: formatNumber(d.paradas.quantidade),
            context: 'sem interação registrada',
          },
          {
            label: 'Tarefas abertas',
            value: formatNumber(d.tarefas.abertas),
            context: `${formatNumber(d.tarefas.atrasadas)} atrasadas`,
          },
          { label: 'Concluídas (30 dias)', value: formatNumber(d.tarefas.concluidas_30d) },
          { label: 'Interações (30 dias)', value: formatNumber(d.interacoes_30d) },
          { label: 'Novas relações (30 dias)', value: formatNumber(d.novas_30d) },
        ]}
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card title="Funil de prospecção" description="Relações abertas por etapa.">
          {d.em_prospeccao.quantidade === 0 ? (
            <p className="text-body-md text-ink-mute">Nenhuma relação em prospecção.</p>
          ) : (
            <BarList
              label="Relações abertas por etapa"
              items={d.por_etapa.map((e) => ({
                key: e.id,
                label: e.nome,
                value: `${formatNumber(e.quantidade)} · ${formatMillions(e.ticket)}`,
                pct: e.pct,
              }))}
            />
          )}
        </Card>
        <Card
          title="Paradas há mais de 30 dias"
          description="As mais antigas primeiro. Registre uma interação ou crie uma tarefa."
        >
          {d.paradas.relacoes.length === 0 ? (
            <EmptyState title="Nada parado">Toda relação aberta teve contato recente.</EmptyState>
          ) : (
            <ul className="flex flex-col divide-y divide-hairline">
              {d.paradas.relacoes.map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    onClick={() => onOpenParty(p.id)}
                    className="flex w-full items-baseline justify-between gap-3 py-2 text-left hover:bg-canvas-soft"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-body-md text-ink">{p.nome}</span>
                      <span className="text-caption text-ink-mute">
                        {[p.etapa_nome, p.responsavel].filter(Boolean).join(' · ')}
                      </span>
                    </span>
                    <span className="tnum shrink-0 text-caption text-ink-mute">
                      {p.ultima_interacao ? formatDate(p.ultima_interacao.slice(0, 10)) : 'Nunca'}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <DistributionCard title="Por tipo de player" items={d.por_tipo_player} />
        <DistributionCard title="Por instituição" items={d.por_instituicao} />
        <DistributionCard title="Por área de atuação" items={d.por_area} />
        <DistributionCard title="Por classificação" items={d.por_classificacao} />
      </div>
      <p className="text-caption text-ink-mute">
        Metodologia {d.metodologia}. Os números vêm do cadastro e das interações registradas aqui;
        contato feito fora do sistema não aparece.
      </p>
    </div>
  );
}

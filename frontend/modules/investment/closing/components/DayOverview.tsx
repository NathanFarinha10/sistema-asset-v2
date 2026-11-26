'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';

import { Card } from '@/shared/components/ui/Card';
import { DateInput, Field } from '@/shared/components/ui/Field';
import { FiguresBand } from '@/shared/components/ui/FiguresBand';
import { PageHeader } from '@/shared/components/ui/PageHeader';
import { Pill } from '@/shared/components/ui/Pill';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { entityHref } from '@/shared/config/navigation';
import { parseUrlContext } from '@/shared/lib/urlContext';
import { useRemote } from '@/shared/lib/useRemote';
import { formatCurrency, formatDate, formatNumber } from '@/shared/utils/format';

import type { DayView } from '../schemas/closing.schemas';
import { getDay } from '../services/closing.service';
import { complianceLabel, complianceOf, type ComplianceState } from '../utils/compliance';

const load = (key: string) => getDay(key || null);

const SOURCE_LABELS: Record<string, string> = {
  xml_anbima: 'XML do administrador',
  memoria_de_calculo: 'Memória de cálculo',
};

const COMPLIANCE_TONES: Record<ComplianceState['kind'], string> = {
  enquadrado: 'bg-success-subdued text-success',
  rompido: 'bg-overdue-subdued text-overdue',
  nao_avaliado: 'border border-hairline text-ink-mute',
};

/** O enquadramento do fundo pela última avaliação, com a data da carteira lida. */
function ComplianceBadge({ state }: { state: ComplianceState }) {
  const tone =
    state.kind === 'rompido' && state.blocking === 0
      ? 'border border-overdue/40 text-overdue'
      : COMPLIANCE_TONES[state.kind];
  return (
    <span className="flex flex-col items-start gap-0.5">
      <span
        className={`inline-flex rounded-full px-2 py-0.5 text-caption whitespace-nowrap ${tone}`}
      >
        {complianceLabel(state)}
      </span>
      {state.kind !== 'nao_avaliado' && state.baseDate ? (
        <span className="tnum text-caption text-ink-mute">
          carteira de {formatDate(state.baseDate)}
        </span>
      ) : null}
    </span>
  );
}

const time = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleString('pt-BR', {
        timeZone: 'America/Sao_Paulo',
        dateStyle: 'short',
        timeStyle: 'short',
      })
    : '—';

/**
 * Dashboard Geral › Operações (pacote dashboard-geral): cada classe já vista chegou,
 * conciliou e fechou na data? Cota oficial contra gerencial e as liquidações do dia. A data se
 * escolhe pelo calendário, na linha do título; abre no dia de hoje (pedidos de 16/11 e 26/11/2026).
 */
export function DayOverview({ title }: { title: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const context = parseUrlContext(params);
  const remote = useRemote(context.referenceDate ?? '', load);
  const day = remote?.status === 'ready' ? remote.data.data : null;

  const goTo = (date: string) => {
    const next = new URLSearchParams(params.toString());
    next.set('data', date);
    router.replace(`${pathname}?${next.toString()}`, { scroll: false });
  };

  return (
    <section className="flex flex-col gap-6" aria-label="Operações">
      <PageHeader
        title={title}
        actions={
          <Field label="Data" className="flex-row items-center gap-3">
            <DateInput
              value={day ?? context.referenceDate ?? ''}
              onChange={(e) => e.target.value && goTo(e.target.value)}
            />
          </Field>
        }
      />
      {!remote || remote.status === 'loading' ? (
        <LoadingSkeleton variant="figures" />
      ) : remote.status === 'error' ? (
        <ErrorState code={remote.code}>{remote.message}</ErrorState>
      ) : (
        <DayBody d={remote.data} />
      )}
    </section>
  );
}

/** Tudo o que a aba mostra abaixo do título: os números do dia, as carteiras e as liquidações. */
function DayBody({ d }: { d: DayView }) {
  const compliance = (fundId: string) => complianceOf(d.controles, fundId);

  return (
    <>
      <FiguresBand
        figures={[
          {
            label: 'Fechadas',
            value: `${formatNumber(d.por_situacao.validada)} de ${formatNumber(d.total)}`,
            context: `classes em ${formatDate(d.data)}`,
          },
          {
            label: 'Não recebidas',
            value: formatNumber(d.por_situacao.ausente),
            context: 'sem carteira na data',
          },
          {
            label: 'Não conciliaram',
            value: formatNumber(d.por_situacao.divergente),
            context: 'carteira com achado de erro',
          },
          {
            label: 'A validar',
            value: formatNumber(d.por_situacao.a_validar),
            context: 'livro sem cota gerencial que confere',
          },
        ]}
      />

      <Card
        title="Carteiras do dia"
        description="Cada classe já vista: recebida, conciliada e fechada? A que nunca teve carteira não aparece."
      >
        <table className="w-full text-body-md">
          <caption className="sr-only">Fechamento por classe</caption>
          <thead>
            <tr className="border-b border-hairline text-left text-caption text-ink-mute">
              <th className="py-1 font-normal">Fundo e classe</th>
              <th className="py-1 font-normal">Situação</th>
              <th className="py-1 font-normal">Enquadramento</th>
              <th className="py-1 font-normal">Arquivo</th>
              <th className="py-1 text-right font-normal">PL</th>
            </tr>
          </thead>
          <tbody>
            {d.classes.map((c) => (
              <tr key={c.classe_id} className="border-b border-hairline/60">
                <td className="py-1">
                  <Link
                    className="text-ink hover:underline"
                    href={entityHref({ entityType: 'fundo', id: c.fundo_id })}
                  >
                    {c.fundo_nome}
                  </Link>
                  {c.classe_nome && c.classe_nome !== 'Classe única' ? ` · ${c.classe_nome}` : ''}
                </td>
                <td className="py-1">
                  <Pill>{c.situacao_nome}</Pill>
                  {c.situacao === 'ausente' && c.dias_sem_carteira !== null ? (
                    <span className="tnum block text-caption text-overdue">
                      última de {formatDate(c.ultima_data)} ·{' '}
                      {c.dias_sem_carteira === 1
                        ? '1 dia'
                        : `${formatNumber(c.dias_sem_carteira)} dias`}
                    </span>
                  ) : null}
                </td>
                <td className="py-1">
                  <ComplianceBadge state={compliance(c.fundo_id)} />
                </td>
                <td className="py-1 text-caption text-ink-secondary">
                  {c.fonte ? (
                    <>
                      {SOURCE_LABELS[c.fonte] ?? c.fonte}
                      {c.reconstrucao ? ' (reconstrução)' : ''}
                      <span className="tnum block text-ink-mute">
                        recebido {time(c.recebido_em)}
                      </span>
                    </>
                  ) : (
                    '—'
                  )}
                </td>
                <td className="tnum py-1 text-right">
                  {c.pl === null ? '—' : formatCurrency(c.pl)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <div>
        <Card
          title="Liquidações do dia"
          description="Boletas do livro com liquidação na data. Eventos e resgates entram quando houver passivo e eventos."
        >
          {d.liquidacoes.length === 0 ? (
            <p className="text-body-md text-ink-mute">
              Nenhuma liquidação em {formatDate(d.data)}.
            </p>
          ) : (
            <ul className="flex flex-col gap-2 text-body-md">
              {d.liquidacoes.map((s) => (
                <li key={s.lancamento_id} className="flex justify-between gap-3">
                  <span>
                    {s.fundo_nome} · {s.descricao}
                  </span>
                  <span className="tnum">{formatCurrency(s.caixa)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}

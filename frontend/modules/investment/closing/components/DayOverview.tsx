'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';

import { Card } from '@/shared/components/ui/Card';
import { DateInput, Field } from '@/shared/components/ui/Field';
import { FiguresBand } from '@/shared/components/ui/FiguresBand';
import { Pill } from '@/shared/components/ui/Pill';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { entityHref } from '@/shared/config/navigation';
import { parseUrlContext } from '@/shared/lib/urlContext';
import { useRemote } from '@/shared/lib/useRemote';
import { formatCurrency, formatDate, formatNumber } from '@/shared/utils/format';

import { getDay } from '../services/closing.service';

import { ControlsCard } from './ControlsCard';

const load = (key: string) => getDay(key || null);

const SOURCE_LABELS: Record<string, string> = {
  xml_anbima: 'XML do administrador',
  memoria_de_calculo: 'Memória de cálculo',
};

const SEAL_LABELS: Record<string, string> = {
  oficial: 'Confere com o administrador',
  quebra: 'Quebra',
  estimado: 'Estimada',
  gerencial: 'Gerencial (sem cota oficial)',
  incompleta: 'Incompleta (falta preço)',
};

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
 * conciliou e fechou na data? Cota oficial contra gerencial e as liquidações do dia.
 */
export function DayOverview() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const context = parseUrlContext(params);
  const remote = useRemote(context.referenceDate ?? '', load);

  if (!remote || remote.status === 'loading') return <LoadingSkeleton variant="figures" />;
  if (remote.status === 'error')
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  const d = remote.data;

  const goTo = (date: string) => {
    const next = new URLSearchParams(params.toString());
    next.set('data', date);
    router.replace(`${pathname}?${next.toString()}`, { scroll: false });
  };

  return (
    <section className="flex flex-col gap-6" aria-label="Operações">
      {/* A data se escolhe pelo calendário; abre no dia de hoje (pedido de 16/11/2026). */}
      <div className="flex flex-wrap items-end gap-3">
        <Field label="Data">
          <DateInput value={d.data} onChange={(e) => e.target.value && goTo(e.target.value)} />
        </Field>
        {d.ultima_data_sistema && d.ultima_data_sistema < d.data ? (
          <p className="pb-2 text-caption text-ink-mute">
            Última carteira no sistema:{' '}
            <span className="tnum">{formatDate(d.ultima_data_sistema)}</span>
          </p>
        ) : null}
      </div>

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
          {
            label: 'PL recebido',
            value: formatCurrency(d.pl_recebido),
            context: 'só o que chegou na data',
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

      {d.controles ? <ControlsCard controls={d.controles} /> : null}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card
          title="Cota oficial contra gerencial"
          description="Só as classes com livro aberto. Tolerância de 1 pb."
        >
          {d.livros.length === 0 ? (
            <p className="text-body-md text-ink-mute">Nenhum livro aberto.</p>
          ) : (
            <ul className="flex flex-col gap-3 text-body-md">
              {d.livros.map((b) => (
                <li key={b.classe_id} className="flex flex-col gap-1">
                  <span>{b.fundo_nome}</span>
                  {b.cota_gerencial === null ? (
                    <span className="text-caption text-overdue">
                      Cota gerencial não calculada para {formatDate(d.data)}.
                    </span>
                  ) : (
                    <span className="tnum text-caption text-ink-secondary">
                      oficial {b.cota_oficial === null ? '—' : formatNumber(b.cota_oficial, 8)} ·
                      gerencial {formatNumber(b.cota_gerencial, 8)}
                      {b.diferenca_pb !== null
                        ? ` · ${formatNumber(b.diferenca_pb, 2)} pb`
                        : ''} · {SEAL_LABELS[b.selo ?? ''] ?? b.selo}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>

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
    </section>
  );
}

import Link from 'next/link';

import { Card } from '@/shared/components/ui/Card';
import { Pill } from '@/shared/components/ui/Pill';
import { entityHref } from '@/shared/config/navigation';
import { formatDate, formatNumber } from '@/shared/utils/format';

import type { DayView } from '../schemas/closing.schemas';
import { CONTROL_FUND_SUB_TABS, CONTROL_ROUTES, triggerLabel } from '../utils/controls';

const time = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleString('pt-BR', {
        timeZone: 'America/Sao_Paulo',
        dateStyle: 'short',
        timeStyle: 'short',
      })
    : null;

type Controls = NonNullable<DayView['controles']>;

/**
 * Os controles do dia: para cada fundo, o Enquadramento, a Liquidez e o Risco rodaram sobre a
 * carteira mais recente dele? Rodam sozinhos quando a carteira chega; "defasado" é o fundo cuja
 * carteira chegou depois da última avaliação (ou cuja avaliação falhou).
 */
export function ControlsCard({ controls }: { controls: Controls }) {
  const { resumo } = controls;
  return (
    <Card
      title="Controles do dia"
      description="Enquadramento, liquidez e risco rodam sozinhos quando a carteira do fundo chega. Em dia: a avaliação leu a carteira mais recente do fundo até a data."
    >
      <p className="tnum text-body-md text-ink-secondary">
        {formatNumber(resumo.em_dia)} de {formatNumber(resumo.fundos)} fundos com os três controles
        em dia · {formatNumber(resumo.defasados)} controle(s) defasado(s) ·{' '}
        {formatNumber(resumo.nunca_avaliados)} nunca avaliado(s) ·{' '}
        {formatNumber(resumo.rompimentos_abertos)} rompimento(s) aberto(s) ·{' '}
        {formatNumber(resumo.sob_pressao)} fundo(s) sob pressão de liquidez
      </p>
      <table className="mt-3 w-full text-body-md">
        <caption className="sr-only">Controles de cada fundo</caption>
        <thead>
          <tr className="border-b border-hairline text-left text-caption text-ink-mute">
            <th className="py-1 font-normal">Fundo</th>
            <th className="py-1 font-normal">Última carteira</th>
            <th className="py-1 font-normal">Controles</th>
            <th className="py-1 text-right font-normal">Rompimentos abertos</th>
            <th className="py-1 font-normal">Liquidez</th>
          </tr>
        </thead>
        <tbody>
          {controls.fundos.map((f) => (
            <tr key={f.fundo_id} className="border-b border-hairline/60 align-top">
              <td className="py-1">
                <Link
                  className="text-ink hover:underline"
                  href={`${entityHref({ entityType: 'fundo', id: f.fundo_id, tab: 'risco' })}/indicadores`}
                >
                  {f.fundo_nome}
                </Link>
              </td>
              <td className="tnum py-1">{formatDate(f.ultima_carteira)}</td>
              <td className="py-1">
                <ul className="flex flex-col gap-1">
                  {f.controles.map((c) => {
                    const late = c.situacao !== 'em_dia';
                    const when = time(c.avaliado_em);
                    return (
                      <li key={c.controle} className="flex flex-wrap items-baseline gap-2">
                        <Link
                          className="text-ink hover:underline"
                          href={`${entityHref({ entityType: 'fundo', id: f.fundo_id, tab: 'risco' })}/${CONTROL_FUND_SUB_TABS[c.controle] ?? ''}`}
                        >
                          {c.controle_nome}
                        </Link>
                        <span className={late ? 'text-overdue' : 'text-ink-secondary'}>
                          {c.situacao_nome}
                        </span>
                        <span className="tnum text-caption text-ink-mute">
                          {c.carteira_lida ? `carteira de ${formatDate(c.carteira_lida)}` : ''}
                          {when ? ` · ${when}, ${triggerLabel(c.disparo)}` : ''}
                        </span>
                        {late && CONTROL_ROUTES[c.controle] ? (
                          <Link
                            className="text-caption text-primary hover:underline"
                            href={CONTROL_ROUTES[c.controle]}
                          >
                            avaliar
                          </Link>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              </td>
              <td className="tnum py-1 text-right">
                {formatNumber(f.rompimentos_abertos)}
                {f.rompimentos_bloqueantes > 0 ? (
                  <span className="block text-caption text-overdue">
                    {formatNumber(f.rompimentos_bloqueantes)} bloqueante(s)
                  </span>
                ) : null}
              </td>
              <td className="py-1">
                {f.sob_pressao === null ? (
                  <span className="text-ink-mute">—</span>
                ) : f.sob_pressao ? (
                  <Pill>sob pressão</Pill>
                ) : (
                  <span className="text-ink-secondary">sem pressão</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

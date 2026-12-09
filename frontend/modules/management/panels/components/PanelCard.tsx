'use client';

import { getAssetClassExposure } from '@/modules/investment/assets';
import { getDay } from '@/modules/investment/closing';
import { getHouse } from '@/modules/investment/funds';
import { getMarket, YieldCurveChart } from '@/modules/registration/market-references';
import { BarList } from '@/shared/components/ui/BarList';
import { Card } from '@/shared/components/ui/Card';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { StatusSeal, type DataStatus } from '@/shared/components/ui/StatusSeal';
import { useRemote } from '@/shared/lib/useRemote';
import {
  formatCurrency,
  formatDate,
  formatMillions,
  formatNumber,
  formatPercent,
} from '@/shared/utils/format';

import type { CardType } from '../schemas/panels.schemas';

const SEALS: Record<string, DataStatus> = {
  oficial: 'official',
  gerencial: 'managerial',
  estimado: 'estimated',
  manual: 'manual',
};

const loadHouse = (key: string) => getHouse(new URLSearchParams(key));
const loadAssetClasses = () => getAssetClassExposure(new URLSearchParams());
const loadDay = () => getDay(null);
const loadMarket = () => getMarket(new URLSearchParams());

const houseQuery = (params: Record<string, unknown>) => {
  const q = new URLSearchParams();
  if (typeof params.gestora === 'string' && params.gestora) q.set('gestora', params.gestora);
  return q.toString();
};

const COMPARISON_LABELS: Record<string, string> = {
  dias_30: 'em 30 dias',
  fim_do_ano: 'desde o fim do ano',
  meses_12: 'em 12 meses',
};

function Big({ value, context }: { value: string; context: string }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="tnum text-figure-xl text-ink">{value}</span>
      <span className="tnum text-caption text-ink-mute">{context}</span>
    </div>
  );
}

function Loading() {
  return <LoadingSkeleton variant="table" rows={2} />;
}

function HouseBody({ metric, params }: { metric: string; params: Record<string, unknown> }) {
  const remote = useRemote(houseQuery(params), loadHouse);
  if (!remote || remote.status === 'loading') return <Loading />;
  if (remote.status === 'error')
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  const h = remote.data;
  if (!h) return <p className="text-body-md text-ink-mute">Sem carteira ainda.</p>;
  const who = h.gestora
    ? (h.gestoras.find((g) => g.chave === h.gestora)?.nome ?? h.gestora)
    : 'Casa';
  if (metric === 'aum_bruto') {
    return (
      <Big
        value={formatMillions(h.aum_bruto)}
        context={`${who} · ${formatDate(h.data)} · ${formatNumber(h.fundos)} fundos`}
      />
    );
  }
  if (metric === 'aum_variacao') {
    const key = (params.comparacao as 'dias_30' | 'fim_do_ano' | 'meses_12') ?? 'dias_30';
    const c = h.comparacao[key];
    return (
      <Big
        value={
          c.variacao === null
            ? '—'
            : `${c.variacao >= 0 ? '+' : '−'}${formatMillions(Math.abs(c.variacao))}`
        }
        context={`${who} · ${COMPARISON_LABELS[key]}${c.aum !== null ? ` · era ${formatMillions(c.aum)}` : ''}`}
      />
    );
  }
  if (metric === 'receita_gestao_estimada') {
    return (
      <Big
        value={formatMillions(h.receita_gestao.anual)}
        context={`${who} · ao ano · cobre ${formatNumber(h.receita_gestao.cobertura_pct, 0)}% do AUM`}
      />
    );
  }
  if (metric === 'captacao_liquida_estimada') {
    return (
      <Big
        value={
          h.captacao_12_meses.fundos_com_lancamento === 0
            ? '—'
            : formatMillions(h.captacao_12_meses.liquida)
        }
        context={
          h.captacao_12_meses.fundos_com_lancamento === 0
            ? `${who} · sem aporte ou resgate lançado`
            : `${who} · registrada, 12 meses até ${formatDate(h.data)}`
        }
      />
    );
  }
  return (
    <ul className="flex flex-col gap-1 text-body-md">
      {h.maiores_variacoes.map((v) => (
        <li key={`${v.fundo_id}-${v.classe_nome}`} className="flex justify-between gap-2">
          <span>{v.fundo_nome}</span>
          <span className="tnum">{formatPercent(v.variacao, 2, true)}</span>
        </li>
      ))}
    </ul>
  );
}

function AssetClassesBody() {
  const remote = useRemote('classes_ativo', loadAssetClasses);
  if (!remote || remote.status === 'loading') return <Loading />;
  if (remote.status === 'error')
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  return (
    <BarList
      label="Exposição por classe de ativo"
      items={remote.data.classes_ativo.map((c) => ({
        key: c.classe_ativo,
        label: c.nome,
        value: formatCurrency(c.valor),
        pct: c.pct,
      }))}
    />
  );
}

function DayBody({ metric }: { metric: string }) {
  const remote = useRemote('dia', loadDay);
  if (!remote || remote.status === 'loading') return <Loading />;
  if (remote.status === 'error')
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  const d = remote.data;
  if (metric === 'fechamento_do_dia') {
    return (
      <Big
        value={`${formatNumber(d.por_situacao.validada)} de ${formatNumber(d.total)}`}
        context={`fechadas em ${formatDate(d.data)} · ${formatNumber(d.por_situacao.ausente)} não recebidas`}
      />
    );
  }
  return d.livros.length === 0 ? (
    <p className="text-body-md text-ink-mute">Nenhum livro aberto.</p>
  ) : (
    <ul className="flex flex-col gap-1 text-body-md">
      {d.livros.map((b) => (
        <li key={b.classe_id} className="flex flex-col">
          <span>{b.fundo_nome}</span>
          <span className="tnum text-caption text-ink-mute">
            oficial {b.cota_oficial === null ? '—' : formatNumber(b.cota_oficial, 8)} · gerencial{' '}
            {b.cota_gerencial === null ? '—' : formatNumber(b.cota_gerencial, 8)}
          </span>
        </li>
      ))}
    </ul>
  );
}

function MarketBody({ metric, params }: { metric: string; params: Record<string, unknown> }) {
  const remote = useRemote('mercado', loadMarket);
  if (!remote || remote.status === 'loading') return <Loading />;
  if (remote.status === 'error')
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  const m = remote.data;
  if (metric === 'curva_ettj') {
    return m.curva ? (
      <YieldCurveChart curve={m.curva} />
    ) : (
      <p className="text-body-md text-ink-mute">Sem curva guardada.</p>
    );
  }
  if (metric === 'focus_mediana') {
    const f = m.focus.find((x) => x.indicador === params.indicador);
    if (!f) return <p className="text-body-md text-ink-mute">Sem pesquisa do Focus.</p>;
    return (
      <div className="flex flex-col gap-1">
        <ul className="flex flex-wrap gap-4 text-body-md">
          {f.anos.map((a) => (
            <li key={a.ano} className="flex flex-col">
              <span className="tnum text-caption text-ink-mute">{a.ano}</span>
              <span className="tnum">{formatNumber(a.mediana, 2)}</span>
            </li>
          ))}
        </ul>
        <span className="text-caption text-ink-mute">
          {f.indicador} · {f.unidade} · pesquisa de {formatDate(f.pesquisa)}
        </span>
      </div>
    );
  }
  const s = m.series.find((x) => x.codigo === params.serie);
  if (!s) return <p className="text-body-md text-ink-mute">Série não encontrada.</p>;
  if (metric === 'taxa_diaria_anualizada') {
    return (
      <Big
        value={s.anualizada === null ? '—' : `${formatNumber(s.anualizada, 2)}% a.a.`}
        context={`${s.nome} · ${formatDate(s.ultimo?.data)}${s.atrasada ? ' · atrasada' : ''}`}
      />
    );
  }
  const period = params.periodo === 'no_ano' ? 'no_ano' : 'doze_meses';
  const v = period === 'no_ano' ? s.no_ano : s.doze_meses;
  return (
    <Big
      value={s.em_pontos ? `${formatNumber(v, 2)} p.p.` : formatPercent(v, 2)}
      context={`${s.nome} · ${period === 'no_ano' ? 'no ano' : '12 meses'}${s.atrasada ? ' · atrasada' : ''}`}
    />
  );
}

const HOUSE = [
  'aum_bruto',
  'aum_variacao',
  'receita_gestao_estimada',
  'captacao_liquida_estimada',
  'variacao_cota',
];
const DAY = ['fechamento_do_dia', 'cota_oficial_vs_gerencial'];
const MARKET = ['taxa_diaria_anualizada', 'acumulado_indice', 'focus_mediana', 'curva_ettj'];

/** Um cartão do painel: a métrica do catálogo, lida do módulo que a calcula. */
export function PanelCard({
  type,
  metric,
  params,
  actions,
}: {
  type: CardType | undefined;
  metric: string;
  params: Record<string, unknown>;
  actions?: React.ReactNode;
}) {
  const body = HOUSE.includes(metric) ? (
    <HouseBody metric={metric} params={params} />
  ) : DAY.includes(metric) ? (
    <DayBody metric={metric} />
  ) : MARKET.includes(metric) ? (
    <MarketBody metric={metric} params={params} />
  ) : metric === 'exposicao_por_classe_ativo' ? (
    <AssetClassesBody />
  ) : (
    <p className="text-body-md text-ink-mute">Métrica sem cartão.</p>
  );
  return (
    <Card
      title={type?.nome ?? metric}
      description={type?.definicao}
      actions={
        <span className="flex items-center gap-2">
          {type ? <StatusSeal status={SEALS[type.selo] ?? 'official'} compact /> : null}
          {actions}
        </span>
      }
    >
      {body}
    </Card>
  );
}

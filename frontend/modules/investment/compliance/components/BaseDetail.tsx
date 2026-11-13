import { Button } from '@/shared/components/ui/Button';
import { DataTable } from '@/shared/components/ui/DataTable';
import { Pill } from '@/shared/components/ui/Pill';
import { StatusSeal, type DataStatus } from '@/shared/components/ui/StatusSeal';
import { formatCurrency, formatDate, formatNumber } from '@/shared/utils/format';

import type {
  BaseRow,
  ComplianceWarning,
  PortfolioRead,
  RuleResult,
} from '../schemas/compliance.schemas';
import {
  baseLabel,
  formatLimit,
  formatPct,
  portfolioSourceLabel,
  ruleStatusLabel,
  ruleTone,
  sortRules,
} from '../utils/compliance';

import { ToneBadge } from './ToneBadge';

export interface BaseDetailProps {
  row: BaseRow;
  seal: DataStatus;
  /** Sem `onClose`, o botão de fechar não aparece (o detalhe é a própria página). */
  onClose?: () => void;
}

function RuleComposition({ rule, seal }: { rule: RuleResult; seal: DataStatus }) {
  if (rule.composicao.length === 0 && !rule.mede_securitizadora) return null;
  return (
    <details className="rounded-md border border-hairline px-3 py-2">
      <summary className="cursor-pointer text-body-md text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
        Composição: {rule.nome}
      </summary>
      <div className="mt-3 flex flex-col gap-3">
        {rule.mede_securitizadora ? (
          <p className="text-caption text-ink-mute">
            O emissor medido é a securitizadora, não o devedor.
          </p>
        ) : null}
        <DataTable
          caption={`Composição da regra ${rule.nome}`}
          rows={rule.composicao}
          getRowKey={(item) => item.nome}
          maxHeight={280}
          emptyMessage="Sem composição gravada."
          columns={[
            { key: 'nome', header: 'Nome', render: (item) => item.nome },
            {
              key: 'valor',
              header: 'Valor',
              numeric: true,
              render: (item) => (
                <span className="inline-flex items-center gap-2">
                  {formatCurrency(item.valor)}
                  <StatusSeal status={seal} compact />
                </span>
              ),
            },
            {
              key: 'pct',
              header: '% do PL',
              numeric: true,
              render: (item) => formatPct(item.pct),
            },
          ]}
        />
      </div>
    </details>
  );
}

function Warnings({ warnings }: { warnings: ComplianceWarning[] }) {
  if (warnings.length === 0) return null;
  return (
    <section aria-label="Avisos da avaliação" className="flex flex-col gap-2">
      <h4 className="text-heading-md text-ink-heading">Avisos</h4>
      <ul className="flex flex-col gap-1 text-body-md text-ink">
        {warnings.map((warning, index) => (
          <li key={`${warning.tipo}|${index}`}>{warning.texto}</li>
        ))}
      </ul>
    </section>
  );
}

/** A base aberta: as regras da última execução, a composição, os avisos e as carteiras lidas. */
export function BaseDetail({ row, seal, onClose }: BaseDetailProps) {
  const run = row.ultima_execucao;
  const title = baseLabel(row.fundo, row.classe);

  return (
    <section
      aria-label={`Detalhe da base ${title}`}
      className="flex flex-col gap-5 rounded-lg border border-hairline bg-canvas p-5"
    >
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-heading-md text-ink-heading">{title}</h3>
          {row.classe_id === null ? <Pill>fundo inteiro</Pill> : null}
          <StatusSeal status={seal} />
        </div>
        {onClose ? (
          <Button size="sm" variant="ghost" onClick={onClose}>
            Fechar detalhe
          </Button>
        ) : null}
      </header>

      {!run ? (
        <p className="text-body-md text-ink-mute">
          Esta base ainda não foi avaliada. Use Avaliar agora para gravar a primeira execução.
        </p>
      ) : (
        <>
          <DataTable<RuleResult>
            caption={`Regras avaliadas em ${title}`}
            rows={sortRules(run.resultado.regras)}
            getRowKey={(rule) => rule.regra_id}
            maxHeight={420}
            emptyMessage="Nenhuma regra se aplica a esta base."
            columns={[
              { key: 'nome', header: 'Regra', render: (rule) => rule.nome },
              { key: 'fonte', header: 'Fonte', render: (rule) => rule.fonte_nome },
              {
                key: 'clausula',
                header: 'Cláusula',
                render: (rule) =>
                  rule.modelo ? (
                    <Pill tone="gold">modelo · origem a confirmar</Pill>
                  ) : (
                    rule.clausula
                  ),
              },
              {
                key: 'limite',
                header: 'Limite',
                numeric: true,
                render: (rule) => formatLimit(rule.direcao, rule.limite),
              },
              {
                key: 'valor',
                header: 'Valor',
                numeric: true,
                render: (rule) =>
                  rule.valor === null ? null : (
                    <span className="inline-flex items-center gap-2">
                      {formatPct(rule.valor)}
                      <StatusSeal status={seal} compact />
                    </span>
                  ),
              },
              {
                key: 'situacao',
                header: 'Situação',
                render: (rule) => (
                  <ToneBadge tone={ruleTone(rule.situacao, rule.severidade)}>
                    {ruleStatusLabel(rule.situacao, rule.severidade)}
                  </ToneBadge>
                ),
              },
            ]}
          />

          <div className="flex flex-col gap-2">
            {sortRules(run.resultado.regras).map((rule) => (
              <RuleComposition key={rule.regra_id} rule={rule} seal={seal} />
            ))}
          </div>

          <Warnings warnings={run.resultado.avisos} />

          <section aria-label="Carteiras lidas" className="flex flex-col gap-2">
            <h4 className="text-heading-md text-ink-heading">Carteiras lidas</h4>
            <DataTable<PortfolioRead>
              caption="Carteiras que entraram na avaliação"
              rows={run.resultado.carteiras}
              getRowKey={(item) => item.carteira_id}
              maxHeight={280}
              emptyMessage="Nenhuma carteira lida."
              columns={[
                {
                  key: 'classe',
                  header: 'Classe',
                  render: (item) => item.classe ?? null,
                },
                {
                  key: 'data',
                  header: 'Data',
                  numeric: true,
                  render: (item) => formatDate(item.data),
                },
                {
                  key: 'fonte',
                  header: 'Fonte',
                  render: (item) => portfolioSourceLabel(item.fonte),
                },
                {
                  key: 'pl',
                  header: 'PL',
                  numeric: true,
                  render: (item) => formatCurrency(item.pl),
                },
                {
                  key: 'linhas',
                  header: 'Linhas',
                  numeric: true,
                  render: (item) => formatNumber(item.linhas),
                },
              ]}
            />
          </section>
        </>
      )}
    </section>
  );
}

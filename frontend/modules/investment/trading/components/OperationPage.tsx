'use client';

import Link from 'next/link';
import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { Card } from '@/shared/components/ui/Card';
import { FactList } from '@/shared/components/ui/FactList';
import { FiguresBand } from '@/shared/components/ui/FiguresBand';
import { PageHeader } from '@/shared/components/ui/PageHeader';
import { Pill } from '@/shared/components/ui/Pill';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { formatCurrency, formatDate, formatNumber } from '@/shared/utils/format';

import { getOperation } from '../services/trading.service';
import { isStaleBase, stageLook, type StageLook } from '../utils/tradingView';

import { ImpactTable } from './ImpactTable';
import { OpinionList, RequestOpinionButton } from './OpinionPanels';
import { StageFlow, type StageMode } from './StageFlow';

const load = (key: string) => getOperation(key.split('|')[0]);

export interface OperationPermissions {
  analise: boolean;
  pretrade: boolean;
  aprovacao: boolean;
  ordem: boolean;
  conferencia: boolean;
  cancelar: boolean;
  /** Pedir parecer do gestor (`solicitar_parecer_gestor`). */
  pedirParecer: boolean;
}

const LOOK_CLASSES: Record<StageLook, string> = {
  feita: 'border-primary bg-primary-subdued text-ink',
  atual: 'border-gold bg-gold-subdued text-ink',
  pendente: 'border-hairline text-ink-mute',
  negativa: 'border-overdue text-overdue',
  nao_exigida: 'border-dashed border-hairline text-ink-mute',
};

const LOOK_LABELS: Record<StageLook, string> = {
  feita: 'Feita',
  atual: 'Etapa atual',
  pendente: 'Pendente',
  negativa: 'Resultado negativo',
  nao_exigida: 'Não se aplica',
};

const ACTION_LABELS: Record<string, string> = {
  analise: 'Registrar análise',
  pretrade: 'Rodar pré-trade',
  aprovacao: 'Registrar aprovação',
  ordem: 'Registrar ordem',
  conferencia: 'Conferir com as boletas',
};

/** Operação › Trading › Operação: as etapas, a base congelada, a trilha e a próxima ação. */
export function OperationPage({
  id,
  today,
  permissions,
}: {
  id: string;
  today: string;
  permissions: OperationPermissions;
}) {
  const [version, setVersion] = useState(0);
  const [mode, setMode] = useState<StageMode | null>(null);
  const remote = useRemote(`${id}|${version}`, load);

  if (!remote || remote.status === 'loading') return <LoadingSkeleton variant="page" />;
  if (remote.status === 'error')
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  const op = remote.data;
  const open = op.situacao === 'em_andamento';
  const current = op.etapa_atual as Exclude<keyof OperationPermissions, 'pedirParecer'> | null;
  const canAct = open && current !== null && current in permissions && permissions[current];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={`${op.lado_nome} ${op.ativo}`}
        question={`${op.fundo_nome}${op.classe_nome ? ` · ${op.classe_nome}` : ''}`}
        badges={<Pill>{op.situacao_nome}</Pill>}
        actions={
          <div className="flex gap-2">
            {open && permissions.pedirParecer ? (
              <RequestOpinionButton
                origin={{ kind: 'operation', id: op.id }}
                subject={`${op.lado_nome} ${op.ativo}`}
                onDone={() => setVersion((v) => v + 1)}
              />
            ) : null}
            {open && permissions.cancelar ? (
              <Button variant="secondary" onClick={() => setMode('cancelar')}>
                Cancelar operação
              </Button>
            ) : null}
            {canAct && current ? (
              <Button variant="primary" onClick={() => setMode(current)}>
                {ACTION_LABELS[current]}
              </Button>
            ) : null}
          </div>
        }
      />

      <FiguresBand
        figures={[
          { label: 'Valor', value: formatCurrency(op.valor) },
          {
            label: 'Em % do PL',
            value: op.base.pct_pl === null ? '—' : `${formatNumber(op.base.pct_pl, 2)}%`,
          },
          {
            label: 'Aprovação',
            value: op.exige_comite ? 'Comitê' : 'Gestor',
            context: op.aprovada_em ? `aprovada em ${formatDate(op.aprovada_em)}` : undefined,
          },
          {
            label: 'Data-base',
            value: formatDate(op.base.data_base),
            context: op.base.pl === null ? 'sem PL' : `PL ${formatCurrency(op.base.pl)}`,
          },
        ]}
      />

      {isStaleBase(op.idade_da_carteira_dias) ? (
        <p className="text-body-md text-overdue">
          A carteira da data-base tinha {formatNumber(op.idade_da_carteira_dias)} dias quando a
          operação foi aberta: o pré-trade usa essa foto.
        </p>
      ) : null}

      <ol className="grid grid-cols-2 gap-2 md:grid-cols-6" aria-label="Etapas">
        {op.etapas.map((s) => {
          const look = stageLook(s, op.etapa_atual, op.situacao);
          return (
            <li
              key={s.etapa}
              aria-current={look === 'atual' ? 'step' : undefined}
              className={`flex flex-col rounded-lg border px-3 py-2 ${LOOK_CLASSES[look]}`}
            >
              <span className="text-body-md">{s.nome}</span>
              <span className="text-caption">{s.resultado_nome ?? LOOK_LABELS[look]}</span>
            </li>
          );
        })}
      </ol>

      {op.atividade ? (
        <p className="text-body-md text-ink-secondary">
          Na fila de {op.atividade.area_nome ?? '—'}
          {op.atividade.responsavel
            ? `, com ${op.atividade.responsavel.nome}`
            : ', sem responsável'}
          , prazo{' '}
          <span className={`tnum ${op.atividade.atrasada ? 'text-overdue' : ''}`}>
            {formatDate(op.atividade.prazo)}
          </span>
          .
        </p>
      ) : null}

      {op.ressalvas.length > 0 ? (
        <Card title="Ressalvas">
          <ul className="flex list-disc flex-col gap-1 pl-5 text-body-md">
            {op.ressalvas.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </Card>
      ) : null}

      <OpinionList filter={{ operationId: op.id }} version={version} title="Pareceres do gestor" />

      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <Card title="Trilha">
          <ol className="flex flex-col gap-4">
            {op.trilha.map((e) => (
              <li
                key={e.id}
                className="flex flex-col gap-2 border-b border-hairline pb-4 last:border-0"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="text-body-md text-ink">
                    {e.tipo_nome}
                    {e.resultado_nome ? ` · ${e.resultado_nome}` : ''}
                  </span>
                  <span className="tnum text-caption text-ink-mute">
                    {e.registrado_por ?? 'Sem autor'} · {formatDate(e.registrado_em.slice(0, 10))}
                  </span>
                </div>
                {e.parecer ? <p className="text-body-md text-ink-secondary">{e.parecer}</p> : null}
                {e.aprovada_em ? (
                  <p className="text-caption text-ink-mute">
                    Vale como aprovada em <span className="tnum">{formatDate(e.aprovada_em)}</span>
                  </p>
                ) : null}
                {e.ordem ? (
                  <p className="tnum text-caption text-ink-mute">
                    Ordem de {formatDate(e.ordem.data)}
                    {e.ordem.quantidade !== null ? ` · ${formatNumber(e.ordem.quantidade, 6)}` : ''}
                    {e.ordem.preco !== null ? ` × ${formatNumber(e.ordem.preco, 8)}` : ''}
                    {e.ordem.contraparte ? ` · ${e.ordem.contraparte}` : ''}
                  </p>
                ) : null}
                {e.boletas.length > 0 ? (
                  <ul className="flex flex-col gap-1 text-caption text-ink-mute">
                    {e.boletas.map((b) => (
                      <li key={b.boleta_id} className="tnum">
                        Boleta de {formatDate(b.data_operacao)} · {formatNumber(b.quantidade, 6)} ·{' '}
                        {formatCurrency(b.valor)}
                        {b.cancelada ? ' · cancelada depois' : ''}
                      </li>
                    ))}
                  </ul>
                ) : null}
                {e.impacto ? <ImpactTable impact={e.impacto} /> : null}
              </li>
            ))}
          </ol>
        </Card>

        <Card title="A operação">
          <FactList
            items={[
              ['Segmento', op.segmento_nome],
              ['Ativo do cadastro', op.instrumento_nome ?? 'Não cadastrado'],
              ['Emissor', op.emissor ?? '—'],
              ['Indexador', op.indexador ?? '—'],
              [
                'Quantidade × preço',
                <span key="q" className="tnum">
                  {op.quantidade !== null ? formatNumber(op.quantidade, 6) : '—'} ×{' '}
                  {op.preco !== null ? formatNumber(op.preco, 8) : '—'}
                </span>,
              ],
              [
                'Taxa',
                <span key="t" className="tnum">
                  {op.taxa !== null ? `${formatNumber(op.taxa, 2)}% a.a.` : '—'}
                </span>,
              ],
              [
                'Vencimento',
                <span key="v" className="tnum">
                  {formatDate(op.vencimento)}
                </span>,
              ],
              [
                'Ata',
                op.item_ata ? (
                  <Link
                    key="ata"
                    href={`/operacao/trading/comite/${op.item_ata.ata_id}`}
                    className="text-primary underline"
                  >
                    {op.item_ata.ata_titulo} (v{op.item_ata.ata_versao}),{' '}
                    {formatDate(op.item_ata.data_reuniao)}
                  </Link>
                ) : (
                  '—'
                ),
              ],
              ['Tese', op.tese],
            ]}
          />
        </Card>
      </div>

      <StageFlow
        mode={mode}
        operation={op}
        today={today}
        onClose={() => setMode(null)}
        onDone={() => {
          setMode(null);
          setVersion((v) => v + 1);
        }}
      />
    </div>
  );
}

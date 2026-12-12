'use client';

import { usePathname, useSearchParams } from 'next/navigation';
import { useState } from 'react';

import { InstrumentDocumentsSection } from '@/modules/registration/instruments';
import { Button } from '@/shared/components/ui/Button';
import { ButtonLink } from '@/shared/components/ui/ButtonLink';
import { FactList, PanelSection } from '@/shared/components/ui/FactList';
import { Pill } from '@/shared/components/ui/Pill';
import { SidePanel } from '@/shared/components/ui/SidePanel';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { Tabs } from '@/shared/components/ui/Tabs';
import { useRemote } from '@/shared/lib/useRemote';
import { formatCurrency, formatDate, formatPercent } from '@/shared/utils/format';

import type { Proposal } from '../schemas/realEstate.schemas';
import {
  advanceProposal,
  blockProperty,
  getProperty,
  recuseProposal,
  reverseEvent,
  unblockProperty,
} from '../services/realEstate.service';
import {
  advanceTarget,
  eventSummary,
  isOpenProposal,
  isReversible,
  registrationLabel,
  STAGE_LABELS,
  STATE_LABELS,
} from '../utils/realEstateView';

import { ProposalDialog, ReasonDialog, SaleDialog } from './PropertyDialogs';
import { EndLeaseDialog, LeaseDialog, NoteDialog } from './PropertyFinanceDialogs';
import { PropertyFinance } from './PropertyFinance';
import { PropertyLedger } from './PropertyLedger';

const load = (key: string) => getProperty(key.split('|')[0]);

type Dialog =
  | { kind: 'proposal' }
  | { kind: 'sale' }
  | { kind: 'block' }
  | { kind: 'unblock' }
  | { kind: 'note' }
  | { kind: 'lease' }
  | { kind: 'endLease' }
  | { kind: 'recuse'; proposal: Proposal }
  | { kind: 'reverse'; eventId: string; label: string; approval: boolean };

type PropertyTab = 'resumo' | 'financeiro' | 'despesas' | 'documentos';

const APPROVAL_NOTICE =
  'Pedido enviado: outra pessoa precisa aprovar em Atividades › Aprovações. Quem pede não aprova.';

/**
 * O imóvel aberto sobre a lista: o que a carteira conta, o estado comercial que os fatos dão, as
 * propostas e a linha do tempo. Aqui se edita o que não é cadastro (proposta, venda, bloqueio,
 * anotação). A matrícula e a ficha se editam no Cadastro, a um clique (Editar cadastro); os
 * documentos do imóvel (matrícula, certidão, IPTU, contrato, laudo) se veem e se anexam aqui mesmo,
 * na aba Documentos, e ficam guardados na ficha do instrumento.
 */
export function PropertyPanel({
  id,
  canManage,
  canEditRegistry,
  onClose,
  onChanged,
}: {
  id: string;
  canManage: boolean;
  /** Editar o cadastro e os documentos (editar_cadastro). */
  canEditRegistry: boolean;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [version, setVersion] = useState(0);
  const remote = useRemote(`${id}|${version}`, load);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const pathname = usePathname();
  const params = useSearchParams();
  const aba = params.get('aba');
  const tab: PropertyTab =
    aba === 'documentos' || aba === 'despesas' || aba === 'financeiro' ? aba : 'resumo';
  const tabHref = (next: PropertyTab) => {
    const query = new URLSearchParams(params.toString());
    if (next === 'resumo') query.delete('aba');
    else query.set('aba', next);
    return query.toString() ? `${pathname}?${query.toString()}` : pathname;
  };

  const changed = (message: string | null = null) => {
    setDialog(null);
    setNotice(message);
    setVersion((value) => value + 1);
    onChanged();
  };

  /** Uma ação direta da lista de propostas: avança, e mostra o erro da regra se houver. */
  const run = async (action: () => Promise<string | null>) => {
    setError(null);
    try {
      changed(await action());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível concluir.');
    }
  };

  const detail = remote?.status === 'ready' ? remote.data : null;
  const property = detail?.imovel ?? null;
  const state = property?.estado;

  return (
    <SidePanel
      title={property?.nome ?? 'Imóvel'}
      open
      onClose={onClose}
      footer={
        property ? (
          <ButtonLink
            href={`/cadastro/instrumentos?instrumento=${id}&ficha=caracteristicas`}
            variant="secondary"
          >
            {canEditRegistry ? 'Editar cadastro' : 'Ver cadastro'}
          </ButtonLink>
        ) : null
      }
    >
      {remote?.status === 'loading' ? <LoadingSkeleton variant="page" rows={5} /> : null}
      {remote?.status === 'error' ? (
        <ErrorState code={remote.code}>{remote.message}</ErrorState>
      ) : null}
      {detail && property ? (
        <div className="flex flex-col gap-6">
          <div className="flex flex-wrap items-center gap-2">
            <Pill tone={property.estado === 'disponivel' ? 'neutral' : 'gold'}>
              {STATE_LABELS[property.estado]}
            </Pill>
            {property.motivo_do_bloqueio ? (
              <span className="text-caption text-ink-mute">{property.motivo_do_bloqueio}</span>
            ) : null}
          </div>

          {notice ? (
            <p
              role="status"
              className="rounded-md bg-primary-subdued px-3 py-2 text-body-md text-primary"
            >
              {notice}
            </p>
          ) : null}
          {error ? (
            <p role="alert" className="text-body-md text-destructive">
              {error}
            </p>
          ) : null}

          <Tabs
            label="Ficha do imóvel"
            activeId={tab}
            items={[
              { id: 'resumo', label: 'Resumo', href: tabHref('resumo') },
              { id: 'financeiro', label: 'Financeiro', href: tabHref('financeiro') },
              { id: 'despesas', label: 'Fluxo de Caixa', href: tabHref('despesas') },
              { id: 'documentos', label: 'Documentos', href: tabHref('documentos') },
            ]}
          />

          {tab === 'financeiro' ? (
            <PropertyFinance
              propertyId={id}
              propertyName={property.nome}
              canManage={canManage}
              onChanged={onChanged}
            />
          ) : tab === 'despesas' ? (
            <PropertyLedger
              propertyId={id}
              propertyName={property.nome}
              canManage={canManage}
              onChanged={onChanged}
            />
          ) : tab === 'documentos' ? (
            <InstrumentDocumentsSection
              instrumentId={id}
              instrumentName={property.nome}
              canEdit={canEditRegistry}
              emptyHint="Matrícula, certidão de ônus, IPTU, contrato de compra e venda e laudos do imóvel ficam aqui."
            />
          ) : (
            <>
              <FactList
                items={[
                  [
                    'Empreendimento',
                    [property.empreendimento, property.torre].filter(Boolean).join(' · ') || null,
                  ],
                  ['Matrícula', registrationLabel(property.matricula)],
                  ['Cartório', property.cartorio],
                  ['Fundo', property.fundo_nome],
                  ['Última carteira', formatDate(property.ultima_carteira)],
                  [
                    'Valor na carteira',
                    property.valor_atual === null ? null : formatCurrency(property.valor_atual),
                  ],
                  [
                    'Variação desde a primeira',
                    property.variacao_pct === null
                      ? null
                      : formatPercent(property.variacao_pct, 1, true),
                  ],
                  ...(property.locacao
                    ? ([
                        ['Inquilino', property.locacao.inquilino],
                        [
                          'Aluguel mensal',
                          property.locacao.aluguel === null
                            ? null
                            : formatCurrency(property.locacao.aluguel),
                        ],
                        ['Locação desde', formatDate(property.locacao.inicio)],
                        ['Fim previsto', formatDate(property.locacao.fim_previsto)],
                      ] as [string, string | null][])
                    : []),
                  ...(property.vendido_por === 'saida_da_carteira'
                    ? ([['Venda', 'Saiu da carteira; sem venda registrada']] as [
                        string,
                        string | null,
                      ][])
                    : []),
                  ...(property.venda
                    ? ([
                        ['Venda', formatDate(property.venda.data)],
                        [
                          'Preço de venda',
                          property.venda.preco === null
                            ? null
                            : formatCurrency(property.venda.preco),
                        ],
                        ['Comprador', property.venda.comprador],
                      ] as [string, string | null][])
                    : []),
                ]}
              />

              {canManage ? (
                <div className="flex flex-wrap gap-2">
                  {state !== 'vendido' && state !== 'bloqueado' ? (
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => setDialog({ kind: 'proposal' })}
                    >
                      Nova proposta
                    </Button>
                  ) : null}
                  {property.venda === null && state !== 'bloqueado' ? (
                    <Button size="sm" onClick={() => setDialog({ kind: 'sale' })}>
                      Registrar venda
                    </Button>
                  ) : null}
                  {state === 'alugado' ? (
                    <Button size="sm" onClick={() => setDialog({ kind: 'endLease' })}>
                      Encerrar locação
                    </Button>
                  ) : null}
                  {state === 'disponivel' || state === 'em_negociacao' ? (
                    <Button size="sm" onClick={() => setDialog({ kind: 'lease' })}>
                      Registrar locação
                    </Button>
                  ) : null}
                  {state === 'bloqueado' ? (
                    <Button size="sm" onClick={() => setDialog({ kind: 'unblock' })}>
                      Desbloquear
                    </Button>
                  ) : state !== 'vendido' ? (
                    <Button size="sm" onClick={() => setDialog({ kind: 'block' })}>
                      Bloquear
                    </Button>
                  ) : null}
                  <Button variant="ghost" size="sm" onClick={() => setDialog({ kind: 'note' })}>
                    Anotar
                  </Button>
                </div>
              ) : null}
              <PanelSection title="Propostas">
                {detail.propostas.length === 0 ? (
                  <p className="text-body-md text-ink-mute">Nenhuma proposta neste imóvel.</p>
                ) : (
                  <ul className="flex flex-col gap-3">
                    {detail.propostas.map((proposal) => {
                      const open = isOpenProposal(proposal.etapa, proposal.vencida);
                      const target = advanceTarget(proposal.etapa);
                      return (
                        <li
                          key={proposal.id}
                          className="flex flex-col gap-2 rounded-lg border border-hairline p-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-body-md text-ink">
                              {proposal.cliente}
                              <span className="tnum text-ink-mute">
                                {' '}
                                · {formatCurrency(proposal.valor)}
                              </span>
                            </span>
                            <Pill tone={proposal.etapa === 'recusada' ? 'neutral' : 'gold'}>
                              {proposal.vencida ? 'Vencida' : STAGE_LABELS[proposal.etapa]}
                            </Pill>
                          </div>
                          <p className="text-caption text-ink-mute">
                            {[
                              proposal.corretor ? `Corretor ${proposal.corretor}` : null,
                              proposal.validade
                                ? `válida até ${formatDate(proposal.validade)}`
                                : null,
                              proposal.motivo_da_recusa,
                            ]
                              .filter(Boolean)
                              .join(' · ') || ' '}
                          </p>
                          {canManage && open && state !== 'bloqueado' ? (
                            <div className="flex flex-wrap gap-2">
                              {target ? (
                                <Button
                                  size="sm"
                                  onClick={() =>
                                    void run(async () => {
                                      const result = await advanceProposal(
                                        proposal.id,
                                        target,
                                        null
                                      );
                                      return result.registrado ? null : APPROVAL_NOTICE;
                                    })
                                  }
                                >
                                  {target === 'aprovada'
                                    ? 'Pedir aprovação'
                                    : `Avançar: ${STAGE_LABELS[target]}`}
                                </Button>
                              ) : null}
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setDialog({ kind: 'recuse', proposal })}
                              >
                                Recusar
                              </Button>
                            </div>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </PanelSection>

              <PanelSection title="Linha do tempo">
                {detail.linha_do_tempo.length === 0 ? (
                  <p className="text-body-md text-ink-mute">Nenhum fato registrado.</p>
                ) : (
                  <ol className="flex flex-col gap-3">
                    {detail.linha_do_tempo.map((item) => (
                      <li
                        key={item.id}
                        className={`flex flex-col gap-0.5 border-l-2 pl-3 ${
                          item.estornado ? 'border-hairline opacity-60' : 'border-gold'
                        }`}
                      >
                        <span className="text-body-md text-ink">
                          {item.rotulo}
                          {item.estornado ? (
                            <span className="text-caption text-ink-mute"> · estornado</span>
                          ) : null}
                        </span>
                        <span className="text-caption text-ink-secondary">
                          {eventSummary(item.tipo, item.detalhes, formatCurrency)}
                        </span>
                        <span className="tnum text-caption text-ink-mute">
                          {formatDate(item.data ?? item.registrado_em)}
                          {item.registrado_por ? ` · ${item.registrado_por}` : ''}
                          {item.aprovado_por ? ` · aprovado por ${item.aprovado_por}` : ''}
                          {item.motivo_do_estorno ? ` · ${item.motivo_do_estorno}` : ''}
                        </span>
                        {canManage && !item.estornado && isReversible(item.tipo) ? (
                          <button
                            type="button"
                            className="self-start text-caption text-primary underline-offset-2 hover:underline"
                            onClick={() =>
                              setDialog({
                                kind: 'reverse',
                                eventId: item.id,
                                label: item.rotulo,
                                approval: item.tipo === 'venda',
                              })
                            }
                          >
                            Estornar
                          </button>
                        ) : null}
                      </li>
                    ))}
                  </ol>
                )}
              </PanelSection>
            </>
          )}
        </div>
      ) : null}
      {dialog?.kind === 'proposal' && property ? (
        <ProposalDialog
          propertyId={id}
          propertyName={property.nome}
          onDone={() => changed()}
          onClose={() => setDialog(null)}
        />
      ) : null}
      {dialog?.kind === 'sale' && property && detail ? (
        <SaleDialog
          propertyId={id}
          propertyName={property.nome}
          proposals={detail.propostas}
          onDone={() => changed(APPROVAL_NOTICE)}
          onClose={() => setDialog(null)}
        />
      ) : null}
      {dialog?.kind === 'block' ? (
        <ReasonDialog
          title="Bloquear o imóvel"
          label="Justificativa"
          hint="Um imóvel bloqueado não recebe proposta nem venda."
          submitLabel="Bloquear"
          onSubmit={async (text) => {
            await blockProperty(id, text);
            changed();
          }}
          onClose={() => setDialog(null)}
        />
      ) : null}
      {dialog?.kind === 'unblock' ? (
        <ReasonDialog
          title="Desbloquear o imóvel"
          label="Nota"
          required={false}
          submitLabel="Desbloquear"
          onSubmit={async (text) => {
            await unblockProperty(id, text || null);
            changed();
          }}
          onClose={() => setDialog(null)}
        />
      ) : null}
      {dialog?.kind === 'note' && property ? (
        <NoteDialog
          propertyId={id}
          propertyName={property.nome}
          onDone={() => changed()}
          onClose={() => setDialog(null)}
        />
      ) : null}
      {dialog?.kind === 'lease' && property ? (
        <LeaseDialog
          propertyId={id}
          propertyName={property.nome}
          onDone={() => changed()}
          onClose={() => setDialog(null)}
        />
      ) : null}
      {dialog?.kind === 'endLease' && property ? (
        <EndLeaseDialog
          propertyId={id}
          propertyName={property.nome}
          onDone={() => changed()}
          onClose={() => setDialog(null)}
        />
      ) : null}{' '}
      {dialog?.kind === 'recuse' ? (
        <ReasonDialog
          title="Recusar a proposta"
          subtitle={`${dialog.proposal.cliente} · ${formatCurrency(dialog.proposal.valor)}`}
          label="Motivo"
          submitLabel="Recusar"
          onSubmit={async (text) => {
            await recuseProposal(dialog.proposal.id, text);
            changed();
          }}
          onClose={() => setDialog(null)}
        />
      ) : null}
      {dialog?.kind === 'reverse' ? (
        <ReasonDialog
          title={`Estornar: ${dialog.label}`}
          subtitle={dialog.approval ? 'O estorno da venda passa pelo segundo olho.' : undefined}
          label="Motivo do estorno"
          submitLabel={dialog.approval ? 'Pedir aprovação' : 'Estornar'}
          onSubmit={async (text) => {
            await reverseEvent(dialog.eventId, text);
            changed(dialog.approval ? APPROVAL_NOTICE : null);
          }}
          onClose={() => setDialog(null)}
        />
      ) : null}
    </SidePanel>
  );
}

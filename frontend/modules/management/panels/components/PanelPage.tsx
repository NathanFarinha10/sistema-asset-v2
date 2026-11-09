'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';

import { getHouse } from '@/modules/investment/funds';
import { getMarket } from '@/modules/registration/market-references';
import { Button } from '@/shared/components/ui/Button';
import { Card } from '@/shared/components/ui/Card';
import { Field, Select, TextArea, TextInput } from '@/shared/components/ui/Field';
import { PageHeader } from '@/shared/components/ui/PageHeader';
import { Pill } from '@/shared/components/ui/Pill';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';

import type { CardDraft, CardType, PanelDetail } from '../schemas/panels.schemas';
import {
  archivePanel,
  duplicatePanel,
  getPanel,
  listCardTypes,
  savePanel,
} from '../services/panels.service';
import {
  CARD_FIELDS,
  cleanParams,
  defaultParams,
  move,
  PARAM_OPTIONS,
  paramName,
  type ParamKind,
} from '../utils/cards';

import { PanelCard } from './PanelCard';

const loadPanel = (key: string) => getPanel(key.split('|')[0]);
const loadTypes = () => listCardTypes();
const loadManagers = async () => (await getHouse(new URLSearchParams()))?.gestoras ?? [];
const loadSeries = async () => (await getMarket(new URLSearchParams())).series;

const errorText = (error: unknown) =>
  error instanceof Error ? error.message : 'Não foi possível salvar.';

const LABELS: Record<ParamKind, string> = {
  gestora: 'Gestora',
  comparacao: 'Comparação',
  serie_diaria: 'Série',
  serie: 'Série',
  periodo: 'Período',
  indicador: 'Indicador',
};

function ParamField({
  kind,
  value,
  onChange,
}: {
  kind: ParamKind;
  value: string;
  onChange: (value: string) => void;
}) {
  const managers = useRemote(kind === 'gestora' ? 'gestoras' : null, loadManagers);
  const series = useRemote(kind === 'serie' ? 'series' : null, loadSeries);
  const options: [string, string][] =
    kind === 'gestora'
      ? [
          ['', 'Todas as gestoras'],
          ...(managers?.status === 'ready'
            ? managers.data.map((g): [string, string] => [g.chave, g.nome])
            : []),
        ]
      : kind === 'serie'
        ? series?.status === 'ready'
          ? series.data.map((s): [string, string] => [s.codigo, s.nome])
          : [[value, value]]
        : PARAM_OPTIONS[kind];
  return (
    <Field label={LABELS[kind]}>
      <Select value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map(([id, label]) => (
          <option key={id} value={id}>
            {label}
          </option>
        ))}
      </Select>
    </Field>
  );
}

function Editor({
  panel,
  types,
  onDone,
}: {
  panel: PanelDetail;
  types: CardType[];
  onDone: () => void;
}) {
  const [name, setName] = useState(panel.nome);
  const [description, setDescription] = useState(panel.descricao ?? '');
  const [cards, setCards] = useState<CardDraft[]>(
    panel.lista_cartoes.map((c, i) => ({
      key: i,
      metrica: c.metrica,
      parametros: Object.fromEntries(
        Object.entries(c.parametros).map(([k, v]) => [k, typeof v === 'string' ? v : ''])
      ),
    }))
  );
  const [adding, setAdding] = useState(types[0]?.metrica ?? '');
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });
  const nextKey = () => Math.max(0, ...cards.map((c) => c.key)) + 1;
  const typeOf = (metric: string) => types.find((t) => t.metrica === metric);

  const save = async () => {
    setState({ busy: true, error: null });
    try {
      await savePanel(panel.id, {
        nome: name.trim(),
        descricao: description.trim() || null,
        cartoes: cards.map((c) => ({ metrica: c.metrica, parametros: cleanParams(c.parametros) })),
      });
      onDone();
    } catch (error) {
      setState({ busy: false, error: errorText(error) });
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <Card title="O painel">
        <div className="grid gap-3 md:grid-cols-2">
          <Field label="Nome">
            <TextInput value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label="Descrição">
            <TextArea
              rows={1}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </Field>
        </div>
      </Card>
      <Card
        title="Cartões"
        description="Cada cartão é uma métrica do catálogo (Gestão › Catálogo de métricas)."
      >
        <ol className="flex flex-col gap-3">
          {cards.map((card, index) => (
            <li
              key={card.key}
              className="flex flex-col gap-3 rounded-lg border border-hairline p-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-body-md text-ink">
                  {index + 1}. {typeOf(card.metrica)?.nome ?? card.metrica}
                </span>
                <span className="flex gap-1">
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label="Subir o cartão"
                    disabled={index === 0}
                    onClick={() => setCards(move(cards, index, -1))}
                  >
                    ↑
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label="Descer o cartão"
                    disabled={index === cards.length - 1}
                    onClick={() => setCards(move(cards, index, 1))}
                  >
                    ↓
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setCards(cards.filter((_, i) => i !== index))}
                  >
                    Tirar
                  </Button>
                </span>
              </div>
              {(CARD_FIELDS[card.metrica] ?? []).length > 0 ? (
                <div className="grid gap-3 md:grid-cols-2">
                  {(CARD_FIELDS[card.metrica] ?? []).map((kind) => (
                    <ParamField
                      key={kind}
                      kind={kind}
                      value={card.parametros[paramName(kind)] ?? ''}
                      onChange={(value) =>
                        setCards(
                          cards.map((c, i) =>
                            i === index
                              ? { ...c, parametros: { ...c.parametros, [paramName(kind)]: value } }
                              : c
                          )
                        )
                      }
                    />
                  ))}
                </div>
              ) : null}
            </li>
          ))}
        </ol>
        <div className="mt-4 flex flex-wrap items-end gap-2">
          <Field label="Métrica do catálogo" className="min-w-72">
            <Select value={adding} onChange={(e) => setAdding(e.target.value)}>
              {types.map((t) => (
                <option key={t.metrica} value={t.metrica}>
                  {t.nome}
                </option>
              ))}
            </Select>
          </Field>
          <Button
            variant="secondary"
            disabled={!adding || cards.length >= 24}
            onClick={() =>
              setCards([
                ...cards,
                { key: nextKey(), metrica: adding, parametros: defaultParams(adding) },
              ])
            }
          >
            Acrescentar cartão
          </Button>
        </div>
      </Card>
      {state.error ? (
        <p role="alert" className="text-body-md text-destructive">
          {state.error}
        </p>
      ) : null}
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onDone} disabled={state.busy}>
          Descartar
        </Button>
        <Button variant="primary" onClick={() => void save()} disabled={state.busy || !name.trim()}>
          Salvar painel
        </Button>
      </div>
    </div>
  );
}

/**
 * Dashboard Geral › Painel salvo (pacote dashboard-geral, fase C): os cartões, cada um lendo o
 * número do módulo que o calcula. O dono edita, compartilha e arquiva; quem recebeu o link vê e
 * pode duplicar.
 */
export function PanelPage({ id }: { id: string }) {
  const router = useRouter();
  const params = useSearchParams();
  const [version, setVersion] = useState(0);
  const [editing, setEditing] = useState(params.get('editar') === '1');
  const [notice, setNotice] = useState<{ text: string; error: boolean } | null>(null);
  const remote = useRemote(`${id}|${version}`, loadPanel);
  const types = useRemote('tipos', loadTypes);

  if (!remote || remote.status === 'loading' || !types || types.status === 'loading') {
    return <LoadingSkeleton variant="page" />;
  }
  if (remote.status === 'error')
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  if (types.status === 'error') return <ErrorState code={types.code}>{types.message}</ErrorState>;
  const panel = remote.data;
  const shared = panel.visibilidade === 'compartilhado';

  const act = async (fn: () => Promise<void>, ok: string) => {
    setNotice(null);
    try {
      await fn();
      setNotice({ text: ok, error: false });
      setVersion((v) => v + 1);
    } catch (error) {
      setNotice({ text: errorText(error), error: true });
    }
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href.split('?')[0]);
      setNotice({ text: 'Link copiado. Abre para quem está logado.', error: false });
    } catch {
      setNotice({ text: 'Não foi possível copiar; copie o endereço da barra.', error: true });
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={panel.nome}
        question={panel.descricao ?? (panel.meu ? 'Meu painel' : `Painel de ${panel.dono.nome}`)}
        badges={shared ? <Pill>Compartilhado</Pill> : null}
        actions={
          editing ? null : panel.editavel ? (
            <div className="flex flex-wrap gap-2">
              <Button
                variant="ghost"
                onClick={() =>
                  void act(
                    () =>
                      savePanel(panel.id, { visibilidade: shared ? 'privado' : 'compartilhado' }),
                    shared
                      ? 'O painel voltou a ser só seu.'
                      : 'Compartilhado: quem tem o link e está logado vê.'
                  )
                }
              >
                {shared ? 'Deixar de compartilhar' : 'Compartilhar'}
              </Button>
              {shared ? (
                <Button variant="ghost" onClick={() => void copyLink()}>
                  Copiar link
                </Button>
              ) : null}
              <Button
                variant="ghost"
                onClick={() =>
                  void (async () => {
                    try {
                      await archivePanel(panel.id);
                      router.push('/inicio/paineis');
                    } catch (error) {
                      setNotice({ text: errorText(error), error: true });
                    }
                  })()
                }
              >
                Arquivar
              </Button>
              <Button variant="primary" onClick={() => setEditing(true)}>
                Editar
              </Button>
            </div>
          ) : (
            <Button
              variant="primary"
              onClick={() =>
                void (async () => {
                  try {
                    router.push(`/inicio/paineis/${await duplicatePanel(panel.id)}`);
                  } catch (error) {
                    setNotice({ text: errorText(error), error: true });
                  }
                })()
              }
            >
              Duplicar para mim
            </Button>
          )
        }
      />
      {notice ? (
        <p
          role={notice.error ? 'alert' : 'status'}
          className={`text-body-md ${notice.error ? 'text-destructive' : 'text-ink-secondary'}`}
        >
          {notice.text}
        </p>
      ) : null}
      {editing ? (
        <Editor
          key={version}
          panel={panel}
          types={types.data}
          onDone={() => {
            setEditing(false);
            setVersion((v) => v + 1);
          }}
        />
      ) : panel.lista_cartoes.length === 0 ? (
        <Card title="Painel vazio">
          <p className="text-body-md text-ink-mute">
            {panel.editavel
              ? 'Use Editar para escolher as métricas.'
              : 'O dono ainda não pôs cartões.'}
          </p>
        </Card>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          {panel.lista_cartoes.map((c) => (
            <PanelCard
              key={c.id}
              type={types.data.find((t) => t.metrica === c.metrica)}
              metric={c.metrica}
              params={c.parametros}
            />
          ))}
        </div>
      )}
    </div>
  );
}

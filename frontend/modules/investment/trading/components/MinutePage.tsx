'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { Card } from '@/shared/components/ui/Card';
import { FactList } from '@/shared/components/ui/FactList';
import { DateInput, Field, Select, TextArea, TextInput } from '@/shared/components/ui/Field';
import { PageHeader } from '@/shared/components/ui/PageHeader';
import { Pill } from '@/shared/components/ui/Pill';
import { RichTextEditor } from '@/shared/components/ui/RichTextEditor';
import { RichTextView } from '@/shared/components/ui/RichTextView';
import { SearchPicker, type PickerOption } from '@/shared/components/ui/SearchPicker';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { isRichTextEmpty } from '@/shared/lib/richText';
import { useRemote } from '@/shared/lib/useRemote';
import { formatCurrency, formatDate } from '@/shared/utils/format';

import type { EsgReview, MinuteDetail, Voter } from '../schemas/trading.schemas';
import {
  closeMinute,
  correctMinute,
  getMinute,
  listVoters,
  searchAssets,
  updateMinute,
} from '../services/trading.service';
import { parseAmount } from '../utils/tradingView';

import { ImpactTable } from './ImpactTable';

const load = (key: string) => getMinute(key.split('|')[0]);
const loadVoters = () => listVoters();

const GUEST = 'Convidado';
const VOTE_OPTIONS: [string, string][] = [
  ['favoravel', 'Favorável'],
  ['contrario', 'Contrário'],
  ['abstencao', 'Abstenção'],
];
const DECISION_OPTIONS: [string, string][] = [
  ['aprovado', 'Aprovado'],
  ['aprovado_ressalvas', 'Aprovado com ressalvas'],
  ['reprovado', 'Reprovado'],
];

interface ItemDraft {
  key: number;
  side: 'compra' | 'venda';
  asset: PickerOption | null;
  label: string;
  max: string;
  note: string;
}

interface VoteDraft {
  userId: string;
  role: string;
  vote: 'favoravel' | 'contrario' | 'abstencao';
}

const errorText = (error: unknown) =>
  error instanceof Error ? error.message : 'Não foi possível salvar a ata.';

function DraftEditor({
  minute,
  intro,
  onChanged,
}: {
  minute: MinuteDetail;
  intro: string;
  onChanged: () => void;
}) {
  const voters = useRemote('participantes', loadVoters);
  const [title, setTitle] = useState(minute.titulo);
  const [date, setDate] = useState(minute.data_reuniao ?? '');
  const [agenda, setAgenda] = useState<string | null>(minute.pauta);
  const [conditions, setConditions] = useState(minute.condicoes ?? '');
  const [notes, setNotes] = useState(minute.notas ?? '');
  const [esg, setEsg] = useState<EsgReview[]>(minute.esg);
  const [items, setItems] = useState<ItemDraft[]>(
    minute.itens.map((i, index) => ({
      key: index,
      side: i.lado,
      asset: i.instrumento_id
        ? { id: i.instrumento_id, label: i.instrumento_nome ?? i.ativo }
        : null,
      label: i.ativo,
      max: String(i.valor_maximo),
      note: i.observacao ?? '',
    }))
  );
  const [votes, setVotes] = useState<VoteDraft[]>(
    minute.votos.map((v) => ({ userId: v.usuario_id, role: v.papel, vote: v.voto }))
  );
  const [decision, setDecision] = useState('aprovado');
  const [state, setState] = useState<{ busy: boolean; error: string | null; saved: boolean }>({
    busy: false,
    error: null,
    saved: false,
  });

  const people: Voter[] = voters?.status === 'ready' ? voters.data : [];
  const nextKey = () => Math.max(0, ...items.map((i) => i.key)) + 1;

  const patch = () => ({
    titulo: title.trim(),
    data_reuniao: date,
    pauta: agenda,
    condicoes: conditions.trim() || null,
    notas: notes.trim() || null,
    esg: esg.map((r) => ({ pillar: r.pillar, analisado: r.analisado, evidencia: r.evidencia })),
    itens: items.map((i) => ({
      lado: i.side,
      instrumento_id: i.asset?.id ?? null,
      ativo: i.label.trim() || i.asset?.label || '',
      valor_maximo: parseAmount(i.max) ?? 0,
      observacao: i.note.trim() || null,
    })),
    votos: votes
      .filter((v) => v.userId)
      .map((v) => ({ usuario_id: v.userId, papel: v.role, voto: v.vote, observacao: null })),
  });

  const save = async (): Promise<boolean> => {
    setState({ busy: true, error: null, saved: false });
    try {
      await updateMinute(minute.id, patch());
      setState({ busy: false, error: null, saved: true });
      return true;
    } catch (error) {
      setState({ busy: false, error: errorText(error), saved: false });
      return false;
    }
  };

  const close = async () => {
    if (!(await save())) return;
    setState({ busy: true, error: null, saved: false });
    try {
      await closeMinute(minute.id, decision);
      onChanged();
    } catch (error) {
      setState({ busy: false, error: errorText(error), saved: false });
    }
  };

  const approving = decision !== 'reprovado';
  const esgIncomplete = esg.some((r) => !r.analisado);

  return (
    <div className="flex flex-col gap-6">
      <Card title="A reunião">
        <div className="grid gap-3 md:grid-cols-[2fr_1fr]">
          <Field label="Título">
            <TextInput value={title} onChange={(e) => setTitle(e.target.value)} />
          </Field>
          <Field label="Data da reunião" hint="É a data da aprovação das operações.">
            <DateInput value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
        </div>
        <div className="mt-3">
          <RichTextEditor label="Pauta" value={agenda} onChange={setAgenda} />
        </div>
      </Card>

      <Card
        title="Operações nomeadas"
        description="A ata aprova cada operação com ativo, sentido e valor máximo. Cada item aprova uma operação da esteira só."
      >
        <div className="flex flex-col gap-4">
          {items.map((item, index) => (
            <div
              key={item.key}
              className="flex flex-col gap-3 rounded-lg border border-hairline p-3"
            >
              <div className="grid gap-3 md:grid-cols-[1fr_2fr_1fr]">
                <Field label="Sentido">
                  <Select
                    value={item.side}
                    onChange={(e) =>
                      setItems(
                        items.map((x, i) =>
                          i === index ? { ...x, side: e.target.value as ItemDraft['side'] } : x
                        )
                      )
                    }
                  >
                    <option value="compra">Compra</option>
                    <option value="venda">Venda</option>
                  </Select>
                </Field>
                <Field label="Descrição do ativo">
                  <TextInput
                    value={item.label}
                    onChange={(e) =>
                      setItems(
                        items.map((x, i) => (i === index ? { ...x, label: e.target.value } : x))
                      )
                    }
                  />
                </Field>
                <Field label="Valor máximo (R$)">
                  <TextInput
                    inputMode="decimal"
                    className="tnum"
                    value={item.max}
                    onChange={(e) =>
                      setItems(
                        items.map((x, i) => (i === index ? { ...x, max: e.target.value } : x))
                      )
                    }
                  />
                </Field>
              </div>
              <Field label="Ativo do cadastro" hint="Com o ativo, só a operação dele usa o item.">
                <SearchPicker
                  label="Buscar ativo"
                  placeholder="Ticker, ISIN, código CETIP ou nome"
                  value={item.asset}
                  search={searchAssets}
                  onChange={(asset) =>
                    setItems(
                      items.map((x, i) =>
                        i === index ? { ...x, asset, label: x.label || asset?.label || '' } : x
                      )
                    )
                  }
                />
              </Field>
              <div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setItems(items.filter((_, i) => i !== index))}
                >
                  Tirar item
                </Button>
              </div>
            </div>
          ))}
          <div>
            <Button
              variant="secondary"
              onClick={() =>
                setItems([
                  ...items,
                  { key: nextKey(), side: 'compra', asset: null, label: '', max: '', note: '' },
                ])
              }
            >
              Acrescentar operação
            </Button>
          </div>
        </div>
      </Card>

      <Card
        title="Participantes e votos"
        description="Aprova com voto favorável do Diretor de risco e compliance e de pelo menos um entre Diretor de gestão e Gestor de portfólio. Convidado não conta para o quórum."
      >
        <div className="flex flex-col gap-3">
          {voters?.status === 'ready' && people.length === 0 ? (
            <p className="text-body-md text-overdue">
              Nenhuma pessoa cadastrada com papel de voto. Dê os papéis em Gestão › Usuários e
              acessos.
            </p>
          ) : null}
          {votes.map((v, index) => {
            const person = people.find((p) => p.id === v.userId);
            return (
              <div
                key={`${v.userId}-${index}`}
                className="grid gap-3 md:grid-cols-[2fr_2fr_1fr_auto]"
              >
                <Field label="Pessoa">
                  <Select
                    value={v.userId}
                    onChange={(e) => {
                      const chosen = people.find((p) => p.id === e.target.value);
                      setVotes(
                        votes.map((x, i) =>
                          i === index
                            ? { ...x, userId: e.target.value, role: chosen?.papeis[0] ?? GUEST }
                            : x
                        )
                      );
                    }}
                  >
                    <option value="">Escolha…</option>
                    {people.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nome}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Vota como">
                  <Select
                    value={v.role}
                    onChange={(e) =>
                      setVotes(
                        votes.map((x, i) => (i === index ? { ...x, role: e.target.value } : x))
                      )
                    }
                  >
                    {[...(person?.papeis ?? []), GUEST].map((role) => (
                      <option key={role} value={role}>
                        {role}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Voto">
                  <Select
                    value={v.vote}
                    onChange={(e) =>
                      setVotes(
                        votes.map((x, i) =>
                          i === index ? { ...x, vote: e.target.value as VoteDraft['vote'] } : x
                        )
                      )
                    }
                  >
                    {VOTE_OPTIONS.map(([id, label]) => (
                      <option key={id} value={id}>
                        {label}
                      </option>
                    ))}
                  </Select>
                </Field>
                <div className="flex items-end">
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label="Tirar participante"
                    onClick={() => setVotes(votes.filter((_, i) => i !== index))}
                  >
                    Tirar
                  </Button>
                </div>
              </div>
            );
          })}
          <div>
            <Button
              variant="secondary"
              onClick={() => setVotes([...votes, { userId: '', role: GUEST, vote: 'favoravel' }])}
            >
              Acrescentar participante
            </Button>
          </div>
        </div>
      </Card>

      <Card title="Análise de adequação aos princípios ESG" description={intro}>
        <div className="flex flex-col gap-4">
          {esg.map((r, index) => (
            <div
              key={r.pillar}
              className="flex flex-col gap-2 border-b border-hairline pb-3 last:border-0"
            >
              <label className="flex items-start gap-2 text-body-md text-ink">
                <input
                  type="checkbox"
                  className="mt-1"
                  checked={r.analisado}
                  onChange={(e) =>
                    setEsg(
                      esg.map((x, i) => (i === index ? { ...x, analisado: e.target.checked } : x))
                    )
                  }
                />
                <span>
                  <span className="font-medium">{r.label}</span> · {r.factorTitle}
                  <span className="block text-caption text-ink-mute">
                    {r.factor} Mitigação: {r.mitigation}
                  </span>
                </span>
              </label>
              <Field label={`Evidência (${r.label ?? r.pillar})`}>
                <TextInput
                  value={r.evidencia ?? ''}
                  onChange={(e) =>
                    setEsg(
                      esg.map((x, i) =>
                        i === index ? { ...x, evidencia: e.target.value || null } : x
                      )
                    )
                  }
                />
              </Field>
            </div>
          ))}
        </div>
      </Card>

      <Card title="Decisão">
        <div className="flex flex-col gap-3">
          <Field label="Condições">
            <TextArea rows={2} value={conditions} onChange={(e) => setConditions(e.target.value)} />
          </Field>
          <Field label="Notas">
            <TextArea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </Field>
          <Field label="Decisão ao fechar">
            <Select value={decision} onChange={(e) => setDecision(e.target.value)}>
              {DECISION_OPTIONS.map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>
          {approving && esgIncomplete ? (
            <p className="text-body-md text-overdue">
              Aprovar sem os três pilares ESG analisados é permitido, mas fica registrado.
            </p>
          ) : null}
          {(approving ? minute.quorum.aprovar : minute.quorum.reprovar).length > 0 ? (
            <ul className="flex flex-col gap-1 text-body-md text-ink-secondary">
              {(approving ? minute.quorum.aprovar : minute.quorum.reprovar).map((p) => (
                <li key={p}>{p}</li>
              ))}
              <li className="text-caption text-ink-mute">Conforme os votos já salvos.</li>
            </ul>
          ) : null}
          <p className="text-caption text-ink-mute">
            Fechada, a ata não muda: a correção é uma versão nova. O impacto das operações é
            calculado e congelado no servidor ao fechar.
          </p>
          {state.error ? (
            <p role="alert" className="text-body-md text-destructive">
              {state.error}
            </p>
          ) : null}
          {state.saved ? (
            <p role="status" className="text-body-md text-ink-secondary">
              Rascunho salvo.
            </p>
          ) : null}
          <div className="flex gap-2">
            <Button
              variant="secondary"
              disabled={state.busy}
              onClick={() => void save().then((ok) => ok && onChanged())}
            >
              Salvar rascunho
            </Button>
            <Button variant="primary" disabled={state.busy} onClick={() => void close()}>
              Fechar a ata
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
}

function ClosedView({ minute }: { minute: MinuteDetail }) {
  return (
    <div className="flex flex-col gap-6">
      {isRichTextEmpty(minute.pauta) ? null : (
        <Card title="Pauta">
          <RichTextView value={minute.pauta} />
        </Card>
      )}
      <Card title="Operações nomeadas">
        <ul className="flex flex-col gap-2 text-body-md">
          {minute.itens.map((i) => (
            <li key={i.id} className="flex flex-wrap justify-between gap-2">
              <span>
                {i.lado_nome} {i.instrumento_nome ?? i.ativo}
                {i.instrumento_id ? '' : ' (sem ativo do cadastro)'}
              </span>
              <span className="tnum">
                até {formatCurrency(i.valor_maximo)} ·{' '}
                {i.operacao ? (
                  <Link
                    className="text-primary underline"
                    href={`/operacao/trading/operacoes/${i.operacao.id}`}
                  >
                    usada por uma operação
                  </Link>
                ) : minute.sistema_anterior ? (
                  'histórico, não aprova operação'
                ) : (
                  'livre'
                )}
              </span>
            </li>
          ))}
        </ul>
      </Card>
      <Card title="Participantes e votos">
        {minute.votos.length === 0 ? (
          <p className="text-body-md text-ink-mute">Sem participantes registrados.</p>
        ) : (
          <FactList items={minute.votos.map((v) => [`${v.nome} (${v.papel})`, v.voto_nome])} />
        )}
      </Card>
      <Card title="ESG" description={`${minute.esg_resumo} pilares analisados`}>
        <FactList
          items={minute.esg.map((r) => [
            r.label ?? r.pillar,
            `${r.analisado ? 'Analisado' : 'Não analisado'}${r.evidencia ? ` · ${r.evidencia}` : ''}`,
          ])}
        />
      </Card>
      <Card title="Decisão">
        <FactList
          items={[
            ['Decisão', minute.decisao_nome ?? '—'],
            ['Condições', minute.condicoes ?? '—'],
            ['Notas', minute.notas ?? '—'],
            [
              'Fechada por',
              minute.fechada_por ?? (minute.sistema_anterior ? 'Sistema anterior' : '—'),
            ],
          ]}
        />
      </Card>
      {minute.impacto ? (
        <Card title="Impacto congelado">
          <ImpactTable impact={minute.impacto} />
        </Card>
      ) : (
        <p className="text-body-md text-ink-mute">Sem impacto congelado nesta ata.</p>
      )}
    </div>
  );
}

/**
 * A ata para o papel: só aparece na impressão (Gerar PDF abre a caixa de impressão do navegador,
 * onde "Salvar como PDF" gera o arquivo). Sem moldura da tela; o texto da pauta é o mesmo
 * documento livre da tela.
 */
function MinuteDocument({ minute }: { minute: MinuteDetail }) {
  return (
    <article aria-label="Ata para impressão" className="hidden flex-col gap-5 text-ink print:flex">
      <header className="border-b border-hairline pb-3">
        <p className="text-caption text-ink-mute">Ata do comitê de investimentos</p>
        <h1 className="text-display-md text-ink-heading">
          {minute.titulo}
          {minute.versao > 1 ? ` (v${minute.versao})` : ''}
        </h1>
        <p className="text-body-md text-ink-secondary">
          {minute.fundo_nome} · reunião de{' '}
          <span className="tnum">{formatDate(minute.data_reuniao)}</span>
        </p>
        <p className="text-body-md text-ink">
          Decisão: {minute.decisao_nome ?? minute.situacao_nome}
        </p>
      </header>
      {isRichTextEmpty(minute.pauta) ? null : (
        <section>
          <h2 className="text-heading-md text-ink-heading">Pauta</h2>
          <RichTextView value={minute.pauta} />
        </section>
      )}
      <section>
        <h2 className="text-heading-md text-ink-heading">Operações nomeadas</h2>
        {minute.itens.length === 0 ? (
          <p className="text-body-md">Nenhuma.</p>
        ) : (
          <ul className="flex flex-col gap-1 text-body-md">
            {minute.itens.map((i) => (
              <li key={i.id}>
                {i.lado_nome} {i.instrumento_nome ?? i.ativo}, até{' '}
                <span className="tnum">{formatCurrency(i.valor_maximo)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section>
        <h2 className="text-heading-md text-ink-heading">Participantes e votos</h2>
        {minute.votos.length === 0 ? (
          <p className="text-body-md">Sem participantes registrados.</p>
        ) : (
          <ul className="flex flex-col gap-1 text-body-md">
            {minute.votos.map((v) => (
              <li key={v.usuario_id}>
                {v.nome} ({v.papel}): {v.voto_nome}
              </li>
            ))}
          </ul>
        )}
      </section>
      <section>
        <h2 className="text-heading-md text-ink-heading">
          ESG: {minute.esg_resumo} pilares analisados
        </h2>
        <ul className="flex flex-col gap-1 text-body-md">
          {minute.esg.map((r) => (
            <li key={r.pillar}>
              {r.label ?? r.pillar}: {r.analisado ? 'analisado' : 'não analisado'}
              {r.evidencia ? `, ${r.evidencia}` : ''}
            </li>
          ))}
        </ul>
      </section>
      {minute.condicoes || minute.notas ? (
        <section className="flex flex-col gap-1 text-body-md">
          {minute.condicoes ? <p>Condições: {minute.condicoes}</p> : null}
          {minute.notas ? <p>Notas: {minute.notas}</p> : null}
        </section>
      ) : null}
      {minute.impacto ? (
        <section>
          <h2 className="text-heading-md text-ink-heading">Impacto congelado</h2>
          <ImpactTable impact={minute.impacto} />
        </section>
      ) : null}
      <footer className="border-t border-hairline pt-3 text-body-md text-ink-secondary">
        Fechada por {minute.fechada_por ?? (minute.sistema_anterior ? 'sistema anterior' : '—')}
        {minute.fechada_em ? (
          <span className="tnum"> em {formatDate(minute.fechada_em.slice(0, 10))}</span>
        ) : null}
        .
      </footer>
    </article>
  );
}

/** Operação › Trading › Comitê e Pareceres › Ata. */
export function MinutePage({ id, canManage }: { id: string; canManage: boolean }) {
  const router = useRouter();
  const [version, setVersion] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const remote = useRemote(`${id}|${version}`, load);

  if (!remote || remote.status === 'loading') return <LoadingSkeleton variant="page" />;
  if (remote.status === 'error')
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  const { ata: minute, esg_introducao: intro } = remote.data;
  const draft = minute.situacao === 'rascunho';
  const canCorrect =
    canManage && minute.situacao === 'fechada' && !minute.sistema_anterior && !minute.corrigida_por;

  const correct = async () => {
    setError(null);
    try {
      router.push(`/operacao/trading/comite/${await correctMinute(minute.id)}`);
    } catch (e) {
      setError(errorText(e));
    }
  };

  const canPrint = minute.situacao !== 'rascunho';

  return (
    <>
      <div className="flex flex-col gap-6 print:hidden">
        <PageHeader
          title={`${minute.titulo}${minute.versao > 1 ? ` (v${minute.versao})` : ''}`}
          question={`${minute.fundo_nome} · reunião de ${formatDate(minute.data_reuniao)}`}
          badges={
            <span className="flex gap-1">
              <Pill>{minute.decisao_nome ?? minute.situacao_nome}</Pill>
              {minute.situacao === 'substituida' ? <Pill>Substituída</Pill> : null}
              {minute.sistema_anterior ? <Pill tone="gold">Sistema anterior</Pill> : null}
            </span>
          }
          actions={
            <>
              {canPrint ? (
                <Button variant="secondary" onClick={() => window.print()}>
                  Gerar PDF
                </Button>
              ) : null}
              {canCorrect ? (
                <Button variant="primary" onClick={() => void correct()}>
                  Abrir correção
                </Button>
              ) : null}
            </>
          }
        />
        {error ? (
          <p role="alert" className="text-body-md text-destructive">
            {error}
          </p>
        ) : null}
        {minute.sistema_anterior ? (
          <p className="text-body-md text-ink-secondary">
            Ata do sistema anterior, trazida como histórico: sem quórum registrado e sem impacto
            congelado. Não aprova operação nova.
          </p>
        ) : null}
        {minute.corrige ? (
          <p className="text-body-md text-ink-secondary">
            Corrige a{' '}
            <Link
              className="text-primary underline"
              href={`/operacao/trading/comite/${minute.corrige.id}`}
            >
              versão {minute.corrige.versao}
            </Link>
            .
          </p>
        ) : null}
        {minute.corrigida_por ? (
          <p className="text-body-md text-ink-secondary">
            Corrigida pela{' '}
            <Link
              className="text-primary underline"
              href={`/operacao/trading/comite/${minute.corrigida_por.id}`}
            >
              versão {minute.corrigida_por.versao}
            </Link>
            .
          </p>
        ) : null}
        {draft && canManage ? (
          <DraftEditor
            key={version}
            minute={minute}
            intro={intro}
            onChanged={() => setVersion((v) => v + 1)}
          />
        ) : (
          <ClosedView minute={minute} />
        )}
      </div>
      {canPrint ? <MinuteDocument minute={minute} /> : null}
    </>
  );
}

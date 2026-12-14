'use client';

import { useState, type FormEvent } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DateInput, Field, Select } from '@/shared/components/ui/Field';
import { PanelSection } from '@/shared/components/ui/FactList';
import { formatDate } from '@/shared/utils/format';

import {
  readDailyXml,
  uploadDailyXml,
  type DailyXmlReading,
} from '../services/dailyPortfolio.service';

import { DailySteps } from './DailySteps';
import { XmlReadingCard } from './XmlReadingCards';

const message = (error: unknown) =>
  error instanceof Error ? error.message : 'Não foi possível concluir a ação.';

/**
 * Começa uma carteira: o analista sobe o XML, o sistema lê a data que ele traz e o analista só
 * confirma que a carteira é daquele dia (no modo manual, escolhe o dia a que ela se aplica).
 */
export function DailyXmlStart({
  classe,
  today,
  manual = false,
  replacement = false,
  fixedDate,
  onStaged,
}: {
  classe: string;
  today: string;
  /** Carteira manual: o XML pode ser de qualquer data e a data de aplicação é escolhida. */
  manual?: boolean;
  /** Troca do arquivo de uma revisão em andamento (a data já está definida). */
  replacement?: boolean;
  fixedDate?: string;
  onStaged: (date: string) => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [reading, setReading] = useState<DailyXmlReading | null>(null);
  const [target, setTarget] = useState(fixedDate ?? '');
  const [source, setSource] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const cards = reading?.carteiras ?? [];
  const picked = manual ? cards.find((card) => card.data === (source || cards[0]?.data)) : null;

  async function read(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const chosen = new FormData(event.currentTarget).get('arquivo');
    if (!(chosen instanceof File) || !chosen.size) return;
    setBusy(true);
    setError('');
    setReading(null);
    try {
      setReading(await readDailyXml(classe, chosen));
      setFile(chosen);
      setSource('');
    } catch (failure) {
      setError(message(failure));
    } finally {
      setBusy(false);
    }
  }

  async function stage(date: string, dataXml?: string) {
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      const result = await uploadDailyXml(classe, date, file, { manual, dataXml });
      onStaged(result.data);
    } catch (failure) {
      setError(message(failure));
      setBusy(false);
    }
  }

  const title = replacement
    ? 'Trocar arquivo de origem'
    : manual
      ? 'Carteira manual'
      : 'Carteira do dia';
  return (
    <PanelSection title={title}>
      {replacement ? null : <DailySteps current={reading ? 1 : 0} />}
      <p className="text-body-md text-ink-secondary">
        {manual
          ? 'Suba um XML qualquer, de qualquer data. As posições dele são carregadas para você ajustar à mão e escolher o dia a que a carteira se aplica.'
          : 'Suba o XML do administrador. A data da carteira é lida do próprio arquivo; você só confirma que ela é daquele dia.'}
      </p>
      <form onSubmit={(event) => void read(event)} className="flex flex-col items-start gap-3">
        <Field label="Arquivo XML do administrador" hint="ANBIMA 4.01 · até 25 MB">
          <input
            type="file"
            name="arquivo"
            accept=".xml,application/xml,text/xml"
            required
            disabled={busy}
            onChange={() => {
              setReading(null);
              setError('');
            }}
          />
        </Field>
        <Button type="submit" variant={reading ? 'secondary' : 'primary'} disabled={busy}>
          {busy && !reading ? 'Lendo XML…' : 'Ler XML'}
        </Button>
      </form>
      {error ? (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      ) : null}
      {reading && !manual
        ? cards.map((card) => {
            const blocked =
              !card.pronta ||
              card.data_futura ||
              card.situacao === 'publicada' ||
              Boolean(fixedDate && card.data !== fixedDate);
            return (
              <XmlReadingCard
                key={card.data}
                card={card}
                heading="Esta carteira é do dia"
                actions={
                  <div className="flex flex-col items-start gap-2">
                    {fixedDate && card.data !== fixedDate ? (
                      <p role="alert" className="text-overdue">
                        O arquivo é do dia {formatDate(card.data)}, mas esta revisão é de{' '}
                        {formatDate(fixedDate)}. Para outra data, use a carteira manual.
                      </p>
                    ) : null}
                    <Button
                      variant="primary"
                      disabled={blocked || busy}
                      onClick={() => void stage(card.data)}
                    >
                      {busy
                        ? 'Guardando…'
                        : `Confirmar que é a carteira de ${formatDate(card.data)} e avançar`}
                    </Button>
                  </div>
                }
              />
            );
          })
        : null}
      {reading && manual ? (
        <div className="flex flex-col gap-3">
          {cards.length > 1 ? (
            <Field label="Carteira do arquivo que vale" hint="O XML traz mais de uma data.">
              <Select
                value={picked?.data ?? ''}
                onChange={(event) => setSource(event.target.value)}
              >
                {cards.map((card) => (
                  <option key={card.data} value={card.data}>
                    {formatDate(card.data)}
                  </option>
                ))}
              </Select>
            </Field>
          ) : null}
          {picked ? (
            <XmlReadingCard
              card={picked}
              heading="Posições do XML de"
              actions={
                <div className="flex flex-col items-start gap-3">
                  <Field
                    label="Data a que a carteira se aplica"
                    hint="A carteira publicada vale para este dia."
                  >
                    <DateInput
                      max={today}
                      value={target}
                      onChange={(event) => setTarget(event.target.value)}
                    />
                  </Field>
                  <Button
                    variant="primary"
                    disabled={busy || !picked.pronta || !target}
                    onClick={() => void stage(target, picked.data)}
                  >
                    {busy ? 'Carregando…' : 'Carregar posições para ajuste'}
                  </Button>
                </div>
              }
            />
          ) : null}
        </div>
      ) : null}
    </PanelSection>
  );
}

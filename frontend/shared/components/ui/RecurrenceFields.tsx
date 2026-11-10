'use client';

import { Field, Select, TextInput } from '@/shared/components/ui/Field';

/** A regra de repetição no contrato da API (`shared/domain/recurrence` no backend). */
export interface RecurrenceValue {
  unidade: 'dia' | 'semana' | 'mes' | 'ano' | null;
  intervalo: number;
  ancora: 'mesmo_dia' | 'ultimo_dia_util' | 'dias_uteis_apos_periodo';
  deslocamento: number;
  ajuste: 'anterior' | 'seguinte' | 'manter';
}

export const ONCE: RecurrenceValue = {
  unidade: null,
  intervalo: 1,
  ancora: 'mesmo_dia',
  deslocamento: 0,
  ajuste: 'anterior',
};

const UNIT_NOUN: Record<NonNullable<RecurrenceValue['unidade']>, string> = {
  dia: 'dia(s)',
  semana: 'semana(s)',
  mes: 'mês(es)',
  ano: 'ano(s)',
};

export interface RecurrenceFieldsProps {
  value: RecurrenceValue;
  onChange: (value: RecurrenceValue) => void;
  /** Rótulo da opção sem repetição ("Não se repete"). */
  onceLabel?: string;
}

/**
 * Os campos da regra de repetição: de quanto em quanto, em que dia do mês e o que fazer quando
 * a data não é dia útil. A tela só monta a regra; as datas saem do motor, na API.
 */
export function RecurrenceFields({
  value,
  onChange,
  onceLabel = 'Não se repete',
}: RecurrenceFieldsProps) {
  const monthly = value.unidade === 'mes' || value.unidade === 'ano';
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <Field label="Repetição">
        <Select
          value={value.unidade ?? ''}
          onChange={(event) =>
            onChange({
              ...value,
              unidade: (event.target.value || null) as RecurrenceValue['unidade'],
              ...(event.target.value === 'mes' || event.target.value === 'ano'
                ? {}
                : { ancora: 'mesmo_dia', deslocamento: 0 }),
            })
          }
        >
          <option value="">{onceLabel}</option>
          <option value="dia">Por dia</option>
          <option value="semana">Por semana</option>
          <option value="mes">Por mês</option>
          <option value="ano">Por ano</option>
        </Select>
      </Field>
      {value.unidade ? (
        <Field label={`A cada quantos ${UNIT_NOUN[value.unidade]}`} hint="3 meses = trimestral">
          <TextInput
            type="number"
            min={1}
            max={60}
            className="tnum"
            value={value.intervalo}
            onChange={(event) =>
              onChange({ ...value, intervalo: Math.max(1, Number(event.target.value) || 1) })
            }
          />
        </Field>
      ) : null}
      {monthly ? (
        <Field label="Dia do vencimento">
          <Select
            value={value.ancora}
            onChange={(event) =>
              onChange({
                ...value,
                ancora: event.target.value as RecurrenceValue['ancora'],
                deslocamento:
                  event.target.value === 'dias_uteis_apos_periodo'
                    ? Math.max(1, value.deslocamento)
                    : 0,
              })
            }
          >
            <option value="mesmo_dia">O mesmo dia da primeira data</option>
            <option value="ultimo_dia_util">O último dia útil do mês</option>
            <option value="dias_uteis_apos_periodo">Dias úteis depois do fim do mês</option>
          </Select>
        </Field>
      ) : null}
      {monthly && value.ancora === 'dias_uteis_apos_periodo' ? (
        <Field label="Quantos dias úteis depois">
          <TextInput
            type="number"
            min={1}
            max={60}
            className="tnum"
            value={value.deslocamento}
            onChange={(event) =>
              onChange({ ...value, deslocamento: Math.max(1, Number(event.target.value) || 1) })
            }
          />
        </Field>
      ) : null}
      {value.unidade && value.ancora === 'mesmo_dia' ? (
        <Field label="Se cair em dia não útil">
          <Select
            value={value.ajuste}
            onChange={(event) =>
              onChange({ ...value, ajuste: event.target.value as RecurrenceValue['ajuste'] })
            }
          >
            <option value="anterior">Antecipa para o dia útil anterior</option>
            <option value="seguinte">Passa para o dia útil seguinte</option>
            <option value="manter">Fica na data</option>
          </Select>
        </Field>
      ) : null}
    </div>
  );
}

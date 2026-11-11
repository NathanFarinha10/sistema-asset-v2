'use client';

import { FactList } from '@/shared/components/ui/FactList';
import { Pill } from '@/shared/components/ui/Pill';
import { IDENTIFIER_KIND_LABELS, vocabularyLabel } from '@/shared/config/instruments';
import { formatDate, formatNumber } from '@/shared/utils/format';

import type { SourceContract } from '../schemas/sources.schemas';

const instant = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

/** A saúde da fonte agora: o que chegou e o que ficou pendente. Os números vêm da API. */
function Health({ source }: { source: SourceContract }) {
  const { saude } = source;
  const facts: string[] = [];
  if (saude.carteiras !== null) {
    facts.push(
      `${formatNumber(saude.carteiras)} carteira(s), a mais recente de ${formatDate(saude.ultima_carteira)}`
    );
  }
  if (saude.arquivos !== null && saude.ultima_chegada) {
    facts.push(
      `${formatNumber(saude.arquivos)} arquivo(s), o último em ${instant(saude.ultima_chegada)}`
    );
  }
  if (saude.tipo === 'coleta_de_mercado') {
    facts.push(
      saude.ultima_chegada
        ? `Última coleta em ${instant(saude.ultima_chegada)}`
        : 'Nenhuma coleta ainda'
    );
  }
  if (saude.correspondencias > 0) {
    facts.push(`${formatNumber(saude.correspondencias)} correspondência(s)`);
  }
  if (facts.length === 0 && saude.pendencias_abertas === 0) {
    return <p className="text-caption text-ink-mute">Sem chegada registrada.</p>;
  }
  return (
    <p className="tnum text-caption text-ink-secondary">
      {facts.join(' · ')}
      {saude.pendencias_abertas > 0 ? (
        <span className="text-overdue">
          {facts.length > 0 ? ' · ' : ''}
          {formatNumber(saude.pendencias_abertas)} pendência(s) aberta(s)
        </span>
      ) : null}
    </p>
  );
}

function SourceCard({ source }: { source: SourceContract }) {
  const planned = source.situacao === 'prevista';
  return (
    <li className="flex flex-col gap-3 rounded-lg border border-hairline bg-canvas p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-heading-md text-ink-heading">{source.nome}</h3>
        <Pill tone={planned ? 'gold' : 'neutral'}>{planned ? 'prevista' : 'em uso'}</Pill>
      </div>
      <FactList
        items={[
          ['Traz', source.traz],
          ['Quando', source.quando],
          ['Papel', source.papel],
          ['Dono', source.dono],
        ]}
      />
      {planned ? (
        <p className="text-caption text-ink-mute">
          Ainda não há leitor: a fonte entra quando o leitor dela for escrito.
        </p>
      ) : (
        <>
          <Health source={source} />
          <details className="text-body-md">
            <summary className="cursor-pointer text-primary">Contrato da fonte</summary>
            <div className="mt-3 flex flex-col gap-3">
              <FactList
                items={[
                  ['Como chega', source.entrada],
                  ['Leiaute', source.leiaute],
                  [
                    'Chama as coisas por',
                    source.identificadores.length > 0
                      ? source.identificadores
                          .map((kind) => vocabularyLabel(IDENTIFIER_KIND_LABELS, kind))
                          .join(', ')
                      : 'Não traz identificador de cadastro',
                  ],
                ]}
              />
              <div className="flex flex-col gap-1">
                <p className="text-caption text-ink-mute">Precedência que vale hoje</p>
                <ul className="flex list-disc flex-col gap-1 pl-5 text-ink">
                  {source.precedencia.map((rule) => (
                    <li key={rule}>{rule}</li>
                  ))}
                </ul>
              </div>
            </div>
          </details>
        </>
      )}
    </li>
  );
}

/**
 * O contrato de cada fonte: o que traz, quando, o papel, o dono, o leiaute e a precedência dos
 * campos que ela disputa. O contrato mora no código, junto do leitor; a saúde vem do banco.
 */
export function SourceContracts({ sources }: { sources: SourceContract[] }) {
  return (
    <ul className="grid grid-cols-1 gap-3 xl:grid-cols-2">
      {sources.map((source) => (
        <SourceCard key={source.id} source={source} />
      ))}
    </ul>
  );
}

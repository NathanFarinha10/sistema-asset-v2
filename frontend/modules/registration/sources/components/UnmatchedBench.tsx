'use client';

import Link from 'next/link';
import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { FactList } from '@/shared/components/ui/FactList';
import { Field } from '@/shared/components/ui/Field';
import { Pill } from '@/shared/components/ui/Pill';
import { SearchPicker, type PickerOption } from '@/shared/components/ui/SearchPicker';
import { EmptyState } from '@/shared/components/ui/States';
import { IDENTIFIER_KIND_LABELS, vocabularyLabel } from '@/shared/config/instruments';
import { formatCnpj, formatCurrency, formatDate } from '@/shared/utils/format';

import type { UnmatchedLine } from '../schemas/sources.schemas';
import { addCorrespondence, reprocessFile, searchInstruments } from '../services/sources.service';

const BLOCK_LABELS: Record<string, string> = {
  titpublico: 'Título público',
  titprivado: 'Título privado',
  acoes: 'Ações',
  opcoesacoes: 'Opções',
  cotas: 'Cotas de fundo',
  caixa: 'Caixa',
  imoveis: 'Imóveis',
};

function LineCard({
  line,
  canEdit,
  canReprocess,
  onChanged,
}: {
  line: UnmatchedLine;
  canEdit: boolean;
  canReprocess: boolean;
  onChanged: () => void;
}) {
  const [target, setTarget] = useState<PickerOption | null>(null);
  const [state, setState] = useState<{ busy: boolean; error: string | null; done: string | null }>({
    busy: false,
    error: null,
    done: null,
  });
  const conflict = line.situacao === 'linha_em_conflito';
  const linkable = line.identificadores.length > 0 && !conflict;

  const link = async () => {
    if (!target) return;
    setState({ busy: true, error: null, done: null });
    try {
      for (const identifier of line.identificadores) {
        await addCorrespondence({
          entityType: 'instrumento',
          entityId: target.id,
          kind: identifier.tipo,
          value: identifier.valor,
          source: line.fonte_da_carteira ?? 'xml_anbima',
        });
      }
      if (canReprocess && line.arquivo) {
        await reprocessFile(line.arquivo.id);
        setState({ busy: false, error: null, done: null });
        onChanged();
        return;
      }
      setState({
        busy: false,
        error: null,
        done: 'A correspondência foi criada. Falta reprocessar o arquivo, em Gestão › Backoffice › Ingestão, para a linha casar.',
      });
    } catch (error) {
      setState({
        busy: false,
        error: error instanceof Error ? error.message : 'A linha não foi ligada.',
        done: null,
      });
    }
  };

  return (
    <li className="flex flex-col gap-3 rounded-lg border border-hairline bg-canvas p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-heading-md text-ink-heading">{line.linha?.descricao ?? 'Linha'}</h3>
        <Pill tone="gold">{conflict ? 'dois cadastros' : 'sem par'}</Pill>
      </div>
      <FactList
        items={[
          ['Fundo', line.fundo],
          [
            'Carteira de',
            <span key="d" className="tnum">
              {formatDate(line.data_posicao)}
            </span>,
          ],
          ['Fonte da carteira', line.fonte_da_carteira_nome],
          ['Arquivo', line.arquivo?.nome ?? null],
          ['Bloco', line.linha ? (BLOCK_LABELS[line.linha.bloco] ?? line.linha.bloco) : null],
          [
            'ISIN no arquivo',
            line.linha?.isin ? (
              <span key="i" className="tnum">
                {line.linha.isin}
              </span>
            ) : null,
          ],
          [
            'Código no arquivo',
            line.linha?.codigo ? (
              <span key="c" className="tnum">
                {line.linha.codigo}
              </span>
            ) : null,
          ],
          [
            'Emissor',
            line.linha?.emissor_cnpj ? (
              <span key="e" className="tnum">
                {formatCnpj(line.linha.emissor_cnpj)}
              </span>
            ) : null,
          ],
          [
            'Valor',
            line.linha ? (
              <span key="v" className="tnum">
                {formatCurrency(line.linha.valor)}
              </span>
            ) : null,
          ],
        ]}
      />

      {line.identificadores.length > 0 ? (
        <p className="text-body-md text-ink">
          A linha carrega:{' '}
          {line.identificadores.map((identifier, index) => (
            <span key={`${identifier.tipo}|${identifier.valor}`}>
              {index > 0 ? ', ' : ''}
              <span className="text-ink-mute">
                {vocabularyLabel(IDENTIFIER_KIND_LABELS, identifier.tipo)}
              </span>{' '}
              <span className="tnum">{identifier.valor}</span>
            </span>
          ))}
        </p>
      ) : conflict ? null : (
        <p className="text-body-md text-ink-secondary">
          A linha não traz código nenhum: o ISIN é de preenchimento e não há código nem nome que
          identifique. Não há o que ligar por correspondência. O que resolve é decidir de qual papel
          ela é
          {line.linha?.emissor_cnpj
            ? ' (o emissor aponta o fundo; falta a subclasse) e tratar a proposta de união do cadastro'
            : ''}
          .
        </p>
      )}

      {conflict ? (
        <p className="text-body-md text-ink-secondary">
          Dois cadastros reivindicam esta linha:{' '}
          {line.em_disputa.map((instrument, index) => (
            <span key={instrument.id}>
              {index > 0 ? ' e ' : ''}
              <Link
                className="text-primary underline-offset-2 hover:underline"
                href={`/cadastro/instrumentos?pendencia=todos&instrumento=${instrument.id}`}
              >
                {instrument.nome}
              </Link>
            </span>
          ))}
          . Se forem o mesmo papel, peça a união; se não, encerre o identificador errado.
        </p>
      ) : null}

      {linkable && canEdit ? (
        <div className="flex flex-wrap items-end gap-2">
          <Field label="Ligar a qual instrumento" className="min-w-0 flex-1">
            <SearchPicker
              label="Buscar o instrumento"
              placeholder="Nome, ISIN, código CETIP ou ticker"
              value={target}
              onChange={setTarget}
              search={searchInstruments}
              emptyMessage="Nenhum instrumento com esse termo. Se o papel é novo, crie-o em Instrumentos."
            />
          </Field>
          <Button variant="primary" disabled={state.busy || !target} onClick={() => void link()}>
            {state.busy ? 'Ligando…' : canReprocess ? 'Ligar e reprocessar' : 'Ligar'}
          </Button>
        </div>
      ) : null}
      {state.error ? (
        <p role="alert" className="text-body-md text-destructive">
          {state.error}
        </p>
      ) : null}
      {state.done ? (
        <p role="status" className="text-body-md text-ink-secondary">
          {state.done}
        </p>
      ) : null}
    </li>
  );
}

export interface UnmatchedBenchProps {
  lines: UnmatchedLine[];
  canEdit: boolean;
  canReprocess: boolean;
  onChanged: () => void;
}

/**
 * As linhas de carteira que não casaram com o cadastro e estão abertas na fila. A que traz
 * código se liga a um instrumento (vira correspondência) e o arquivo é reprocessado; a que não
 * traz código nenhum precisa de decisão, e a tela diz isso em vez de oferecer um botão.
 */
export function UnmatchedBench({ lines, canEdit, canReprocess, onChanged }: UnmatchedBenchProps) {
  if (lines.length === 0) {
    return (
      <EmptyState title="Nenhuma linha sem par">
        Toda linha de carteira recebida casou com um instrumento do cadastro.
      </EmptyState>
    );
  }
  return (
    <ul className="grid grid-cols-1 gap-3 xl:grid-cols-2">
      {lines.map((line) => (
        <LineCard
          key={line.item_fila_id}
          line={line}
          canEdit={canEdit}
          canReprocess={canReprocess}
          onChanged={onChanged}
        />
      ))}
    </ul>
  );
}

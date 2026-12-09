'use client';

import { useState } from 'react';

import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { todayIso } from '@/shared/lib/urlContext';
import { useRemote } from '@/shared/lib/useRemote';

import { getManager, listManagers } from '../services/manager.service';

import { ManagerDocumentModal } from './ManagerDocumentModal';
import { DocumentsTab } from './ManagerDocumentsTab';

/** Acha a gestora do Cadastro pelo CNPJ e traz a ficha dela; `null` quando não foi cadastrada. */
const load = async (key: string) => {
  const [cnpj] = key.split('#');
  const { gestoras } = await listManagers(new URLSearchParams({ busca: cnpj }));
  const found = gestoras.find((manager) => manager.cnpj === cnpj);
  return found ? getManager(found.id) : null;
};

export interface ManagerDocumentsProps {
  /** O CNPJ da gestora (14 dígitos). */
  cnpj: string;
  /** Anexar, baixar e retirar documentos (`editar_cadastro`). */
  canEdit: boolean;
}

/**
 * Os documentos da gestora, os mesmos de Cadastro › Gestoras: a página da gestora em Operação os
 * mostra e deixa anexar novos, sem copiar o cadastro. Documento retirado continua guardado.
 */
export function ManagerDocuments({ cnpj, canEdit }: ManagerDocumentsProps) {
  const [version, setVersion] = useState(0);
  const [adding, setAdding] = useState(false);
  const remote = useRemote(`${cnpj}#${version}`, load);

  if (!remote || remote.status === 'loading') return <LoadingSkeleton variant="table" rows={3} />;
  if (remote.status === 'error') {
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  }
  const manager = remote.data;
  if (!manager) {
    return (
      <EmptyState title="Gestora ainda fora do Cadastro">
        Os documentos ficam na ficha da gestora, em Cadastro › Gestoras.
      </EmptyState>
    );
  }
  const changed = () => {
    setAdding(false);
    setVersion((current) => current + 1);
  };
  return (
    <>
      <DocumentsTab
        manager={manager}
        canEdit={canEdit}
        onAdd={() => setAdding(true)}
        onChanged={changed}
      />
      {adding ? (
        <ManagerDocumentModal
          managerId={manager.gestora.id}
          managerName={manager.gestora.nome}
          today={todayIso()}
          onClose={() => setAdding(false)}
          onSaved={changed}
        />
      ) : null}
    </>
  );
}

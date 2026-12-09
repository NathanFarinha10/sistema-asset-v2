'use client';

import { UserPlus } from 'lucide-react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DataTable } from '@/shared/components/ui/DataTable';
import { FilterChips } from '@/shared/components/ui/FilterChips';
import { Pill } from '@/shared/components/ui/Pill';
import { SearchBox } from '@/shared/components/ui/SearchBox';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { formatNumber } from '@/shared/utils/format';

import { USER_STATUSES, type UserStatus, type UserView } from '../schemas/users.schemas';
import { listPermissions, listUsers } from '../services/users.service';
import { areaLabel, STATUS_LABELS } from '../types/users.types';
import {
  parseUsersState,
  toUsersApiQuery,
  withUsersState,
  type UsersState,
} from '../utils/usersQuery';

import { InviteFlow } from './InviteFlow';
import { UserPanel } from './UserPanel';

const loadUsers = (key: string) => listUsers(new URLSearchParams(key.split('#')[0]));
const loadRoles = () => listPermissions();

function useUsersUrl() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const go = (change: Partial<UsersState>) => {
    const query = withUsersState(new URLSearchParams(params.toString()), change).toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };
  return { state: parseUsersState(params), go };
}

/** A ação primária da página: abre o fluxo "Convidar" (`?convidar=1`). */
export function InviteButton() {
  const { go } = useUsersUrl();
  return (
    <Button
      variant="primary"
      icon={<UserPlus size={16} aria-hidden="true" />}
      onClick={() => go({ inviting: true })}
    >
      Convidar
    </Button>
  );
}

const FILTERS: { id: UserStatus | 'todos'; label: string }[] = [
  { id: 'todos', label: 'Todos' },
  ...USER_STATUSES.map((id) => ({ id, label: STATUS_LABELS[id] })),
];

/**
 * Gestão › Usuários e acessos: quem usa o sistema, com quais atribuições e em que áreas. A linha abre
 * a pessoa; "Convidar" cria o acesso. As matrizes de edição e de visualização por papel têm abas próprias.
 */
export function UsersWorkspace() {
  const { state, go } = useUsersUrl();
  const [version, setVersion] = useState(0);
  const users = useRemote(`${toUsersApiQuery(state).toString()}#${version}`, loadUsers);
  const roles = useRemote('papeis', loadRoles);
  const refresh = () => setVersion((v) => v + 1);

  // Enquanto a lista recarrega (depois de uma alteração), a anterior continua valendo: o painel
  // aberto não some nem perde a rolagem.
  const [lastList, setLastList] = useState<UserView[]>([]);
  const fresh = users?.status === 'ready' ? users.data.usuarios : null;
  if (fresh && fresh !== lastList) setLastList(fresh);
  const list = fresh ?? lastList;
  const roleList = roles?.status === 'ready' ? roles.data : [];
  const open = list.find((user) => user.id === state.userId) ?? null;

  return (
    <section className="flex flex-col gap-6" aria-label="Usuários e acessos">
      <div className="flex flex-col gap-4">
        <SearchBox
          key={state.search}
          initial={state.search}
          onSubmit={(search) => go({ search })}
          placeholder="Ex.: Maria, @exemplo.com.br"
        />
        <FilterChips<UserStatus | 'todos'>
          label="Filtrar por situação"
          value={state.status}
          onChange={(status) => go({ status })}
          options={FILTERS.map((filter) => ({ ...filter, count: null }))}
        />
        {users?.status === 'loading' ? <LoadingSkeleton variant="table" rows={6} /> : null}
        {users?.status === 'error' ? (
          <ErrorState code={users.code}>{users.message}</ErrorState>
        ) : null}
        {users?.status === 'ready' ? (
          list.length === 0 ? (
            <EmptyState title="Ninguém neste filtro">Mude a busca ou a situação.</EmptyState>
          ) : (
            <>
              <DataTable
                caption="Usuários"
                rows={list}
                getRowKey={(row) => row.id}
                selectedKey={state.userId ?? undefined}
                onRowClick={(row) => go({ userId: row.id })}
                columns={[
                  {
                    key: 'nome',
                    header: 'Pessoa',
                    render: (row) => row.nome,
                  },
                  {
                    key: 'email',
                    header: 'E-mail',
                    render: (row) => row.email,
                  },
                  {
                    key: 'papeis',
                    header: 'Atribuições',
                    render: (row) => (
                      <span className="flex flex-wrap gap-1">
                        {row.permissoes.map((name) => (
                          <Pill key={name}>{name}</Pill>
                        ))}
                      </span>
                    ),
                  },
                  {
                    key: 'areas',
                    header: 'Áreas',
                    render: (row) => row.areas.map(areaLabel).join(' · ') || '—',
                  },
                  {
                    key: 'situacao',
                    header: 'Situação',
                    render: (row) =>
                      row.status === 'ACTIVE' ? (
                        STATUS_LABELS.ACTIVE
                      ) : (
                        <span className="text-overdue">
                          {STATUS_LABELS[row.status as UserStatus] ?? row.status}
                        </span>
                      ),
                  },
                ]}
              />
              <p className="tnum text-body-md text-ink-secondary">
                {formatNumber(users.data.paginacao.total)} pessoas
              </p>
            </>
          )
        ) : null}
      </div>

      {open ? (
        <UserPanel
          key={open.id}
          user={open}
          roles={roleList}
          onClose={() => go({ userId: null })}
          onChanged={refresh}
        />
      ) : null}
      <InviteFlow
        open={state.inviting}
        roles={roleList}
        onClose={() => go({ inviting: false })}
        onInvited={(user) => {
          go({ inviting: false, userId: user.id });
          refresh();
        }}
      />
    </section>
  );
}

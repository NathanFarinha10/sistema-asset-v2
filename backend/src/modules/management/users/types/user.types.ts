export type CreateUserInput = {
  name: string;
  email: string;
  phone?: string | null;
  permissionIds: string[];
};

export type CreatedUser = {
  id: string;
  name: string;
  email: string;
  status: string;
  phone: string | null;
  lastLoginAt: Date | null;
  createdAt: Date;
  permissions: string[];
  /// Slugs das áreas do mapa do Wealth vinculadas ao usuário.
  areas: string[];
  /// Enxerga todas as gestoras (acesso explícito), além das de que é membro.
  scopeAll: boolean;
  /// As gestoras de que é membro hoje (participação em aberto no organograma).
  managers: { id: string; name: string }[];
};

export type ListUsersInput = {
  page: number;
  pageSize: number;
  id?: string;
  name?: string;
  email?: string;
  statusName?: string;
};

export type ListUsersResult = {
  items: CreatedUser[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
};

export type UpdateUserInput = {
  name?: string;
  email?: string;
  phone?: string | null;
  statusName?: string;
  scopeAll?: boolean;
};

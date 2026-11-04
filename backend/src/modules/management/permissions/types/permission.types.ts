export type Permission = {
  id: string;
  name: string;
  description: string | null;
  createdAt: Date;
  updatedAt: Date;
};

export type CreatePermissionInput = {
  name: string;
  description?: string;
};

export type UpdatePermissionInput = {
  name?: string;
  description?: string | null;
};

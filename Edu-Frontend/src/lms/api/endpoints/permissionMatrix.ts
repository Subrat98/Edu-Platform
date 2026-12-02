import { request } from '@/api/client';
import type { Action, Module, Role } from '@/access/permissions';

export interface PermissionMatrixEntryDto {
  role: Role;
  module: Module;
  action: Action;
}

export function getPermissionMatrix(): Promise<PermissionMatrixEntryDto[]> {
  return request<PermissionMatrixEntryDto[]>('settings/permission-matrix/');
}

export function putPermissionMatrix(entries: PermissionMatrixEntryDto[]): Promise<PermissionMatrixEntryDto[]> {
  return request<PermissionMatrixEntryDto[]>('settings/permission-matrix/', { method: 'PUT', body: entries });
}

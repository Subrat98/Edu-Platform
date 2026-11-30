import { listAll, request, requestUpload } from '@/api/client';
import type { Member } from '@/types';

export function listMembers(): Promise<Member[]> {
  return listAll<Member>('members/');
}

export function getMember(id: string): Promise<Member> {
  return request<Member>(`members/${id}/`);
}

export type CreateMemberInput = Pick<
  Member,
  'name' | 'rollNumber' | 'department' | 'academicYear' | 'email' | 'phone' | 'status'
> & { password?: string };

export interface CreateMemberResponse extends Member {
  temporaryPassword?: string;
}

export function createMember(input: CreateMemberInput): Promise<CreateMemberResponse> {
  return request<CreateMemberResponse>('members/', { method: 'POST', body: input });
}

export function updateMember(id: string, input: Partial<CreateMemberInput>): Promise<Member> {
  return request<Member>(`members/${id}/`, { method: 'PATCH', body: input });
}

export function deleteMember(id: string): Promise<void> {
  return request<void>(`members/${id}/`, { method: 'DELETE' });
}

export interface BulkImportResult {
  created: number;
  skipped: number;
  errors: { row: number; reason: string }[];
}

export function bulkImportMembers(file: File): Promise<BulkImportResult> {
  const formData = new FormData();
  formData.append('file', file);
  return requestUpload<BulkImportResult>('members/bulk-import/', formData);
}

export interface BlockStatus {
  isBlocked: boolean;
  reasons: string[];
  isOverridden: boolean;
  primaryReason: string | null;
  override: {
    overriddenBy: string;
    overriddenByName: string;
    reason: string;
    overriddenAt: string;
  } | null;
}

export function getBlockStatus(id: string): Promise<BlockStatus> {
  return request<BlockStatus>(`members/${id}/block-status/`);
}

export function overrideBlock(id: string, reason: string): Promise<{ detail: string }> {
  return request<{ detail: string }>(`members/${id}/override-block/`, { method: 'POST', body: { reason } });
}

export function clearBlockOverride(id: string): Promise<void> {
  return request<void>(`members/${id}/override-block/`, { method: 'DELETE' });
}

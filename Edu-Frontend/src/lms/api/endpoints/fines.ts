import { listAll, request, type Query } from '@/api/client';
import type { Fine } from '@/types';

export async function listFines(query?: Query): Promise<Fine[]> {
  const fines = await listAll<Fine>('fines/', query);
  return fines.map((f) => ({ ...f, amount: Number(f.amount) }));
}

export async function getFine(id: string): Promise<Fine> {
  const fine = await request<Fine>(`fines/${id}/`);
  return { ...fine, amount: Number(fine.amount) };
}

export async function collectFine(id: string): Promise<Fine> {
  const fine = await request<Fine>(`fines/${id}/collect/`, { method: 'POST' });
  return { ...fine, amount: Number(fine.amount) };
}

export async function waiveFine(id: string, reason: string): Promise<Fine> {
  const fine = await request<Fine>(`fines/${id}/waive/`, { method: 'POST', body: { reason } });
  return { ...fine, amount: Number(fine.amount) };
}


import { apiRequest, getCachedApiData } from './client';
import type { AccountDeleteResult, AccountList, AccountRead } from '../types/api';

export async function getAccounts() {
  const response = await apiRequest<AccountList>('/accounts');
  return response.items;
}

export function getCachedAccounts() {
  return getCachedApiData<AccountList>('/accounts')?.items;
}

export function createBankAccount(account_name: string): Promise<AccountRead> {
  return apiRequest<AccountRead>('/accounts', { method: 'POST', body: JSON.stringify({ account_name }) });
}

export function renameAccount(accountId: string, account_name: string): Promise<AccountRead> {
  return apiRequest<AccountRead>(`/accounts/${encodeURIComponent(accountId)}`, { method: 'PATCH', body: JSON.stringify({ account_name }) });
}

export function deleteAccount(accountId: string): Promise<AccountDeleteResult> {
  return apiRequest<AccountDeleteResult>(`/accounts/${encodeURIComponent(accountId)}`, { method: 'DELETE' });
}

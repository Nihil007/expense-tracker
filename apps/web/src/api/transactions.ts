import { apiRequest } from './client';
import type { Transaction, TransactionCreate, TransactionList, TransactionSummary, TransactionType, Transfer, TransferCreate } from '../types/api';

export type TransactionQuery = {
  skip?: number;
  limit?: number;
  transaction_type?: TransactionType;
  account_id?: string;
  search?: string;
  start_date?: string;
  end_date?: string;
};

export function transactionCachePath(query: TransactionQuery = {}): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== '') params.set(key, String(value));
  }
  return `/transactions?${params.toString()}`;
}

export function getTransactions(query: TransactionQuery = {}): Promise<TransactionList> {
  return apiRequest<TransactionList>(transactionCachePath(query));
}

export function getTransactionSummary(): Promise<TransactionSummary> {
  return apiRequest<TransactionSummary>('/transactions/summary');
}

export function createIncome(payload: TransactionCreate): Promise<Transaction> {
  return apiRequest<Transaction>('/transactions/income', { method: 'POST', body: JSON.stringify(payload) });
}

export function createExpense(payload: TransactionCreate): Promise<Transaction> {
  return apiRequest<Transaction>('/transactions/expense', { method: 'POST', body: JSON.stringify(payload) });
}

export function createTransfer(payload: TransferCreate): Promise<Transfer> {
  return apiRequest<Transfer>('/transfers', { method: 'POST', body: JSON.stringify(payload) });
}

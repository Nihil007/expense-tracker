import { apiRequest, getCachedApiData } from './client';
import type { Loan, LoanCreate, LoanHistory, LoanList, LoanMore, LoanRepayment, Transaction } from '../types/api';

export async function getLoans(): Promise<Loan[]> {
  const response = await apiRequest<LoanList>('/loans');
  return response.items;
}

export function getCachedLoans(): Loan[] | undefined {
  return getCachedApiData<LoanList>('/loans')?.items;
}

export function createLoan(payload: LoanCreate): Promise<Loan> {
  return apiRequest<Loan>('/loans', { method: 'POST', body: JSON.stringify(payload) });
}

export function addToLoan(loanId: string, payload: LoanMore): Promise<Transaction> {
  return apiRequest<Transaction>(`/loans/${encodeURIComponent(loanId)}/more`, { method: 'POST', body: JSON.stringify(payload) });
}

export function repayLoan(loanId: string, payload: LoanRepayment): Promise<Transaction> {
  return apiRequest<Transaction>(`/loans/${encodeURIComponent(loanId)}/repay`, { method: 'POST', body: JSON.stringify(payload) });
}

export function getLoanHistory(loanId: string): Promise<LoanHistory> {
  return apiRequest<LoanHistory>(`/loans/${encodeURIComponent(loanId)}/history`);
}

export function deleteLoan(loanId: string): Promise<void> {
  return apiRequest<void>(`/loans/${encodeURIComponent(loanId)}`, { method: 'DELETE' });
}

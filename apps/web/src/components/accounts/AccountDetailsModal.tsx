import { useEffect, useState } from 'react';
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { ApiError } from '../../api/client';
import { getTransactions } from '../../api/transactions';
import type { Account, Transaction, TransactionType } from '../../types/api';
import { formatCurrency } from '../dashboard/BalanceOverview';
import { EmptyState } from '../feedback/EmptyState';
import { ErrorState } from '../feedback/ErrorState';
import { LoadingState } from '../feedback/LoadingState';
import { formatDateDMY } from '../../utils/date';

const pageSize = 10;
const typeLabels: Record<TransactionType, string> = {
  INCOME: 'Income',
  EXPENSE: 'Expense',
  TRANSFER: 'Transfer',
  LEND_TO: 'Lent out',
  LEND_FROM: 'Borrowed',
  LEND_TO_REPAYMENT: 'Loan repayment received',
  LEND_FROM_REPAYMENT: 'Borrowed money repaid',
};
const incomingTypes = new Set<TransactionType>(['INCOME', 'LEND_FROM', 'LEND_TO_REPAYMENT']);

type Props = { account: Account; accounts: Account[]; onClose: () => void };

export function AccountDetailsModal({ account, accounts, onClose }: Props) {
  const [items, setItems] = useState<Transaction[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const accountsById = new Map(accounts.map((item) => [item.id, item]));
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    getTransactions({ account_id: account.id, skip: (page - 1) * pageSize, limit: pageSize })
      .then((response) => {
        if (!active) return;
        setItems(response.items);
        setTotal(response.total);
      })
      .catch((requestError: unknown) => {
        if (!active) return;
        setError(requestError instanceof ApiError ? requestError.message : 'Could not load this account history.');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [account.id, page, reloadKey]);

  useEffect(() => {
    const handleEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [onClose]);

  const pageTransactions = items.map((transaction) => {
    const transfer = transaction.transaction_type === 'TRANSFER';
    const incoming = transfer ? transaction.destination_account_id === account.id : incomingTypes.has(transaction.transaction_type);
    const Icon = transfer ? ArrowLeftRight : incoming ? ArrowDownLeft : ArrowUpRight;
    const source = accountsById.get(transaction.account_id)?.account_name ?? 'Account unavailable';
    const destination = transaction.destination_account_id ? accountsById.get(transaction.destination_account_id)?.account_name ?? 'Account unavailable' : null;
    const date = new Date(transaction.transaction_date);
    return (
      <li key={transaction.id} className="account-history-row">
        <span className={`account-history-icon${transfer ? ' is-transfer' : incoming ? ' is-income' : ' is-expense'}`}><Icon size={15} aria-hidden="true" /></span>
        <div className="account-history-description"><strong>{transaction.note?.trim() || typeLabels[transaction.transaction_type]}</strong><span>{transfer ? `${source} → ${destination ?? 'Account unavailable'}` : typeLabels[transaction.transaction_type]} · {formatDateDMY(transaction.transaction_date)}</span></div>
        <span className={`account-history-amount${transfer ? ' is-transfer' : incoming ? ' is-income' : ' is-expense'}`}>{transfer ? `${incoming ? '+' : '−'} ${formatCurrency(transaction.amount)}` : `${incoming ? '+' : '−'} ${formatCurrency(transaction.amount)}`}</span>
      </li>
    );
  });

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="transaction-modal account-details-modal" role="dialog" aria-modal="true" aria-labelledby="account-details-title">
        <header className="modal-heading">
          <div><p className="section-kicker">{account.account_type === 'CASH' ? 'Cash account' : 'Bank account'}</p><h2 id="account-details-title">{account.account_name}</h2></div>
          <button className="modal-close" type="button" onClick={onClose} aria-label="Close account details"><X size={19} /></button>
        </header>
        <div className="account-details-balance"><span>Current balance</span><strong>{formatCurrency(account.balance)}</strong></div>
        <div className="account-history-heading"><h3>Account activity</h3><span>{total.toLocaleString('en-IN')} {total === 1 ? 'record' : 'records'}</span></div>
        {error ? <ErrorState title="Account history unavailable" message={error} onRetry={() => setReloadKey((value) => value + 1)} /> : loading ? <LoadingState label="Loading account activity…" /> : items.length === 0 ? <EmptyState title="No account activity" description="Transactions associated with this account will appear here." /> : (
          <>
            <ol className="account-history-list">{pageTransactions}</ol>
            {totalPages > 1 && <div className="account-history-pagination"><span>Page {page} of {totalPages}</span><button className="pagination-button" type="button" disabled={page <= 1 || loading} onClick={() => setPage((value) => value - 1)}><ChevronLeft size={15} aria-hidden="true" />Previous</button><button className="pagination-button" type="button" disabled={page >= totalPages || loading} onClick={() => setPage((value) => value + 1)}>Next<ChevronRight size={15} aria-hidden="true" /></button></div>}
          </>
        )}
        <div className="modal-actions"><button className="button-secondary" type="button" onClick={onClose}>Close</button></div>
      </section>
    </div>
  );
}

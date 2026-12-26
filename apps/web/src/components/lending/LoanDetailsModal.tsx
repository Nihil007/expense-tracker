import { useEffect, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, X } from 'lucide-react';
import { ApiError } from '../../api/client';
import { getLoanHistory } from '../../api/loans';
import type { Account, Loan, Transaction } from '../../types/api';
import { formatCurrency } from '../dashboard/BalanceOverview';
import { ErrorState } from '../feedback/ErrorState';
import { LoadingState } from '../feedback/LoadingState';
import { formatDateDMY } from '../../utils/date';

const eventLabels: Record<string, string> = {
  LEND_TO: 'Lent out',
  LEND_FROM: 'Borrowed',
  LEND_TO_REPAYMENT: 'Repayment received',
  LEND_FROM_REPAYMENT: 'Borrowed money repaid',
};


function historyAmount(transaction: Transaction): { label: string; incoming: boolean } {
  const incoming = transaction.transaction_type === 'LEND_FROM' || transaction.transaction_type === 'LEND_TO_REPAYMENT';
  return { label: `${incoming ? '+' : '−'} ${formatCurrency(transaction.amount)}`, incoming };
}

type Props = { loan: Loan; accounts: Account[]; onClose: () => void };

export function LoanDetailsModal({ loan, accounts, onClose }: Props) {
  const [history, setHistory] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const accountsById = new Map(accounts.map((account) => [account.id, account]));
  const directionLabel = loan.direction === 'LEND_TO' ? 'Lent Out' : 'Borrowed';

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    getLoanHistory(loan.id)
      .then((response) => { if (active) setHistory(response.items); })
      .catch((requestError: unknown) => {
        if (!active) return;
        setError(requestError instanceof ApiError ? requestError.message : 'Could not load this loan history.');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [loan.id, reloadKey]);

  useEffect(() => {
    const handleEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [onClose]);

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="transaction-modal loan-details-modal" role="dialog" aria-modal="true" aria-labelledby="loan-details-title">
        <header className="modal-heading">
          <div><p className="section-kicker">{directionLabel} history</p><h2 id="loan-details-title">{loan.person_name}</h2></div>
          <button className="modal-close" type="button" onClick={onClose} aria-label="Close loan history"><X size={19} /></button>
        </header>
        <div className="loan-details-summary"><span>Current outstanding</span><strong>{formatCurrency(loan.outstanding_amount)}</strong></div>
        {error ? <ErrorState title="History unavailable" message={error} onRetry={() => setReloadKey((value) => value + 1)} /> : loading ? <LoadingState label="Loading loan history…" /> : history.length === 0 ? <p className="loan-history-empty">No lending activity is available for this relationship.</p> : (
          <ol className="loan-history-list">
            {history.map((transaction) => {
              const { label, incoming } = historyAmount(transaction);
              const date = new Date(transaction.transaction_date);
              return (
                <li key={transaction.id} className="loan-history-row">
                  <span className={`loan-history-icon${incoming ? ' is-income' : ' is-expense'}`}>{incoming ? <ArrowDownLeft size={16} aria-hidden="true" /> : <ArrowUpRight size={16} aria-hidden="true" />}</span>
                  <div className="loan-history-description">
                    <strong>{eventLabels[transaction.transaction_type] ?? transaction.transaction_type}</strong>
                    <span>{accountsById.get(transaction.account_id)?.account_name ?? 'Account unavailable'} · {formatDateDMY(transaction.transaction_date)}</span>
                    {transaction.note?.trim() && <small>{transaction.note}</small>}
                  </div>
                  <span className={`loan-history-amount${incoming ? ' is-income' : ' is-expense'}`}>{label}</span>
                </li>
              );
            })}
          </ol>
        )}
        <div className="modal-actions"><button className="button-secondary" type="button" onClick={onClose}>Close</button></div>
      </section>
    </div>
  );
}

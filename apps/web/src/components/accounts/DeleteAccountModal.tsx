import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { ApiError } from '../../api/client';
import { deleteAccount } from '../../api/accounts';
import type { Account, AccountDeleteResult } from '../../types/api';
import { formatCurrency } from '../dashboard/BalanceOverview';

type Props = { account: Account; onCancel: () => void; onDeleted: (result: AccountDeleteResult) => void };

export function DeleteAccountModal({ account, onCancel, onDeleted }: Props) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const savingRef = useRef(false);
  const hasNonZeroBalance = Number(account.balance) !== 0;

  useEffect(() => {
    const handleEscape = (event: KeyboardEvent) => { if (event.key === 'Escape' && !savingRef.current) onCancel(); };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [onCancel]);

  async function confirmDelete() {
    if (savingRef.current || hasNonZeroBalance) return;
    savingRef.current = true;
    setSaving(true);
    setError(null);
    try {
      const result = await deleteAccount(account.id);
      onDeleted(result);
    } catch (requestError) {
      setError(requestError instanceof ApiError
        ? requestError.unauthenticated ? 'Your session is missing or expired.' : requestError.message
        : 'The account could not be removed. Please try again.');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  const stopBackdropClose = (event: MouseEvent<HTMLDivElement>) => event.stopPropagation();

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) onCancel(); }}>
      <section className="transaction-modal delete-account-modal" role="alertdialog" aria-modal="true" aria-labelledby="delete-account-title" onMouseDown={stopBackdropClose}>
        <header className="modal-heading">
          <div><p className="section-kicker">Account removal</p><h2 id="delete-account-title">Delete bank account?</h2></div>
          <button className="modal-close" type="button" onClick={onCancel} disabled={saving} aria-label="Close confirmation"><X size={19} /></button>
        </header>
        <div className="delete-account-summary"><span className="delete-account-icon"><AlertTriangle size={18} aria-hidden="true" /></span><div><strong>{account.account_name}</strong><span>{account.account_type === 'BANK' ? 'Bank account' : 'Cash account'} · Current balance {formatCurrency(account.balance)}</span></div></div>
        <p className="delete-account-warning">Financial history is never removed with an account. If this account has transaction, lending, or transfer records, it will be archived instead of permanently deleted.</p>
        {hasNonZeroBalance && <p className="form-error delete-account-blocked" role="alert">This account has a non-zero balance. Transfer or settle the balance before removing it.</p>}
        {error && <p className="form-error delete-account-blocked" role="alert">{error}</p>}
        <div className="modal-actions">
          <button className="button-secondary" type="button" onClick={onCancel} disabled={saving}>Cancel</button>
          <button className="button-danger" type="button" onClick={confirmDelete} disabled={saving || hasNonZeroBalance}>{saving && <span className="button-spinner" aria-hidden="true" />}{saving ? 'Removing…' : 'Confirm Delete'}</button>
        </div>
      </section>
    </div>
  );
}

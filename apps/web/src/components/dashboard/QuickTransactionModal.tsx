import { useEffect, useRef, useState, type FormEvent, type MouseEvent } from 'react';
import { X } from 'lucide-react';
import { ApiError } from '../../api/client';
import { createExpense, createIncome } from '../../api/transactions';
import type { Account, AccountType, TransactionCreate } from '../../types/api';

type Props = {
  kind: 'income' | 'expense';
  accounts: Account[];
  onCancel: () => void;
  onSaved: () => void;
};

export function QuickTransactionModal({ kind, accounts, onCancel, onSaved }: Props) {
  const title = kind === 'income' ? 'Add Money' : 'Add Expense';
  const [accountType, setAccountType] = useState<AccountType>('CASH');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [accountId, setAccountId] = useState(() => accounts.find((account) => account.account_type === 'CASH' && account.is_active)?.id ?? '');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [clientTransactionId] = useState(() => globalThis.crypto.randomUUID());
  const amountInput = useRef<HTMLInputElement>(null);
  const savingRef = useRef(false);

  const availableAccounts = accounts.filter((account) => account.account_type === accountType && account.is_active);

  useEffect(() => {
    amountInput.current?.focus();
  }, []);

  useEffect(() => {
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !savingRef.current) onCancel();
    };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [onCancel]);

  function changeAccountType(nextType: AccountType) {
    setAccountType(nextType);
    setAccountId(accounts.find((account) => account.account_type === nextType && account.is_active)?.id ?? '');
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingRef.current) return;
    setFormError(null);

    const validAmount = /^(?:0|[1-9]\d{0,11})(?:\.\d{1,2})?$/.test(amount.trim()) && Number(amount) > 0;
    if (!validAmount) {
      setFormError('Enter an amount greater than zero with up to two decimal places.');
      return;
    }
    if (!availableAccounts.some((account) => account.id === accountId)) {
      setFormError('Choose an active account before saving.');
      return;
    }

    savingRef.current = true;
    setSaving(true);
    const payload: TransactionCreate = {
      account_id: accountId,
      amount: amount.trim(),
      note: note.trim() || null,
      client_transaction_id: clientTransactionId,
    };

    try {
      if (kind === 'income') await createIncome(payload);
      else await createExpense(payload);
      onSaved();
    } catch (error) {
      setFormError(error instanceof ApiError
        ? error.unauthenticated ? 'Your session is missing or expired. Sign in to continue.' : error.message
        : 'The transaction could not be saved. Please try again.');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  const stopBackdropClose = (event: MouseEvent<HTMLDivElement>) => event.stopPropagation();

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) onCancel(); }}>
      <div className="transaction-modal" role="dialog" aria-modal="true" aria-labelledby="transaction-modal-title" onMouseDown={stopBackdropClose}>
        <div className="modal-heading">
          <div><p className="section-kicker">New transaction</p><h2 id="transaction-modal-title">{title}</h2></div>
          <button className="modal-close" type="button" onClick={onCancel} disabled={saving} aria-label="Close dialog"><X size={19} /></button>
        </div>

        <form className="transaction-form" onSubmit={handleSubmit} noValidate>
          <label className="form-field" htmlFor="account-type">
            <span>Account Type</span>
            <select id="account-type" value={accountType} onChange={(event) => changeAccountType(event.target.value as AccountType)} disabled={saving}>
              <option value="CASH">Cash</option>
              <option value="BANK">Bank</option>
            </select>
          </label>

          <label className="form-field" htmlFor="account-id">
            <span>Account</span>
            <select id="account-id" value={accountId} onChange={(event) => setAccountId(event.target.value)} disabled={saving || availableAccounts.length === 0} required>
              {availableAccounts.length === 0
                ? <option value="">No active {accountType === 'CASH' ? 'cash' : 'bank'} accounts available</option>
                : availableAccounts.map((account) => <option key={account.id} value={account.id}>{account.account_name}</option>)}
            </select>
          </label>

          <label className="form-field" htmlFor="transaction-amount">
            <span>Amount</span>
            <div className="amount-input-wrap"><span aria-hidden="true">₹</span><input ref={amountInput} id="transaction-amount" inputMode="decimal" autoComplete="off" placeholder="0.00" value={amount} onChange={(event) => setAmount(event.target.value)} disabled={saving} aria-describedby={formError ? 'transaction-form-error' : undefined} /></div>
          </label>

          <label className="form-field" htmlFor="transaction-note">
            <span>Note <small>Optional</small></span>
            <textarea id="transaction-note" rows={3} maxLength={1000} placeholder="Add a note" value={note} onChange={(event) => setNote(event.target.value)} disabled={saving} />
          </label>

          {formError && <p className="form-error" id="transaction-form-error" role="alert">{formError}</p>}
          <div className="modal-actions">
            <button className="button-secondary" type="button" onClick={onCancel} disabled={saving}>Cancel</button>
            <button className="button-primary" type="submit" disabled={saving || availableAccounts.length === 0}>
              {saving && <span className="button-spinner" aria-hidden="true" />}{saving ? 'Saving…' : 'Save'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

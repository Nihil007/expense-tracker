import { useEffect, useRef, useState, type FormEvent, type MouseEvent } from 'react';
import { X } from 'lucide-react';
import { ApiError } from '../../api/client';
import { addToLoan, createLoan, repayLoan } from '../../api/loans';
import type { Account, AccountType, Loan, LoanCreate, LoanDirection, LoanMore } from '../../types/api';
import { formatCurrency } from '../dashboard/BalanceOverview';

export type LoanAction =
  | { kind: 'create'; direction: LoanDirection }
  | { kind: 'more'; loan: Loan }
  | { kind: 'repay'; loan: Loan };

type Props = { action: LoanAction; accounts: Account[]; onCancel: () => void; onSaved: () => void };

function actionTitle(action: LoanAction): string {
  if (action.kind === 'more') return action.loan.direction === 'LEND_TO' ? 'Lend More' : 'Borrow More';
  if (action.kind === 'repay') return action.loan.direction === 'LEND_TO' ? 'Record Repayment' : 'Repay Borrowing';
  return action.direction === 'LEND_TO' ? 'Add Lending' : 'Add Borrowing';
}

export function LoanActionModal({ action, accounts, onCancel, onSaved }: Props) {
  const title = actionTitle(action);
  const [personName, setPersonName] = useState(action.kind === 'create' ? '' : action.loan.person_name);
  const [accountType, setAccountType] = useState<AccountType>('CASH');
  const [accountId, setAccountId] = useState(() => accounts.find((account) => account.account_type === 'CASH' && account.is_active)?.id ?? '');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [clientTransactionId] = useState(() => globalThis.crypto.randomUUID());
  const amountInput = useRef<HTMLInputElement>(null);
  const savingRef = useRef(false);
  const availableAccounts = accounts.filter((account) => account.account_type === accountType && account.is_active);
  const isRepayment = action.kind === 'repay';
  const isCreate = action.kind === 'create';

  useEffect(() => { amountInput.current?.focus(); }, []);

  useEffect(() => {
    const handleEscape = (event: KeyboardEvent) => { if (event.key === 'Escape' && !savingRef.current) onCancel(); };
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

    const normalizedAmount = amount.trim();
    const validAmount = /^(?:0|[1-9]\d{0,11})(?:\.\d{1,2})?$/.test(normalizedAmount) && Number(normalizedAmount) > 0;
    if (!validAmount) {
      setFormError('Enter an amount greater than zero with up to two decimal places.');
      return;
    }
    if (!isCreate && action.kind === 'repay' && Number(normalizedAmount) > Number(action.loan.outstanding_amount)) {
      setFormError(`Repayment cannot exceed the outstanding balance of ${formatCurrency(action.loan.outstanding_amount)}.`);
      return;
    }
    if (isCreate && !personName.trim()) {
      setFormError('Enter a person name.');
      return;
    }
    if (!availableAccounts.some((account) => account.id === accountId)) {
      setFormError('Choose an active account before saving.');
      return;
    }

    savingRef.current = true;
    setSaving(true);
    const transactionPayload: LoanMore = {
      account_id: accountId,
      amount: normalizedAmount,
      note: note.trim() || null,
      client_transaction_id: clientTransactionId,
    };

    try {
      if (action.kind === 'create') {
        const payload: LoanCreate = { ...transactionPayload, person_name: personName.trim(), direction: action.direction };
        await createLoan(payload);
      } else if (action.kind === 'more') {
        await addToLoan(action.loan.id, transactionPayload);
      } else {
        await repayLoan(action.loan.id, transactionPayload);
      }
      onSaved();
    } catch (error) {
      setFormError(error instanceof ApiError
        ? error.unauthenticated ? 'Your session is missing or expired.' : error.message
        : 'The lending transaction could not be saved. Please try again.');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  const stopBackdropClose = (event: MouseEvent<HTMLDivElement>) => event.stopPropagation();
  const loan = action.kind === 'create' ? null : action.loan;

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) onCancel(); }}>
      <section className="transaction-modal loan-action-modal" role="dialog" aria-modal="true" aria-labelledby="loan-action-title" onMouseDown={stopBackdropClose}>
        <header className="modal-heading">
          <div><p className="section-kicker">{isRepayment ? 'Update outstanding balance' : isCreate ? 'New lending record' : 'Existing relationship'}</p><h2 id="loan-action-title">{title}</h2></div>
          <button className="modal-close" type="button" onClick={onCancel} disabled={saving} aria-label="Close dialog"><X size={19} /></button>
        </header>

        {isRepayment && loan && <p className="repayment-outstanding">Current outstanding <strong>{formatCurrency(loan.outstanding_amount)}</strong></p>}

        <form className="transaction-form" onSubmit={handleSubmit} noValidate>
          {isCreate ? (
            <label className="form-field" htmlFor="loan-person-name"><span>Person</span><input id="loan-person-name" type="text" maxLength={120} autoComplete="off" placeholder="Enter a name" value={personName} onChange={(event) => setPersonName(event.target.value)} disabled={saving} /></label>
          ) : (
            <div className="loan-person-readonly"><span>Person</span><strong>{loan?.person_name}</strong></div>
          )}

          <label className="form-field" htmlFor="loan-account-type">
            <span>Account Type</span>
            <select id="loan-account-type" value={accountType} onChange={(event) => changeAccountType(event.target.value as AccountType)} disabled={saving}>
              <option value="CASH">Cash</option><option value="BANK">Bank</option>
            </select>
          </label>

          <label className="form-field" htmlFor="loan-account-id">
            <span>Account</span>
            <select id="loan-account-id" value={accountId} onChange={(event) => setAccountId(event.target.value)} disabled={saving || availableAccounts.length === 0} required>
              {availableAccounts.length === 0
                ? <option value="">No active {accountType === 'CASH' ? 'cash' : 'bank'} accounts available</option>
                : availableAccounts.map((account) => <option key={account.id} value={account.id}>{account.account_name}</option>)}
            </select>
          </label>

          <label className="form-field" htmlFor="loan-amount">
            <span>{isRepayment ? 'Repayment Amount' : 'Amount'}</span>
            <div className="amount-input-wrap"><span aria-hidden="true">₹</span><input ref={amountInput} id="loan-amount" inputMode="decimal" autoComplete="off" placeholder="0.00" value={amount} onChange={(event) => setAmount(event.target.value)} disabled={saving} aria-describedby={formError ? 'loan-form-error' : undefined} /></div>
          </label>

          <label className="form-field" htmlFor="loan-note"><span>Note <small>Optional</small></span><textarea id="loan-note" rows={2} maxLength={1000} placeholder="Add a note" value={note} onChange={(event) => setNote(event.target.value)} disabled={saving} /></label>
          {formError && <p className="form-error" id="loan-form-error" role="alert">{formError}</p>}
          <div className="modal-actions">
            <button className="button-secondary" type="button" onClick={onCancel} disabled={saving}>Cancel</button>
            <button className="button-primary" type="submit" disabled={saving || availableAccounts.length === 0}>
              {saving && <span className="button-spinner" aria-hidden="true" />}{saving ? 'Saving…' : 'Save'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

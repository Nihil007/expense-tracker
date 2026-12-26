import { useEffect, useRef, useState, type FormEvent, type MouseEvent } from 'react';
import { ArrowDown, ArrowLeftRight, X } from 'lucide-react';
import { ApiError } from '../../api/client';
import { createTransfer } from '../../api/transactions';
import type { Account, TransferCreate } from '../../types/api';
import { formatCurrency } from './BalanceOverview';

type Props = {
  accounts: Account[];
  onCancel: () => void;
  onSaved: () => void;
};

export function TransferMoneyModal({ accounts, onCancel, onSaved }: Props) {
  const availableAccounts = accounts.filter((account) => account.is_active);
  const [sourceAccountId, setSourceAccountId] = useState(() => availableAccounts.find((account) => account.account_type === 'CASH')?.id ?? availableAccounts[0]?.id ?? '');
  const [destinationAccountId, setDestinationAccountId] = useState(() => availableAccounts.find((account) => account.id !== (availableAccounts.find((candidate) => candidate.account_type === 'CASH')?.id ?? availableAccounts[0]?.id))?.id ?? '');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [clientTransactionId] = useState(() => globalThis.crypto.randomUUID());
  const amountInput = useRef<HTMLInputElement>(null);
  const savingRef = useRef(false);
  const sourceAccount = availableAccounts.find((account) => account.id === sourceAccountId);
  const canTransfer = availableAccounts.length >= 2;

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

  function changeSource(nextSourceId: string) {
    setSourceAccountId(nextSourceId);
    if (nextSourceId === destinationAccountId) {
      setDestinationAccountId(availableAccounts.find((account) => account.id !== nextSourceId)?.id ?? '');
    }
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
    if (!sourceAccountId || !destinationAccountId || sourceAccountId === destinationAccountId) {
      setFormError('Choose two different active accounts.');
      return;
    }

    savingRef.current = true;
    setSaving(true);
    const payload: TransferCreate = {
      source_account_id: sourceAccountId,
      destination_account_id: destinationAccountId,
      amount: amount.trim(),
      note: note.trim() || null,
      client_transaction_id: clientTransactionId,
    };

    try {
      await createTransfer(payload);
      onSaved();
    } catch (error) {
      setFormError(error instanceof ApiError
        ? error.unauthenticated ? 'Your session is missing or expired.' : error.message
        : 'The transfer could not be completed. Please try again.');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  const stopBackdropClose = (event: MouseEvent<HTMLDivElement>) => event.stopPropagation();

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) onCancel(); }}>
      <div className="transaction-modal transfer-modal" role="dialog" aria-modal="true" aria-labelledby="transfer-modal-title" onMouseDown={stopBackdropClose}>
        <div className="modal-heading">
          <div><p className="section-kicker">Move between accounts</p><h2 id="transfer-modal-title">Transfer Money</h2></div>
          <button className="modal-close" type="button" onClick={onCancel} disabled={saving} aria-label="Close dialog"><X size={19} /></button>
        </div>

        {!canTransfer && <p className="transfer-unavailable" role="status">You need at least two active accounts to make a transfer.</p>}

        <form className="transaction-form" onSubmit={handleSubmit} noValidate>
          <label className="form-field" htmlFor="transfer-source-account">
            <span>From Account</span>
            <select id="transfer-source-account" value={sourceAccountId} onChange={(event) => changeSource(event.target.value)} disabled={saving || !canTransfer} required>
              {availableAccounts.map((account) => <option key={account.id} value={account.id}>{account.account_name} · {account.account_type === 'CASH' ? 'Cash' : 'Bank'}</option>)}
            </select>
          </label>

          <div className="transfer-direction" aria-hidden="true"><span><ArrowDown size={15} /></span> Transfer to</div>

          <label className="form-field" htmlFor="transfer-destination-account">
            <span>To Account</span>
            <select id="transfer-destination-account" value={destinationAccountId} onChange={(event) => setDestinationAccountId(event.target.value)} disabled={saving || !canTransfer} required>
              {availableAccounts.map((account) => <option key={account.id} value={account.id} disabled={account.id === sourceAccountId}>{account.account_name} · {account.account_type === 'CASH' ? 'Cash' : 'Bank'}{account.id === sourceAccountId ? ' (selected as source)' : ''}</option>)}
            </select>
          </label>

          <p className="transfer-source-balance">Available in {sourceAccount?.account_name ?? 'source account'}: <strong>{formatCurrency(sourceAccount?.balance ?? '0')}</strong></p>

          <label className="form-field" htmlFor="transfer-amount">
            <span>Amount</span>
            <div className="amount-input-wrap"><span aria-hidden="true">₹</span><input ref={amountInput} id="transfer-amount" inputMode="decimal" autoComplete="off" placeholder="0.00" value={amount} onChange={(event) => setAmount(event.target.value)} disabled={saving || !canTransfer} aria-describedby={formError ? 'transfer-form-error' : undefined} /></div>
          </label>

          <label className="form-field" htmlFor="transfer-note">
            <span>Note <small>Optional</small></span>
            <textarea id="transfer-note" rows={2} maxLength={1000} placeholder="Add a note" value={note} onChange={(event) => setNote(event.target.value)} disabled={saving || !canTransfer} />
          </label>

          {formError && <p className="form-error" id="transfer-form-error" role="alert">{formError}</p>}
          <div className="transfer-summary"><ArrowLeftRight size={16} aria-hidden="true" /><span>{sourceAccount?.account_name ?? 'Source'} → {availableAccounts.find((account) => account.id === destinationAccountId)?.account_name ?? 'Destination'}</span></div>
          <div className="modal-actions">
            <button className="button-secondary" type="button" onClick={onCancel} disabled={saving}>Cancel</button>
            <button className="button-primary" type="submit" disabled={saving || !canTransfer}>
              {saving && <span className="button-spinner" aria-hidden="true" />}{saving ? 'Transferring…' : 'Transfer Money'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

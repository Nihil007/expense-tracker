import { useEffect, useRef, useState, type FormEvent, type MouseEvent } from 'react';
import { X } from 'lucide-react';
import { ApiError } from '../../api/client';
import { createBankAccount, renameAccount } from '../../api/accounts';
import type { Account } from '../../types/api';

type Props = {
  mode: 'create' | 'rename';
  account?: Account;
  onCancel: () => void;
  onSaved: () => void;
};

export function AccountFormModal({ mode, account, onCancel, onSaved }: Props) {
  const [name, setName] = useState(account?.account_name ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const savingRef = useRef(false);
  const title = mode === 'create' ? 'Add Bank Account' : 'Rename Bank Account';

  useEffect(() => { input.current?.focus(); }, []);
  useEffect(() => {
    const handleEscape = (event: KeyboardEvent) => { if (event.key === 'Escape' && !savingRef.current) onCancel(); };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [onCancel]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingRef.current) return;
    const normalizedName = name.trim();
    setError(null);
    if (!normalizedName) {
      setError('Account name is required.');
      return;
    }
    if (normalizedName.length > 100) {
      setError('Account name must be 100 characters or fewer.');
      return;
    }
    savingRef.current = true;
    setSaving(true);
    try {
      if (mode === 'create') await createBankAccount(normalizedName);
      else if (account) await renameAccount(account.id, normalizedName);
      onSaved();
    } catch (requestError) {
      setError(requestError instanceof ApiError
        ? requestError.unauthenticated ? 'Your session is missing or expired.' : requestError.message
        : 'The account could not be saved. Please try again.');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  const stopBackdropClose = (event: MouseEvent<HTMLDivElement>) => event.stopPropagation();

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) onCancel(); }}>
      <section className="transaction-modal account-form-modal" role="dialog" aria-modal="true" aria-labelledby="account-form-title" onMouseDown={stopBackdropClose}>
        <header className="modal-heading">
          <div><p className="section-kicker">Bank accounts</p><h2 id="account-form-title">{title}</h2></div>
          <button className="modal-close" type="button" onClick={onCancel} disabled={saving} aria-label="Close dialog"><X size={19} /></button>
        </header>
        <form className="transaction-form" onSubmit={handleSubmit} noValidate>
          <label className="form-field" htmlFor="bank-account-name"><span>Account Name</span><input ref={input} id="bank-account-name" type="text" maxLength={100} autoComplete="off" placeholder="For example, Everyday Bank" value={name} onChange={(event) => setName(event.target.value)} disabled={saving} aria-describedby={error ? 'account-form-error' : undefined} /></label>
          {error && <p className="form-error" id="account-form-error" role="alert">{error}</p>}
          <div className="modal-actions">
            <button className="button-secondary" type="button" onClick={onCancel} disabled={saving}>Cancel</button>
            <button className="button-primary" type="submit" disabled={saving}>{saving && <span className="button-spinner" aria-hidden="true" />}{saving ? 'Saving…' : 'Save'}</button>
          </div>
        </form>
      </section>
    </div>
  );
}

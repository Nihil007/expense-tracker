import { useEffect, useState } from 'react';
import { Banknote, Landmark, Pencil, Plus, Trash2 } from 'lucide-react';
import { getAccounts } from '../api/accounts';
import { ApiError, getCachedApiData } from '../api/client';
import { AccountDetailsModal } from '../components/accounts/AccountDetailsModal';
import { AccountFormModal } from '../components/accounts/AccountFormModal';
import { DeleteAccountModal } from '../components/accounts/DeleteAccountModal';
import { EmptyState } from '../components/feedback/EmptyState';
import { ErrorState } from '../components/feedback/ErrorState';
import { LoadingState } from '../components/feedback/LoadingState';
import { formatCurrency } from '../components/dashboard/BalanceOverview';
import type { Account, AccountDeleteResult } from '../types/api';

type AccountModal = { kind: 'create' } | { kind: 'rename'; account: Account } | { kind: 'delete'; account: Account } | null;

function AccountCard({ account, onOpen, onRename, onDelete }: { account: Account; onOpen: () => void; onRename?: () => void; onDelete?: () => void }) {
  const isCash = account.account_type === 'CASH';
  return (
    <article className={`account-card${isCash ? ' is-cash' : ''}`}>
      <button className="account-card-main" type="button" onClick={onOpen} aria-label={`View ${account.account_name} account details`}>
        <span className={`account-card-icon${isCash ? ' is-cash' : ''}`}>{isCash ? <Banknote size={18} aria-hidden="true" /> : <Landmark size={18} aria-hidden="true" />}</span>
        <span className="account-card-name"><strong>{account.account_name}</strong><small>{isCash ? 'Default cash account' : 'Bank account'}</small></span>
        <span className="account-card-balance"><small>Current balance</small><strong>{formatCurrency(account.balance)}</strong></span>
      </button>
      {!isCash && <div className="account-card-actions"><button className="account-inline-action" type="button" onClick={onRename}><Pencil size={14} aria-hidden="true" />Rename</button><button className="account-inline-action is-danger" type="button" onClick={onDelete}><Trash2 size={14} aria-hidden="true" />Delete</button></div>}
    </article>
  );
}

export function AccountsPage() {
  const [accounts, setAccounts] = useState<Account[]>(() => getCachedApiData<Account[]>('/accounts') ?? []);
  const [loading, setLoading] = useState(() => !getCachedApiData<Account[]>('/accounts'));
  const [error, setError] = useState<{ title: string; message: string } | null>(null);
  const [modal, setModal] = useState<AccountModal>(null);
  const [selectedAccount, setSelectedAccount] = useState<Account | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    if (!getCachedApiData<Account[]>('/accounts')) setLoading(true);
    setError(null);
    getAccounts()
      .then((nextAccounts) => { if (active) setAccounts(nextAccounts); })
      .catch((requestError: unknown) => {
        if (!active) return;
        setError({
          title: requestError instanceof ApiError && requestError.unauthenticated ? 'Authentication required' : 'Accounts unavailable',
          message: requestError instanceof Error ? requestError.message : 'Could not load your accounts.',
        });
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [reloadKey]);

  useEffect(() => {
    const handleCachedUpdate = (event: Event) => {
      const path = (event as CustomEvent<{ path?: string }>).detail?.path;
      if (path === '/accounts') setReloadKey((value) => value + 1);
    };
    window.addEventListener('expense-tracker:api-data-updated', handleCachedUpdate);
    return () => window.removeEventListener('expense-tracker:api-data-updated', handleCachedUpdate);
  }, []);

  const cashAccount = accounts.find((account) => account.account_type === 'CASH');
  const bankAccounts = accounts.filter((account) => account.account_type === 'BANK' && account.is_active);

  function refreshAccounts() {
    setReloadKey((value) => value + 1);
    window.dispatchEvent(new CustomEvent('expense-tracker:financial-data-updated'));
  }

  function handleSaved() {
    const currentModal = modal;
    setModal(null);
    setNotice(currentModal?.kind === 'create' ? 'Bank account added successfully.' : 'Bank account renamed successfully.');
    refreshAccounts();
  }

  function handleDelete(result: AccountDeleteResult) {
    setModal(null);
    setSelectedAccount(null);
    setNotice(result.message);
    refreshAccounts();
  }

  return (
    <div className="accounts-page">
      <header className="accounts-page-intro"><p>Manage your cash and bank accounts.</p></header>
      {notice && <p className="success-notice" role="status">{notice}</p>}
      {error && <ErrorState title={error.title} message={error.message} onRetry={refreshAccounts} />}

      <section className="accounts-section" aria-labelledby="cash-accounts-title">
        <div className="accounts-section-heading"><div><p className="section-kicker">Default account</p><h2 id="cash-accounts-title">Cash</h2></div><span className="accounts-section-count">1 account</span></div>
        {loading ? <LoadingState label="Loading cash account…" /> : error ? null : cashAccount ? (
          <div className="accounts-grid"><AccountCard account={cashAccount} onOpen={() => setSelectedAccount(cashAccount)} /></div>
        ) : <EmptyState title="Cash account unavailable" description="The default Cash account was not returned by the account service." />}
      </section>

      <section className="accounts-section" aria-labelledby="bank-accounts-title">
        <div className="accounts-section-heading">
          <div><p className="section-kicker">Your accounts</p><h2 id="bank-accounts-title">Bank Accounts</h2></div>
          <div className="bank-section-actions"><span className="accounts-section-count">{bankAccounts.length} {bankAccounts.length === 1 ? 'account' : 'accounts'}</span><button className="button-primary add-bank-account-button" type="button" onClick={() => { setNotice(null); setModal({ kind: 'create' }); }} disabled={loading || Boolean(error)}><Plus size={15} aria-hidden="true" />Add Bank Account</button></div>
        </div>
        {loading ? <LoadingState label="Loading bank accounts…" /> : error ? null : bankAccounts.length === 0 ? (
          <EmptyState title="No bank accounts yet" description="Add a bank account to keep its balance alongside your Cash account." />
        ) : (
          <div className="accounts-grid">{bankAccounts.map((account) => <AccountCard key={account.id} account={account} onOpen={() => setSelectedAccount(account)} onRename={() => { setNotice(null); setModal({ kind: 'rename', account }); }} onDelete={() => { setNotice(null); setModal({ kind: 'delete', account }); }} />)}</div>
        )}
      </section>

      {modal?.kind === 'create' && <AccountFormModal mode="create" onCancel={() => setModal(null)} onSaved={handleSaved} />}
      {modal?.kind === 'rename' && <AccountFormModal mode="rename" account={modal.account} onCancel={() => setModal(null)} onSaved={handleSaved} />}
      {modal?.kind === 'delete' && <DeleteAccountModal account={modal.account} onCancel={() => setModal(null)} onDeleted={handleDelete} />}
      {selectedAccount && <AccountDetailsModal account={selectedAccount} accounts={accounts} onClose={() => setSelectedAccount(null)} />}
    </div>
  );
}

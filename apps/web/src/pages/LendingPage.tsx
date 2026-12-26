import { useEffect, useMemo, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Plus, Trash2, WalletCards } from 'lucide-react';
import { getAccounts } from '../api/accounts';
import { ApiError, getCachedApiData } from '../api/client';
import { getLoans } from '../api/loans';
import { LoanActionModal, type LoanAction } from '../components/lending/LoanActionModal';
import { LoanDetailsModal } from '../components/lending/LoanDetailsModal';
import { LoanDeleteModal } from '../components/lending/LoanDeleteModal';
import { EmptyState } from '../components/feedback/EmptyState';
import { ErrorState } from '../components/feedback/ErrorState';
import { LoadingState } from '../components/feedback/LoadingState';
import { formatCurrency } from '../components/dashboard/BalanceOverview';
import type { Account, Loan, LoanDirection } from '../types/api';

type DirectionTab = LoanDirection;

function LoanCard({ loan, onOpen, onMore, onRepay, onDelete }: { loan: Loan; onOpen: () => void; onMore: () => void; onRepay: () => void; onDelete: () => void }) {
  const lentOut = loan.direction === 'LEND_TO';
  const settled = Number(loan.outstanding_amount) <= 0;
  return (
    <article className="loan-card">
      <button className="loan-card-main" type="button" onClick={onOpen} aria-label={`View ${loan.person_name} ${lentOut ? 'lending' : 'borrowing'} history`}>
        <span className={`loan-person-icon${lentOut ? ' is-lent' : ' is-borrowed'}`}>{lentOut ? <ArrowUpRight size={18} aria-hidden="true" /> : <ArrowDownLeft size={18} aria-hidden="true" />}</span>
        <span className="loan-person-copy"><strong>{loan.person_name}</strong><small>{lentOut ? 'Lent out' : 'Borrowed'}</small></span>
        <span className="loan-outstanding"><small>Outstanding</small><strong>{formatCurrency(loan.outstanding_amount)}</strong></span>
      </button>
      <div className="loan-card-actions">
        <button className="loan-action-button" type="button" onClick={onMore}><Plus size={14} aria-hidden="true" />More</button>
        <button className="loan-action-button is-primary" type="button" onClick={onRepay} disabled={Number(loan.outstanding_amount) <= 0}><WalletCards size={14} aria-hidden="true" />Repay</button>
        <button className="loan-action-button is-danger" type="button" onClick={onDelete} disabled={!settled} title={settled ? `Delete settled ${lentOut ? 'lending' : 'borrowing'} record` : 'Settle the outstanding amount before deleting'}><Trash2 size={13} aria-hidden="true" />Delete</button>
      </div>
    </article>
  );
}

export function LendingPage() {
  const [loans, setLoans] = useState<Loan[]>(() => getCachedApiData<Loan[]>('/loans') ?? []);
  const [accounts, setAccounts] = useState<Account[]>(() => getCachedApiData<Account[]>('/accounts') ?? []);
  const [loading, setLoading] = useState(() => !getCachedApiData<Loan[]>('/loans') || !getCachedApiData<Account[]>('/accounts'));
  const [error, setError] = useState<{ title: string; message: string } | null>(null);
  const [activeTab, setActiveTab] = useState<DirectionTab>('LEND_TO');
  const [action, setAction] = useState<LoanAction | null>(null);
  const [selectedLoan, setSelectedLoan] = useState<Loan | null>(null);
  const [deletingLoan, setDeletingLoan] = useState<Loan | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    if (!getCachedApiData<Loan[]>('/loans') || !getCachedApiData<Account[]>('/accounts')) setLoading(true);
    setError(null);
    Promise.all([getLoans(), getAccounts()])
      .then(([nextLoans, nextAccounts]) => {
        if (!active) return;
        setLoans(nextLoans);
        setAccounts(nextAccounts);
      })
      .catch((requestError: unknown) => {
        if (!active) return;
        setError({
          title: requestError instanceof ApiError && requestError.unauthenticated ? 'Authentication required' : 'Lending data unavailable',
          message: requestError instanceof Error ? requestError.message : 'Could not load lending and borrowing data.',
        });
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [reloadKey]);

  useEffect(() => {
    const handleCachedUpdate = (event: Event) => {
      const path = (event as CustomEvent<{ path?: string }>).detail?.path;
      if (path === '/loans' || path === '/accounts') setReloadKey((value) => value + 1);
    };
    window.addEventListener('expense-tracker:api-data-updated', handleCachedUpdate);
    return () => window.removeEventListener('expense-tracker:api-data-updated', handleCachedUpdate);
  }, []);

  const lentLoans = useMemo(() => loans.filter((loan) => loan.direction === 'LEND_TO'), [loans]);
  const borrowedLoans = useMemo(() => loans.filter((loan) => loan.direction === 'LEND_FROM'), [loans]);
  const totalLent = lentLoans.reduce((total, loan) => total + Number(loan.outstanding_amount), 0);
  const totalBorrowed = borrowedLoans.reduce((total, loan) => total + Number(loan.outstanding_amount), 0);
  const visibleLoans = activeTab === 'LEND_TO' ? lentLoans : borrowedLoans;

  function openAction(nextAction: LoanAction) {
    setNotice(null);
    setAction(nextAction);
  }

  function handleSaved() {
    const savedAction = action;
    setAction(null);
    setSelectedLoan(null);
    setNotice(savedAction?.kind === 'repay' ? 'Repayment recorded successfully.' : savedAction?.kind === 'more' ? 'Lending record added successfully.' : savedAction?.kind === 'create' && savedAction.direction === 'LEND_TO' ? 'Lending added successfully.' : 'Borrowing added successfully.');
    setReloadKey((value) => value + 1);
    window.dispatchEvent(new CustomEvent('expense-tracker:financial-data-updated'));
  }

  function handleDeleted() {
    const deleted = deletingLoan;
    setDeletingLoan(null);
    setSelectedLoan(null);
    setNotice(`${deleted?.direction === 'LEND_TO' ? 'Lending' : 'Borrowing'} record for ${deleted?.person_name ?? 'this person'} deleted.`);
    setReloadKey((value) => value + 1);
    window.dispatchEvent(new CustomEvent('expense-tracker:financial-data-updated'));
  }

  function openAdd(direction: LoanDirection) {
    openAction({ kind: 'create', direction });
    setActiveTab(direction);
  }

  return (
    <div className="lending-page">
      <header className="lending-page-intro"><p>Manage money you lend and borrow.</p></header>

      {error && <ErrorState title={error.title} message={error.message} onRetry={() => setReloadKey((value) => value + 1)} />}

      <section className="lending-summary-grid" aria-label="Outstanding lending summary" aria-busy={loading}>
        <article className="lending-summary-card">
          <span className="lending-summary-icon is-lent"><ArrowUpRight size={18} aria-hidden="true" /></span>
          <div><p>Total Outstanding Lent</p><strong>{loading ? '—' : formatCurrency(String(totalLent))}</strong><small>{lentLoans.length} {lentLoans.length === 1 ? 'person' : 'people'}</small></div>
        </article>
        <article className="lending-summary-card">
          <span className="lending-summary-icon is-borrowed"><ArrowDownLeft size={18} aria-hidden="true" /></span>
          <div><p>Total Outstanding Borrowed</p><strong>{loading ? '—' : formatCurrency(String(totalBorrowed))}</strong><small>{borrowedLoans.length} {borrowedLoans.length === 1 ? 'person' : 'people'}</small></div>
        </article>
      </section>

      {notice && <p className="success-notice" role="status">{notice}</p>}

      <section className="lending-list-panel" aria-labelledby="lending-list-title">
        <div className="lending-section-heading">
          <div><p className="section-kicker">People</p><h2 id="lending-list-title">Lending and borrowing</h2></div>
          <div className="lending-add-actions">
            <button className="button-secondary lending-add-button" type="button" onClick={() => openAdd('LEND_FROM')} disabled={loading || Boolean(error)}><Plus size={15} aria-hidden="true" />Add Borrowing</button>
            <button className="button-primary lending-add-button" type="button" onClick={() => openAdd('LEND_TO')} disabled={loading || Boolean(error)}><Plus size={15} aria-hidden="true" />Add Lending</button>
          </div>
        </div>

        <div className="lending-tabs" role="tablist" aria-label="Lending direction">
          <button className={`lending-tab${activeTab === 'LEND_TO' ? ' is-active' : ''}`} role="tab" aria-selected={activeTab === 'LEND_TO'} type="button" onClick={() => setActiveTab('LEND_TO')}><ArrowUpRight size={16} aria-hidden="true" />Lent Out<span>{lentLoans.length}</span></button>
          <button className={`lending-tab${activeTab === 'LEND_FROM' ? ' is-active' : ''}`} role="tab" aria-selected={activeTab === 'LEND_FROM'} type="button" onClick={() => setActiveTab('LEND_FROM')}><ArrowDownLeft size={16} aria-hidden="true" />Borrowed<span>{borrowedLoans.length}</span></button>
        </div>

        {error ? null : loading ? <LoadingState label="Loading lending and borrowing…" /> : visibleLoans.length === 0 ? (
          <div className="lending-empty-state">
            <EmptyState title={activeTab === 'LEND_TO' ? 'No lending records yet' : 'No borrowing records yet'} description={activeTab === 'LEND_TO' ? 'Money you lend will appear here.' : 'Money you borrow will appear here.'} />
            <button className="button-primary lending-empty-action" type="button" onClick={() => openAdd(activeTab)}><Plus size={15} aria-hidden="true" />{activeTab === 'LEND_TO' ? 'Add Lending' : 'Add Borrowing'}</button>
          </div>
        ) : (
          <div className="loan-cards-grid">
            {visibleLoans.map((loan) => (
              <LoanCard
                key={loan.id}
                loan={loan}
                onOpen={() => setSelectedLoan(loan)}
                onMore={() => openAction({ kind: 'more', loan })}
                onRepay={() => openAction({ kind: 'repay', loan })}
                onDelete={() => { setNotice(null); setDeletingLoan(loan); }}
              />
            ))}
          </div>
        )}
      </section>

      {action && <LoanActionModal action={action} accounts={accounts} onCancel={() => setAction(null)} onSaved={handleSaved} />}
      {selectedLoan && <LoanDetailsModal loan={selectedLoan} accounts={accounts} onClose={() => setSelectedLoan(null)} />}
      {deletingLoan && <LoanDeleteModal loan={deletingLoan} onCancel={() => setDeletingLoan(null)} onDeleted={handleDeleted} />}
    </div>
  );
}

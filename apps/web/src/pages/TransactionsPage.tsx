import { useEffect, useState, type KeyboardEvent } from 'react';
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, CalendarDays, ChevronLeft, ChevronRight, Search, X } from 'lucide-react';
import { ApiError, getCachedApiData } from '../api/client';
import { getAccounts } from '../api/accounts';
import { getTransactionSummary, getTransactions, transactionCachePath, type TransactionQuery } from '../api/transactions';
import type { Account, Transaction, TransactionList, TransactionSummary, TransactionType } from '../types/api';
import { EmptyState } from '../components/feedback/EmptyState';
import { ErrorState } from '../components/feedback/ErrorState';
import { LoadingState } from '../components/feedback/LoadingState';
import { formatCurrency } from '../components/dashboard/BalanceOverview';
import { formatDateDMY } from '../utils/date';

type TypeFilter = '' | TransactionType;
type DatePreset = 'all' | 'today' | 'week' | 'month' | 'custom';

const typeOptions: { value: TypeFilter; label: string }[] = [
  { value: '', label: 'All types' },
  { value: 'INCOME', label: 'Income' },
  { value: 'EXPENSE', label: 'Expense' },
  { value: 'TRANSFER', label: 'Transfer' },
  { value: 'LEND_TO', label: 'Lent Out' },
  { value: 'LEND_FROM', label: 'Borrowed' },
  { value: 'LEND_TO_REPAYMENT', label: 'Loan Repayment Received' },
  { value: 'LEND_FROM_REPAYMENT', label: 'Borrowed Money Repaid' },
];

const transactionLabels: Record<TransactionType, string> = {
  INCOME: 'Income',
  EXPENSE: 'Expense',
  TRANSFER: 'Transfer',
  LEND_TO: 'Lent Out',
  LEND_FROM: 'Borrowed',
  LEND_TO_REPAYMENT: 'Loan Repayment Received',
  LEND_FROM_REPAYMENT: 'Borrowed Money Repaid',
};

const incomingTypes = new Set<TransactionType>(['INCOME', 'LEND_FROM', 'LEND_TO_REPAYMENT']);

function localDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getDateRange(preset: DatePreset, customStart: string, customEnd: string): { startDate?: string; endDate?: string } {
  if (preset === 'custom') return { startDate: customStart || undefined, endDate: customEnd || undefined };
  if (preset === 'all') return {};
  const today = new Date();
  if (preset === 'today') return { startDate: localDate(today), endDate: localDate(today) };
  if (preset === 'month') return { startDate: localDate(new Date(today.getFullYear(), today.getMonth(), 1)), endDate: localDate(new Date(today.getFullYear(), today.getMonth() + 1, 0)) };
  const monday = new Date(today);
  monday.setDate(today.getDate() - ((today.getDay() + 6) % 7));
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  return { startDate: localDate(monday), endDate: localDate(sunday) };
}

function formatDate(value: string): string {
  return formatDateDMY(value);
}

function formatDetailDate(value: string): string {
  return formatDateDMY(value);
}

function AccountName({ transaction, accounts }: { transaction: Transaction; accounts: Map<string, Account> }) {
  const source = accounts.get(transaction.account_id)?.account_name ?? 'Account unavailable';
  if (transaction.transaction_type !== 'TRANSFER') return <>{source}</>;
  const destination = transaction.destination_account_id ? accounts.get(transaction.destination_account_id)?.account_name ?? 'Account unavailable' : 'Account unavailable';
  return <span className="transaction-account-pair">{source}<span aria-hidden="true">→</span>{destination}</span>;
}

function TransactionAmount({ transaction }: { transaction: Transaction }) {
  if (transaction.transaction_type === 'TRANSFER') {
    return <span className="transaction-table-amount is-transfer">Transferred {formatCurrency(transaction.amount)}</span>;
  }
  const incoming = incomingTypes.has(transaction.transaction_type);
  return <span className={`transaction-table-amount ${incoming ? 'is-income' : 'is-expense'}`}>{incoming ? '+' : '−'} {formatCurrency(transaction.amount)}</span>;
}

function TransactionDetails({ transaction, accounts, onClose }: { transaction: Transaction; accounts: Map<string, Account>; onClose: () => void }) {
  const transfer = transaction.transaction_type === 'TRANSFER';
  const source = accounts.get(transaction.account_id)?.account_name ?? 'Account unavailable';
  const destination = transaction.destination_account_id ? accounts.get(transaction.destination_account_id)?.account_name ?? 'Account unavailable' : 'Account unavailable';

  useEffect(() => {
    const handleEscape = (event: globalThis.KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [onClose]);

  return (
    <div className="modal-backdrop transaction-details-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="transaction-modal transaction-details-modal" role="dialog" aria-modal="true" aria-labelledby="transaction-details-title">
        <header className="modal-heading">
          <div><p className="section-kicker">Transaction details</p><h2 id="transaction-details-title">{transactionLabels[transaction.transaction_type]}</h2></div>
          <button className="modal-close" type="button" onClick={onClose} aria-label="Close details"><X size={19} /></button>
        </header>
        <dl className="transaction-detail-list">
          <div><dt>Transaction ID</dt><dd className="transaction-detail-id">{transaction.id}</dd></div>
          <div><dt>Type</dt><dd>{transactionLabels[transaction.transaction_type]}</dd></div>
          <div><dt>Amount</dt><dd><TransactionAmount transaction={transaction} /></dd></div>
          <div><dt>Note</dt><dd>{transaction.note?.trim() || 'No note'}</dd></div>
          {transfer ? (
            <>
              <div><dt>Source account</dt><dd>{source}</dd></div>
              <div><dt>Destination account</dt><dd>{destination}</dd></div>
            </>
          ) : <div><dt>Account</dt><dd>{source}</dd></div>}
          <div><dt>Transaction date</dt><dd>{formatDetailDate(transaction.transaction_date)}</dd></div>
        </dl>
        <div className="modal-actions"><button className="button-secondary" type="button" onClick={onClose}>Close</button></div>
      </section>
    </div>
  );
}

type PageError = { title: string; message: string };

export function TransactionsPage() {
  const [summary, setSummary] = useState<TransactionSummary | null>(() => getCachedApiData<TransactionSummary>('/transactions/summary') ?? null);
  const [accounts, setAccounts] = useState<Account[]>(() => getCachedApiData<Account[]>('/accounts') ?? []);
  const [transactions, setTransactions] = useState<Transaction[]>(() => getCachedApiData<TransactionList>(transactionCachePath({ skip: 0, limit: 25 }))?.items ?? []);
  const [total, setTotal] = useState(() => getCachedApiData<TransactionList>(transactionCachePath({ skip: 0, limit: 25 }))?.total ?? 0);
  const [loading, setLoading] = useState(() => !getCachedApiData<TransactionList>(transactionCachePath({ skip: 0, limit: 25 })));
  const [referenceLoading, setReferenceLoading] = useState(() => !getCachedApiData<TransactionSummary>('/transactions/summary') || !getCachedApiData<Account[]>('/accounts'));
  const [error, setError] = useState<PageError | null>(null);
  const [referenceError, setReferenceError] = useState<PageError | null>(null);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [type, setType] = useState<TypeFilter>('');
  const [accountId, setAccountId] = useState('');
  const [datePreset, setDatePreset] = useState<DatePreset>('all');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [selected, setSelected] = useState<Transaction | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const dateRange = getDateRange(datePreset, customStart, customEnd);
  const transactionQuery: TransactionQuery = { skip: (page - 1) * pageSize, limit: pageSize, transaction_type: type || undefined, account_id: accountId || undefined, search: search || undefined, start_date: dateRange.startDate, end_date: dateRange.endDate };
  const currentTransactionCache = getCachedApiData<TransactionList>(transactionCachePath(transactionQuery));
  const accountsById = new Map(accounts.map((account) => [account.id, account]));
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    let active = true;
    if (!getCachedApiData<TransactionSummary>('/transactions/summary') || !getCachedApiData<Account[]>('/accounts')) setReferenceLoading(true);
    setReferenceError(null);
    Promise.all([getTransactionSummary(), getAccounts()])
      .then(([nextSummary, nextAccounts]) => {
        if (!active) return;
        setSummary(nextSummary);
        setAccounts(nextAccounts);
      })
      .catch((requestError: unknown) => {
        if (!active) return;
        setReferenceError({
          title: requestError instanceof ApiError && requestError.unauthenticated ? 'Authentication required' : 'Transaction overview unavailable',
          message: requestError instanceof Error ? requestError.message : 'Could not load your transaction overview.',
        });
      })
      .finally(() => { if (active) setReferenceLoading(false); });
    return () => { active = false; };
  }, [reloadKey]);

  useEffect(() => {
    let active = true;
    if (!currentTransactionCache) setLoading(true);
    setError(null);
    getTransactions(transactionQuery)
      .then((response) => {
        if (!active) return;
        setTransactions(response.items);
        setTotal(response.total);
      })
      .catch((requestError: unknown) => {
        if (!active) return;
        setError({
          title: requestError instanceof ApiError && requestError.unauthenticated ? 'Authentication required' : 'Transactions unavailable',
          message: requestError instanceof Error ? requestError.message : 'Could not load transactions.',
        });
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [accountId, dateRange.endDate, dateRange.startDate, page, pageSize, reloadKey, search, type]);

  useEffect(() => {
    const handleDataUpdated = (event: Event) => {
      const path = (event as CustomEvent<{ path?: string }>).detail?.path ?? '';
      if (path === '/accounts' || path === '/transactions/summary' || path.startsWith('/transactions?')) setReloadKey((value) => value + 1);
    };
    const handleFinancialUpdate = () => setReloadKey((value) => value + 1);
    window.addEventListener('expense-tracker:api-data-updated', handleDataUpdated);
    window.addEventListener('expense-tracker:financial-data-updated', handleFinancialUpdate);
    return () => {
      window.removeEventListener('expense-tracker:api-data-updated', handleDataUpdated);
      window.removeEventListener('expense-tracker:financial-data-updated', handleFinancialUpdate);
    };
  }, []);

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  function updateFilter(update: () => void) {
    update();
    setPage(1);
  }

  function openDetails(transaction: Transaction) {
    setSelected(transaction);
  }

  function onRowKeyDown(event: KeyboardEvent<HTMLTableRowElement>, transaction: Transaction) {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      openDetails(transaction);
    }
  }

  function clearFilters() {
    setSearchInput('');
    setSearch('');
    setType('');
    setAccountId('');
    setDatePreset('all');
    setCustomStart('');
    setCustomEnd('');
    setPage(1);
  }

  const hasFilters = Boolean(searchInput || type || accountId || datePreset !== 'all');

  return (
    <div className="transactions-page">
      <header className="transactions-page-intro">
        <p>View and manage your financial activity.</p>
      </header>

      {referenceError && <ErrorState title={referenceError.title} message={referenceError.message} onRetry={() => setReloadKey((value) => value + 1)} />}

      <section className="transaction-summary-grid" aria-label="Transaction summary" aria-busy={referenceLoading}>
        <article className="transaction-summary-card"><span className="summary-card-icon"><CalendarDays size={17} aria-hidden="true" /></span><p>Total Transactions</p><strong>{referenceLoading ? '—' : summary?.total_transactions.toLocaleString('en-IN') ?? '—'}</strong></article>
        <article className="transaction-summary-card"><span className="summary-card-icon is-income"><ArrowDownLeft size={17} aria-hidden="true" /></span><p>Total Income</p><strong className="is-income">{referenceLoading ? '—' : formatCurrency(summary?.total_income ?? '0')}</strong></article>
        <article className="transaction-summary-card"><span className="summary-card-icon is-expense"><ArrowUpRight size={17} aria-hidden="true" /></span><p>Total Expenses</p><strong className="is-expense">{referenceLoading ? '—' : formatCurrency(summary?.total_expenses ?? '0')}</strong></article>
        <article className="transaction-summary-card"><span className="summary-card-icon is-transfer"><ArrowLeftRight size={17} aria-hidden="true" /></span><p>Total Transfers</p><strong>{referenceLoading ? '—' : summary?.total_transfers.toLocaleString('en-IN') ?? '—'}</strong></article>
      </section>

      <section className="transaction-history-panel" aria-labelledby="transaction-history-title">
        <div className="transaction-history-heading">
          <div><p className="section-kicker">Ledger</p><h2 id="transaction-history-title">Transaction history</h2></div>
          <p className="transaction-count" aria-live="polite">{loading ? 'Loading…' : `${total.toLocaleString('en-IN')} ${total === 1 ? 'record' : 'records'}`}</p>
        </div>

        <div className="transaction-filters">
          <label className="transaction-search" htmlFor="transaction-search">
            <Search size={16} aria-hidden="true" />
            <input id="transaction-search" type="search" placeholder="Search notes" value={searchInput} onChange={(event) => setSearchInput(event.target.value)} />
          </label>
          <label className="transaction-filter-field" htmlFor="transaction-type-filter"><span>Type</span><select id="transaction-type-filter" value={type} onChange={(event) => updateFilter(() => setType(event.target.value as TypeFilter))}>{typeOptions.map((option) => <option key={option.label} value={option.value}>{option.label}</option>)}</select></label>
          <label className="transaction-filter-field" htmlFor="transaction-account-filter"><span>Account</span><select id="transaction-account-filter" value={accountId} onChange={(event) => updateFilter(() => setAccountId(event.target.value))}><option value="">All accounts</option>{accounts.map((account) => <option key={account.id} value={account.id}>{account.account_name}{account.account_type === 'CASH' ? ' · Cash' : ' · Bank'}</option>)}</select></label>
          <label className="transaction-filter-field" htmlFor="transaction-date-filter"><span>Date</span><select id="transaction-date-filter" value={datePreset} onChange={(event) => updateFilter(() => setDatePreset(event.target.value as DatePreset))}><option value="all">All time</option><option value="today">Today</option><option value="week">This week</option><option value="month">This month</option><option value="custom">Custom range</option></select></label>
          {datePreset === 'custom' && <div className="custom-date-range"><label htmlFor="transaction-date-start">From<input id="transaction-date-start" type="date" value={customStart} max={customEnd || undefined} onChange={(event) => updateFilter(() => setCustomStart(event.target.value))} /></label><label htmlFor="transaction-date-end">To<input id="transaction-date-end" type="date" value={customEnd} min={customStart || undefined} onChange={(event) => updateFilter(() => setCustomEnd(event.target.value))} /></label></div>}
          {hasFilters && <button className="clear-filters-button" type="button" onClick={clearFilters}><X size={14} aria-hidden="true" /> Clear</button>}
        </div>

        {error ? (
          <ErrorState title={error.title} message={error.message} onRetry={() => setReloadKey((value) => value + 1)} />
        ) : loading ? (
          <LoadingState label="Loading transactions…" />
        ) : transactions.length === 0 ? (
          <EmptyState title={hasFilters ? 'No matching transactions' : 'No transactions yet'} description={hasFilters ? 'Try changing or clearing your filters.' : 'Your financial activity will appear here.'} />
        ) : (
          <>
            <div className="transaction-table-scroll">
              <table className="transaction-table">
                <thead><tr><th scope="col">Date</th><th scope="col">Description / Note</th><th scope="col">Transaction Type</th><th scope="col">Account</th><th scope="col" className="amount-column">Amount</th></tr></thead>
                <tbody>
                  {transactions.map((transaction) => {
                    const incoming = incomingTypes.has(transaction.transaction_type);
                    const transfer = transaction.transaction_type === 'TRANSFER';
                    const Icon = transfer ? ArrowLeftRight : incoming ? ArrowDownLeft : ArrowUpRight;
                    const rowLabel = `${transactionLabels[transaction.transaction_type]}, ${transaction.note?.trim() || 'No note'}, ${formatCurrency(transaction.amount)}`;
                    return (
                      <tr key={transaction.id} className="transaction-table-row" tabIndex={0} role="button" aria-label={`View ${rowLabel}`} onClick={() => openDetails(transaction)} onKeyDown={(event) => onRowKeyDown(event, transaction)}>
                        <td data-label="Date">{formatDate(transaction.transaction_date)}</td>
                        <td data-label="Description / Note"><span className="transaction-table-description">{transaction.note?.trim() || transactionLabels[transaction.transaction_type]}</span></td>
                        <td data-label="Transaction Type"><span className={`transaction-type-tag${transfer ? ' is-transfer' : incoming ? ' is-income' : ' is-expense'}`}><Icon size={14} aria-hidden="true" />{transactionLabels[transaction.transaction_type]}</span></td>
                        <td data-label="Account"><AccountName transaction={transaction} accounts={accountsById} /></td>
                        <td data-label="Amount" className="amount-column"><TransactionAmount transaction={transaction} /></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <footer className="transaction-pagination">
              <label className="page-size-control" htmlFor="transaction-page-size">Rows per page<select id="transaction-page-size" value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); setPage(1); }}><option value={25}>25</option><option value={50}>50</option><option value={100}>100</option></select></label>
              <span className="page-indicator">Page {Math.min(page, totalPages)} of {totalPages}</span>
              <div className="pagination-buttons"><button className="pagination-button" type="button" disabled={page <= 1 || loading} onClick={() => setPage((value) => Math.max(1, value - 1))}><ChevronLeft size={16} aria-hidden="true" />Previous</button><button className="pagination-button" type="button" disabled={page >= totalPages || loading} onClick={() => setPage((value) => Math.min(totalPages, value + 1))}>Next<ChevronRight size={16} aria-hidden="true" /></button></div>
            </footer>
          </>
        )}
      </section>

      {selected && <TransactionDetails transaction={selected} accounts={accountsById} onClose={() => setSelected(null)} />}
    </div>
  );
}

import { useState } from 'react';
import { AddExpenseModal } from '../components/dashboard/AddExpenseModal';
import { AddMoneyModal } from '../components/dashboard/AddMoneyModal';
import { TransferMoneyModal } from '../components/dashboard/TransferMoneyModal';
import { BalanceOverview } from '../components/dashboard/BalanceOverview';
import { QuickActions } from '../components/dashboard/QuickActions';
import { RecentTransactions } from '../components/dashboard/RecentTransactions';
import { ErrorState } from '../components/feedback/ErrorState';
import { useDashboardData } from '../hooks/useDashboardData';
import { formatDateDMY } from '../utils/date';

function DashboardIntro() {
  const currentDate = formatDateDMY(new Date());
  return (
    <div className="dashboard-intro">
      <div><p className="dashboard-welcome">Welcome back</p><p className="dashboard-subtitle">Here’s your financial overview.</p></div>
      <time className="dashboard-date" dateTime={new Date().toISOString()}>{currentDate}</time>
    </div>
  );
}

type ModalKind = 'income' | 'expense' | 'transfer' | null;

export function DashboardPage() {
  const { dashboard, accounts, loading, error, refresh } = useDashboardData();
  const [modal, setModal] = useState<ModalKind>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const unavailable = !dashboard || loading || Boolean(error);

  function handleSaved() {
    setModal(null);
    setNotice(modal === 'income' ? 'Money added successfully.' : modal === 'expense' ? 'Expense recorded successfully.' : 'Transfer completed successfully.');
    window.dispatchEvent(new CustomEvent('expense-tracker:financial-data-updated'));
  }

  return (
    <div className="dashboard-page">
      <DashboardIntro />

      {error && (
        <ErrorState
          title={error.unauthenticated ? 'Authentication required' : 'Dashboard unavailable'}
          message={error.unauthenticated
            ? 'Connect a valid access token to view private account data. Sign-in is not part of this stage.'
            : error.message}
          onRetry={refresh}
        />
      )}
      <BalanceOverview dashboard={dashboard} loading={loading} />
      {notice && <p className="success-notice" role="status">{notice}</p>}

      <QuickActions
        disabled={unavailable}
        onAddMoney={() => { setNotice(null); setModal('income'); }}
        onAddExpense={() => { setNotice(null); setModal('expense'); }}
        onTransfer={() => { setNotice(null); setModal('transfer'); }}
      />

      {dashboard && !loading && <RecentTransactions transactions={dashboard.recent_transactions} accounts={accounts} />}

      {modal === 'income' && <AddMoneyModal accounts={accounts} onCancel={() => setModal(null)} onSaved={handleSaved} />}
      {modal === 'expense' && <AddExpenseModal accounts={accounts} onCancel={() => setModal(null)} onSaved={handleSaved} />}
      {modal === 'transfer' && <TransferMoneyModal accounts={accounts} onCancel={() => setModal(null)} onSaved={handleSaved} />}
    </div>
  );
}

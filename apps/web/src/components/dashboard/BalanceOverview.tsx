import { Banknote, Landmark } from 'lucide-react';
import type { DashboardResponse } from '../../types/api';
import { LoadingState } from '../feedback/LoadingState';
import { BalanceCard } from './BalanceCard';

const inrFormatter = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function formatCurrency(amount: string): string {
  const parsed = Number(amount);
  return Number.isFinite(parsed) ? inrFormatter.format(parsed) : '—';
}

type Props = { dashboard: DashboardResponse | null; loading: boolean };

export function BalanceOverview({ dashboard, loading }: Props) {
  if (loading) return <LoadingState label="Loading account balances…" />;
  if (!dashboard) return null;

  return (
    <section className="balance-overview" aria-labelledby="balance-overview-title">
      <div className="total-balance-panel">
        <div>
          <p className="total-balance-label" id="balance-overview-title">Total Balance</p>
          <p className="total-balance-value">{formatCurrency(dashboard.total_balance)}</p>
        </div>
        <p className="total-balance-caption">Across your cash and bank accounts</p>
      </div>
      <div className="supporting-balances">
        <BalanceCard label="Cash Balance" amount={formatCurrency(dashboard.cash_balance)} icon={Banknote} />
        <BalanceCard label="Combined Bank Balance" amount={formatCurrency(dashboard.bank_balance)} icon={Landmark} />
      </div>
    </section>
  );
}

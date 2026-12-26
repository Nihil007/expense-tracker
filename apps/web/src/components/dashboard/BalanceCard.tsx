import type { LucideIcon } from 'lucide-react';

type Props = { label: string; amount: string; icon: LucideIcon };

export function BalanceCard({ label, amount, icon: Icon }: Props) {
  return (
    <div className="supporting-balance">
      <span className="supporting-balance-icon"><Icon size={18} strokeWidth={1.8} aria-hidden="true" /></span>
      <div><p className="supporting-balance-label">{label}</p><p className="supporting-balance-value">{amount}</p></div>
    </div>
  );
}

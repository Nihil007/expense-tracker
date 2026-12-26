import { ArrowDownToLine, ArrowLeftRight, CirclePlus } from 'lucide-react';

type Props = { disabled?: boolean; onAddMoney: () => void; onAddExpense: () => void; onTransfer: () => void };

export function QuickActions({ disabled = false, onAddMoney, onAddExpense, onTransfer }: Props) {
  return (
    <section className="quick-actions" aria-label="Quick actions">
      <button className="quick-action primary-action" type="button" onClick={onAddMoney} disabled={disabled}>
        <span className="quick-action-icon"><CirclePlus size={19} strokeWidth={1.9} aria-hidden="true" /></span>
        <span><strong>Add Money</strong><small>Record money received</small></span>
      </button>
      <button className="quick-action secondary-action" type="button" onClick={onAddExpense} disabled={disabled}>
        <span className="quick-action-icon"><ArrowDownToLine size={19} strokeWidth={1.9} aria-hidden="true" /></span>
        <span><strong>Add Expense</strong><small>Record money spent</small></span>
      </button>
      <button className="quick-action secondary-action" type="button" onClick={onTransfer} disabled={disabled}>
        <span className="quick-action-icon"><ArrowLeftRight size={19} strokeWidth={1.9} aria-hidden="true" /></span>
        <span><strong>Transfer Money</strong><small>Move between your accounts</small></span>
      </button>
    </section>
  );
}

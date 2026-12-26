import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight } from 'lucide-react';
import type { Account, Transaction, TransactionType } from '../../types/api';
import { formatCurrency } from './BalanceOverview';
import { formatDateDMY } from '../../utils/date';

const transactionLabels: Record<TransactionType, string> = {
  INCOME: 'Money added',
  EXPENSE: 'Expense',
  LEND_TO: 'Lent out',
  LEND_FROM: 'Borrowed',
  LEND_TO_REPAYMENT: 'Loan repayment received',
  LEND_FROM_REPAYMENT: 'Borrowed money repaid',
  TRANSFER: 'Transfer',
};

const incomingTypes = new Set<TransactionType>(['INCOME', 'LEND_FROM', 'LEND_TO_REPAYMENT']);

function formatDate(value: string): string {
  return formatDateDMY(value);
}

type Props = { transaction: Transaction; account: Account | undefined; destinationAccount: Account | undefined };

export function TransactionItem({ transaction, account, destinationAccount }: Props) {
  const transfer = transaction.transaction_type === 'TRANSFER';
  const incoming = incomingTypes.has(transaction.transaction_type);
  const Icon = transfer ? ArrowLeftRight : incoming ? ArrowDownLeft : ArrowUpRight;
  const amount = transfer ? `Transferred ${formatCurrency(transaction.amount)}` : `${incoming ? '+' : '−'} ${formatCurrency(transaction.amount)}`;
  const accountLabel = transfer
    ? `${account?.account_name ?? 'Account unavailable'} → ${destinationAccount?.account_name ?? 'Account unavailable'}`
    : account?.account_name ?? 'Account unavailable';

  return (
    <li className="transaction-row">
      <span className={`transaction-direction-icon${transfer ? ' is-transfer' : incoming ? ' is-income' : ' is-expense'}`}>
        <Icon size={18} strokeWidth={1.8} aria-hidden="true" />
      </span>
      <div className="transaction-description">
        <p className="transaction-note">{transaction.note?.trim() || transactionLabels[transaction.transaction_type]}</p>
        <p className="transaction-meta">
          <span>{transactionLabels[transaction.transaction_type]}</span>
          <span aria-hidden="true">·</span>
          <span>{accountLabel}</span>
          <span aria-hidden="true">·</span>
          <time dateTime={transaction.transaction_date}>{formatDate(transaction.transaction_date)}</time>
        </p>
      </div>
      <p className={`transaction-amount${transfer ? ' is-transfer' : incoming ? ' is-income' : ' is-expense'}`}>{amount}</p>
    </li>
  );
}

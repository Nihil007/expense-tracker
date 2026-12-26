import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { Account, Transaction } from '../../types/api';
import { EmptyState } from '../feedback/EmptyState';
import { TransactionItem } from './TransactionItem';

type Props = { transactions: Transaction[]; accounts: Account[] };

export function RecentTransactions({ transactions, accounts }: Props) {
  const accountsById = new Map(accounts.map((account) => [account.id, account]));

  return (
    <section className="recent-transactions" aria-labelledby="recent-transactions-title">
      <div className="section-heading">
        <div><p className="section-kicker">Activity</p><h2 id="recent-transactions-title">Recent Transactions</h2></div>
        <Link className="view-all-link" to="/transactions">View all <ArrowRight size={15} aria-hidden="true" /></Link>
      </div>
      {transactions.length === 0 ? (
        <EmptyState title="No transactions yet" description="Your latest activity will appear here." />
      ) : (
        <ul className="transactions-list">
          {transactions.map((transaction) => (
            <TransactionItem
              key={transaction.id}
              transaction={transaction}
              account={accountsById.get(transaction.account_id)}
              destinationAccount={transaction.destination_account_id ? accountsById.get(transaction.destination_account_id) : undefined}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

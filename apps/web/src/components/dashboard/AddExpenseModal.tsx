import { QuickTransactionModal } from './QuickTransactionModal';
import type { Account } from '../../types/api';

type Props = { accounts: Account[]; onCancel: () => void; onSaved: () => void };

export function AddExpenseModal(props: Props) {
  return <QuickTransactionModal {...props} kind="expense" />;
}

export type AccountType = 'CASH' | 'BANK';

export type Account = {
  id: string;
  account_name: string;
  account_type: AccountType;
  is_active: boolean;
  created_at: string;
  balance: string;
};

export type AccountList = { items: Account[] };
export type AccountRead = Omit<Account, 'balance'>;

export type AccountDeleteResult = {
  account_id: string;
  deleted: boolean;
  deactivated: boolean;
  message: string;
};

export type TransactionType =
  | 'INCOME'
  | 'EXPENSE'
  | 'LEND_TO'
  | 'LEND_FROM'
  | 'LEND_TO_REPAYMENT'
  | 'LEND_FROM_REPAYMENT'
  | 'TRANSFER';

export type Transaction = {
  id: string;
  account_id: string;
  destination_account_id: string | null;
  loan_id: string | null;
  transaction_type: TransactionType;
  amount: string;
  note: string | null;
  client_transaction_id: string;
  transaction_date: string;
  created_at: string;
};

export type TransactionList = {
  items: Transaction[];
  total: number;
  skip: number;
  limit: number;
};

export type TransactionSummary = {
  total_transactions: number;
  total_income: string;
  total_expenses: string;
  total_transfers: number;
};

export type DashboardResponse = {
  cash_balance: string;
  bank_balance: string;
  total_balance: string;
  recent_transactions: Transaction[];
};

export type TransactionCreate = {
  account_id: string;
  amount: string;
  note: string | null;
  client_transaction_id: string;
  transaction_date?: string;
};

export type TransferCreate = {
  source_account_id: string;
  destination_account_id: string;
  amount: string;
  note: string | null;
  client_transaction_id: string;
};

export type Transfer = {
  id: string;
  source_account_id: string;
  destination_account_id: string;
  amount: string;
  note: string | null;
  client_transaction_id: string;
  transaction_date: string;
};

export type LoanDirection = 'LEND_TO' | 'LEND_FROM';

export type Loan = {
  id: string;
  person_id: string;
  person_name: string;
  direction: LoanDirection;
  outstanding_amount: string;
  created_at: string;
};

export type LoanList = { items: Loan[] };
export type LoanHistory = { items: Transaction[] };

export type LoanCreate = {
  person_name: string;
  direction: LoanDirection;
  account_id: string;
  amount: string;
  note: string | null;
  client_transaction_id: string;
};

export type LoanMore = {
  account_id: string;
  amount: string;
  note: string | null;
  client_transaction_id: string;
};

export type LoanRepayment = LoanMore;

export type ThemePreference = 'light' | 'dark' | 'system';

export type UserProfile = {
  id: string;
  username: string;
  first_name: string | null;
  second_name: string | null;
  email: string;
  phone_number: string | null;
  avatar_reference: string | null;
  theme_preference: ThemePreference;
  created_at: string;
};

export type AvatarPreset = { id: string; label: string };

export type LoginResponse = {
  access_token: string;
  token_type: 'bearer';
};

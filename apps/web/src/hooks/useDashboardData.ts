import { useCallback, useEffect, useState } from 'react';
import { getAccounts } from '../api/accounts';
import { getDashboard } from '../api/dashboard';
import { ApiError } from '../api/client';
import type { Account, DashboardResponse } from '../types/api';

type DashboardState = {
  dashboard: DashboardResponse | null;
  accounts: Account[];
  loading: boolean;
  error: ApiError | null;
};

export function useDashboardData() {
  const [refreshKey, setRefreshKey] = useState(0);
  const [state, setState] = useState<DashboardState>({ dashboard: null, accounts: [], loading: true, error: null });

  useEffect(() => {
    let active = true;
    setState((current) => ({ ...current, loading: true, error: null }));

    Promise.all([getDashboard(), getAccounts()])
      .then(([dashboard, accounts]) => {
        if (active) setState({ dashboard, accounts, loading: false, error: null });
      })
      .catch((error: unknown) => {
        if (!active) return;
        const apiError = error instanceof ApiError
          ? error
          : new ApiError('Something went wrong while loading the dashboard.', 500);
        setState({ dashboard: null, accounts: [], loading: false, error: apiError });
      });

    return () => { active = false; };
  }, [refreshKey]);

  useEffect(() => {
    const handleFinancialUpdate = () => setRefreshKey((key) => key + 1);
    window.addEventListener('expense-tracker:financial-data-updated', handleFinancialUpdate);
    return () => window.removeEventListener('expense-tracker:financial-data-updated', handleFinancialUpdate);
  }, []);

  const refresh = useCallback(() => setRefreshKey((key) => key + 1), []);
  return { ...state, refresh };
}

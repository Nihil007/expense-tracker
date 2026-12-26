import { useEffect, useState, type ReactNode } from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import { getAccessToken } from '../../api/client';

export function AuthGate({ children }: { children?: ReactNode }) {
  const [authenticated, setAuthenticated] = useState(() => Boolean(getAccessToken()));

  useEffect(() => {
    const update = () => setAuthenticated(Boolean(getAccessToken()));
    window.addEventListener('expense-tracker:auth-changed', update);
    return () => window.removeEventListener('expense-tracker:auth-changed', update);
  }, []);

  if (!authenticated) return <Navigate to="/signin" replace />;
  return children ?? <Outlet />;
}

export function GuestGate() {
  if (getAccessToken()) return <Navigate to="/dashboard" replace />;
  return <Outlet />;
}

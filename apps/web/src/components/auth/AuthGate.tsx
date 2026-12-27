import { useEffect, useState, type ReactNode } from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import { getAccessToken, getAccessTokenExpiry } from '../../api/client';

export function AuthGate({ children }: { children?: ReactNode }) {
  const [authenticated, setAuthenticated] = useState(() => Boolean(getAccessToken()));

  useEffect(() => {
    let expiryTimer = 0;
    const update = () => {
      const token = getAccessToken();
      setAuthenticated(Boolean(token));
      window.clearTimeout(expiryTimer);
      const expiry = token ? getAccessTokenExpiry() : null;
      if (expiry !== null) {
        expiryTimer = window.setTimeout(() => {
          if (!getAccessToken()) setAuthenticated(false);
        }, Math.max(0, expiry - Date.now()));
      }
    };
    update();
    window.addEventListener('expense-tracker:auth-changed', update);
    return () => {
      window.clearTimeout(expiryTimer);
      window.removeEventListener('expense-tracker:auth-changed', update);
    };
  }, []);

  if (!authenticated) return <Navigate to="/signin" replace />;
  return children ?? <Outlet />;
}

export function GuestGate() {
  if (getAccessToken()) return <Navigate to="/dashboard" replace />;
  return <Outlet />;
}

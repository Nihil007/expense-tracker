import { useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { Header } from './Header';
import { PageContainer } from './PageContainer';
import { MobileNavigation } from '../navigation/MobileNavigation';
import { Sidebar } from '../navigation/Sidebar';

const pageTitles: Record<string, string> = {
  '/dashboard': 'Dashboard',
  '/transactions': 'Transactions',
  '/lending': 'Lending',
  '/accounts': 'Accounts',
  '/settings': 'Settings',
};

export function AppLayout() {
  const [collapsed, setCollapsed] = useState(false);
  const { pathname } = useLocation();
  const title = pageTitles[pathname] ?? 'Dashboard';

  return (
    <div className={`app-shell${collapsed ? ' sidebar-collapsed' : ''}`}>
      <a className="skip-link" href="#main-content">Skip to content</a>
      <Sidebar collapsed={collapsed} onToggle={() => setCollapsed((value) => !value)} />
      <div className="app-main">
        <Header title={title} />
        <PageContainer><Outlet /></PageContainer>
      </div>
      <MobileNavigation />
    </div>
  );
}

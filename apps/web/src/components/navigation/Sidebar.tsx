import { ChevronLeft, ChevronRight, WalletCards } from 'lucide-react';
import { NavigationItem } from './NavigationItem';
import { navigationItems } from './navigation';

type Props = {
  collapsed: boolean;
  onToggle: () => void;
};

export function Sidebar({ collapsed, onToggle }: Props) {
  return (
    <aside className={`sidebar${collapsed ? ' is-collapsed' : ''}`} aria-label="Main sidebar">
      <div className="brand-lockup">
        <span className="brand-mark" aria-hidden="true"><WalletCards size={21} strokeWidth={1.8} /></span>
        <span className="brand-name">Expense Tracker</span>
      </div>

      <div className="sidebar-section-label">Workspace</div>
      <nav className="sidebar-navigation" aria-label="Primary navigation">
        {navigationItems.map((item) => <NavigationItem key={item.path} item={item} collapsed={collapsed} />)}
      </nav>

      <button
        className="sidebar-toggle"
        type="button"
        onClick={onToggle}
        aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
      >
        {collapsed ? <ChevronRight size={18} /> : <ChevronLeft size={18} />}
        <span>{collapsed ? 'Expand' : 'Collapse sidebar'}</span>
      </button>
    </aside>
  );
}

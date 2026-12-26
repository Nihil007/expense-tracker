import { NavLink } from 'react-router-dom';
import type { NavigationItem as NavigationItemType } from './navigation';

type Props = {
  item: NavigationItemType;
  collapsed?: boolean;
  compact?: boolean;
};

export function NavigationItem({ item, collapsed = false, compact = false }: Props) {
  const Icon = item.icon;

  return (
    <NavLink
      className={({ isActive }) =>
        `navigation-item${isActive ? ' is-active' : ''}${collapsed ? ' is-collapsed' : ''}${compact ? ' is-compact' : ''}`
      }
      to={item.path}
      title={collapsed ? item.label : undefined}
      aria-label={collapsed ? item.label : undefined}
    >
      <Icon aria-hidden="true" size={20} strokeWidth={1.8} />
      <span className="navigation-label">{item.label}</span>
    </NavLink>
  );
}

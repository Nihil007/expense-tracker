import {
  ArrowLeftRight,
  HandCoins,
  LayoutDashboard,
  Settings2,
  WalletCards,
  type LucideIcon,
} from 'lucide-react';

export type NavigationItem = {
  label: string;
  path: string;
  icon: LucideIcon;
};

export const navigationItems: NavigationItem[] = [
  { label: 'Dashboard', path: '/dashboard', icon: LayoutDashboard },
  { label: 'Transactions', path: '/transactions', icon: ArrowLeftRight },
  { label: 'Lending', path: '/lending', icon: HandCoins },
  { label: 'Accounts', path: '/accounts', icon: WalletCards },
  { label: 'Settings', path: '/settings', icon: Settings2 },
];

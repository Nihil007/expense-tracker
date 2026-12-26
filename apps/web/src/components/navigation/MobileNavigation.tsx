import { NavigationItem } from './NavigationItem';
import { navigationItems } from './navigation';

export function MobileNavigation() {
  return (
    <nav className="mobile-navigation" aria-label="Primary navigation">
      {navigationItems.map((item) => <NavigationItem key={item.path} item={item} compact />)}
    </nav>
  );
}

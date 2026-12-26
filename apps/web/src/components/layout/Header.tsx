import { useEffect, useRef, useState } from 'react';
import { CircleUserRound } from 'lucide-react';
import { ApiError, apiAssetUrl, clearAuthSession, getCachedApiData } from '../../api/client';
import { getProfile } from '../../api/profile';
import type { UserProfile } from '../../types/api';
import { avatarIconFor } from '../../utils/avatar';
import { useNavigate } from 'react-router-dom';

type Props = { title: string };

export function Header({ title }: Props) {
  const [profile, setProfile] = useState<UserProfile | null>(() => getCachedApiData<UserProfile>('/profile') ?? null);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  useEffect(() => {
    let live = true;
    let requestVersion = 0;
    const load = () => {
      const version = ++requestVersion;
      getProfile().then((result) => { if (live && version === requestVersion) setProfile(result); }).catch((error: unknown) => { if (live && version === requestVersion && error instanceof ApiError && error.unauthenticated) setProfile(null); });
    };
    const onProfileUpdated = (event: Event) => {
      requestVersion += 1;
      setProfile((event as CustomEvent<UserProfile>).detail);
    };
    const onCachedProfileUpdated = (event: Event) => {
      const path = (event as CustomEvent<{ path?: string }>).detail?.path;
      if (path === '/profile') load();
    };
    load();
    window.addEventListener('expense-tracker:auth-changed', load);
    window.addEventListener('expense-tracker:profile-updated', onProfileUpdated);
    window.addEventListener('expense-tracker:api-data-updated', onCachedProfileUpdated);
    return () => { live = false; requestVersion += 1; window.removeEventListener('expense-tracker:auth-changed', load); window.removeEventListener('expense-tracker:profile-updated', onProfileUpdated); window.removeEventListener('expense-tracker:api-data-updated', onCachedProfileUpdated); };
  }, []);
  useEffect(() => {
    if (!menuOpen) return;
    function closeOnOutsideClick(event: PointerEvent) {
      if (event.target instanceof Node && !menuRef.current?.contains(event.target)) setMenuOpen(false);
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') setMenuOpen(false);
    }
    document.addEventListener('pointerdown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [menuOpen]);
  const avatar = apiAssetUrl(profile?.avatar_reference ?? null);
  const PresetIcon = avatarIconFor(profile?.avatar_reference ?? null);
  const label = profile?.first_name || 'Profile';
  function openProfile() {
    setMenuOpen(false);
    navigate('/settings');
  }
  function logOut() {
    setMenuOpen(false);
    clearAuthSession();
    navigate('/signin', { replace: true });
  }
  return (
    <header className="page-header">
      <div className="header-title-wrap">
        <span className="header-eyebrow">Expense Tracker</span>
        <h1 className="header-title">{title}</h1>
      </div>
      <div className="header-user-menu" ref={menuRef}>
        <button className="header-user" type="button" aria-label="Open profile menu" aria-haspopup="menu" aria-expanded={menuOpen} onClick={() => setMenuOpen((open) => !open)}>
          <span className="profile-placeholder">{PresetIcon ? <PresetIcon aria-hidden="true" size={22} strokeWidth={1.7} /> : avatar ? <img src={avatar} alt=""/> : <CircleUserRound aria-hidden="true" size={22} strokeWidth={1.7} />}</span>
          {profile && <span className="header-user-name">{label}</span>}
        </button>
        {menuOpen && <div className="header-user-menu-panel" role="menu" aria-label="Profile options"><button type="button" role="menuitem" onClick={openProfile}>Profile</button><button type="button" role="menuitem" onClick={logOut}>Log out</button></div>}
      </div>
    </header>
  );
}

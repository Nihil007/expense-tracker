import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, Check, CircleUserRound, CreditCard, Eye, KeyRound, LogOut, Monitor, Moon, Pencil, Sun, Trash2, Upload, UserRound, X } from 'lucide-react';
import { ApiError, apiAssetUrl, clearAuthSession, getCachedApiData } from '../api/client';
import { changePassword, deleteUserAccount, getAvatarPresets, getProfile, removeProfileAvatar, selectProfileAvatar, updateProfile, uploadProfileAvatar } from '../api/profile';
import { useThemePreference } from '../providers/ThemeProvider';
import type { AvatarPreset, ThemePreference, UserProfile } from '../types/api';
import { avatarIconFor } from '../utils/avatar';

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const acceptedImageTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);

function message(error: unknown, fallback: string) { return error instanceof ApiError ? error.message : fallback; }

export function SettingsPage() {
  const [profile, setProfile] = useState<UserProfile | null>(() => getCachedApiData<UserProfile>('/profile') ?? null);
  const [presets, setPresets] = useState<AvatarPreset[]>(() => getCachedApiData<{ items: AvatarPreset[] }>('/profile/avatars')?.items ?? []);
  const [loading, setLoading] = useState(() => !getCachedApiData<UserProfile>('/profile') || !getCachedApiData<{ items: AvatarPreset[] }>('/profile/avatars'));
  const [pageError, setPageError] = useState('');
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [deleteAccountOpen, setDeleteAccountOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const navigate = useNavigate();
  const { preference, savePreference } = useThemePreference();

  useEffect(() => {
    Promise.all([getProfile(), getAvatarPresets()]).then(([user, avatarList]) => {
      setProfile(user); setPresets(avatarList.items);
    }).catch((error: unknown) => setPageError(message(error, 'Could not load settings.'))).finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const handleProfileRefresh = (event: Event) => {
      const path = (event as CustomEvent<{ path?: string }>).detail?.path;
      if (path !== '/profile') return;
      getProfile().then(setProfile).catch((error: unknown) => setPageError(message(error, 'Could not refresh profile.')));
    };
    window.addEventListener('expense-tracker:api-data-updated', handleProfileRefresh);
    return () => window.removeEventListener('expense-tracker:api-data-updated', handleProfileRefresh);
  }, []);

  function finishLogout() {
    clearAuthSession();
    navigate('/signin', { replace: true });
  }

  async function confirmDeleteAccount(event: FormEvent) {
    event.preventDefault();
    setDeleteBusy(true);
    setDeleteError('');
    try {
      await deleteUserAccount(deletePassword);
      clearAuthSession();
      navigate('/signin', { replace: true });
    } catch (error) {
      setDeleteError(message(error, 'Could not delete your account.'));
    } finally {
      setDeleteBusy(false);
    }
  }

  if (loading) return <div className="settings-page"><div className="settings-loading" role="status">Loading settings…</div></div>;
  if (!profile) return <div className="settings-page"><div className="settings-alert" role="alert">{pageError || 'Profile could not be loaded.'}</div></div>;

  return <div className="settings-page">
    <div className="settings-intro"><div><p className="section-kicker">Your account</p><h1>Settings</h1><p>Manage your profile and app preferences.</p></div></div>
    {pageError && <div className="settings-alert" role="alert">{pageError}</div>}
    <section className="settings-section" id="profile" aria-labelledby="settings-profile-title"><div className="settings-section-heading"><span className="settings-section-icon"><UserRound size={18}/></span><div><h2 id="settings-profile-title">Profile</h2><p>Update the details associated with your account.</p></div></div><ProfileSection profile={profile} presets={presets} onProfile={setProfile}/></section>
    <section className="settings-section" id="appearance" aria-labelledby="settings-appearance-title"><div className="settings-section-heading"><span className="settings-section-icon"><Monitor size={18}/></span><div><h2 id="settings-appearance-title">Appearance</h2><p>Choose how Expense Tracker looks on this device.</p></div></div><ThemeSection value={preference} onChange={savePreference}/></section>
    <section className="settings-section" id="preferences" aria-labelledby="settings-preferences-title"><div className="settings-section-heading"><span className="settings-section-icon"><CreditCard size={18}/></span><div><h2 id="settings-preferences-title">Preferences</h2><p>Regional defaults used throughout your account.</p></div></div><div className="settings-fixed-preferences"><div><span>Currency</span><strong>INR <small>(₹)</small></strong><small>Default currency</small></div><div><span>Date format</span><strong>DD/MM/YYYY</strong><small>Used across the application</small></div></div></section>
    <section className="settings-section settings-account-section" id="account" aria-labelledby="settings-account-title"><div className="settings-section-heading"><span className="settings-section-icon"><LogOut size={18}/></span><div><h2 id="settings-account-title">Account</h2><p>Manage your account access and data.</p></div></div><div className="settings-account-action"><div><strong>Log out</strong><span>You will need to sign in again to access your account.</span></div><button className="button-secondary settings-logout-button" type="button" onClick={() => setLogoutOpen(true)}><LogOut size={15}/>Log out</button></div><div className="settings-account-action settings-delete-user-action"><div><strong>Delete account</strong><span>Permanently remove your account and all financial history.</span></div><button className="button-danger settings-delete-user-button" type="button" onClick={() => { setDeleteError(''); setDeletePassword(''); setDeleteAccountOpen(true); }}><Trash2 size={15}/>Delete account</button></div></section>
    {logoutOpen && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setLogoutOpen(false); }}><section className="settings-confirm-modal" role="dialog" aria-modal="true" aria-labelledby="logout-title"><span className="settings-confirm-icon"><LogOut size={19}/></span><h2 id="logout-title">Log out?</h2><p>Are you sure you want to logout?</p><div className="modal-actions"><button className="button-secondary" type="button" onClick={() => setLogoutOpen(false)}>Cancel</button><button className="button-primary" type="button" onClick={finishLogout}>Logout</button></div></section></div>}
    {deleteAccountOpen && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !deleteBusy) setDeleteAccountOpen(false); }}><section className="settings-confirm-modal settings-delete-confirm-modal" role="alertdialog" aria-modal="true" aria-labelledby="delete-user-title"><span className="settings-confirm-icon"><AlertTriangle size={19}/></span><h2 id="delete-user-title">Delete your account?</h2><p>This permanently deletes your account, profile picture, accounts, transactions, and lending history. This cannot be undone. Enter your current password to confirm.</p><form className="settings-form" onSubmit={(event) => void confirmDeleteAccount(event)}><SettingsField label="Current password" id="delete-account-password"><input id="delete-account-password" type="password" autoComplete="current-password" value={deletePassword} onChange={(event) => setDeletePassword(event.target.value)} required disabled={deleteBusy}/></SettingsField>{deleteError && <p className="settings-feedback is-error" role="alert">{deleteError}</p>}<div className="modal-actions"><button className="button-secondary" type="button" onClick={() => setDeleteAccountOpen(false)} disabled={deleteBusy}>Cancel</button><button className="button-danger" type="submit" disabled={deleteBusy || !deletePassword}>{deleteBusy ? 'Deleting…' : 'Delete Account'}</button></div></form></section></div>}
  </div>;
}

function SectionStatus({ text, error = false }: { text: string; error?: boolean }) { return text ? <p className={error ? 'settings-feedback is-error' : 'settings-feedback'} role={error ? 'alert' : 'status'}>{!error && <Check size={14}/>} {text}</p> : null; }

function ProfileSection({ profile, presets, onProfile }: { profile: UserProfile; presets: AvatarPreset[]; onProfile: (value: UserProfile) => void }) {
  type EditableField = 'first_name' | 'second_name' | 'email' | 'phone_number';
  const [editingField, setEditingField] = useState<EditableField | null>(null);
  const [draft, setDraft] = useState('');
  const [fieldSaving, setFieldSaving] = useState(false);
  const [fieldFeedback, setFieldFeedback] = useState<{ field: EditableField; text: string; error: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState({ text: '', error: false });
  const [chooseAvatarOpen, setChooseAvatarOpen] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  useEffect(() => setAvatarFailed(false), [profile.avatar_reference]);
  const inputRef = useRef<HTMLInputElement>(null);
  function valueFor(field: EditableField): string {
    if (field === 'first_name') return profile.first_name ?? '';
    if (field === 'second_name') return profile.second_name ?? '';
    if (field === 'email') return profile.email;
    return profile.phone_number ?? '';
  }
  function beginEdit(field: EditableField) {
    setEditingField(field);
    setDraft(valueFor(field));
    setFieldFeedback(null);
  }
  function cancelEdit() {
    setEditingField(null);
    setDraft('');
    setFieldFeedback(null);
  }
  async function saveField(event: FormEvent) {
    event.preventDefault();
    if (!editingField) return;
    const value = draft.trim();
    if (!value) {
      const label = editingField === 'first_name' ? 'First name' : editingField === 'second_name' ? 'Second name' : editingField === 'phone_number' ? 'Phone number' : 'Email address';
      setFieldFeedback({ field: editingField, text: `${label} is required.`, error: true });
      return;
    }
    if (editingField === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
      setFieldFeedback({ field: editingField, text: 'Enter a valid email address.', error: true });
      return;
    }
    const payload = editingField === 'first_name' ? { first_name: value } : editingField === 'second_name' ? { second_name: value } : editingField === 'email' ? { email: value } : { phone_number: value };
    setFieldSaving(true);
    setFieldFeedback(null);
    try {
      const updated = await updateProfile(payload);
      onProfile(updated);
      window.dispatchEvent(new CustomEvent<UserProfile>('expense-tracker:profile-updated', { detail: updated }));
      setEditingField(null);
      setDraft('');
      setFieldFeedback({ field: editingField, text: 'Saved.', error: false });
    } catch (error) {
      setFieldFeedback({ field: editingField, text: message(error, 'Could not save this field.'), error: true });
    } finally {
      setFieldSaving(false);
    }
  }
  async function choosePreset(id: string) {
    setBusy(true); setFeedback({ text: '', error: false });
    try { await refreshSavedProfile(await selectProfileAvatar(id)); setFeedback({ text: 'Profile picture updated.', error: false }); }
    catch (error) { setFeedback({ text: message(error, 'Could not update profile picture.'), error: true }); }
    finally { setBusy(false); }
  }
  async function upload(file?: File) {
    if (!file) return;
    if (!acceptedImageTypes.has(file.type) || !/\.(jpe?g|png|webp)$/i.test(file.name)) { setFeedback({ text: 'Choose a JPG, JPEG, PNG, or WEBP image.', error: true }); return; }
    if (file.size > MAX_IMAGE_BYTES) { setFeedback({ text: 'Profile images must be 5 MB or smaller.', error: true }); return; }
    setBusy(true); setFeedback({ text: '', error: false });
    try { await refreshSavedProfile(await uploadProfileAvatar(file)); setFeedback({ text: 'Profile picture uploaded.', error: false }); }
    catch (error) { setFeedback({ text: message(error, 'Could not upload profile picture.'), error: true }); }
    finally { setBusy(false); if (inputRef.current) inputRef.current.value = ''; }
  }
  async function removeAvatar() {
    setBusy(true); setFeedback({ text: '', error: false });
    try { await refreshSavedProfile(await removeProfileAvatar()); setFeedback({ text: 'Profile picture removed.', error: false }); }
    catch (error) { setFeedback({ text: message(error, 'Could not remove profile picture.'), error: true }); }
    finally { setBusy(false); }
  }
  async function refreshSavedProfile(savedProfile: UserProfile) {
    onProfile(savedProfile);
    window.dispatchEvent(new CustomEvent<UserProfile>('expense-tracker:profile-updated', { detail: savedProfile }));
    try {
      const refreshed = await getProfile();
      onProfile(refreshed);
      window.dispatchEvent(new CustomEvent<UserProfile>('expense-tracker:profile-updated', { detail: refreshed }));
    } catch {
      // The mutation response is already durable; keep its preview if the follow-up read is unavailable.
    }
  }
  const avatarUrl = apiAssetUrl(profile.avatar_reference);
  const SelectedAvatarIcon = avatarIconFor(profile.avatar_reference);
  return <div className="settings-section-body"><div className="profile-avatar-row"><div className="profile-avatar-preview">{SelectedAvatarIcon ? <SelectedAvatarIcon size={34}/> : avatarUrl && !avatarFailed ? <img src={avatarUrl} alt="Profile" onError={() => setAvatarFailed(true)}/> : <CircleUserRound size={34}/>}</div><div className="profile-avatar-controls"><strong>Profile picture</strong><div className="profile-avatar-buttons"><input ref={inputRef} className="visually-hidden" type="file" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" onChange={(event) => void upload(event.target.files?.[0])}/><button className="button-secondary" type="button" disabled={busy} onClick={() => inputRef.current?.click()}><Upload size={14}/>Upload Photo</button><button className="button-secondary" type="button" aria-expanded={chooseAvatarOpen} aria-controls="profile-avatar-presets" disabled={busy} onClick={() => setChooseAvatarOpen((open) => !open)}><UserRound size={14}/>Choose Avatar</button>{profile.avatar_reference && <button className="button-text-danger" type="button" disabled={busy} onClick={() => void removeAvatar()}><Trash2 size={14}/>Remove Picture</button>}</div><span>JPG, PNG, or WEBP, up to 5 MB</span></div></div>
    {chooseAvatarOpen && <div className="avatar-presets" id="profile-avatar-presets"><p>Choose a preset avatar</p><div className="avatar-preset-list">{presets.map((preset) => { const Icon = avatarIconFor(preset.id) ?? CircleUserRound; return <button key={preset.id} type="button" className={`avatar-preset${profile.avatar_reference === preset.id ? ' is-selected' : ''}`} aria-label={`${preset.label} avatar`} aria-pressed={profile.avatar_reference === preset.id} disabled={busy} onClick={() => void choosePreset(preset.id)}><Icon size={19}/></button>; })}</div></div>}
    <div className="profile-edit-fields">
      <ReadOnlyProfileField label="Username" id="profile-username" value={profile.username}/>
      <EditableProfileField field="first_name" label="First Name" id="profile-first-name" value={profile.first_name ?? ''} editingField={editingField} draft={draft} busy={fieldSaving} feedback={fieldFeedback} onEdit={beginEdit} onDraft={setDraft} onSave={saveField} onCancel={cancelEdit}/>
      <EditableProfileField field="second_name" label="Second Name" id="profile-second-name" value={profile.second_name ?? ''} editingField={editingField} draft={draft} busy={fieldSaving} feedback={fieldFeedback} onEdit={beginEdit} onDraft={setDraft} onSave={saveField} onCancel={cancelEdit}/>
      <EditableProfileField field="email" label="Email address" id="profile-email" type="email" value={profile.email} editingField={editingField} draft={draft} busy={fieldSaving} feedback={fieldFeedback} onEdit={beginEdit} onDraft={setDraft} onSave={saveField} onCancel={cancelEdit}/>
      <EditableProfileField field="phone_number" label="Phone number" id="profile-phone" type="tel" value={profile.phone_number ?? ''} editingField={editingField} draft={draft} busy={fieldSaving} feedback={fieldFeedback} onEdit={beginEdit} onDraft={setDraft} onSave={saveField} onCancel={cancelEdit}/>
    </div>
    <PasswordSection/>
  </div>;
}

function ReadOnlyProfileField({ label, id, value }: { label: string; id: string; value: string }) {
  return <div className="settings-edit-field settings-username-field"><div className="settings-edit-label"><label htmlFor={id}>{label}</label></div><input id={id} value={value} readOnly aria-readonly="true" /></div>;
}

type EditableField = 'first_name' | 'second_name' | 'email' | 'phone_number';
type FieldFeedback = { field: EditableField; text: string; error: boolean } | null;
function EditableProfileField({ field, label, id, type = 'text', value, editingField, draft, busy, feedback, onEdit, onDraft, onSave, onCancel }: {
  field: EditableField; label: string; id: string; type?: string; value: string; editingField: EditableField | null; draft: string; busy: boolean; feedback: FieldFeedback;
  onEdit: (field: EditableField) => void; onDraft: (value: string) => void; onSave: (event: FormEvent) => void; onCancel: () => void;
}) {
  const editing = editingField === field;
  return <form className={`settings-edit-field${editing ? ' is-editing' : ''}`} onSubmit={onSave}>
    <div className="settings-edit-label"><label htmlFor={id}>{label}</label>{!editing && <button className="settings-edit-button" type="button" aria-label={`Edit ${label.toLowerCase()}`} disabled={busy || editingField !== null} onClick={() => onEdit(field)}><Pencil size={13}/></button>}</div>
    <input id={id} type={type} autoComplete={field === 'first_name' ? 'given-name' : field === 'second_name' ? 'additional-name' : field === 'email' ? 'email' : 'tel'} value={editing ? draft : value} readOnly={!editing} aria-readonly={!editing} onChange={(event) => onDraft(event.target.value)} />
    {editing && <div className="settings-edit-actions"><button className="button-primary" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button><button className="button-secondary" type="button" disabled={busy} onClick={onCancel}><X size={13}/>Cancel</button></div>}
    {feedback?.field === field && <SectionStatus text={feedback.text} error={feedback.error}/>}
  </form>;
}

function PasswordSection() {
  const [current, setCurrent] = useState(''); const [next, setNext] = useState(''); const [confirm, setConfirm] = useState(''); const [busy, setBusy] = useState(false); const [feedback, setFeedback] = useState({ text: '', error: false });
  const [open, setOpen] = useState(false);
  function cancel() { setCurrent(''); setNext(''); setConfirm(''); setFeedback({ text: '', error: false }); setOpen(false); }
  async function submit(event: FormEvent) {
    event.preventDefault(); setFeedback({ text: '', error: false });
    if (next.length < 8) { setFeedback({ text: 'New password must be at least 8 characters.', error: true }); return; }
    if (next !== confirm) { setFeedback({ text: 'New password and confirmation do not match.', error: true }); return; }
    setBusy(true); try { await changePassword({ current_password: current, new_password: next, confirm_password: confirm }); setCurrent(''); setNext(''); setConfirm(''); setOpen(false); setFeedback({ text: 'Password changed successfully.', error: false }); } catch (error) { setFeedback({ text: message(error, 'Could not change password.'), error: true }); } finally { setBusy(false); }
  }
  return <div className="password-change"><button className="button-secondary password-change-trigger" type="button" onClick={() => { setFeedback({ text: '', error: false }); setOpen(true); }}><KeyRound size={14}/>Change Password</button><SectionStatus text={feedback.text} error={feedback.error}/>
    {open && <div className="modal-backdrop" role="presentation"><section className="password-change-modal" role="dialog" aria-modal="true" aria-labelledby="password-change-title"><div className="modal-heading"><div><p className="section-kicker">Security</p><h2 id="password-change-title">Change Password</h2></div><button className="modal-close" type="button" aria-label="Close password change" onClick={cancel}><X size={18}/></button></div><form className="settings-form" onSubmit={submit}><div className="settings-password-fields"><SettingsField label="Current Password" id="password-current"><input id="password-current" type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} required disabled={busy}/></SettingsField><SettingsField label="New Password" id="password-new"><input id="password-new" type="password" autoComplete="new-password" minLength={8} value={next} onChange={(e) => setNext(e.target.value)} required disabled={busy}/></SettingsField><SettingsField label="Confirm Password" id="password-confirm"><input id="password-confirm" type="password" autoComplete="new-password" minLength={8} value={confirm} onChange={(e) => setConfirm(e.target.value)} required disabled={busy}/></SettingsField></div><SectionStatus text={feedback.text} error={feedback.error}/><div className="modal-actions"><button className="button-secondary" type="button" onClick={cancel} disabled={busy}>Cancel</button><button className="button-primary" type="submit" disabled={busy || !current || !next || !confirm}>{busy ? 'Saving…' : 'Save'}</button></div></form></section></div>}
  </div>;
}

function ThemeSection({ value, onChange }: { value: ThemePreference; onChange: (value: ThemePreference) => Promise<void> }) {
  const [busy, setBusy] = useState(false); const [feedback, setFeedback] = useState({ text: '', error: false });
  async function select(next: ThemePreference) { setBusy(true); setFeedback({ text: '', error: false }); try { await onChange(next); setFeedback({ text: 'Appearance preference saved.', error: false }); } catch (error) { setFeedback({ text: message(error, 'Could not save appearance preference.'), error: true }); } finally { setBusy(false); } }
  const options: { value: ThemePreference; label: string; detail: string; Icon: typeof Sun }[] = [{ value: 'light', label: 'Light', detail: 'Always use the light theme', Icon: Sun }, { value: 'dark', label: 'Dark', detail: 'Always use the dark theme', Icon: Moon }, { value: 'system', label: 'System', detail: 'Follow your device setting', Icon: Monitor }];
  return <div className="settings-section-body"><div className="theme-options" role="radiogroup" aria-label="Appearance theme">{options.map(({ value: id, label, detail, Icon }) => <button key={id} role="radio" aria-checked={value === id} type="button" className={`theme-option${value === id ? ' is-selected' : ''}`} disabled={busy} onClick={() => void select(id)}><span className="theme-option-icon"><Icon size={17}/></span><span className="theme-option-copy"><strong>{label}</strong><small>{detail}</small></span><span className="theme-radio" aria-hidden="true"/></button>)}</div><SectionStatus text={feedback.text} error={feedback.error}/></div>;
}

function SettingsField({ label, id, children }: { label: string; id: string; children: ReactNode }) { return <label className="settings-field" htmlFor={id}><span>{label}</span>{children}</label>; }

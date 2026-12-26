import { apiRequest } from './client';
import type { AvatarPreset, ThemePreference, UserProfile } from '../types/api';

export type ProfileUpdate = { first_name?: string; second_name?: string; email?: string; phone_number?: string };
export type PasswordUpdate = { current_password: string; new_password: string; confirm_password: string };

export function getProfile(): Promise<UserProfile> {
  return apiRequest<UserProfile>('/profile');
}

export function updateProfile(payload: ProfileUpdate): Promise<UserProfile> {
  return apiRequest<UserProfile>('/profile', { method: 'PATCH', body: JSON.stringify(payload) });
}

export function getAvatarPresets(): Promise<{ items: AvatarPreset[] }> {
  return apiRequest<{ items: AvatarPreset[] }>('/profile/avatars');
}

export function uploadProfileAvatar(file: File): Promise<UserProfile> {
  const body = new FormData();
  body.set('file', file);
  return apiRequest<UserProfile>('/profile/avatar/upload', { method: 'POST', body });
}

export function selectProfileAvatar(avatar_reference: string): Promise<UserProfile> {
  return apiRequest<UserProfile>('/profile/avatar/preset', { method: 'PUT', body: JSON.stringify({ avatar_reference }) });
}

export function removeProfileAvatar(): Promise<UserProfile> {
  return apiRequest<UserProfile>('/profile/avatar', { method: 'DELETE' });
}

export function changePassword(payload: PasswordUpdate): Promise<void> {
  return apiRequest<void>('/profile/password', { method: 'POST', body: JSON.stringify(payload) });
}

export function deleteUserAccount(password: string): Promise<void> {
  return apiRequest<void>('/profile/account', { method: 'DELETE', body: JSON.stringify({ password }) });
}

export function updateTheme(theme_preference: ThemePreference): Promise<UserProfile> {
  return apiRequest<UserProfile>('/profile/theme', { method: 'PATCH', body: JSON.stringify({ theme_preference }) });
}

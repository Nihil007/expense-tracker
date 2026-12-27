import { publicApiRequest } from './client';
import type { LoginResponse } from '../types/api';

export function login(identifier: string, password: string, rememberMe = false): Promise<LoginResponse> {
  return publicApiRequest<LoginResponse>('/auth/login', { method: 'POST', body: JSON.stringify({ identifier, password, remember_me: rememberMe }) });
}

export type RegistrationPayload = {
  username: string;
  first_name: string;
  second_name: string;
  email: string;
  phone_number: string;
  password: string;
  confirm_password: string;
};

export function register(payload: RegistrationPayload): Promise<LoginResponse> {
  return publicApiRequest<LoginResponse>('/auth/register', { method: 'POST', body: JSON.stringify(payload) });
}

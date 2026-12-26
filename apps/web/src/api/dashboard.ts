import { apiRequest } from './client';
import type { DashboardResponse } from '../types/api';

export function getDashboard(): Promise<DashboardResponse> {
  return apiRequest<DashboardResponse>('/dashboard');
}

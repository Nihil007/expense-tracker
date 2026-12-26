import { CircleUserRound, Eye, Monitor, Moon, Sun, UserRound, type LucideIcon } from 'lucide-react';

const presetIcons: Record<string, LucideIcon> = {
  'preset:leaf': UserRound,
  'preset:wave': Eye,
  'preset:orbit': Monitor,
  'preset:mountain': Sun,
  'preset:sun': Moon,
  'preset:compass': CircleUserRound,
};

export function avatarIconFor(reference: string | null): LucideIcon | null {
  return reference ? presetIcons[reference] ?? null : null;
}

import { Inbox } from 'lucide-react';

export function EmptyState({ title, description }: { title: string; description: string }) {
  return (
    <div className="empty-state">
      <span className="empty-state-icon"><Inbox size={19} strokeWidth={1.8} aria-hidden="true" /></span>
      <div><h3>{title}</h3><p>{description}</p></div>
    </div>
  );
}

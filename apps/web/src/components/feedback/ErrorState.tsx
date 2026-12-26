import { AlertCircle, RefreshCw } from 'lucide-react';

type Props = { title: string; message: string; onRetry?: () => void; retryLabel?: string };

export function ErrorState({ title, message, onRetry, retryLabel = 'Try again' }: Props) {
  return (
    <div className="error-state" role="alert">
      <span className="error-state-icon"><AlertCircle size={19} strokeWidth={1.8} aria-hidden="true" /></span>
      <div className="error-state-copy"><h3>{title}</h3><p>{message}</p></div>
      {onRetry && <button className="text-action" type="button" onClick={onRetry}><RefreshCw size={15} aria-hidden="true" />{retryLabel}</button>}
    </div>
  );
}

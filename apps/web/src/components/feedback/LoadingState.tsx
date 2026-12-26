export function LoadingState({ label = 'Loading your dashboard…' }: { label?: string }) {
  return (
    <div className="dashboard-state loading-state" role="status" aria-live="polite" aria-label={label}>
      <span className="visually-hidden">{label}</span>
      <span className="loading-skeleton" aria-hidden="true"><i /><i /><i /></span>
    </div>
  );
}

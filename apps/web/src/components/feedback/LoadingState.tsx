export function LoadingState({ label = 'Loading your dashboard…' }: { label?: string }) {
  return (
    <div className="dashboard-state loading-state" role="status" aria-live="polite">
      <span className="loading-spinner" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}

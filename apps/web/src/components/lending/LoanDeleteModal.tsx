import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { ApiError } from '../../api/client';
import { deleteLoan } from '../../api/loans';
import type { Loan } from '../../types/api';
import { formatCurrency } from '../dashboard/BalanceOverview';

type Props = { loan: Loan; onCancel: () => void; onDeleted: () => void };

export function LoanDeleteModal({ loan, onCancel, onDeleted }: Props) {
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');
  const deletingRef = useRef(false);
  const direction = loan.direction === 'LEND_TO' ? 'lending' : 'borrowing';

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape' && !deletingRef.current) onCancel(); };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [onCancel]);

  async function confirmDelete() {
    if (deletingRef.current) return;
    deletingRef.current = true;
    setDeleting(true);
    setError('');
    try {
      await deleteLoan(loan.id);
      onDeleted();
    } catch (requestError) {
      setError(requestError instanceof ApiError ? requestError.message : 'Could not delete this settled record. Please try again.');
    } finally {
      deletingRef.current = false;
      setDeleting(false);
    }
  }

  const stopBackdropClose = (event: MouseEvent<HTMLDivElement>) => event.stopPropagation();
  return <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !deleting) onCancel(); }}>
    <section className="transaction-modal loan-delete-modal" role="alertdialog" aria-modal="true" aria-labelledby="loan-delete-title" onMouseDown={stopBackdropClose}>
      <header className="modal-heading"><div><p className="section-kicker">Remove settled record</p><h2 id="loan-delete-title">Delete {direction}?</h2></div><button className="modal-close" type="button" onClick={onCancel} disabled={deleting} aria-label="Close confirmation"><X size={19}/></button></header>
      <div className="loan-delete-summary"><span className="loan-delete-icon"><AlertTriangle size={18} aria-hidden="true"/></span><div><strong>{loan.person_name}</strong><span>{direction[0].toUpperCase() + direction.slice(1)} · Outstanding {formatCurrency(loan.outstanding_amount)}</span></div></div>
      <p className="loan-delete-warning">This deletes the settled {direction} record and its transaction history. This cannot be undone. Your account balance will remain unchanged because this record is fully settled.</p>
      {error && <p className="form-error loan-delete-error" role="alert">{error}</p>}
      <div className="modal-actions"><button className="button-secondary" type="button" onClick={onCancel} disabled={deleting}>Cancel</button><button className="button-danger" type="button" onClick={() => void confirmDelete()} disabled={deleting}>{deleting ? 'Deleting…' : 'Delete record'}</button></div>
    </section>
  </div>;
}

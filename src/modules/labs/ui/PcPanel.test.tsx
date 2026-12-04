import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { vi } from 'vitest';
import type { LivePc } from '../hooks/useLabLive';
import PcPanel from './PcPanel';

vi.mock('../../auth/hooks/auth', () => ({ useAuth: () => ({ profile: { role: 'teacher' } }) }));
vi.mock('../../bookings/data/repository', () => ({ bookingsRepo: { listReservations: async () => [] } }));
vi.mock('../../reports/data/repository', () => ({ reportsRepo: { listReports: async () => [] } }));

it('navigates from the first PC to the last and shows the selected PC check-in', async () => {
  const lab = { id: 'lab1', name: 'Computer Laboratory 1', rows: 1, cols: 2 };
  const first: LivePc = { id: 'pc1', lab_id: lab.id, label: 'PC-01', row: 0, col: 0, status: 'free', shown: 'free', note: null, updated_at: '' };
  const last: LivePc = { ...first, id: 'pc2', label: 'PC-02', col: 1, shown: 'in_use' };
  const navigate = vi.fn();
  const panel = (pc: LivePc, previousId?: string, nextId?: string, occupant?: string) => (
    <MemoryRouter>
      <PcPanel pc={pc} lab={lab} canEdit={false} onClose={() => {}} onNavigate={navigate} previousId={previousId} nextId={nextId}
        checkIn={occupant ? { id: 'check-in', pc_id: pc.id, lab_id: lab.id, user_id: 'student', user_name: occupant, checked_in_at: '2026-12-04T00:00:00Z', checked_out_at: null } : undefined} />
    </MemoryRouter>
  );
  const { rerender } = render(panel(first, undefined, last.id));
  expect(screen.getByRole('button', { name: 'Previous PC' })).toBeDisabled();
  await userEvent.click(screen.getByRole('button', { name: 'Next PC' }));
  expect(navigate).toHaveBeenLastCalledWith(last.id);

  rerender(panel(last, first.id, undefined, 'Sample Student'));
  expect(screen.getByRole('heading', { name: 'PC-02' })).toBeInTheDocument();
  expect(screen.getByText('Sample Student')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Next PC' })).toBeDisabled();
  await userEvent.click(screen.getByRole('button', { name: 'Previous PC' }));
  expect(navigate).toHaveBeenLastCalledWith(first.id);
  rerender(panel(first, undefined, last.id));
  expect(screen.queryByText('Sample Student')).not.toBeInTheDocument();
});

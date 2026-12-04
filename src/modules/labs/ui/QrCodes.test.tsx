import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import QrCodes from './QrCodes';
import CheckIn from './CheckIn';
import { labsRepo } from '../data/repository';
import { bookingsRepo } from '../../bookings/data/repository';
import { printPage } from '../../../shared/print';
import type { CheckIn as Entry, Pc, Reservation } from '../../../shared/data/types';

vi.mock('../../../shared/print', () => ({ printPage: vi.fn() }));
vi.mock('../data/repository', () => ({ labsRepo: {
  listLabs: vi.fn(), listPcs: vi.fn(), listCheckIns: vi.fn(), checkIn: vi.fn(),
} }));
vi.mock('../../auth/hooks/auth', () => ({ useAuth: () => ({ profile: { id: 'student', role: 'student', full_name: 'Sample Student' } }) }));
vi.mock('../../bookings/data/repository', () => ({ bookingsRepo: { listReservations: vi.fn() } }));
vi.mock('../../schedule/data/repository', () => ({ scheduleRepo: { listSchedules: async () => [] } }));
vi.mock('../../reports/ui/ReportProblem', () => ({ default: () => null }));
vi.mock('../../../shared/time', async importOriginal => ({
  ...await importOriginal<typeof import('../../../shared/time')>(),
  manilaNow: () => ({ date: '2026-12-04', time: '10:00' }),
}));

const pc: Pc = { id: 'pc1', label: 'PC-01', lab_id: 'lab1', status: 'in_use', row: 0, col: 0, note: null, updated_at: '' };
const entry: Entry = { id: 'accepted', pc_id: 'pc1', lab_id: 'lab1', user_id: 'student', user_name: 'Sample Student', checked_in_at: '2026-12-04T01:42:00Z', checked_out_at: null };

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(labsRepo.listLabs).mockResolvedValue([{ id: 'lab1', name: 'ComLab 1', rows: 1, cols: 3 }]);
  vi.mocked(labsRepo.listPcs).mockResolvedValue([pc, { ...pc, id: 'pc2', label: 'PC-02' }, { ...pc, id: 'pc3', label: 'PC-03' }]);
  vi.mocked(labsRepo.listCheckIns).mockResolvedValue([]);
  vi.mocked(bookingsRepo.listReservations).mockResolvedValue([]);
  vi.mocked(printPage).mockResolvedValue(undefined);
});

it('shows accepted check-ins, checkout, and no check-in even when a PC is marked in use', async () => {
  vi.mocked(labsRepo.listCheckIns).mockResolvedValue([entry, { ...entry, id: 'older', pc_id: 'pc2', checked_out_at: '2026-12-04T02:00:00Z' }]);
  render(<MemoryRouter><QrCodes /></MemoryRouter>);
  expect(await screen.findByText(/Checked in · 9:42/)).toBeInTheDocument();
  expect(screen.getByText(/Checked out · 10:00/)).toBeInTheDocument();
  expect(screen.getByText('No check-in today').closest('li')).toHaveTextContent('PC-03');
  vi.mocked(labsRepo.listCheckIns).mockRejectedValue(new Error('Offline'));
  fireEvent(window, new Event('comlab:resume'));
  expect(await screen.findAllByText('Status unavailable')).toHaveLength(3);
  expect(screen.queryByText(/Checked in ·/)).not.toBeInTheDocument();
});

it('prints selected labels without other PCs and prints all PCs even when filtered', async () => {
  const { container } = render(<MemoryRouter><QrCodes /></MemoryRouter>);
  const printGrid = () => container.querySelectorAll('figure');
  const selected = await screen.findByRole('checkbox', { name: 'PC-02' });
  fireEvent.click(selected);
  const button = screen.getByRole('button', { name: 'Print selected' });
  await waitFor(() => expect(button).toBeEnabled());
  const printed: string[][] = [];
  vi.mocked(printPage).mockImplementation(async () => { printed.push(Array.from(printGrid(), item => item.textContent?.trim() ?? '')); });
  await act(async () => fireEvent.click(button));
  expect(printed[0]).toEqual(['PC-02ComLab 1 · Scan to check in']);
  fireEvent.change(screen.getByRole('textbox', { name: 'Find a PC' }), { target: { value: 'PC-01' } });
  expect(screen.queryByRole('checkbox', { name: 'PC-02' })).not.toBeInTheDocument();
  await waitFor(() => expect(screen.getByRole('button', { name: 'Print all' })).toBeEnabled());
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Print all' })));
  expect(printed[1]).toHaveLength(3);
});

it('shows the reason for a server rejection and shows success only after an accepted response', async () => {
  vi.mocked(bookingsRepo.listReservations).mockResolvedValue([{
    requester_id: 'student', lab_id: 'lab1', pc_id: 'pc1', status: 'approved',
    date: '2026-12-04', start_time: '09:00', end_time: '11:00',
  } as Reservation]);
  vi.mocked(labsRepo.checkIn).mockRejectedValueOnce(new Error('PC-01 is already checked in by another student.')).mockResolvedValueOnce(entry);
  render(<MemoryRouter initialEntries={['/checkin/pc1']}><Routes><Route path="/checkin/:pcId" element={<CheckIn />} /></Routes></MemoryRouter>);
  const confirm = await screen.findByRole('button', { name: "I'm sitting at PC-01" });
  await waitFor(() => expect(confirm).toBeEnabled());
  fireEvent.click(confirm);
  expect(await screen.findByRole('alert')).toHaveTextContent('already checked in by another student');
  expect(screen.queryByText("You're checked in here")).not.toBeInTheDocument();
  fireEvent.click(confirm);
  expect(await screen.findByText("You're checked in here")).toBeInTheDocument();
});

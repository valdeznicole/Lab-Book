import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Reservations from './Reservations';
import { bookingsRepo } from '../data/repository';
import type { Reservation } from '../../../shared/data/types';
const auth = vi.hoisted(() => ({ role: 'admin', id: 'admin' }));
vi.mock('../../auth/hooks/auth', () => ({ useAuth: () => ({ profile: auth }) }));
vi.mock('../../labs/data/repository', () => ({ labsRepo: { listLabs: async () => [{ id: 'lab1', name: 'ComLab 1' }, { id: 'netlab', name: 'NetLab' }], listPcs: async () => [{ id: 'pc', label: 'PC 12', lab_id: 'netlab', status: 'broken' }] } }));
vi.mock('../../schedule/data/repository', () => ({ scheduleRepo: { listSchedules: async () => [] } }));
vi.mock('../data/repository', () => ({ bookingsRepo: { listReservations: vi.fn(), subscribeReservations: () => () => {}, reviewReservation: vi.fn(), deleteReservation: vi.fn() } }));
const base: Reservation = { id: 'a', title: 'Database practical exam', requester_name: 'Mariel Gelera', requester_id: 'teacher', section: 'BSBA 2A', purpose: 'Assessment', date: '2099-12-07', start_time: '13:00', end_time: '16:00', lab_id: 'lab1', pc_id: null, participants: 30, requirements: 'Projector', status: 'pending', admin_notes: null, reviewed_at: null };
let data: Reservation[];
beforeEach(() => {
  localStorage.clear(); auth.role = 'admin'; auth.id = 'admin';
  data = [base, { ...base, id: 'b', title: 'Programming practice', lab_id: 'netlab', pc_id: 'pc', requester_id: 'student', requester_name: 'Alex Santos' }, { ...base, id: 'c', title: 'Networking workshop', status: 'approved', date: '2099-12-08' }, { ...base, id: 'd', title: 'Past assessment', status: 'completed', date: '2000-12-04' }];
  vi.mocked(bookingsRepo.listReservations).mockImplementation(async filter => filter?.status ? data.filter(r => r.status === filter.status) : data);
  vi.mocked(bookingsRepo.reviewReservation).mockImplementation(async (id, status) => { data = data.map(r => r.id === id ? { ...r, status } : r); });
  vi.mocked(bookingsRepo.deleteReservation).mockImplementation(async id => { data = data.filter(r => r.id !== id); });
  vi.spyOn(window, 'confirm').mockReturnValue(true);
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.clearAllMocks(); });
const show = (url = '/reservations') => render(<MemoryRouter initialEntries={[url]}><Reservations /></MemoryRouter>);
const open = async () => { fireEvent.click(await screen.findByRole('button', { name: 'View reservation Database practical exam' })); return screen.findByRole('dialog', { name: auth.role === 'admin' ? 'Review reservation' : 'Reservation details' }); };

it('starts with a full-width date-grouped feed and no review drawer', async () => {
  show();
  await screen.findByRole('button', { name: 'View reservation Database practical exam' });
  expect(screen.queryByRole('dialog', { name: 'Review reservation' })).not.toBeInTheDocument();
  expect(screen.getByRole('heading', { name: /December 7, 2099/ })).toBeInTheDocument();
  expect(screen.getByText('Past reservations')).toBeInTheDocument();
});
it('searches requesters and sections and combines date, lab and status filters', async () => {
  show(); await screen.findByRole('button', { name: 'View reservation Database practical exam' });
  fireEvent.change(screen.getByRole('textbox', { name: 'Search reservations' }), { target: { value: 'Alex' } });
  expect(screen.queryByRole('button', { name: 'View reservation Database practical exam' })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'View reservation Programming practice' })).toBeInTheDocument();
  fireEvent.change(screen.getByRole('combobox', { name: 'Lab' }), { target: { value: 'lab1' } });
  expect(screen.getByText(/No reservations match/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
  fireEvent.change(screen.getByRole('combobox', { name: 'Status' }), { target: { value: 'approved' } });
  expect(screen.getByRole('button', { name: 'View reservation Networking workshop' })).toBeInTheDocument();
});
it('reviews in the drawer, sends notes and updates the list after approval', async () => {
  show(); const drawer = await open();
  expect(drawer).toHaveTextContent('Projector');
  fireEvent.change(within(drawer).getByLabelText(/Note to requester/), { target: { value: 'Bring your ID.' } });
  fireEvent.click(within(drawer).getByRole('button', { name: 'Approve reservation' }));
  await waitFor(() => expect(bookingsRepo.reviewReservation).toHaveBeenCalledWith('a', 'approved', 'Bring your ID.'));
  await waitFor(() => expect(drawer).not.toHaveAttribute('open'));
});
it('keeps errors visible in the drawer and blocks approving a broken PC', async () => {
  vi.mocked(bookingsRepo.reviewReservation).mockRejectedValueOnce(new Error('This slot overlaps an approved reservation.'));
  show(); let drawer = await open();
  fireEvent.click(within(drawer).getByRole('button', { name: 'Approve reservation' }));
  expect(await within(drawer).findByRole('alert')).toHaveTextContent('overlaps');
  fireEvent.click(within(drawer).getByRole('button', { name: 'Close Review reservation' }));
  fireEvent.click(screen.getByRole('button', { name: 'View reservation Programming practice' }));
  drawer = await screen.findByRole('dialog', { name: 'Review reservation' });
  expect(within(drawer).getByRole('button', { name: 'Approve reservation' })).toBeDisabled();
});
it('preserves review deep links without deciding on behalf of the admin', async () => {
  show('/reservations?review=a&to=approved');
  const drawer = await screen.findByRole('dialog', { name: 'Review reservation' });
  expect(drawer).toHaveTextContent('Database practical exam');
  expect(bookingsRepo.reviewReservation).not.toHaveBeenCalled();
});
it('archives from the drawer and closes it after success', async () => {
  show(); const drawer = await open();
  fireEvent.click(within(drawer).getByRole('button', { name: 'Archive request' }));
  await waitFor(() => expect(bookingsRepo.deleteReservation).toHaveBeenCalledWith('a'));
  await waitFor(() => expect(drawer).not.toHaveAttribute('open'));
  expect(screen.queryByRole('button', { name: 'View reservation Database practical exam' })).not.toBeInTheDocument();
});
it('shows requester actions without exposing admin review controls', async () => {
  auth.role = 'student'; auth.id = 'teacher'; show();
  const drawer = await open();
  expect(bookingsRepo.listReservations).toHaveBeenCalledWith({ mine: true });
  expect(within(drawer).queryByRole('button', { name: 'Approve reservation' })).not.toBeInTheDocument();
  expect(within(drawer).getByRole('button', { name: 'Cancel request' })).toBeInTheDocument();
});

it.each([
  ['pending', 'Reject request', 'rejected', '2099-12-07'],
  ['approved', 'Cancel booking', 'cancelled', '2099-12-07'],
  ['approved', 'Mark completed', 'completed', '2000-12-04'],
] as const)('preserves the %s to %s action', async (status, label, result, date) => {
  data = [{ ...base, status, date }]; show();
  if (date.startsWith('2000')) fireEvent.click(await screen.findByText('Past reservations'));
  const drawer = await open();
  fireEvent.click(within(drawer).getByRole('button', { name: label }));
  await waitFor(() => expect(bookingsRepo.reviewReservation).toHaveBeenCalledWith('a', result, null));
});
it('hides a decided requester booking without deleting the office record', async () => {
  auth.role = 'teacher'; auth.id = 'teacher'; data = [{ ...base, status: 'rejected' }]; show();
  const drawer = await open();
  fireEvent.click(within(drawer).getByRole('button', { name: 'Remove from my list' }));
  await waitFor(() => expect(drawer).not.toHaveAttribute('open'));
  expect(bookingsRepo.deleteReservation).not.toHaveBeenCalled();
  expect(screen.queryByRole('button', { name: 'View reservation Database practical exam' })).not.toBeInTheDocument();
});

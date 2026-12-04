import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Schedule from './Schedule';
import { scheduleRepo } from '../data/repository';
import type { ClassSchedule } from '../../../shared/data/types';

const auth = vi.hoisted(() => ({ role: 'admin' }));
vi.mock('../../auth/hooks/auth', () => ({ useAuth: () => ({ profile: { id: 'admin', role: auth.role } }) }));
vi.mock('../../labs/data/repository', () => ({ labsRepo: { listLabs: async () => [{ id: 'lab1', name: 'ComLab 1' }, { id: 'lab2', name: 'ComLab 2' }] } }));
vi.mock('../../bookings/data/repository', () => ({ bookingsRepo: { subscribeReservations: () => () => {} } }));
vi.mock('../data/repository', () => ({ scheduleRepo: { listSchedules: vi.fn(), saveSchedule: vi.fn(), deleteSchedule: vi.fn() } }));
const rows: ClassSchedule[] = [
  { id: 'a', lab_id: 'lab1', section: 'BSIT 2B', subject: 'IT213 Information Management', instructor: 'Teacher One', day_of_week: 1, start_time: '09:00', end_time: '12:00', starts_on: '2026-11-02', ends_on: '2027-03-31' },
  { id: 'b', lab_id: 'lab1', section: 'BEED 2', subject: 'EGE106 Living in IT Era', instructor: 'Teacher Two', day_of_week: 3, start_time: '09:00', end_time: '12:00', starts_on: '2026-11-02', ends_on: '2027-03-31' },
  { id: 'c', lab_id: 'lab2', section: 'BSIT 1A', subject: 'Programming', instructor: 'Teacher One', day_of_week: 2, start_time: '09:00', end_time: '12:00', starts_on: '2026-11-02', ends_on: '2027-03-31' },
];
beforeEach(() => {
  auth.role = 'admin';
  vi.mocked(scheduleRepo.listSchedules).mockResolvedValue(rows);
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); vi.clearAllMocks(); });
const show = () => render(<MemoryRouter><Schedule /></MemoryRouter>);

it('filters the directory by lab, search, section and instructor and drops stale selections', async () => {
  show();
  const directory = screen.getByRole('region', { name: 'Class directory' });
  await within(directory).findByRole('button', { name: /View BSIT 2B/ });
  fireEvent.click(within(directory).getByRole('button', { name: /View BSIT 2B/ }));
  expect(screen.getByRole('complementary')).toHaveTextContent('IT213 Information Management');
  fireEvent.change(screen.getByRole('textbox', { name: 'Search classes' }), { target: { value: 'teacher two' } });
  expect(within(directory).queryByRole('button', { name: /View BSIT 2B/ })).not.toBeInTheDocument();
  expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
  fireEvent.change(screen.getByRole('textbox', { name: 'Search classes' }), { target: { value: '' } });
  fireEvent.change(screen.getByRole('combobox', { name: 'Filter by section' }), { target: { value: 'BSIT 2B' } });
  fireEvent.change(screen.getByRole('combobox', { name: 'Filter by instructor' }), { target: { value: 'Teacher Two' } });
  expect(within(directory).getByText(/No matching classes/)).toBeInTheDocument();
  fireEvent.change(screen.getByRole('combobox', { name: 'Filter by section' }), { target: { value: '' } });
  fireEvent.change(screen.getByRole('combobox', { name: 'Filter by instructor' }), { target: { value: '' } });
  fireEvent.click(screen.getByRole('button', { name: /ComLab 2/ }));
  expect(within(directory).getByRole('button', { name: /View BSIT 1A Programming/ })).toBeInTheDocument();
  expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
  fireEvent.click(within(directory).getByRole('button', { name: /View BSIT 1A Programming/ }));
  expect(screen.getByRole('complementary')).toHaveTextContent('Programming');
});

it('opens the existing editor and keeps Calendar navigation available', async () => {
  show();
  fireEvent.click(await screen.findByRole('button', { name: /View BEED/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Edit class' }));
  const form = screen.getByRole('dialog', { name: 'Edit class' });
  expect(within(form).getByLabelText('Subject')).toHaveValue('EGE106 Living in IT Era');
  expect(screen.getByRole('link', { name: 'View in Calendar' })).toHaveAttribute('href', '/calendar');
});

it('keeps editing, importing and archiving admin-only', async () => {
  auth.role = 'student';
  show();
  fireEvent.click(await screen.findByRole('button', { name: /View BEED/ }));
  expect(screen.queryByRole('button', { name: 'Edit class' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Archive class' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Add class' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Import Excel' })).not.toBeInTheDocument();
});

it('opens class details in a modal on smaller screens', async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  show();
  fireEvent.click(await screen.findByRole('button', { name: /View BSIT 2B/ }));
  const modal = screen.getByRole('dialog', { name: 'Class details' });
  expect(modal).toHaveTextContent('IT213 Information Management');
  fireEvent.click(within(modal).getByRole('button', { name: 'Edit class' }));
  expect(screen.queryByRole('dialog', { name: 'Class details' })).not.toBeInTheDocument();
  expect(screen.getByRole('dialog', { name: 'Edit class' })).toBeInTheDocument();
});

it('shows the destination laboratory for moved meetings', async () => {
  vi.mocked(scheduleRepo.listSchedules).mockResolvedValue([{ ...rows[0], changes: [{ id: 'move', schedule_id: 'a', date: '2026-11-09', kind: 'moved', new_date: '2026-11-10', new_start: '13:00', new_end: '16:00', new_lab: 'lab2', note: null }] }]);
  show();
  fireEvent.click(await screen.findByRole('button', { name: /View BSIT 2B/ }));
  const details = screen.getByRole('complementary');
  expect(within(details).getByText(/To .*Computer Laboratory 2/)).toBeInTheDocument();
});

it('closes mobile details after archiving instead of showing a different class', async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  vi.mocked(scheduleRepo.deleteSchedule).mockResolvedValue(undefined);
  show();
  fireEvent.click(await screen.findByRole('button', { name: /View BSIT 2B/ }));
  const modal = screen.getByRole('dialog', { name: 'Class details' });
  vi.spyOn(window, 'confirm').mockReturnValue(true);
  vi.mocked(scheduleRepo.listSchedules).mockResolvedValue(rows.filter(r => r.id !== 'a'));
  fireEvent.click(within(modal).getByRole('button', { name: 'Archive class' }));
  await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Class details' })).not.toBeInTheDocument());
  expect(scheduleRepo.deleteSchedule).toHaveBeenCalledWith('a');
});

it('keeps details hidden on entry and reveals only the class the user selects', async () => {
  show();
  const card = await screen.findByRole('button', { name: /View BSIT 2B/ });
  expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
  expect(screen.queryByRole('dialog', { name: 'Class details' })).not.toBeInTheDocument();
  expect(card).toHaveAttribute('aria-pressed', 'false');
  fireEvent.click(card);
  expect(screen.getByRole('complementary')).toHaveTextContent('IT213 Information Management');
  expect(card).toHaveAttribute('aria-pressed', 'true');
});

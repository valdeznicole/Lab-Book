import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import Archive from './Archive';
import { archiveRepo } from '../data/repository';
import { peopleRepo } from '../../people/data/repository';
import { reportsRepo } from '../../reports/data/repository';
import { labsRepo } from '../../labs/data/repository';
import { askConfirm, toast } from '../../../shared/ui/ui';
import type { ArchivedItem, PcReport, Profile } from '../../../shared/data/types';

vi.mock('../data/repository', () => ({ archiveRepo: { listArchive: vi.fn(), purgeArchived: vi.fn(), restoreArchived: vi.fn(), deleteArchivedAccounts: vi.fn() } }));
vi.mock('../../people/data/repository', () => ({ peopleRepo: { listProfiles: vi.fn(), setAccountArchived: vi.fn() } }));
vi.mock('../../reports/data/repository', () => ({ reportsRepo: { listReports: vi.fn(), deleteReports: vi.fn() } }));
vi.mock('../../labs/data/repository', () => ({ labsRepo: { listPcs: vi.fn() } }));
vi.mock('../../../shared/ui/ui', async original => ({ ...await original<typeof import('../../../shared/ui/ui')>(), askConfirm: vi.fn(), toast: vi.fn() }));

const tabs = [
  ['Student records', 'student'], ['Accounts', 'account'], ['Bookings', 'reservation'],
  ['Calendar events', 'event'], ['Classes', 'class'], ['Handled reports', 'report'],
] as const;
const at = '2026-12-01T00:00:00Z';
beforeEach(() => {
  vi.mocked(archiveRepo.listArchive).mockResolvedValue(tabs.filter(([, k]) => !['account', 'report'].includes(k)).flatMap(([, kind]) => [1, 2].map(n => ({ id: `${kind}-${n}`, kind, label: `${kind} ${n}`, archived_at: at }))) as ArchivedItem[]);
  vi.mocked(peopleRepo.listProfiles).mockResolvedValue([1, 2].map(n => ({ id: `account-${n}`, full_name: `account ${n}`, email: `user${n}@smcbi.edu.ph`, archived_at: at, role: 'student' })) as Profile[]);
  vi.mocked(reportsRepo.listReports).mockResolvedValue([1, 2].map(n => ({ id: `report-${n}`, pc_id: 'pc', problem: `report ${n}`, resolved_at: at, created_at: at, resolution: 'dismissed' })) as PcReport[]);
  vi.mocked(labsRepo.listPcs).mockResolvedValue([]);
  vi.mocked(askConfirm).mockResolvedValue(true);
});
async function open(label: string, kind: string) {
  render(<Archive />);
  fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${label}`) }));
  return (await screen.findByText(kind === 'report' ? `pc: ${kind} 1` : `${kind} 1`)).closest('li')!;
}
function expectDeleted(kind: string, ids: string[]) {
  if (kind === 'account') expect(archiveRepo.deleteArchivedAccounts).toHaveBeenCalledWith(ids);
  else if (kind === 'report') expect(reportsRepo.deleteReports).toHaveBeenCalledWith(ids);
  else for (const id of ids) expect(archiveRepo.purgeArchived).toHaveBeenCalledWith(id);
}

it.each(tabs)('confirms and permanently deletes one item in %s', async (label, kind) => {
  const row = await open(label, kind);
  fireEvent.click(within(row).getByRole('button', { name: 'Delete permanently' }));
  await waitFor(() => expectDeleted(kind, [`${kind}-1`]));
  expect(askConfirm).toHaveBeenCalledWith(expect.objectContaining({ danger: true }));
  if (kind === 'account') expect(askConfirm).toHaveBeenCalledWith(expect.objectContaining({ message: expect.stringMatching(/messages.*student records/i) }));
});

it.each(tabs)('confirms and permanently deletes all items in %s', async (label, kind) => {
  await open(label, kind);
  fireEvent.click(screen.getByRole('button', { name: 'Delete all (2)' }));
  await waitFor(() => expectDeleted(kind, [`${kind}-1`, `${kind}-2`]));
});

it('does not delete when confirmation is canceled', async () => {
  vi.mocked(askConfirm).mockResolvedValue(false);
  const row = await open('Student records', 'student');
  fireEvent.click(within(row).getByRole('button', { name: 'Delete permanently' }));
  await waitFor(() => expect(askConfirm).toHaveBeenCalled());
  expect(archiveRepo.purgeArchived).not.toHaveBeenCalled();
});

it('deletes only the selected accounts', async () => {
  const row = await open('Accounts', 'account');
  fireEvent.click(within(row).getByRole('checkbox'));
  fireEvent.click(screen.getByRole('button', { name: 'Delete selected' }));
  await waitFor(() => expect(archiveRepo.deleteArchivedAccounts).toHaveBeenCalledWith(['account-1']));
});

it('shows a failed deletion without reporting success', async () => {
  vi.mocked(archiveRepo.deleteArchivedAccounts).mockRejectedValueOnce(new Error('Only archived accounts can be permanently deleted.'));
  const row = await open('Accounts', 'account');
  fireEvent.click(within(row).getByRole('button', { name: 'Delete permanently' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Only archived accounts');
  expect(toast).not.toHaveBeenCalled();
});

it('clears hidden selections when filtering and restores only the selected search results', async () => {
  const first = await open('Student records', 'student');
  fireEvent.click(within(first).getByRole('checkbox'));
  fireEvent.change(screen.getByRole('searchbox', { name: 'Search archived student records' }), { target: { value: 'student 2' } });
  expect(screen.queryByText('student 1')).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /Delete all/ })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('checkbox', { name: 'Select results' }));
  fireEvent.click(screen.getByRole('button', { name: 'Restore selected' }));
  await waitFor(() => expect(archiveRepo.restoreArchived).toHaveBeenCalledWith('student-2'));
  expect(archiveRepo.restoreArchived).not.toHaveBeenCalledWith('student-1');
});

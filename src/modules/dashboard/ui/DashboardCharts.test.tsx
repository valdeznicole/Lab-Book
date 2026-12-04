import { fireEvent, render, screen } from '@testing-library/react';
import { AvailabilityMeter, StatusDonut, UsageLines } from './DashboardCharts';
import type { ShownStatus } from '../../../shared/data/types';

beforeEach(() => vi.stubGlobal('matchMedia', () => ({ matches: true })));
afterEach(() => vi.unstubAllGlobals());
const labs = [{ id: 'lab1', name: 'Computer Laboratory 1' }, { id: 'lab2', name: 'Computer Laboratory 2' }, { id: 'netlab', name: 'Networking Laboratory' }];

it('keeps status counts, percentages and semantic colors tied to the actual PCs', () => {
  const pcs = ['free', 'free', 'in_use', 'broken'].map(shown => ({ shown: shown as ShownStatus }));
  render(<StatusDonut pcs={pcs} />);
  const rows = screen.getAllByRole('listitem');
  expect(rows[0]).toHaveTextContent('Free250%');
  expect(rows[1]).toHaveTextContent('In use125%');
  expect(rows[4]).toHaveTextContent('Broken125%');
  const chart = screen.getByRole('img', { name: 'PC status across all labs' });
  expect(chart).toHaveAccessibleDescription(/4 PCs.*2 free/i);
  expect(Array.from(chart.querySelectorAll('g[mask] circle'), el => el.getAttribute('stroke'))).toEqual(['#22c55e', '#3b82f6', '#ef4444']);
});

it('shows honest empty chart states without invalid geometry', () => {
  const { container } = render(<><StatusDonut pcs={[]} /><UsageLines labs={labs} daily={[{}, null, null, null, null, null, null]} /></>);
  expect(screen.getByText('No PC data yet')).toBeInTheDocument();
  expect(screen.getAllByText('0 h')).toHaveLength(3);
  expect(container.innerHTML).not.toMatch(/NaN|Infinity/);
});

it('shows the chosen day’s actual hours and leaves future days unplotted', () => {
  render(<UsageLines labs={labs} daily={[
    { lab1: 12, lab2: 6 }, { lab1: 2, netlab: 1 }, null, null, null, null, null,
  ]} />);
  const chart = screen.getByRole('img', { name: 'Lab usage by day this week' });
  expect(chart).toHaveAccessibleDescription(/Mon 12 h, Tue 2 h, Wed upcoming/);
  expect(chart.querySelectorAll('circle')).toHaveLength(6);
  fireEvent.click(screen.getByRole('button', { name: 'Mon' }));
  expect(screen.getByRole('status')).toHaveTextContent('ComLab 1 12 h');
  fireEvent.click(screen.getByRole('button', { name: 'Wed' }));
  expect(screen.getByRole('status')).toHaveTextContent('Upcoming');
});

it('gives each chart its own SVG definitions', () => {
  const { container } = render(<><StatusDonut pcs={[]} /><StatusDonut pcs={[]} /><UsageLines labs={labs} daily={[{}, null, null, null, null, null, null]} /><UsageLines labs={labs} daily={[{}, null, null, null, null, null, null]} /></>);
  const ids = Array.from(container.querySelectorAll('[id]'), el => el.id);
  expect(new Set(ids).size).toBe(ids.length);
});

it('shows both labs at the same coordinates when their hours tie', () => {
  render(<UsageLines labs={labs} daily={[{ lab1: 9, lab2: 9 }, { lab1: 9, lab2: 9 }, null, null, null, null, null]} />);
  const chart = screen.getByRole('img', { name: 'Lab usage by day this week' });
  const lines = [...chart.querySelectorAll('line[stroke="#2563eb"], line[stroke="#ea580c"]')];
  expect(lines).toHaveLength(2);
  expect(lines[0].getAttribute('y1')).toBe(lines[1].getAttribute('y1'));
  expect(lines[0].getAttribute('stroke-dashoffset')).not.toBe(lines[1].getAttribute('stroke-dashoffset'));
  const dots = [...chart.querySelectorAll('circle[cx="80"][fill="#2563eb"], circle[cx="80"][fill="#ea580c"]')];
  expect(dots).toHaveLength(2);
  expect(dots[0].getAttribute('cy')).toBe(dots[1].getAttribute('cy'));
  expect(Number(dots[0].getAttribute('r'))).toBeGreaterThan(Number(dots[1].getAttribute('r')));
  expect(screen.getByRole('status')).toHaveTextContent(/ComLab 1 9 h.*ComLab 2 9 h/);
});

it('exposes availability as a labeled percentage', () => {
  render(<AvailabilityMeter value={35} label="ComLab 1 free PCs" />);
  expect(screen.getByRole('progressbar', { name: 'ComLab 1 free PCs' })).toHaveAttribute('aria-valuenow', '35');
});

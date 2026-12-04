import { fireEvent, render, screen, within } from '@testing-library/react';
import Calendar from './Calendar';

vi.mock('../../auth/hooks/auth', () => ({ useAuth: () => ({ profile: null }) }));
vi.mock('../../bookings/data/repository', () => ({ bookingsRepo: { listReservations: async () => [], subscribeReservations: () => () => {} } }));
vi.mock('../../labs/data/repository', () => ({ labsRepo: { listLabs: async () => [] } }));
vi.mock('../../schedule/data/repository', () => ({ scheduleRepo: { listSchedules: async () => [] } }));
vi.mock('../data/repository', () => ({ calendarRepo: { listEvents: async () => [{
  id: 'meeting', title: 'Department meeting', event_date: '2026-12-04', event_time: '15:00', event_type: 'meeting',
}] } }));
vi.mock('../../../shared/time', async importOriginal => ({
  ...await importOriginal<typeof import('../../../shared/time')>(),
  manilaNow: () => ({ date: '2026-12-04', time: '09:00' }),
}));

it('opens today’s agenda on entry, links to the timeline, and lets the user collapse or change dates', async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  try {
    render(<Calendar />);
    const friday = await screen.findByRole('button', { name: /^2026-12-04: 1 events/ });
    const timeline = screen.getByRole('heading', { level: 2, name: 'Friday, December 4' });
    expect(timeline.compareDocumentPosition(screen.getByRole('region', { name: 'Month overview' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(friday).toHaveAttribute('aria-expanded', 'true');
    const agenda = screen.getByRole('region', { name: 'Agenda for Friday, December 4' });
    expect(within(agenda).getByText(/3:00 PM.*Department meeting/)).toBeInTheDocument();
    expect(within(agenda).getByRole('link', { name: 'View day' })).toHaveAttribute('href', '#calendar-hourly-timeline');
    const saturday = screen.getByRole('button', { name: /^2026-12-05:/ });
    expect(saturday.compareDocumentPosition(agenda) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fireEvent.click(within(agenda).getByRole('button', { name: 'Collapse' }));
    expect(agenda).not.toBeInTheDocument();
    expect(friday).toHaveFocus();
    fireEvent.click(saturday);
    expect(timeline).toHaveTextContent('Saturday, December 5');
    expect(screen.getByRole('region', { name: 'Agenda for Saturday, December 5' })).toBeInTheDocument();
  } finally { vi.unstubAllGlobals(); }
});

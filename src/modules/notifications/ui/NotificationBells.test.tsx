import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import NotificationBell from './NotificationBell';
import StudentBell from './StudentBell';
import { AuthProvider } from '../../auth/hooks/auth';
import { api } from '../../../shared/data/api';

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
  HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); this.dispatchEvent(new Event('close')); };
});
function Location() { return <p>Path: {useLocation().pathname}</p>; }

it.each(['admin', 'student'])('opens the %s notification drawer and keeps the inbox link working', async role => {
  await api.signIn(role === 'admin' ? 'admin@smcbi.edu.ph' : 'c230001@smcbi.edu.ph', 'x');
  render(<MemoryRouter><AuthProvider>{role === 'admin' ? <NotificationBell /> : <StudentBell />}<Location /></AuthProvider></MemoryRouter>);
  const bell = await screen.findByRole('button', { name: /^Notifications,/ });
  fireEvent.click(bell);
  const drawer = await screen.findByRole('dialog', { name: 'Notifications' });
  expect(drawer).toHaveClass('side-drawer');
  expect(drawer.parentElement).toBe(document.body);
  expect(bell).toHaveAttribute('aria-controls', drawer.id);
  fireEvent.click(screen.getByRole('link', { name: 'View all notifications' }));
  expect(screen.getByText('Path: /inbox')).toBeInTheDocument();
  await waitFor(() => expect(drawer).not.toHaveAttribute('open'), { timeout: 2500 });
  expect(bell).toHaveAttribute('aria-expanded', 'false');
});

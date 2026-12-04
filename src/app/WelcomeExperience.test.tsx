import { fireEvent, render, screen, within } from '@testing-library/react';
import WelcomeExperience from './WelcomeExperience';

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
});

afterEach(() => vi.unstubAllGlobals());

it('walks a student through QR check-in and remembers completion on the device', () => {
  const { unmount } = render(<WelcomeExperience />);
  fireEvent.click(screen.getByRole('button', { name: 'Student', exact: true }));
  const dialog = within(screen.getByRole('dialog', { name: 'Student guide' }));
  fireEvent.click(dialog.getByRole('button', { name: 'Next' }));
  expect(dialog.getByRole('heading', { name: 'Check in with a QR code' })).toBeInTheDocument();
  fireEvent.click(dialog.getByRole('button', { name: 'Back' }));
  expect(dialog.getByRole('heading', { name: 'Find a PC' })).toBeInTheDocument();
  fireEvent.click(dialog.getByRole('button', { name: 'Next' }));
  fireEvent.click(dialog.getByRole('button', { name: 'Next' }));
  expect(dialog.getByRole('heading', { name: 'Book a NetLab PC' })).toBeInTheDocument();
  fireEvent.click(dialog.getByRole('button', { name: 'Finish' }));
  unmount();
  render(<WelcomeExperience />);
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Student guide' })).toBeInTheDocument();
});

it('lets a student skip the walkthrough without showing it again', () => {
  const { unmount } = render(<WelcomeExperience />);
  fireEvent.click(screen.getByRole('button', { name: 'Student', exact: true }));
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  expect(screen.getByRole('heading', { name: 'Check in with a QR code' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
  unmount();
  render(<WelcomeExperience />);
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

it('bypasses the guide for administrators and leaves it available on shared devices', () => {
  render(<WelcomeExperience />);
  fireEvent.click(screen.getByRole('button', { name: 'Admin', exact: true }));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Student guide' }));
  expect(screen.getByRole('dialog', { name: 'Student guide' })).toBeInTheDocument();
});

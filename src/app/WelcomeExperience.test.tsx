import { fireEvent, render, screen, within } from '@testing-library/react';
import WelcomeExperience from './WelcomeExperience';

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
});

afterEach(() => vi.unstubAllGlobals());

it('walks a student through QR check-in and remembers completion per account', () => {
  const { unmount } = render(<WelcomeExperience profileId="student-1" role="student" />);
  const dialog = within(screen.getByRole('dialog', { name: 'Welcome' }));
  fireEvent.click(dialog.getByRole('button', { name: 'Next' }));
  expect(dialog.getByRole('heading', { name: 'Check in with a QR code' })).toBeInTheDocument();
  fireEvent.click(dialog.getByRole('button', { name: 'Back' }));
  expect(dialog.getByRole('heading', { name: 'Find a PC' })).toBeInTheDocument();
  fireEvent.click(dialog.getByRole('button', { name: 'Next' }));
  fireEvent.click(dialog.getByRole('button', { name: 'Next' }));
  expect(dialog.getByRole('heading', { name: 'Book a NetLab PC' })).toBeInTheDocument();
  fireEvent.click(dialog.getByRole('button', { name: 'Finish' }));
  unmount();
  const seen = render(<WelcomeExperience profileId="student-1" role="student" />);
  expect(screen.queryByRole('dialog', { name: 'Welcome' })).not.toBeInTheDocument();
  seen.unmount();
  render(<WelcomeExperience profileId="student-2" role="student" />);
  expect(screen.getByRole('dialog', { name: 'Welcome' })).toBeInTheDocument();
});

it('lets a student skip the walkthrough without showing it again', () => {
  const { unmount } = render(<WelcomeExperience profileId="student-2" role="student" />);
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  expect(screen.getByRole('heading', { name: 'Check in with a QR code' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
  unmount();
  render(<WelcomeExperience profileId="student-2" role="student" />);
  expect(screen.queryByRole('dialog', { name: 'Welcome' })).not.toBeInTheDocument();
});

it('does not show onboarding to administrators', () => {
  render(<WelcomeExperience profileId="admin-1" role="admin" />);
  expect(screen.queryByRole('dialog', { name: 'Welcome' })).not.toBeInTheDocument();
});

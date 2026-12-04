import { renderHook } from '@testing-library/react';
import { useExclusive } from './ui';

it('handles Android Back only while an exclusive overlay is open', () => {
  const close = vi.fn();
  const { rerender } = renderHook(({ open }) => useExclusive(open, close), { initialProps: { open: true } });
  expect(window.dispatchEvent(new Event('comlab:back', { cancelable: true }))).toBe(false);
  expect(close).toHaveBeenCalledOnce();
  rerender({ open: false });
  expect(window.dispatchEvent(new Event('comlab:back', { cancelable: true }))).toBe(true);
  expect(close).toHaveBeenCalledOnce();
});

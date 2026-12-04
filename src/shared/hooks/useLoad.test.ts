import { act, renderHook, waitFor } from '@testing-library/react';
import { useLoad } from './useLoad';

it('refreshes mounted data on app resume and removes the listener on unmount', async () => {
  const load = vi.fn().mockResolvedValueOnce('old').mockResolvedValue('new');
  const { result, unmount } = renderHook(() => useLoad(load));
  await waitFor(() => expect(result.current.data).toBe('old'));
  act(() => { window.dispatchEvent(new Event('comlab:resume')); });
  await waitFor(() => expect(result.current.data).toBe('new'));
  unmount();
  window.dispatchEvent(new Event('comlab:resume'));
  expect(load).toHaveBeenCalledTimes(2);
});

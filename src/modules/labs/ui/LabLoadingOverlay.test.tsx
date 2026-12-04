import { act, fireEvent, render, screen } from '@testing-library/react';
import { LabLoadingOverlay } from './Labs3D';

it('keeps slow scenes covered and reveals them only after readiness', async () => {
  vi.useFakeTimers();
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  const animations: (() => void)[] = [];
  const animate = vi.fn(() => ({
    finished: new Promise<void>(resolve => { animations.push(resolve); }),
    cancel: vi.fn(),
  }));
  const original = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'animate');
  Object.defineProperty(HTMLElement.prototype, 'animate', { configurable: true, value: animate });
  try {
    const floorPlan = vi.fn();
    const props = { labName: 'ComLab 1', onFloorPlan: floorPlan };
    const { rerender, unmount } = render(<LabLoadingOverlay {...props} ready={false} />);
    act(() => vi.advanceTimersByTime(15000));
    expect(screen.getByLabelText('Loading 3D Laboratory')).toBeInTheDocument();
    expect(animate).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Open floor plan' }));
    expect(floorPlan).toHaveBeenCalledOnce();
    rerender(<LabLoadingOverlay {...props} ready />);
    expect(animate).toHaveBeenCalledWith(expect.any(Array), expect.objectContaining({ duration: 2000 }));
    expect(screen.getByLabelText('Loading 3D Laboratory')).toBeInTheDocument();
    await act(async () => animations.forEach(resolve => resolve()));
    expect(screen.queryByLabelText('Loading 3D Laboratory')).not.toBeInTheDocument();
    unmount();
  } finally {
    if (original) Object.defineProperty(HTMLElement.prototype, 'animate', original);
    else Reflect.deleteProperty(HTMLElement.prototype, 'animate');
    vi.unstubAllGlobals();
    vi.useRealTimers();
  }
});

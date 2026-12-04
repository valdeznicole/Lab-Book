import { useState } from 'react';
import icon from '../../android/app/src/main/res/drawable-nodpi/comlab_launcher_art.png';
import { Button, Modal } from '../shared/ui/ui';
import { markIntroPlayed } from './IntroSplash';

const steps = [
  ['Find a PC', 'Open Labs to check what’s available. Select a PC for its details.'],
  ['Check in with a QR code', 'On Overview, tap Scan PC QR and scan the sticker at your seat during a class or an approved booking.'],
  ['Book a NetLab PC', 'Open Reservations to request a Networking Laboratory PC and track the approval.'],
] as const;

const key = 'lab-book-login-welcome';

export default function WelcomeExperience({ autoOpen = true }: { autoOpen?: boolean }) {
  const [mode, setMode] = useState<'choice' | 'guide' | 'closed'>(() => {
    if (!autoOpen) return 'closed';
    try { return localStorage.getItem(key) === '1' ? 'closed' : 'choice'; } catch { return 'choice'; }
  });
  const [step, setStep] = useState(0);

  const [title, text] = steps[step];
  const last = step === steps.length - 1;

  const finish = () => {
    try { localStorage.setItem(key, '1'); } catch { /* storage unavailable */ }
    if (mode === 'guide') markIntroPlayed();
    setMode('closed');
  };

  if (mode === 'closed') return (
    <button type="button" className="mt-2 min-h-11 text-sm font-medium text-[#3b47b8] hover:underline"
      onClick={() => { setStep(0); setMode('guide'); }}>Student guide</button>
  );

  if (mode === 'choice') return (
    <Modal key="choice" open title="Welcome" onClose={finish} hideClose>
      <p className="mb-4 text-sm text-muted">Choose how you’ll sign in.</p>
      <div className="grid grid-cols-2 gap-2">
        <Button type="button" className="min-h-11" onClick={() => setMode('guide')}>Student</Button>
        <Button type="button" variant="ghost" className="min-h-11" onClick={finish}>Admin</Button>
      </div>
    </Modal>
  );

  return (
    <Modal key="guide" open title="Student guide" onClose={finish} hideClose>
      <div className="grid justify-items-center gap-4 px-2 pt-2 text-center">
        <img src={icon} alt="" width={84} height={86}
          className="welcome-icon h-auto w-[84px] rounded-2xl shadow-md" />
        <div aria-live="polite" aria-atomic="true" className="grid min-h-28 content-start justify-items-center gap-2">
          <p className="text-xs tabular-nums text-muted">Step {step + 1} of {steps.length}</p>
          <h3 className="text-xl font-semibold">{title}</h3>
          <p className="max-w-sm text-sm leading-relaxed text-muted">{text}</p>
        </div>
      </div>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
        <Button type="button" variant="quiet" className="min-h-11" onClick={finish}>Skip</Button>
        <div className="flex gap-2">
          <Button type="button" variant="ghost" className="min-h-11" disabled={step === 0}
            onClick={() => setStep(step - 1)}>Back</Button>
          <Button type="button" data-autofocus className="min-h-11" onClick={last ? finish : () => setStep(step + 1)}>
            {last ? 'Finish' : 'Next'}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

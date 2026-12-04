import { useState } from 'react';
import icon from '../../android/app/src/main/res/drawable-nodpi/comlab_launcher_art.png';
import type { Role } from '../shared/data/types';
import { Button, Modal } from '../shared/ui/ui';
import IntroSplash, { markIntroPlayed } from './IntroSplash';

const findPc = ['Find a PC', 'Open Labs to check what’s available. Use the floor plan or 3D view, then select a PC for its details.'];
const schedule = ['Check the schedule', 'Open Class schedule for regular classes or Calendar to see lab activity for a specific day.'];
const stepsByRole: Record<Role, string[][]> = {
  student: [
    findPc,
    ['Check in with a QR code', 'On Overview, tap Scan PC QR and scan the sticker at your seat during a class or an approved booking.'],
    ['Book a NetLab PC', 'Open Reservations to request a Networking Laboratory PC and track the approval.'],
  ],
  teacher: [
    findPc,
    ['Request a lab', 'Open Reservations to request a lab or PC and track the approval.'],
    schedule,
  ],
  staff: [
    findPc,
    ['Manage workstations', 'Select a monitor to view a check-in, update its status, or put it under maintenance.'],
    ['Print station QR codes', 'Open PC QR codes to print labels students can scan at their seats.'],
  ],
  admin: [
    findPc,
    ['Manage access', 'Open People to review accounts and student records.'],
    ['Review requests', 'Open Reservations to manage lab requests and Calendar to see when labs are booked.'],
  ],
};

export default function WelcomeExperience({ profileId, role }: { profileId: string; role: Role }) {
  const key = `lab-book-welcome:${profileId}`;
  const [show, setShow] = useState(() => {
    try { return localStorage.getItem(key) !== '1'; } catch { return true; }
  });
  const [step, setStep] = useState(0);
  const steps = stepsByRole[role];
  const [title, text] = steps[step];
  const last = step === steps.length - 1;

  const finish = () => {
    try { localStorage.setItem(key, '1'); } catch { /* storage unavailable */ }
    markIntroPlayed();
    setShow(false);
  };

  if (!show) return <IntroSplash />;
  return (
    <Modal open title="Welcome" onClose={finish} hideClose>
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

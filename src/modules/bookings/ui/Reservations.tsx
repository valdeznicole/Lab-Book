import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CalendarDays, Check, ChevronDown, ChevronRight, Clock3, Monitor, Plus, Search, Trash2 } from 'lucide-react';
import { useAuth } from '../../auth/hooks/auth';
import { useLoad } from '../../../shared/hooks/useLoad';
import { bookingsRepo } from '../data/repository';
import { labsRepo } from '../../labs/data/repository';
import { scheduleRepo } from '../../schedule/data/repository';
import { useCleared } from '../../../shared/hooks/useCleared';
import { manilaNow } from '../../../shared/time';
import type { Reservation, ResStatus } from '../../../shared/data/types';
import ReservationForm from './ReservationForm';
import Drawer from '../../../shared/ui/Drawer';
import { Alert, Button, Empty, Field, fmtDate, fmtTime, Input, Modal, PageHeader, ResBadge, Select, Textarea, askConfirm, toast } from '../../../shared/ui/ui';

const STATUSES: ResStatus[] = ['pending', 'approved', 'rejected', 'completed', 'cancelled'];
const GREETING = 'Good Day!\nPraised Be Jesus and Mary!\n\n';
const fullDate = (date: string) => new Date(`${date}T00:00:00`).toLocaleDateString('en-PH', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });

export default function Reservations() {
  const { profile } = useAuth();
  const isAdmin = profile?.role === 'admin';
  const isTeacher = profile?.role === 'teacher' || profile?.role === 'student';
  const isStudent = profile?.role === 'student';
  const [params, setParams] = useSearchParams();
  const status = params.get('status') ?? '';
  const [labId, setLabId] = useState('');
  const [date, setDate] = useState('');
  const [query, setQuery] = useState('');
  const [details, setDetails] = useState<Reservation | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [notes, setNotes] = useState(GREETING);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const acting = useRef(false);
  const labs = useLoad(() => labsRepo.listLabs());
  const pcs = useLoad(() => labsRepo.listPcs());
  const fetched = useLoad(() => bookingsRepo.listReservations({ mine: isTeacher }), [isTeacher]);
  const { cleared: hidden, clear: hide } = useCleared(profile?.id);
  const all = (fetched.data ?? []).filter(r => isAdmin || !hidden.has(`res-${r.id}`));
  const approvedAll = useLoad(() => bookingsRepo.listReservations({ status: 'approved' }));
  const schedules = useLoad(() => scheduleRepo.listSchedules());
  useEffect(() => bookingsRepo.subscribeReservations(() => { void fetched.reload(); void approvedAll.reload(); }), [fetched.reload, approvedAll.reload]);

  function openDetails(r: Reservation) {
    setDetails(r); setNotes(GREETING); setActionError(null); setDrawerOpen(true);
  }
  const reviewId = params.get('review'), reviewTo = params.get('to');
  useEffect(() => {
    if (!reviewId || !fetched.data) return;
    const r = fetched.data.find(x => x.id === reviewId);
    if (isAdmin && r?.status === 'pending' && (reviewTo === 'approved' || reviewTo === 'rejected')) openDetails(r);
    const next = new URLSearchParams(params); next.delete('review'); next.delete('to'); setParams(next, { replace: true });
  }, [reviewId, reviewTo, fetched.data, isAdmin, params, setParams]);

  const labName = (id: string) => labs.data?.find(l => l.id === id)?.name ?? id;
  const pcLabel = (id: string | null) => id ? pcs.data?.find(p => p.id === id)?.label ?? id : 'Whole lab';
  const brokenPc = (id: string | null) => !!id && pcs.data?.find(p => p.id === id)?.status === 'broken';
  const now = manilaNow();
  const ended = (r: Reservation) => r.date < now.date || (r.date === now.date && r.end_time <= now.time);
  const rows = all.filter(r => (!status || (status === 'history' ? ['rejected', 'completed', 'cancelled'].includes(r.status) : r.status === status))
    && (!labId || r.lab_id === labId) && (!date || r.date === date)
    && `${r.title} ${r.requester_name} ${r.section ?? ''} ${r.purpose}`.toLowerCase().includes(query.trim().toLowerCase()));
  const past = rows.filter(r => ended(r) && r.status !== 'pending');
  const upcoming = rows.filter(r => !ended(r) || r.status === 'pending');
  // Keep the selected record through the drawer's exit; use fresh data while it remains in the list.
  const selected = fetched.data?.find(r => r.id === details?.id) ?? details;
  const newOpen = params.get('new') === '1';
  const closeNew = () => { const next = new URLSearchParams(params); ['new', 'lab', 'pc'].forEach(k => next.delete(k)); setParams(next, { replace: true }); };
  const setStatus = (value: string) => { const next = new URLSearchParams(params); if (value) next.set('status', value); else next.delete('status'); setParams(next, { replace: true }); };
  const closeDrawer = () => { if (!acting.current) setDrawerOpen(false); };

  async function decide(to: 'approved' | 'rejected' | 'cancelled' | 'completed') {
    if (!selected || !isAdmin || acting.current) return;
    acting.current = true; setBusy(true); setActionError(null);
    const verb = to === 'approved' ? 'Approve reservation' : to === 'rejected' ? 'Reject request' : to === 'cancelled' ? 'Cancel booking' : 'Mark completed';
    try {
      if (!(await askConfirm({ title: `${verb}?`, message: `${selected.title} · ${fmtDate(selected.date)} · ${fmtTime(selected.start_time)}–${fmtTime(selected.end_time)} · ${labName(selected.lab_id)}.`, confirmLabel: verb, danger: to === 'rejected' || to === 'cancelled' }))) return;
      await bookingsRepo.reviewReservation(selected.id, to, notes.trim() === GREETING.trim() ? null : notes.trim() || null);
      toast(to === 'approved' ? 'Booking approved' : to === 'rejected' ? 'Booking rejected' : to === 'cancelled' ? 'Booking cancelled' : 'Booking completed', `${selected.title} · ${selected.requester_name} is notified`);
      setDrawerOpen(false); await fetched.reload(); await approvedAll.reload();
    } catch (error) { setActionError((error as Error).message); }
    finally { acting.current = false; setBusy(false); }
  }

  async function remove() {
    if (!selected || acting.current) return;
    acting.current = true; setBusy(true); setActionError(null);
    const own = !isAdmin && selected.status !== 'pending';
    try {
      if (!(await askConfirm(own
        ? { title: 'Remove from your list?', message: 'It disappears from your reservations. The lab office keeps its record.', confirmLabel: 'Remove', danger: true }
        : isAdmin ? { title: 'Archive this booking?', message: 'It moves to the Archive, where you can restore it.', confirmLabel: 'Archive', danger: true }
          : { title: 'Cancel this request?', message: 'The admin will no longer see it.', confirmLabel: 'Cancel request', danger: true }))) return;
      if (own) hide([`res-${selected.id}`]); else await bookingsRepo.deleteReservation(selected.id);
      setDrawerOpen(false); await fetched.reload(); await approvedAll.reload();
      toast(own ? 'Removed from your list' : isAdmin ? 'Booking archived' : 'Request cancelled');
    } catch (error) { setActionError((error as Error).message); }
    finally { acting.current = false; setBusy(false); }
  }

  function feed(bookings: Reservation[]) {
    const groups = new Map<string, Reservation[]>();
    [...bookings].sort((a, b) => a.date.localeCompare(b.date) || a.start_time.localeCompare(b.start_time) || a.title.localeCompare(b.title)).forEach(r => groups.set(r.date, [...(groups.get(r.date) ?? []), r]));
    return [...groups].map(([day, requests]) => <section key={day} className="grid gap-3" aria-label={fullDate(day)}>
      <div className="flex items-center gap-3 pt-2"><h2 className="text-sm font-bold text-ink">{fullDate(day)}</h2><span className="h-px min-w-0 flex-1 bg-line" /><span className="shrink-0 text-xs text-muted">{requests.length} request{requests.length === 1 ? '' : 's'}</span></div>
      <ul className="grid gap-3">{requests.map(r => <li key={r.id}>
        <button type="button" aria-label={`View reservation ${r.title}`} onClick={() => openDetails(r)} aria-pressed={drawerOpen && selected?.id === r.id}
          className={`reservation-card flex w-full min-w-0 items-start gap-3 rounded-2xl border p-4 text-left sm:items-center sm:gap-4 sm:p-5 ${drawerOpen && selected?.id === r.id ? 'border-accent bg-accent/5 ring-1 ring-accent/20' : 'border-line bg-panel hover:border-accent/50'}`}>
          <span className="grid w-13 shrink-0 rounded-xl bg-accent px-2 py-2 text-center text-white shadow-sm"><b className="text-2xl leading-none">{Number(r.date.slice(8, 10))}</b><span className="mt-1 text-[10px] font-semibold uppercase tracking-wide">{new Date(`${r.date}T00:00:00`).toLocaleDateString('en-PH', { month: 'short' })}</span></span>
          <span className="grid min-w-0 flex-1 gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(13rem,.8fr)] lg:items-center">
            <span className="min-w-0"><span className="block break-words font-bold">{r.title}</span><span className="mt-1 block break-words text-sm text-muted">{r.requester_name}{r.section ? ` · ${r.section}` : ''}</span></span>
            <span className="grid gap-1.5 text-xs text-muted"><span className="flex items-start gap-2"><Monitor size={15} className="shrink-0" aria-hidden />{labName(r.lab_id)} · {pcLabel(r.pc_id)}</span><span className="flex items-center gap-2"><Clock3 size={15} className="shrink-0" aria-hidden />{fmtTime(r.start_time)}–{fmtTime(r.end_time)}</span></span>
            <span className="lg:hidden"><ResBadge status={r.status} /></span>
          </span>
          <span className="hidden shrink-0 lg:block"><ResBadge status={r.status} /></span><ChevronRight size={18} className="mt-1 shrink-0 text-muted sm:mt-0" aria-hidden />
        </button>
      </li>)}</ul>
    </section>);
  }

  return <>
    <PageHeader title="Reservations" sub={isStudent ? 'Book a Networking Laboratory PC and track your requests.' : isTeacher ? 'Keep your lab and PC requests organized.' : 'Keep every lab request organized.'}
      actions={<Button onClick={() => { params.set('new', '1'); setParams(params); }}><Plus size={16} />{isStudent ? 'Book a NetLab PC' : 'New reservation'}</Button>} />
    <div className="mb-5 grid gap-3 sm:grid-cols-3" aria-label="Reservation summary">
      {[{ label: isAdmin ? 'Needs review' : 'Awaiting approval', count: all.filter(r => r.status === 'pending').length, icon: Clock3, tone: 'bg-amber-500/10 text-amber-600' },
        { label: 'Upcoming approved', count: all.filter(r => r.status === 'approved' && !ended(r)).length, icon: Check, tone: 'bg-accent/10 text-accent' },
        { label: 'Completed', count: all.filter(r => r.status === 'completed').length, icon: Check, tone: 'bg-emerald-500/10 text-emerald-600' }].map(({ label, count, icon: Icon, tone }) =>
        <div key={label} className="flex items-center gap-4 rounded-2xl border border-line bg-panel p-4 shadow-sm"><span className={`grid size-11 shrink-0 place-items-center rounded-xl ${tone}`}><Icon size={23} aria-hidden /></span><span><span className="block text-xs text-muted">{label}</span><b className="text-2xl">{fetched.loading ? '—' : count}</b></span></div>)}
    </div>
    <div className="mb-4 grid gap-3 rounded-2xl border border-line bg-panel p-3 sm:grid-cols-2 min-[100rem]:grid-cols-[2fr_1fr_1fr_1fr]">
      <label className="relative block"><Search size={17} className="pointer-events-none absolute left-3 top-3 text-muted" aria-hidden /><Input aria-label="Search reservations" placeholder="Search title, requester or section" value={query} onChange={e => setQuery(e.target.value)} className="pl-10" /></label>
      <Select aria-label="Lab" value={labId} onChange={e => setLabId(e.target.value)}><option value="">All labs</option>{labs.data?.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}</Select>
      <Select aria-label="Status" value={status} onChange={e => setStatus(e.target.value)}><option value="">Any status</option>{STATUSES.map(s => <option key={s} value={s}>{s[0].toUpperCase() + s.slice(1)}</option>)}<option value="history">History</option></Select>
      <Input aria-label="Reservation date" title="Filter by date" type="date" value={date} onChange={e => setDate(e.target.value)} />
    </div>
    <div className="mb-5 flex flex-wrap items-center gap-2">
      {[{ value: '', label: 'All requests' }, { value: 'pending', label: 'Pending' }, { value: 'approved', label: 'Approved' }, { value: 'history', label: 'History' }].map(s => <button key={s.value} type="button" aria-pressed={status === s.value} onClick={() => setStatus(s.value)} className={`rounded-full border px-4 py-2 text-sm font-medium transition-colors ${status === s.value ? 'border-accent bg-accent text-white' : 'border-line bg-panel text-muted hover:text-ink'}`}>{s.label}</button>)}
      {(query || labId || date || status) && <Button variant="quiet" onClick={() => { setQuery(''); setLabId(''); setDate(''); setStatus(''); }}>Clear filters</Button>}
    </div>
    {(fetched.error || labs.error || pcs.error) && <div className="mb-4"><Alert>{fetched.error || labs.error || pcs.error}</Alert></div>}
    <div className="grid gap-5">
      {!rows.length ? <div className="rounded-2xl border border-line bg-panel"><Empty>{fetched.loading ? 'Loading reservations…' : 'No reservations match. Try another filter or create a new reservation.'}</Empty></div> : feed(upcoming)}
      {past.length > 0 && <details open={!!(status || date || query)} className="rounded-2xl border border-line bg-panel p-4 sm:p-5"><summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-semibold"><span>Past reservations <span className="ml-1 text-muted">· {past.length}</span></span><ChevronDown size={18} aria-hidden /></summary><div className="mt-4 grid gap-5">{feed(past)}</div></details>}
    </div>
    <Modal wide open={newOpen} title={isStudent ? 'Book a NetLab PC' : 'Request a lab'} onClose={closeNew}>
      {labs.data && profile && <ReservationForm labs={labs.data} pcs={pcs.data ?? []} role={profile.role} approved={approvedAll.data ?? []} schedules={schedules.data ?? []}
        initial={{ lab_id: params.get('lab') ?? undefined, pc_id: params.get('pc') ?? undefined }} onCancel={closeNew}
        onSubmit={async input => { await bookingsRepo.createReservation(input); closeNew(); await fetched.reload(); await approvedAll.reload(); }} />}
    </Modal>
    <Drawer id="reservation-review" title={isAdmin ? 'Review reservation' : 'Reservation details'} open={drawerOpen} onClose={closeDrawer}>
      {selected && <div className="flex min-h-full flex-col gap-5 p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <div><ResBadge status={selected.status} /><h3 className="mt-3 break-words text-2xl font-bold">{selected.title}</h3><p className="mt-2 text-sm text-muted">{selected.requester_name}{selected.section ? ` · ${selected.section}` : ''}</p></div>
        <div className="grid gap-3 rounded-xl border border-accent/10 bg-accent/5 p-4 text-sm"><p className="flex gap-3"><CalendarDays size={18} className="shrink-0 text-accent" aria-hidden />{fullDate(selected.date)}</p><p className="flex gap-3"><Clock3 size={18} className="shrink-0 text-accent" aria-hidden />{fmtTime(selected.start_time)}–{fmtTime(selected.end_time)}</p><p className="flex gap-3"><Monitor size={18} className="shrink-0 text-accent" aria-hidden />{labName(selected.lab_id)} · {pcLabel(selected.pc_id)}</p></div>
        <BookingDetails r={selected} />
        {actionError && <Alert>{actionError}</Alert>}
        {isAdmin && (selected.status === 'pending' || selected.status === 'approved') && <Field label="Note to requester (optional)" hint="Starts with the school greeting. Leave unchanged to send no note."><Textarea rows={5} value={notes} onChange={e => setNotes(e.target.value)} disabled={busy} /></Field>}
        {isAdmin && selected.status === 'pending' && brokenPc(selected.pc_id) && <Alert>This PC is broken. Choose Reject request or wait for it to be repaired.</Alert>}
        <div className="mt-auto grid gap-2 border-t border-line pt-4">
          {isAdmin && selected.status === 'pending' && <><p className="mb-1 text-xs text-muted">Your decision will notify the requester.</p><Button disabled={busy || pcs.loading || !!pcs.error || brokenPc(selected.pc_id)} onClick={() => decide('approved')}>Approve reservation</Button><Button variant="ghost" disabled={busy} onClick={() => decide('rejected')}>Reject request</Button></>}
          {isAdmin && selected.status === 'approved' && <Button variant="ghost" disabled={busy} onClick={() => decide(ended(selected) ? 'completed' : 'cancelled')}>{ended(selected) ? 'Mark completed' : 'Cancel booking'}</Button>}
          {(isAdmin || (selected.requester_id === profile?.id && selected.status !== 'approved')) && <Button variant="quiet" disabled={busy} onClick={remove}><Trash2 size={15} />{isAdmin ? 'Archive request' : selected.status === 'pending' ? 'Cancel request' : 'Remove from my list'}</Button>}
          {busy && <p role="status" className="text-center text-xs text-muted">Please wait…</p>}
        </div>
      </div>}
    </Drawer>
  </>;
}

// Everything about one booking, for the admin (and the requester) to read before deciding.
function BookingDetails({ r }: { r: Reservation }) {
  const rows: [string, React.ReactNode][] = [
    ['For class', r.section || '—'],
    ['Participants', r.participants ?? '—'],
    ['Requirements', r.requirements || '—'],
    ['Purpose', r.purpose],
    ...(r.created_at ? [['Sent', new Date(r.created_at).toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short' })] as [string, string]] : []),
    ...(r.admin_notes ? [['Admin note', <span className="whitespace-pre-line">{r.admin_notes}</span>] as [string, React.ReactNode]] : []),
  ];
  return (
    <dl className="grid gap-x-4 gap-y-2.5 text-sm grid-cols-[7rem_minmax(0,1fr)]">
      {rows.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-xs font-semibold uppercase tracking-wide text-muted sm:pt-0.5">{k}</dt>
          <dd className="break-words">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

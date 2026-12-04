import { Fragment, useState, type FormEvent, useEffect } from 'react';
import { ChevronLeft, ChevronRight, Pencil, Plus } from 'lucide-react';
import { useAuth } from '../../auth/hooks/auth';
import { useLoad } from '../../../shared/hooks/useLoad';
import { type EventInput } from '../../../shared/data/api';
import { bookingsRepo } from '../../bookings/data/repository';
import { calendarRepo } from '../data/repository';
import { labsRepo } from '../../labs/data/repository';
import { scheduleRepo } from '../../schedule/data/repository';
import { classesOn } from '../../schedule/logic/rules';
import ClassChangeModal from '../../schedule/ui/ClassChangeModal';
import { placeLanes } from '../logic/lanes';
import { CountUp } from '../../../shared/ui/CountUp';
import { manilaNow } from '../../../shared/time';
import { EVENT_TYPES, type ClassChangeInput, type EventType, type LabEvent, type Reservation } from '../../../shared/data/types';
import { Alert, Button, Field, fmtDate, fmtTime, Input, Modal, PageHeader, Panel, Select, Textarea, askConfirm } from '../../../shared/ui/ui';

const TYPE_DOT: Record<EventType, string> = { academic: 'bg-blue-500', personal: 'bg-violet-500', holiday: 'bg-red-500', meeting: 'bg-teal-500' };
// One colour per lab, in lab order (ComLab 1, ComLab 2, NetLab).
const LAB_COLORS = ['#2563eb', '#ea580c', '#059669', '#7c3aed'];

const DAY_START = 8; // timeline = lab hours, 8:00 AM – 8:00 PM
const DAY_END = 20;
const SPAN = DAY_END - DAY_START; // hours shown across the day timeline

const iso = (y: number, m: number, d: number) => `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const hours = (t: string) => Number(t.slice(0, 2)) + Number(t.slice(3, 5)) / 60;
const isClass = (r: Reservation) => r.id.startsWith('class-');

const hhmm = (h: number) => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.round((h % 1) * 60)).padStart(2, '0')}`;

export default function Calendar() {
  const { profile } = useAuth();
  const now = manilaNow();
  const today = now.date;
  const [ym, setYm] = useState(() => ({ y: Number(today.slice(0, 4)), m: Number(today.slice(5, 7)) - 1 }));
  const [day, setDay] = useState(today);
  const [agendaOpen, setAgendaOpen] = useState(true);
  const [edit, setEdit] = useState<EventInput | null>(null);
  const events = useLoad(() => calendarRepo.listEvents());
  const res = useLoad(() => bookingsRepo.listReservations({ status: 'approved' }));
  // cancelled bookings stay on the day view, red and crossed out, so nobody shows up for them
  const cancelled = useLoad(() => bookingsRepo.listReservations({ status: 'cancelled' }).catch(() => []));
  const labs = useLoad(() => labsRepo.listLabs());
  const classes = useLoad(() => scheduleRepo.listSchedules());
  useEffect(() => bookingsRepo.subscribeReservations(() => { res.reload(); cancelled.reload(); classes.reload(); }), [res.reload, cancelled.reload, classes.reload]);

  // one-day class changes: click a class to change it, or drag it (desktop) to another time/lab/day or onto "cancel"
  const [change, setChange] = useState<{ session: Reservation; preset?: Partial<ClassChangeInput> } | null>(null);
  const [dragging, setDragging] = useState<Reservation | null>(null);
  const canChange = (r: Reservation) => isClass(r) && !!r.schedule_id && (r.class_date ?? '') >= today && (
    profile?.role === 'admin' || profile?.role === 'staff' || (profile?.role === 'teacher' && classes.data?.find((s) => s.id === r.schedule_id)?.instructor_id === profile.id));
  // resize: drag a class block's left/right edge to change its start/end for this date (snapped to 30 min)
  const [resize, setResize] = useState<{ id: string; s: number; e: number } | null>(null);
  function startResize(ev: React.PointerEvent, r: Reservation, edge: 'start' | 'end') {
    ev.preventDefault(); ev.stopPropagation();
    const row = (ev.currentTarget as HTMLElement).closest('[data-lab-row]')!.getBoundingClientRect();
    const s0 = hours(r.start_time), e0 = hours(r.end_time);
    let cur = { id: r.id, s: s0, e: e0 };
    const at = (x: number) => Math.round((DAY_START + ((x - row.left) / row.width) * SPAN) * 2) / 2;
    const move = (m: PointerEvent) => {
      const h = Math.min(DAY_END, Math.max(DAY_START, at(m.clientX)));
      cur = edge === 'end' ? { ...cur, e: Math.max(cur.s + 0.5, h) } : { ...cur, s: Math.min(cur.e - 0.5, h) };
      setResize(cur);
    };
    const up = () => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up);
      setResize(null);
      if (cur.s !== s0 || cur.e !== e0) setChange({ session: r, preset: { kind: 'moved', new_date: day, new_lab: r.lab_id, new_start: hhmm(cur.s), new_end: hhmm(cur.e) } });
    };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
  }
  const dropMove = (preset: Partial<ClassChangeInput>) => { if (dragging) setChange({ session: dragging, preset: { kind: 'moved', ...preset } }); setDragging(null); };

  const first = new Date(Date.UTC(ym.y, ym.m, 1)).getUTCDay();
  const days = new Date(Date.UTC(ym.y, ym.m + 1, 0)).getUTCDate();
  const cells = Array.from({ length: Math.ceil((first + days) / 7) * 7 }, (_, i) => i - first + 1);
  const monthName = new Date(Date.UTC(ym.y, ym.m, 1)).toLocaleDateString('en-PH', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  // month arrows slide the days in from the side you are heading to
  const [dir, setDir] = useState(1);
  const shift = (n: number) => { setDir(n); setYm(({ y, m }) => ({ y: m + n < 0 ? y - 1 : m + n > 11 ? y + 1 : y, m: (m + n + 12) % 12 })); };
  const goToday = () => { setYm({ y: Number(today.slice(0, 4)), m: Number(today.slice(5, 7)) - 1 }); setDay(today); setAgendaOpen(true); };

  const labList = labs.data ?? [];
  const labShort = (id: string) => {
    const l = labList.find((x) => x.id === id);
    if (!l) return id;
    if (l.id === 'lab1' || l.name.includes('1')) return 'ComLab 1';
    if (l.id === 'lab2' || l.name.includes('2')) return 'ComLab 2';
    if (l.id === 'netlab' || l.name.toLowerCase().includes('net')) return 'NetLab';
    return l.name;
  };
  const labColor = (id: string) => LAB_COLORS[Math.max(0, labList.findIndex((l) => l.id === id)) % LAB_COLORS.length];
  const canEdit = (e: LabEvent) => e.owner_id === profile?.id || profile?.role === 'admin';

  const eventsOn = (date: string) => (events.data ?? []).filter((e) => e.event_date === date).sort((a, b) => a.event_time.localeCompare(b.event_time));
  const bookingsOn = (date: string) => [...(res.data ?? []).filter((r) => r.date === date), ...classesOn(date, classes.data ?? [])]
    .sort((a, b) => a.start_time.localeCompare(b.start_time));

  const dayEvents = eventsOn(day);
  const dayClasses = classesOn(day, classes.data ?? [], { includeOff: true });
  // cancelled first = drawn underneath
  const dayBookings = [...(cancelled.data ?? []).filter((r) => r.date === day), ...dayClasses.filter((r) => r.status === 'cancelled'),
    ...(res.data ?? []).filter((r) => r.date === day), ...dayClasses.filter((r) => r.status !== 'cancelled')];
  const dayTitle = new Date(`${day}T00:00:00Z`).toLocaleDateString('en-PH', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' });
  const agenda = [
    ...dayBookings.map(r => ({ key: `booking-${r.id}`, time: r.start_time, title: r.title,
      label: `${labShort(r.lab_id)} · ${r.status === 'cancelled' ? 'Cancelled or changed' : isClass(r) ? 'Class' : 'Reservation'}`, color: labColor(r.lab_id) })),
    ...dayEvents.map(e => ({ key: `event-${e.id}`, time: e.event_time, title: e.title, label: e.event_type, color: 'var(--color-accent)' })),
  ].sort((a, b) => a.time.localeCompare(b.time));
  const nowH = hours(now.time);

  return (
    <>
      <PageHeader title="Calendar" sub="Select a date in the month grid to update the lab schedule."
/>

      <div className="grid grid-cols-1 gap-4">
        {/* Hourly view for the selected date */}
        <Panel className="flex flex-col overflow-hidden rounded-xl border border-line bg-panel p-4 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 id="calendar-hourly-timeline" tabIndex={-1} className="scroll-mt-4 text-xl font-bold tracking-tight sm:text-2xl">{dayTitle}</h2>
              <p className="mt-1 text-sm text-muted">Hourly lab schedule</p>
            </div>
            <Button type="button" variant="ghost"
              onClick={() => setEdit({ title: '', description: null, event_date: day, event_time: '08:00', event_type: 'academic' })}>
              <Plus size={16} />Add event
            </Button>
          </div>
          {/* the day at a glance */}
          {(() => {
            const active = dayBookings.filter((r) => r.status !== 'cancelled');
            const usedH = active.reduce((t, r) => t + Math.max(0, Math.min(DAY_END, hours(r.end_time)) - Math.max(DAY_START, hours(r.start_time))), 0);
            const stats: [React.ReactNode, string][] = [
              [<CountUp value={active.filter(isClass).length} />, 'Classes'],
              [<CountUp value={active.filter((r) => !isClass(r)).length} />, 'Bookings'],
              [<><CountUp value={Math.round(usedH * 10) / 10} decimals={usedH % 1 ? 1 : 0} /> h</>, 'Lab time in use'],
            ];
            return (
              <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1 border-y border-line py-2.5 text-xs text-muted sm:text-sm">
                {stats.map(([v, k]) => (
                  <p key={k}><span className="font-semibold tabular-nums text-ink">{v}</span> {k.toLowerCase()}</p>
                ))}
              </div>
            );
          })()}

          <div>
            {/* Hour-by-hour lab timeline, landscape: one row per lab, hours left to right */}
            <div className="mt-4">
              <div tabIndex={0} role="region" aria-label="Lab timeline by hour" className="overflow-x-auto focus-visible:outline-accent">
                <div className="min-w-176">
                  {/* hour scale */}
                  <div className="relative ml-24 h-5">
                    {Array.from({ length: SPAN + 1 }, (_, i) => (
                      <span key={i} className={`absolute whitespace-nowrap text-[10px] text-muted ${i === SPAN ? "-translate-x-full" : "-translate-x-1/2"}`} style={{ left: `${(i / SPAN) * 100}%` }}>
                        {fmtTime(`${String(DAY_START + i).padStart(2, '0')}:00`).replace(':00', '')}
                      </span>
                    ))}
                  </div>
                  <div className="relative grid gap-1.5">
                    {labList.map((l) => {
                      const placed = placeLanes(dayBookings.filter((r) => r.lab_id === l.id), DAY_START, DAY_END);
                      const laneH = placed.lanes > 1 ? 48 : 56;
                      return (
                      <div key={l.id} className="flex items-center gap-2">
                        <span className="flex h-9 w-22 shrink-0 items-center gap-1.5 px-1 text-xs font-semibold"><span aria-hidden className="size-1.5 shrink-0 rounded-full" style={{ backgroundColor: labColor(l.id) }} />{labShort(l.id)}</span>
                        <div data-lab-row className="relative flex-1 rounded-md bg-chalk/30"
                          style={{ height: placed.lanes * laneH + 8, backgroundImage: `repeating-linear-gradient(to right, var(--color-line) 0 1px, transparent 1px ${100 / SPAN}%)` }}
                          onDragOver={(e) => { if (dragging) e.preventDefault(); }}
                          onDrop={(e) => {
                            e.preventDefault(); if (!dragging) return;
                            const len = hours(dragging.end_time) - hours(dragging.start_time);
                            const box = e.currentTarget.getBoundingClientRect();
                            const at = DAY_START + ((e.clientX - box.left) / box.width) * SPAN;
                            const start = Math.min(DAY_END - len, Math.max(DAY_START, Math.round(at * 2) / 2));
                            dropMove({ new_date: day, new_start: hhmm(start), new_end: hhmm(start + len), new_lab: l.id });
                          }}>
                          {placed.items.map(({ r, s: s0, e: e0, lane }) => {
                            const live = resize?.id === r.id ? resize : null;
                            const s = live?.s ?? s0, e = live?.e ?? e0;
                            const off = r.status === 'cancelled';
                            const editable = canChange(r);
                            return (
                              <div key={r.id + (off ? '-off' : '')} title={`${off ? (isClass(r) ? '' : 'CANCELLED: ') : ''}${r.title}\n${fmtTime(r.start_time)} – ${fmtTime(r.end_time)}\n${r.requester_name}${off && r.admin_notes ? `\n${r.admin_notes}` : ''}`}
                                role={editable ? 'button' : undefined} tabIndex={editable ? 0 : undefined}
                                aria-label={editable ? `Change ${r.title} on ${r.class_date}` : undefined}
                                onClick={editable ? () => setChange({ session: r }) : undefined}
                                onKeyDown={editable ? (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); setChange({ session: r }); } } : undefined}
                                draggable={editable && !off && !resize}
                                onDragStart={editable && !off ? (ev) => { ev.dataTransfer.effectAllowed = 'move'; setDragging(r); } : undefined}
                                onDragEnd={() => setTimeout(() => setDragging(null), 0)}
                                className={`absolute overflow-hidden rounded-md border border-line bg-panel px-1.5 py-1 text-[10px] leading-tight ${isClass(r) ? '' : 'border-dashed'} ${off ? 'line-through opacity-80' : ''} ${editable ? 'cursor-pointer hover:ring-2 hover:ring-accent/40' : ''} ${editable && !off ? 'active:cursor-grabbing' : ''} ${dragging?.id === r.id ? 'opacity-40' : ''}`}
                                style={{ top: 4 + lane * laneH, height: laneH - 4, left: `calc(${((s - DAY_START) / SPAN) * 100}% + 1px)`, width: `calc(${((e - s) / SPAN) * 100}% - 2px)` }}>
                                {editable && !off && (['start', 'end'] as const).map((edge) => (
                                  <span key={edge} role="separator" aria-orientation="vertical" aria-label={`Drag to change the ${edge} time`}
                                    title={`Drag to change the ${edge} time`} onPointerDown={(ev) => startResize(ev, r, edge)} onClick={(ev) => ev.stopPropagation()}
                                    className={`absolute inset-y-0 z-10 w-2 cursor-ew-resize hover:bg-accent/30 ${edge === 'start' ? 'left-0' : 'right-0'}`} />
                                ))}
                                <p className="truncate text-muted">{live ? `${fmtTime(hhmm(s))}–${fmtTime(hhmm(e))}` : `${fmtTime(r.start_time).replace(':00', '')}–${fmtTime(r.end_time).replace(':00', '')}`}</p>
                                <p className="truncate font-semibold">{r.title}</p>
                                <p className="truncate opacity-70">{isClass(r) ? (r.class_change ? (off ? ({ cancelled: 'Cancelled', activity: 'Activity only', moved: 'Moved' } as const)[r.class_change.kind] : `Moved here · ${r.requester_name}`) : r.requester_name) : `${off ? 'Cancelled' : 'Booking'} · ${r.requester_name}`}</p>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                      );
                    })}
                    {day === today && nowH >= DAY_START && nowH <= DAY_END && (
                      <div className="pointer-events-none absolute inset-y-0 ml-24 w-[calc(100%-6rem)]">
                        <span className="absolute inset-y-0 w-0.5 bg-red-500" style={{ left: `${((nowH - DAY_START) / SPAN) * 100}%` }} />
                      </div>
                    )}
                  </div>
                </div>
              </div>
              {dragging && (
                <div onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => { e.preventDefault(); if (dragging) setChange({ session: dragging, preset: { kind: 'cancelled' } }); setDragging(null); }}
                  className="mt-3 rounded-lg border-2 border-dashed border-red-400 bg-red-50 py-3 text-center text-xs font-semibold text-red-700">
                  Drop here to cancel {dragging.title.split(':')[0]} on {fmtDate(dragging.class_date ?? day)}
                </div>
              )}
              {!dragging && dayClasses.some(canChange) && (
                <p className="mt-2 text-center text-[11px] text-muted">Click a class to cancel, set activity only or move it, or drag it to another time, lab or day.</p>
              )}
              {dayBookings.length === 0 && <p className="mt-2 text-center text-xs text-muted">All labs are free this day.</p>}
              <p className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-muted">
                <span className="flex items-center gap-1"><span className="h-3 w-3 rounded-sm border border-muted" />Regular class</span>
                <span className="flex items-center gap-1"><span className="h-3 w-3 rounded-sm border border-dashed border-muted" />Approved booking</span>
                <span className="flex items-center gap-1"><span className="h-3 w-3 rounded-sm border border-muted" /><span className="line-through">Cancelled</span></span>
                <span className="flex items-center gap-1"><span className="h-3 w-0.5 bg-red-500" />Now</span>
              </p>
            </div>
            {/* Events, side by side */}
            {dayEvents.length > 0 && <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4">
              {dayEvents.map((e) => (
                <div key={e.id} className="flex min-w-0 flex-1 basis-56 items-start gap-2 rounded-lg border border-line px-3 py-2 sm:max-w-sm">
                  <span aria-hidden className={`mt-1.5 size-2 shrink-0 rounded-full ${TYPE_DOT[e.event_type]}`} />
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-semibold uppercase tracking-wide opacity-70">{fmtTime(e.event_time)} · {e.event_type}</p>
                    <p className="text-sm font-semibold">{e.title}</p>
                    {e.description && <p className="mt-0.5 text-xs opacity-80">{e.description}</p>}
                  </div>
                  {canEdit(e) && (
                    <button onClick={() => setEdit(e)} aria-label={`Edit ${e.title}`} className="rounded p-1 opacity-60 hover:bg-white/60 hover:opacity-100"><Pencil size={14} /></button>
                  )}
                </div>
              ))}
            </div>}
          </div>
        </Panel>

        {/* Month overview */}
        <section aria-label="Month overview">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 sm:gap-4">
              <Button variant="ghost" aria-label="Previous month" onClick={() => shift(-1)}><ChevronLeft size={18} /></Button>
              <h2 className="text-xl font-bold tracking-tight sm:text-3xl">{monthName}</h2>
              <Button variant="ghost" aria-label="Next month" onClick={() => shift(1)}><ChevronRight size={18} /></Button>
            </div>
            <div className="flex gap-2">
              <Button variant="ghost" onClick={goToday}>Today</Button>
              <Button onClick={() => setEdit({ title: '', description: null, event_date: day, event_time: '08:00', event_type: 'academic' })}><Plus size={16} />Add event</Button>
            </div>
          </div>
          <ul aria-label="Calendar indicator legend" className="mb-3 flex flex-wrap gap-x-4 gap-y-2 text-xs text-muted sm:text-sm">
            {labList.map(lab => <li key={lab.id} className="inline-flex items-center gap-1.5">
              <span aria-hidden className="size-2 rounded-full" style={{ backgroundColor: labColor(lab.id) }} />{labShort(lab.id)}
            </li>)}
            <li className="inline-flex items-center gap-1.5"><span aria-hidden className="size-1.5 rotate-45 bg-muted" />School event</li>
          </ul>
          <div className="overflow-hidden rounded-xl border border-line bg-panel shadow-sm">
            <div className="grid grid-cols-7 text-center text-xs font-bold sm:text-sm">
              {['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].map(d =>
                <div key={d} className="border-b border-line py-3 [&:not(:last-child)]:border-r"><span className="sm:hidden">{d.slice(0, 3)}</span><span className="hidden sm:inline">{d}</span></div>)}
            </div>
            <div key={`${ym.y}-${ym.m}`} className="grid grid-cols-7" style={{ ['--from' as string]: `${dir * 18}px` }}>
            {Array.from({ length: cells.length / 7 }, (_, week) => {
              const weekDays = cells.slice(week * 7, week * 7 + 7);
              const expanded = agendaOpen && weekDays.some(d => d >= 1 && d <= days && iso(ym.y, ym.m, d) === day);
              return <Fragment key={week}>
                {weekDays.map((d, column) => {
                  const i = week * 7 + column;
                  const date = d >= 1 && d <= days ? iso(ym.y, ym.m, d) : null;
                  if (!date) return <div key={i} aria-hidden className="border-b border-r border-line p-2 text-xs text-muted sm:text-base">{new Date(Date.UTC(ym.y, ym.m, d)).getUTCDate()}</div>;
                  const ev = eventsOn(date);
                  const bk = bookingsOn(date);
                  const selected = date === day;
                  const activeLabs = [...new Set(bk.map(r => r.lab_id))];
                  return (
                    <button key={i} type="button" onClick={() => { setAgendaOpen(!selected || !agendaOpen); setDay(date); }} aria-pressed={selected} aria-expanded={selected && expanded} aria-controls={selected && expanded ? 'calendar-day-preview' : undefined}
                      onDragOver={(e) => { if (dragging && date >= today) e.preventDefault(); }}
                      onDrop={(e) => { e.preventDefault(); dropMove({ new_date: date, new_start: dragging?.start_time, new_end: dragging?.end_time, new_lab: dragging?.lab_id }); }}
                      aria-label={`${date}: ${ev.length} events, ${bk.length} lab bookings${activeLabs.length ? ` across ${activeLabs.map(labShort).join(', ')}` : ''}`}
                      style={{ animationDelay: `${(i % 7) * 25 + Math.floor(i / 7) * 15}ms` }}
                      className={`day-in relative flex min-h-14 min-w-0 flex-col items-center gap-1 border-b border-line p-1 text-left transition-colors focus-visible:z-10 focus-visible:outline-accent sm:min-h-16 sm:items-start sm:p-2 ${column < 6 ? 'border-r' : ''}
                        ${selected ? 'ring-1 ring-inset ring-line' : 'hover:bg-chalk'}`}>
                      <span className={`inline-grid h-6 min-w-6 place-items-center self-center rounded-md px-1 text-xs font-bold sm:h-7 sm:min-w-7 sm:self-start sm:text-base ${selected ? 'ring-1 ring-inset ring-accent text-accent' : date === today ? 'text-accent' : ''}`}>{d}</span>
                      <span aria-hidden className="flex min-w-0 flex-wrap items-center justify-center gap-1.5 pb-1 sm:justify-start sm:pl-1">
                        {activeLabs.map(id => <span key={id} title={labShort(id)} className="size-1.5 shrink-0 rounded-full sm:size-2" style={{ backgroundColor: labColor(id) }} />)}
                        {ev.length > 0 && <span title="School event" className="size-1.5 shrink-0 rotate-45 bg-muted" />}
                      </span>
                    </button>
                  );
              })}
                {expanded && <section id="calendar-day-preview" aria-label={`Agenda for ${dayTitle}`} className="schedule-details-enter relative col-span-full min-w-0 border-b border-t border-line bg-panel p-3 sm:p-4">
                  <span aria-hidden className="absolute top-0 size-3 -translate-x-1/2 -translate-y-1/2 rotate-45 border-r border-b border-line bg-panel" style={{ left: `${((weekDays.findIndex(d => iso(ym.y, ym.m, d) === day) + .5) / 7) * 100}%` }} />
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-bold">{dayTitle}</h3>
                    <div className="flex items-center gap-2">
                      <a href="#calendar-hourly-timeline" className="rounded-lg border border-line bg-panel px-3 py-2 text-sm font-semibold text-accent">View day</a>
                      <Button size="sm" variant="quiet" onClick={() => { setAgendaOpen(false); document.querySelector<HTMLButtonElement>('[aria-controls="calendar-day-preview"]')?.focus(); }}>Collapse</Button>
                    </div>
                  </div>
                  {agenda.length ? <ul className="grid max-h-64 gap-2 overflow-y-auto sm:grid-cols-2 xl:grid-cols-3">
                    {agenda.map(item => <li key={item.key} className="min-w-0 break-words rounded-lg border border-line p-3 text-sm">
                      <p className="font-semibold"><span aria-hidden className="mr-1.5 inline-block size-1.5 rounded-full align-middle" style={{ backgroundColor: item.color }} />{fmtTime(item.time)} · {item.title}</p><p className="mt-1 text-xs capitalize text-muted">{item.label}</p>
                    </li>)}
                  </ul> : <p className="text-sm text-muted">No classes, bookings, or school events for this date.</p>}
                </section>}
              </Fragment>;
            })}

            </div>
          </div>
        </section>
      </div>

      {change && classes.data && labs.data && (
        <ClassChangeModal session={change.session} preset={change.preset} schedules={classes.data} bookings={res.data ?? []} labs={labs.data}
          today={today} onClose={() => setChange(null)} onDone={async () => { setChange(null); await classes.reload(); }} />
      )}
      {edit && <EventModal e={edit} onClose={() => setEdit(null)}
        onDelete={edit.id ? async () => { await calendarRepo.deleteEvent(edit.id!); setEdit(null); await events.reload(); } : undefined}
        onSave={async (x) => { await calendarRepo.saveEvent(x); setEdit(null); await events.reload(); }} />}
    </>
  );
}

function EventModal({ e, onClose, onSave, onDelete }:
  { e: EventInput; onClose: () => void; onSave: (x: EventInput) => Promise<void>; onDelete?: () => Promise<void> }) {
  const [f, setF] = useState(e);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof EventInput) => (ev: { target: { value: string } }) => setF({ ...f, [k]: ev.target.value });
  async function submit(ev: FormEvent) {
    ev.preventDefault();
    if (!f.title.trim() || !f.event_date || !f.event_time) return setError('Title, date and time are required.');
    try { await onSave({ ...f, title: f.title.trim(), description: f.description?.trim() || null }); } catch (err) { setError((err as Error).message); }
  }
  return (
    <Modal open title={e.id ? 'Edit event' : 'Add event'} onClose={onClose}>
      <form onSubmit={submit} noValidate className="grid gap-4">
        {error && <Alert>{error}</Alert>}
        <Field label="Title"><Input value={f.title} onChange={set('title')} /></Field>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Date"><Input type="date" value={f.event_date} onChange={set('event_date')} /></Field>
          <Field label="Time"><Input type="time" value={f.event_time} onChange={set('event_time')} /></Field>
          <Field label="Type"><Select value={f.event_type} onChange={set('event_type')} className="capitalize">
            {EVENT_TYPES.map((t) => <option key={t} value={t}>{t[0].toUpperCase() + t.slice(1)}</option>)}</Select></Field>
        </div>
        <Field label="Description"><Textarea value={f.description ?? ''} onChange={set('description')} rows={3} /></Field>
        {e.id && <p className="text-xs text-muted">Scheduled {fmtDate(e.event_date)}.</p>}
        <div className="flex justify-between gap-2">
          {onDelete ? <Button type="button" variant="quiet" onClick={() => askConfirm({ title: 'Delete this event?', message: 'It moves to the Archive, where an admin can restore it.', confirmLabel: 'Delete', danger: true }).then((ok) => { if (ok) onDelete(); })}>Delete event</Button> : <span />}
          <Button>Save event</Button>
        </div>
      </form>
    </Modal>
  );
}
